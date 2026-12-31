/**
 * The PPF bay calendar. One bay serves the whole group (Hyundai, Jetour, CSM): one car starts per day (Sundays off) and
 * takes 4 to 5 days, so the estimate date is 4 working days after the start day. A day taken by any dealership is
 * taken for everyone. Booked by a PPF voucher (the salesperson picks a free day) or directly by the PPF team
 * (a car from our own reference).
 */
import type { EntityCtx } from '../../../entity/types';
import { conflict, forbidden, notFound, validationError } from '../../../lib/errors';
import { addDays, pakistanToday } from '../../../lib/dates';
import { SalesPerm as P } from '../permissions';
import { ppfSalesExecutives } from '../entities';
import type { PpfDoneBody, PpfReceiveBody, PpfSlotBookBody, PpfSlotUpdateBody, PpfSlotsQuery } from '../schemas';
import type { z } from '../../../lib/zod';

/** The first day of the PPF bay: no day before it is shown or can be booked. */
export const PPF_BAY_OPENS = '2026-11-23';
const isSunday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0;
const workingDay = (d: string) => (isSunday(d) ? addDays(d, 1) : d);
/** 4 working days after the start (the start is day 1, so a Monday car is ready on Friday). */
export function ppfEstimateDate(start: string) {
  let d = start;
  for (let n = 0; n < 4; ) {
    d = addDays(d, 1);
    if (!isSunday(d)) n += 1;
  }
  return d;
}

const target = (dealershipId: number) => ({ dealershipId, branchId: null });
// The bay is shared and has no branch: a role limited to one branch of the dealership sees it too.
const canSee = (ctx: EntityCtx, dealershipId: number) =>
  [P.ppfViewAll, P.ppfViewOwn, P.ppfCreate, P.ppfSlots].some((p) => ctx.access.grantsFor(p).some((g) => g.dealershipId === null || g.dealershipId === dealershipId));
const day = (v: unknown) => String(v).slice(0, 10);

export async function listPpfSlots(ctx: EntityCtx, q: z.output<typeof PpfSlotsQuery>) {
  if (!canSee(ctx, q.dealershipId)) throw forbidden('You cannot see the PPF slots');
  const canManage = ctx.access.canIn(P.ppfSlots, target(q.dealershipId));
  const today = pakistanToday();
  const first = today < PPF_BAY_OPENS ? PPF_BAY_OPENS : today;
  const from = workingDay(q.from && q.from > first ? q.from : first);
  const to = addDays(from, q.days);
  const earliest = q.back ? (addDays(today, -q.back) < PPF_BAY_OPENS ? PPF_BAY_OPENS : addDays(today, -q.back)) : from;
  // The bay is shared: every dealership's bookings count.
  const rows = await ctx.tx.ppfSlot.findMany({
    where: { cancelledAt: null, slotDate: { gte: new Date(`${earliest}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } },
  });
  const formIds = rows.flatMap((r) => (r.ppfFormId ? [r.ppfFormId] : []));
  const forms = formIds.length ? await ctx.tx.ppfForm.findMany({ where: { id: { in: formIds } }, select: { id: true, formNo: true, ownerId: true, createdById: true, referredBy: true, referredAsExecutive: true, chassisNo: true, engineNo: true, installationDate: true, salespersonName: true } }) : [];
  const executives = await ppfSalesExecutives(ctx, forms as never);
  const executiveOf = new Map(forms.map((f, i) => [Number(f.id), executives[i]!.name]));
  const formOf = new Map(forms.map((f) => [Number(f.id), f]));
  const dealerIds = [...new Set(rows.map((r) => r.dealershipId))];
  const dealers = dealerIds.length ? await ctx.tx.dealership.findMany({ where: { id: { in: dealerIds } }, select: { id: true, name: true } }) : [];
  const dealerName = new Map(dealers.map((d) => [Number(d.id), d.name]));
  const userIds = [...new Set(rows.flatMap((r) => (r.createdById ? [r.createdById] : [])))];
  const users = userIds.length ? await ctx.tx.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } }) : [];
  const userName = new Map(users.map((u) => [Number(u.id), u.fullName]));
  const by = new Map(rows.filter((r) => !r.extra).map((r) => [day(r.slotDate), r]));
  const extrasBy = new Map<string, typeof rows>();
  for (const r of rows.filter((x) => x.extra && !x.opening)) extrasBy.set(day(r.slotDate), [...(extrasBy.get(day(r.slotDate)) ?? []), r]);
  // Places the PPF team opened for one more car on a booked day: every salesperson can book them with a voucher.
  const openingsBy = new Map<string, typeof rows>();
  for (const r of rows.filter((x) => x.opening)) openingsBy.set(day(r.slotDate), [...(openingsBy.get(day(r.slotDate)) ?? []), r]);
  const days = [];
  // Cars that started before today and are still in the bay (the estimate date has not passed).
  const dates = rows.filter((r) => !r.opening).map((r) => day(r.slotDate)).filter((d) => d < from && d >= earliest);
  for (const d of dates.sort()) {
    const f = by.get(d)?.ppfFormId ? formOf.get(Number(by.get(d)!.ppfFormId)) : undefined;
    if (!canManage && (f?.installationDate ? day(f.installationDate) : ppfEstimateDate(d)) < today) continue;
    days.push(dayRow(d));
  }
  // The PPF team can also open an earlier day (a car they started early, or one finished before its estimate date).
  if (canManage && q.back) {
    const have = new Set(days.map((x) => x.date));
    for (let d = earliest; d < from; d = addDays(d, 1)) if (!isSunday(d) && !have.has(d)) days.push(dayRow(d));
    days.sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (isSunday(d)) continue;
    days.push(dayRow(d));
  }
  return { canManage, days };

  function dayRow(d: string) {
    const r = by.get(d);
    const mine = !!r && Number(r.createdById) === ctx.access.userId;
    const detail = !!r && (canManage || mine);
    const form = r?.ppfFormId ? formOf.get(Number(r.ppfFormId)) : undefined;
    return {
      date: d,
      booked: !!r,
      /** Places opened for one more car (bookable with a voucher although the day is booked). */
      openPlaces: r && !r.blocked ? (openingsBy.get(d) ?? []).length : 0,
      openingIds: canManage ? (openingsBy.get(d) ?? []).map((x) => Number(x.id)) : [],
      mine,
      estimateDate: form?.installationDate ? day(form.installationDate) : ppfEstimateDate(d),
      blocked: !!r?.blocked,
      receivedOn: r?.receivedOn ? day(r.receivedOn) : null,
      finishedOn: r?.finishedOn ? day(r.finishedOn) : null,
      past: d < today,
      bookingId: canManage && r ? Number(r.id) : null,
      ppfFormId: canManage && form ? Number(form.id) : null,
      customerName: detail ? r!.customerName : null,
      customerMobile: detail ? r!.customerMobile : null,
      vehicle: detail ? r!.vehicle : null,
      formNo: detail ? (form?.formNo ?? null) : null,
      dealershipName: canManage && r ? (dealerName.get(Number(r.dealershipId)) ?? null) : null,
      bookedByName: canManage && r && r.createdById ? (userName.get(Number(r.createdById)) ?? null) : null,
      salespersonName: detail && form ? (executiveOf.get(Number(form.id)) || null) : detail ? (r!.salespersonName ?? (r!.createdById ? (userName.get(Number(r!.createdById)) ?? null) : null)) : null,
      chassisNo: detail ? (form?.chassisNo ?? r!.chassisNo ?? null) : null,
      engineNo: detail ? (form?.engineNo ?? r!.engineNo ?? null) : null,
      registrationNo: detail ? (r!.registrationNo ?? null) : null,
      amount: detail && r!.amount != null ? String(r!.amount) : null,
      extras: canManage
        ? (extrasBy.get(d) ?? []).map((x) => ({
            bookingId: Number(x.id),
            customerName: x.customerName,
            customerMobile: x.customerMobile,
            vehicle: x.vehicle,
            salespersonName: x.salespersonName,
            chassisNo: x.chassisNo,
            engineNo: x.engineNo,
            registrationNo: x.registrationNo,
            amount: x.amount != null ? String(x.amount) : null,
            dealershipName: dealerName.get(Number(x.dealershipId)) ?? null,
          }))
        : [],
    };
  }
}

/**
 * Books exactly the asked day for the whole group. The caller has checked the right to book.
 * A day that is Sunday, in the past or already taken is refused (the picker only offers free days).
 */
export async function bookPpfDay(
  ctx: EntityCtx,
  dealershipId: number,
  asked: string,
  who: {
    customerName: string;
    customerMobile?: string | null;
    vehicle?: string | null;
    notes?: string | null;
    blocked?: boolean;
    chassisNo?: string | null;
    engineNo?: string | null;
    registrationNo?: string | null;
    salespersonName?: string | null;
    amount?: string | null;
    /** An extra car on a taken day (the PPF team). */
    extra?: boolean;
  },
  /** The PPF team may book a day up to a week back (a car that was started early); 'any': any day since the bay opened (a voucher entered late). */
  allowPast: boolean | 'any' = false,
) {
  const today = pakistanToday();
  if (asked < PPF_BAY_OPENS) throw validationError([{ in: 'body', path: 'slotDate', message: `The PPF bay opens on ${PPF_BAY_OPENS.split('-').reverse().join('-')}` }]);
  if (allowPast === 'any' ? false : allowPast ? asked < addDays(today, -7) : asked < today) throw validationError([{ in: 'body', path: 'slotDate', message: 'Choose today or a later day' }]);
  if (isSunday(asked)) throw validationError([{ in: 'body', path: 'slotDate', message: 'The PPF bay is closed on Sundays' }]);
  // One booking at a time for the whole bay, so two people cannot take the same day.
  await ctx.tx.$executeRaw`select pg_advisory_xact_lock(${7001}::int, ${0}::int)`;
  // The day's own car (not an extra car added on top, which leaves the day free, as the calendar shows).
  const taken = await ctx.tx.ppfSlot.findFirst({ where: { cancelledAt: null, extra: false, slotDate: new Date(`${asked}T00:00:00Z`) }, select: { id: true } });
  if (taken && !who.extra) {
    // A place the PPF team opened for one more car on this day: this car takes it.
    const place = await ctx.tx.ppfSlot.findFirst({ where: { cancelledAt: null, opening: true, slotDate: new Date(`${asked}T00:00:00Z`) }, orderBy: { id: 'asc' }, select: { id: true } });
    if (!place) throw conflict('That day is already taken. Choose another free day, or add it as an extra car.');
    await ctx.tx.ppfSlot.update({
      where: { id: place.id },
      data: {
        dealershipId,
        customerName: who.customerName,
        customerMobile: who.customerMobile ?? null,
        vehicle: who.vehicle ?? null,
        notes: who.notes ?? null,
        chassisNo: who.chassisNo ?? null,
        engineNo: who.engineNo ?? null,
        registrationNo: who.registrationNo ?? null,
        salespersonName: who.salespersonName ?? null,
        amount: who.amount ?? null,
        extra: true,
        opening: false,
        createdById: ctx.access.userId,
      },
    });
    await ctx.audit({ entityType: 'sales.ppf_slot', entityId: Number(place.id), action: 'create', dealershipId, branchId: null, changes: { slotDate: asked, customerName: who.customerName, openedPlace: true } });
    return { id: Number(place.id), slotDate: asked, estimateDate: ppfEstimateDate(asked) };
  }
  const slot = await ctx.tx.ppfSlot.create({
    data: {
      dealershipId,
      slotDate: new Date(`${asked}T00:00:00Z`),
      customerName: who.customerName,
      customerMobile: who.customerMobile ?? null,
      vehicle: who.vehicle ?? null,
      notes: who.notes ?? null,
      blocked: who.blocked ?? false,
      chassisNo: who.chassisNo ?? null,
      engineNo: who.engineNo ?? null,
      registrationNo: who.registrationNo ?? null,
      salespersonName: who.salespersonName ?? null,
      amount: who.amount ?? null,
      // An extra car only when the day really is taken; otherwise it is the day's own car.
      extra: !!who.extra && !!taken,
      createdById: ctx.access.userId,
    },
  });
  await ctx.audit({ entityType: 'sales.ppf_slot', entityId: Number(slot.id), action: 'create', dealershipId, branchId: null, changes: { slotDate: asked, customerName: who.customerName } });
  return { id: Number(slot.id), slotDate: asked, estimateDate: ppfEstimateDate(asked) };
}

/** The PPF team books a car into the bay directly. */
export async function bookPpfSlot(ctx: EntityCtx, input: z.output<typeof PpfSlotBookBody>) {
  if (!ctx.access.canIn(P.ppfSlots, target(input.dealershipId))) throw forbidden('You cannot book PPF slots');
  // The vehicle line: the model and the variant.
  const model = input.modelId ? await ctx.tx.vehicleModel.findUnique({ where: { id: input.modelId }, select: { name: true } }) : null;
  const vehicle = [model?.name, input.variant].filter(Boolean).join(' ') || input.vehicle || null;
  return bookPpfDay(ctx, input.dealershipId, input.slotDate, { ...input, customerName: input.customerName || (input.blocked ? 'Closed' : 'PPF car'), vehicle, amount: input.amount ?? null }, true);
}

/**
 * The PPF team opens a booked day for one more car (the bay can take it): the day shows as open to every salesperson, and
 * the next voucher (or booking) for that day takes the place. Closing the place again cancels it (cancelPpfSlot).
 */
export async function openPpfDay(ctx: EntityCtx, input: { dealershipId: number; slotDate: string }) {
  if (!ctx.access.canIn(P.ppfSlots, target(input.dealershipId))) throw forbidden('Only the PPF team opens a day for another car');
  const asked = input.slotDate;
  if (asked < pakistanToday()) throw validationError([{ in: 'body', path: 'slotDate', message: 'Choose today or a later day' }]);
  if (isSunday(asked)) throw validationError([{ in: 'body', path: 'slotDate', message: 'The PPF bay is closed on Sundays' }]);
  await ctx.tx.$executeRaw`select pg_advisory_xact_lock(${7001}::int, ${0}::int)`;
  const at = new Date(`${asked}T00:00:00Z`);
  const main = await ctx.tx.ppfSlot.findFirst({ where: { cancelledAt: null, extra: false, slotDate: at }, select: { blocked: true } });
  if (!main) throw validationError([{ in: 'body', path: 'slotDate', message: 'This day is free already: anyone can book it' }]);
  if (main.blocked) throw validationError([{ in: 'body', path: 'slotDate', message: 'This day is closed: reopen it instead' }]);
  const place = await ctx.tx.ppfSlot.create({
    data: { dealershipId: input.dealershipId, slotDate: at, customerName: 'Open for one more car', extra: true, opening: true, createdById: ctx.access.userId },
  });
  await ctx.audit({ entityType: 'sales.ppf_slot', entityId: Number(place.id), action: 'open', dealershipId: input.dealershipId, branchId: null, changes: { slotDate: asked } });
  return { ok: true as const };
}

/** The PPF team corrects the details of a booking (the car, its numbers, the salesperson, the amount). */
export async function updatePpfSlot(ctx: EntityCtx, id: number, input: z.output<typeof PpfSlotUpdateBody>) {
  const slot = await ctx.tx.ppfSlot.findUnique({ where: { id } });
  if (!slot || slot.cancelledAt) throw notFound('Booking not found');
  if (!ctx.access.canIn(P.ppfSlots, target(Number(slot.dealershipId)))) throw forbidden('You cannot change PPF bookings');
  const data: Record<string, unknown> = {};
  for (const k of ['customerName', 'customerMobile', 'vehicle', 'chassisNo', 'engineNo', 'registrationNo', 'salespersonName', 'notes'] as const) {
    if (input[k] !== undefined) data[k] = k === 'customerName' ? (input[k] || slot.customerName) : (input[k] ?? null);
  }
  if (input.amount !== undefined) data.amount = input.amount ?? null;
  await ctx.tx.ppfSlot.update({ where: { id }, data });
  await ctx.audit({ entityType: 'sales.ppf_slot', entityId: id, action: 'update', dealershipId: Number(slot.dealershipId), branchId: null, changes: { slotDate: day(slot.slotDate) } });
  return { ok: true as const };
}

async function bayBooking(ctx: EntityCtx, id: number) {
  const slot = await ctx.tx.ppfSlot.findUnique({ where: { id } });
  if (!slot || slot.cancelledAt || slot.blocked) throw notFound('Booking not found');
  if (!ctx.access.canIn(P.ppfSlots, target(Number(slot.dealershipId)))) throw forbidden('You cannot update PPF bookings');
  return slot;
}

/** The day a car was received: today when none is given; never a later day. */
export function receivedDay(asked?: string | null) {
  const today = pakistanToday();
  const day = asked || today;
  if (day > today) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The received date cannot be in the future' }]);
  return new Date(`${day}T00:00:00Z`);
}

/** The PPF team marks that the car has come to the bay (today, or the day it really came). The salesperson of its voucher sees the status. */
export async function receivePpfSlot(ctx: EntityCtx, id: number, input: z.infer<typeof PpfReceiveBody> = {}) {
  const slot = await bayBooking(ctx, id);
  const day = receivedDay(input.receivedOn);
  await ctx.tx.ppfSlot.update({ where: { id }, data: { receivedOn: day } });
  if (slot.ppfFormId) {
    const form = await ctx.tx.ppfForm.update({ where: { id: slot.ppfFormId }, data: { bayStatus: 'received', receivedOn: day, bayReceivedById: ctx.access.userId }, select: { dealershipId: true } });
    await ctx.audit({ entityType: 'sales.ppf_form', entityId: Number(slot.ppfFormId), action: 'bay_received', dealershipId: Number(form.dealershipId), branchId: null, changes: { bayStatus: 'received', receivedOn: day.toISOString().slice(0, 10) } });
  }
  return { ok: true as const };
}

/** Undo a "received" mark made by mistake: the car is booked again. Not once the work is done or the car delivered. */
export async function unreceivePpfSlot(ctx: EntityCtx, id: number) {
  const slot = await bayBooking(ctx, id);
  if (!slot.receivedOn) throw conflict('The car is not marked received');
  if (slot.finishedOn) throw conflict('The work on this car is already done: the received mark cannot be undone');
  const delivered = await ctx.tx.ppfDelivery.findFirst({ where: { OR: [{ ppfSlotId: slot.id }, ...(slot.ppfFormId ? [{ ppfFormId: slot.ppfFormId }] : [])] }, select: { id: true } });
  if (delivered) throw conflict('The car is already delivered to the customer: the received mark cannot be undone');
  if (slot.ppfFormId && (await ctx.tx.ppfForm.findFirst({ where: { id: slot.ppfFormId, roClosedOn: { not: null } }, select: { id: true } }))) throw conflict('The RO is closed: reopen it first');
  await ctx.tx.ppfSlot.update({ where: { id }, data: { receivedOn: null } });
  if (slot.ppfFormId) {
    const form = await ctx.tx.ppfForm.update({ where: { id: slot.ppfFormId }, data: { bayStatus: 'booked', receivedOn: null, bayReceivedById: null }, select: { dealershipId: true } });
    await ctx.audit({ entityType: 'sales.ppf_form', entityId: Number(slot.ppfFormId), action: 'bay_unreceived', dealershipId: Number(form.dealershipId), branchId: null, changes: { bayStatus: { from: 'received', to: 'booked' }, receivedOn: { from: String(slot.receivedOn).slice(0, 10), to: null } } });
  }
  return { ok: true as const };
}

/**
 * The PPF team marks the work on a car as done (today, possibly before its estimate date): the voucher's estimate date follows
 * and its salesperson is told that the car is ready.
 */
export async function finishPpfSlot(ctx: EntityCtx, id: number, input: z.infer<typeof PpfDoneBody> = {}) {
  const slot = await bayBooking(ctx, id);
  const on = input.finishedOn || pakistanToday();
  if (on > pakistanToday()) throw validationError([{ in: 'body', path: 'finishedOn', message: 'The done date cannot be in the future' }]);
  if (slot.receivedOn && on < day(slot.receivedOn)) throw validationError([{ in: 'body', path: 'finishedOn', message: 'The done date cannot be before the car was received' }]);
  const today = new Date(`${on}T00:00:00Z`);
  await ctx.tx.ppfSlot.update({ where: { id }, data: { finishedOn: today, receivedOn: slot.receivedOn ?? today } });
  if (slot.ppfFormId) {
    const form = await ctx.tx.ppfForm.update({
      where: { id: slot.ppfFormId },
      data: { installationDate: today, bayStatus: 'done', finishedOn: today, receivedOn: undefined },
      select: { dealershipId: true },
    });
    await ctx.audit({ entityType: 'sales.ppf_form', entityId: Number(slot.ppfFormId), action: 'bay_done', dealershipId: Number(form.dealershipId), branchId: null, changes: { bayStatus: 'done' } });
  }
  await ctx.audit({ entityType: 'sales.ppf_slot', entityId: id, action: 'finish', dealershipId: Number(slot.dealershipId), branchId: null, changes: { finishedOn: on, slotDate: day(slot.slotDate) } });
  return { ok: true as const };
}

export async function cancelPpfSlot(ctx: EntityCtx, id: number) {
  const slot = await ctx.tx.ppfSlot.findUnique({ where: { id } });
  if (!slot || slot.cancelledAt) throw notFound('Booking not found');
  if (!ctx.access.canIn(P.ppfSlots, target(Number(slot.dealershipId)))) throw forbidden('You cannot cancel PPF bookings');
  await ctx.tx.ppfSlot.update({ where: { id }, data: { cancelledAt: new Date() } });
  await ctx.audit({ entityType: 'sales.ppf_slot', entityId: id, action: 'cancel', dealershipId: Number(slot.dealershipId), branchId: null, changes: { slotDate: day(slot.slotDate), customerName: slot.customerName } });
  return { ok: true as const };
}

/**
 * The PPF team moves a voucher's car to another bay day (from the voucher's edit form): its booking is cancelled and the
 * new day booked with the same car details (a day already taken is refused, and nothing changes). Null when the day is
 * the one already booked.
 */
export async function movePpfFormDay(ctx: EntityCtx, form: Record<string, unknown>, asked: string) {
  const dealershipId = Number(form.dealershipId);
  if (!ctx.access.canIn(P.ppfSlots, target(dealershipId))) throw forbidden('Only the PPF team changes the bay day of a car');
  const old = await ctx.tx.ppfSlot.findFirst({ where: { ppfFormId: Number(form.id), cancelledAt: null } });
  if (old && day(old.slotDate) === asked) return null;
  if (form.bayStatus === 'received' || form.bayStatus === 'done') {
    throw validationError([{ in: 'body', path: 'slotDate', message: 'The car is already in the PPF bay: its bay day cannot be changed' }]);
  }
  if (old) {
    await ctx.tx.ppfSlot.update({ where: { id: old.id }, data: { cancelledAt: new Date() } });
    await ctx.audit({ entityType: 'sales.ppf_slot', entityId: Number(old.id), action: 'cancel', dealershipId: Number(old.dealershipId), branchId: null, changes: { slotDate: day(old.slotDate), customerName: old.customerName, movedTo: asked } });
  }
  const text = (v: unknown) => (v == null || v === '' ? null : String(v));
  const slot = await bookPpfDay(
    ctx,
    dealershipId,
    asked,
    {
      customerName: old?.customerName ?? String(form.customerName ?? 'PPF car'),
      customerMobile: old?.customerMobile ?? text(form.customerMobile),
      vehicle: old?.vehicle ?? null,
      notes: old?.notes ?? null,
      chassisNo: old?.chassisNo ?? text(form.chassisNo),
      engineNo: old?.engineNo ?? text(form.engineNo),
      registrationNo: old?.registrationNo ?? null,
      salespersonName: old?.salespersonName ?? text(form.salespersonName),
      amount: old?.amount != null ? String(old.amount) : null,
    },
    // The PPF team may book a day up to a week back, as when booking directly.
    true,
  );
  await ctx.tx.ppfSlot.update({ where: { id: slot.id }, data: { ppfFormId: Number(form.id) } });
  return slot;
}
