import { type Tx, query } from '../../db/client';
import { and, eq, isNull, sql } from '../../db/sql';
import { POLICIES } from '../../config/policies';
import type { EntityCtx } from '../../entity/types';
import { validationError } from '../../lib/errors';
import { customer, vehicle, vehicleOwnership } from '../master/models';
import { modelNames } from '../master/repository';

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d: string, days: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + days);
  return x.toISOString().slice(0, 10);
};

type Vehicle = NonNullable<Awaited<ReturnType<Tx['vehicle']['findFirst']>>>;
type ScheduleEntry = NonNullable<Awaited<ReturnType<Tx['vehicleSchedule']['findFirst']>>>;

/** The vehicle's next scheduled service not yet done (lowest sequence). */
export async function nextScheduledService(ctx: EntityCtx, vehicleId: number): Promise<ScheduleEntry | null> {
  const e = await ctx.tx.vehicleSchedule.findFirst({
    where: { vehicleId, status: 'due' },
    orderBy: { sequence: 'asc' },
  });
  return e ?? null;
}

export const isWarrantyValid = (v: Vehicle, on = today()) => !!v.warrantyEndsOn && on <= v.warrantyEndsOn;

/** Free if the schedule says so and the car arrives within both the km and the date grace. */
export function isFreeScheduledService(entry: ScheduleEntry, odometerKm: number, on = today()): boolean {
  if (!entry.isFree) return false;
  const withinKm = odometerKm <= entry.dueKm + POLICIES.service.freeServiceGraceKm;
  const withinDate = on <= addDays(entry.dueDate, POLICIES.service.freeServiceGraceDays);
  return withinKm && withinDate;
}

export const lastKnownOdometer = (v: Vehicle) => v.lastOdometerKm ?? v.activationOdometerKm ?? null;

async function currentOwnerIn(ctx: EntityCtx, vehicleId: number, dealershipId: number) {
  const [o] = await query<{ customerId: number; fullName: string }>(
    ctx.tx,
    sql`select ${vehicleOwnership.customerId} as "customerId", ${customer.fullName} as "fullName"
        from ${vehicleOwnership}
        inner join ${customer} on ${customer.id} = ${vehicleOwnership.customerId}
        where ${and(eq(vehicleOwnership.vehicleId, vehicleId), eq(vehicleOwnership.dealershipId, dealershipId), isNull(vehicleOwnership.endDate))}
        order by ${vehicleOwnership.startDate} desc
        limit 1`,
  );
  return o ?? null;
}

/** The sales record of a car we delivered: the sales order, who sold it and what was recorded at delivery. */
async function soldRecord(ctx: EntityCtx, vehicleId: number) {
  const order = await ctx.tx.salesOrder.findFirst({ where: { vehicleId, status: { not: 'cancelled' } }, select: { orderNo: true, pboNo: true, salespersonId: true, customerId: true } });
  const [seller, buyer, v] = await Promise.all([
    order ? ctx.tx.user.findFirst({ where: { id: order.salespersonId }, select: { fullName: true } }) : null,
    order ? ctx.tx.customer.findFirst({ where: { id: order.customerId }, select: { fullName: true, mobile: true } }) : null,
    ctx.tx.vehicle.findFirst({ where: { id: vehicleId }, select: { engineNo: true } }),
  ]);
  return { orderNo: order?.orderNo ?? null, pboNo: order?.pboNo ?? null, salesperson: seller?.fullName ?? null, boughtBy: buyer ? [buyer.fullName, buyer.mobile].filter(Boolean).join(' · ') : null, engineNo: v?.engineNo ?? null };
}

/** Visits the customer made to this dealership before (cancelled ones do not count); null without a customer. */
async function customerVisitCount(ctx: EntityCtx, customerId: number | null, dealershipId: number) {
  if (!customerId) return null;
  return ctx.tx.visit.count({ where: { customerId, dealershipId, status: { not: 'cancelled' } } });
}

/** What check-in would decide right now (read-only; shown on the check-in screen). */
export async function previewCheckIn(ctx: EntityCtx, v: Vehicle, dealershipId: number, customerId?: number | null) {
  const next = await nextScheduledService(ctx, v.id);
  const scheduleNames = new Map((await ctx.tx.vehicleSchedule.findMany({ where: { vehicleId: v.id }, select: { id: true, name: true } })).map((s) => [s.id, s.name]));
  // A live visit at a dealership the caller can see (RLS); the unique index covers the whole group.
  const live = await ctx.tx.visit.findFirst({
    where: { vehicleId: v.id, status: { in: ['open', 'in_progress', 'ready'] } },
    select: { id: true },
  });
  return {
    visitSequence: v.serviceVisitCount + 1,
    nextScheduled: next,
    warrantyValid: isWarrantyValid(v),
    freeServiceIfScheduled: next ? isFreeScheduledService(next, lastKnownOdometer(v) ?? 0) : false,
    lastOdometerKm: lastKnownOdometer(v),
    currentOwner: await currentOwnerIn(ctx, v.id, dealershipId),
    customerVisits: await customerVisitCount(ctx, customerId ?? (await currentOwnerIn(ctx, v.id, dealershipId))?.customerId ?? null, dealershipId),
    openVisitId: live?.id ?? null,
    vehicle: {
      registrationNo: v.registrationNo,
      vin: v.vin,
      modelName: (await modelNames(ctx.tx, [v.modelId])).get(v.modelId) ?? null,
      variant: v.variant,
      color: v.color,
      modelYear: v.modelYear,
    },
    delivered: v.activatedOn
      ? {
          ...(await soldRecord(ctx, v.id)),
          on: v.activatedOn,
          odometerKm: v.activationOdometerKm,
          soldBy: v.soldByDealershipId ? ((await ctx.tx.dealership.findFirst({ where: { id: v.soldByDealershipId }, select: { name: true } }))?.name ?? null) : null,
          warrantyEndsOn: v.warrantyEndsOn,
        }
      : null,
    // Never delivered by us: it was bought from another dealership and registered at check-in.
    boughtElsewhere: !v.activatedOn,
    warrantyEndsOn: v.warrantyEndsOn,
    previousVisits: (
      await ctx.tx.visit.findMany({ where: { vehicleId: v.id }, orderBy: { arrivedAt: 'desc' }, take: 30 })
    ).map((x) => ({
      serviceName: scheduleNames.get(x.scheduleEntryId ?? 0) ?? null,
      id: x.id,
      visitNo: x.visitNo,
      arrivedAt: x.arrivedAt,
      odometerKm: x.odometerKm,
      serviceNumber: x.serviceNumber,
      visitType: x.visitType,
      freeService: x.freeService,
      status: x.status,
      complaints: x.complaints,
    })),
  };
}

/**
 * Derives everything check-in decides, and reserves the vehicle's visit sequence.
 * The vehicle row is locked, so concurrent check-ins of the same car are serialised
 * (the one-live-visit-per-vehicle index then rejects the second).
 */
export async function computeCheckIn(
  ctx: EntityCtx,
  input: { vehicleId: number; dealershipId: number; customerId?: number | null; visitType: string; odometerKm: number },
) {
  await query(ctx.tx, sql`select 1 from ${vehicle} where ${eq(vehicle.id, input.vehicleId)} for update`);
  const v = await ctx.tx.vehicle.findFirst({ where: { id: input.vehicleId } });
  if (!v) throw validationError([{ in: 'body', path: 'vehicleId', message: 'Vehicle not found' }]);

  const last = lastKnownOdometer(v);
  if (last !== null && input.odometerKm < last) {
    throw validationError([{ in: 'body', path: 'odometerKm', message: `Odometer cannot be lower than the last recorded ${last} km` }]);
  }

  let customerId = input.customerId ?? null;
  if (customerId) {
    const c = await ctx.tx.customer.findFirst({ where: { id: customerId }, select: { dealershipId: true } });
    if (!c || c.dealershipId !== input.dealershipId) {
      throw validationError([{ in: 'body', path: 'customerId', message: 'Choose a customer of this dealership' }]);
    }
  } else {
    customerId = (await currentOwnerIn(ctx, v.id, input.dealershipId))?.customerId ?? null;
    if (!customerId) {
      throw validationError([{ in: 'body', path: 'customerId', message: 'No owner on record at this dealership: choose the customer' }]);
    }
  }

  const warrantyValid = isWarrantyValid(v);
  if (input.visitType === 'warranty' && !warrantyValid) {
    throw validationError([{ in: 'body', path: 'visitType', message: v.warrantyEndsOn ? `Warranty ended on ${v.warrantyEndsOn}` : 'This vehicle has no warranty on record' }]);
  }

  let serviceNumber: number | null = null;
  let scheduleEntryId: number | null = null;
  let freeService = false;
  if (input.visitType === 'scheduled') {
    const next = await nextScheduledService(ctx, v.id);
    if (!next) {
      throw validationError([
        { in: 'body', path: 'visitType', message: 'No scheduled service is pending for this vehicle; choose "Periodic maintenance" or "Repair"' },
      ]);
    }
    serviceNumber = next.sequence;
    scheduleEntryId = next.id;
    freeService = isFreeScheduledService(next, input.odometerKm);
  }
  // FFS / SFS: the car's first or second free service, chosen by the advisor. It is free; it is tied to the matching free
  // entry of the car's schedule when there is one (a car bought elsewhere has none), so that entry is marked done.
  if (input.visitType === 'ffs' || input.visitType === 'sfs') {
    const which = input.visitType === 'ffs' ? 0 : 1;
    const name = which === 0 ? 'first' : 'second';
    const frees = await ctx.tx.vehicleSchedule.findMany({ where: { vehicleId: v.id, isFree: true }, orderBy: { sequence: 'asc' } });
    const entry = frees[which];
    if (entry?.status === 'done') {
      throw validationError([{ in: 'body', path: 'visitType', message: `The ${name} free service of this car was already done` }]);
    }
    serviceNumber = entry?.sequence ?? which + 1;
    scheduleEntryId = entry?.id ?? null;
    freeService = true;
  }

  await ctx.tx.vehicle.update({
    where: { id: v.id },
    data: { serviceVisitCount: v.serviceVisitCount + 1, lastOdometerKm: input.odometerKm },
  });

  return { customerId, warrantyValid, serviceNumber, scheduleEntryId, freeService, visitSequence: v.serviceVisitCount + 1 };
}

/** Undo the visit counter when a check-in is cancelled (no later visit can exist: one live visit per car). */
export async function releaseCheckIn(ctx: EntityCtx, vehicleId: number) {
  await query(ctx.tx, sql`select 1 from ${vehicle} where ${eq(vehicle.id, vehicleId)} for update`);
  const v = await ctx.tx.vehicle.findFirst({ where: { id: vehicleId } });
  if (v && v.serviceVisitCount > 0) {
    await ctx.tx.vehicle.update({ where: { id: vehicleId }, data: { serviceVisitCount: v.serviceVisitCount - 1 } });
  }
}
