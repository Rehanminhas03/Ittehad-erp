/** Open stock: a car swapped to another dealership leaves open stock (status 'transferred'), with the receiver's details. */
import type { EntityCtx } from '../../../entity/types';
import { conflict, forbidden } from '../../../lib/errors';
import { pakistanToday } from '../../../lib/dates';
import type { z } from '../../../lib/zod';
import { stock } from '../entities';
import { SalesPerm as P } from '../permissions';
import type { VehicleSwapBody } from '../schemas';
import { setVehicleStatus } from './orders';

/** A date-only value as YYYY-MM-DD (the result extension may already give a string). */
const day = (d: Date | string | null | undefined) => (d == null ? null : typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10));
const asDate = (d: Date | string | null | undefined) => { const s = day(d); return s ? new Date(`${s}T00:00:00Z`) : null; };

export async function swapStockVehicle(ctx: EntityCtx, vehicleId: number, input: z.output<typeof VehicleSwapBody>) {
  const row = await stock.findVisible(ctx, vehicleId, { lock: true });
  const links = await ctx.tx.vehicleDealership.findMany({ where: { vehicleId }, select: { dealershipId: true }, orderBy: { id: 'asc' } });
  const dealershipId = links.find((l) => ctx.access.canIn(P.stockManage, { dealershipId: l.dealershipId }))?.dealershipId;
  if (!dealershipId) throw forbidden();
  const onOrder = await ctx.tx.salesOrder.findFirst({ where: { vehicleId, status: { not: 'cancelled' } }, select: { orderNo: true } });
  if (onOrder) throw conflict(`This car is on order ${onOrder.orderNo ?? ''}: take it off the order before swapping it`.replace('  ', ' '));

  const car = await ctx.tx.vehicle.findUniqueOrThrow({ where: { id: vehicleId }, select: { status: true, receivedOn: true } });
  const swap = await ctx.tx.vehicleSwap.create({
    data: {
      dealershipId,
      vehicleId,
      toDealership: input.toDealership,
      receiverName: input.receiverName,
      receiverMobile: input.receiverMobile || null,
      receiverCnic: input.receiverCnic || null,
      swappedOn: new Date(`${input.swappedOn ?? pakistanToday()}T00:00:00Z`),
      receivedOn: asDate(car.receivedOn),
      statusBefore: car.status,
      notes: input.notes || null,
      createdById: ctx.access.userId,
    },
    select: { id: true },
  });
  await setVehicleStatus(ctx, vehicleId, 'transferred', dealershipId);
  await ctx.audit({ entityType: 'sales.stock_vehicle', entityId: row.id as number, action: 'swap', dealershipId, branchId: null, changes: { swapId: swap.id, ...input } });
  return { id: Number(swap.id) };
}

/** The swapped cars: when each was received and swapped, to which dealership, and the receiver. */
export async function listVehicleSwaps(ctx: EntityCtx) {
  const can = (dealershipId: number) => ctx.access.canIn(P.stockView, { dealershipId }) || ctx.access.canIn(P.stockManage, { dealershipId });
  const swaps = (await ctx.tx.vehicleSwap.findMany({ orderBy: [{ swappedOn: 'desc' }, { id: 'desc' }] })).filter((s) => can(Number(s.dealershipId)));
  const ids = (xs: (bigint | number | null)[]) => [...new Set(xs.filter((x) => x != null).map(Number))];
  const [cars, dealerships, users] = await Promise.all([
    ctx.tx.vehicle.findMany({ where: { id: { in: ids(swaps.map((s) => s.vehicleId)) } }, select: { id: true, vin: true, engineNo: true, color: true, variant: true, modelYear: true, vehicleModel: { select: { name: true } } } }),
    ctx.tx.dealership.findMany({ where: { id: { in: ids(swaps.map((s) => s.dealershipId)) } }, select: { id: true, name: true } }),
    ctx.tx.user.findMany({ where: { id: { in: ids(swaps.map((s) => s.createdById)) } }, select: { id: true, fullName: true } }),
  ]);
  const carOf = new Map(cars.map((c) => [Number(c.id), c]));
  const dealershipOf = new Map(dealerships.map((d) => [Number(d.id), d.name]));
  const userOf = new Map(users.map((u) => [Number(u.id), u.fullName]));
  return {
    items: swaps.map((s) => {
      const c = carOf.get(Number(s.vehicleId));
      return {
        id: Number(s.id),
        vehicleId: Number(s.vehicleId),
        model: c?.vehicleModel?.name ?? null,
        variant: c?.variant ?? null,
        modelYear: c?.modelYear ?? null,
        color: c?.color ?? null,
        vin: c?.vin ?? null,
        engineNo: c?.engineNo ?? null,
        fromDealership: dealershipOf.get(Number(s.dealershipId)) ?? null,
        toDealership: s.toDealership,
        receiverName: s.receiverName,
        receiverMobile: s.receiverMobile,
        receiverCnic: s.receiverCnic,
        receivedOn: day(s.receivedOn),
        swappedOn: day(s.swappedOn)!,
        notes: s.notes,
        swappedBy: s.createdById != null ? (userOf.get(Number(s.createdById)) ?? null) : null,
        createdAt: typeof s.createdAt === 'string' ? s.createdAt : s.createdAt.toISOString(),
      };
    }),
  };
}
