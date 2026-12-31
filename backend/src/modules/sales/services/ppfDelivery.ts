/**
 * The car going back to the customer after PPF, and the two maintenance visits that follow: the first 10 days after the
 * hand-over, the second 20 days after the first was done (30 days after the hand-over while the first is not done). The PPF
 * team is reminded from the day before each one until it is marked done; the day it was done can be entered later.
 * A car is known by its voucher, its bay booking (a car booked directly has no voucher), or both.
 */
import type { EntityCtx } from '../../../entity/types';
import { conflict, forbidden, notFound, validationError } from '../../../lib/errors';
import { query } from '../../../db/client';
import { sql } from '../../../db/sql';
import { addDays, pakistanToday } from '../../../lib/dates';
import type { z } from '../../../lib/zod';
import { SalesPerm as P } from '../permissions';
import type { PpfDeliverBody, PpfMaintenanceBody } from '../schemas';
import { ppfBalance } from './ppfPayments';

export const PPF_MAINTENANCE_DAYS = [10, 30] as const;
/** The 2nd maintenance comes this many days after the 1st was done. */
export const PPF_SECOND_AFTER_FIRST_DAYS = 20;
const day = (v: unknown) => String(v).slice(0, 10);
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const canTeam = (ctx: EntityCtx, dealershipId: number) => ctx.access.canIn(P.ppfSlots, { dealershipId, branchId: null });
const path = (message: string, p = 'deliveredOn') => validationError([{ in: 'body', path: p, message }]);

type DeliveryRow = { deliveredOn: unknown; note: string | null; firstDoneOn: unknown; secondDoneOn: unknown; createdById: unknown };

/** What a delivery says about its car: when, the note, and where its two visits stand. */
export function deliveryView(r: DeliveryRow, byName: string | null) {
  const today = pakistanToday();
  const deliveredOn = day(r.deliveredOn);
  const firstDone = r.firstDoneOn ? day(r.firstDoneOn) : null;
  const visits = PPF_MAINTENANCE_DAYS.map((after, i) => {
    const done = i === 0 ? r.firstDoneOn : r.secondDoneOn;
    // The 2nd follows the 1st by 20 days once the 1st is done.
    const dueOn = i === 1 && firstDone ? addDays(firstDone, PPF_SECOND_AFTER_FIRST_DAYS) : addDays(deliveredOn, after);
    return { visit: i + 1, dueOn, doneOn: done ? day(done) : null, remind: !done && today >= addDays(dueOn, -1) };
  });
  return { deliveredOn, note: r.note, byName, visits };
}

export async function deliverPpfCar(ctx: EntityCtx, input: z.output<typeof PpfDeliverBody>) {
  if (!input.ppfFormId && !input.bookingId) throw path('Choose the car', 'bookingId');
  let slot = input.bookingId ? await ctx.tx.ppfSlot.findUnique({ where: { id: input.bookingId } }) : null;
  if (input.bookingId && (!slot || slot.cancelledAt || slot.blocked)) throw notFound('Booking not found');
  const formId = input.ppfFormId ?? (slot?.ppfFormId ? Number(slot.ppfFormId) : null);
  const form = formId ? await ctx.tx.ppfForm.findUnique({ where: { id: formId }, select: { id: true, dealershipId: true, receivedOn: true, finishedOn: true, roClosedOn: true } }) : null;
  if (formId && !form) throw notFound('PPF voucher not found');
  if (!slot && formId) slot = await ctx.tx.ppfSlot.findFirst({ where: { ppfFormId: formId, cancelledAt: null } });
  const dealershipId = Number(form?.dealershipId ?? slot!.dealershipId);
  if (!canTeam(ctx, dealershipId)) throw forbidden('Only the PPF team marks a car delivered');

  const received = form?.receivedOn ?? slot?.receivedOn;
  if (!received) throw conflict('Mark the car received first');
  const today = pakistanToday();
  const deliveredOn = input.deliveredOn ?? today;
  if (deliveredOn > today) throw path('The delivery date cannot be in the future');
  if (deliveredOn < day(received)) throw path('The delivery date cannot be before the car was received');
  // A voucher's car is delivered after its RO is closed (the commission is earned at the RO close).
  if (form && !form.roClosedOn) throw conflict('Close the RO first: the car is delivered to the customer after its RO is closed');
  if (form?.roClosedOn && deliveredOn < day(form.roClosedOn)) throw path('The delivery date cannot be before the RO was closed');
  const either = [...(formId ? [{ ppfFormId: formId }] : []), ...(slot ? [{ ppfSlotId: slot.id }] : [])];
  if (formId) {
    // The voucher and its payments stay as they are until the delivery is saved (the same lock as adding a payment).
    await ctx.tx.$executeRaw`select pg_advisory_xact_lock(${7002}::int, ${formId}::int)`;
    await query(ctx.tx, sql`select id from sales.ppf_form where id = ${formId} for update`);
  }
  if (await ctx.tx.ppfDelivery.findFirst({ where: { OR: either }, select: { id: true } })) throw conflict('This car is already marked delivered');
  // The car leaves only once its voucher is paid in full.
  if (formId) {
    const balance = await ppfBalance(ctx, formId);
    if (balance > 0) throw conflict(`Total amount is not paid. PKR ${balance.toLocaleString('en-US')} is still due`, { balance });
  }

  const row = await ctx.tx.ppfDelivery.create({
    data: { dealershipId, ppfFormId: formId, ppfSlotId: slot?.id ?? null, deliveredOn: asDate(deliveredOn), note: input.note || null, createdById: ctx.access.userId },
    select: { id: true },
  });
  // A car that has left is finished: it leaves the bay lists, and its salesperson sees it as done.
  if (slot && !slot.finishedOn) await ctx.tx.ppfSlot.update({ where: { id: slot.id }, data: { finishedOn: asDate(deliveredOn) } });
  if (formId && !form!.finishedOn) {
    await ctx.tx.ppfForm.update({ where: { id: formId }, data: { bayStatus: 'done', finishedOn: asDate(deliveredOn), installationDate: asDate(deliveredOn) }, select: { id: true } });
    await ctx.audit({ entityType: 'sales.ppf_form', entityId: formId, action: 'bay_done', dealershipId, branchId: null, changes: { bayStatus: 'done' } });
  }
  await ctx.audit({
    entityType: formId ? 'sales.ppf_form' : 'sales.ppf_slot',
    entityId: formId ?? Number(slot!.id),
    action: 'car_delivered',
    dealershipId,
    branchId: null,
    changes: { deliveredOn, note: input.note || null },
  });
  return { id: Number(row.id) };
}

export async function markPpfMaintenance(ctx: EntityCtx, id: number, input: z.output<typeof PpfMaintenanceBody>) {
  const r = await ctx.tx.ppfDelivery.findUnique({ where: { id } });
  if (!r) throw notFound('Delivery not found');
  if (!canTeam(ctx, Number(r.dealershipId))) throw forbidden('Only the PPF team records maintenance');
  if (input.visit === 1 ? r.firstDoneOn : r.secondDoneOn) throw conflict('This maintenance is already marked done');
  // The day it was done: today, or an earlier day entered later (never before the delivery, nor the 2nd before the 1st).
  const today = pakistanToday();
  const doneOn = input.doneOn ?? today;
  if (doneOn > today) throw path('The maintenance date cannot be in the future', 'doneOn');
  if (doneOn < day(r.deliveredOn)) throw path(`The maintenance date cannot be before the delivery (${day(r.deliveredOn)})`, 'doneOn');
  if (input.visit === 2) {
    if (!r.firstDoneOn) throw path('Mark the 1st maintenance done first', 'doneOn');
    if (doneOn < day(r.firstDoneOn)) throw path('The 2nd maintenance cannot be before the 1st', 'doneOn');
  }
  await ctx.tx.ppfDelivery.update({ where: { id }, data: input.visit === 1 ? { firstDoneOn: asDate(doneOn) } : { secondDoneOn: asDate(doneOn) }, select: { id: true } });
  await ctx.audit({
    entityType: r.ppfFormId ? 'sales.ppf_form' : 'sales.ppf_slot',
    entityId: Number(r.ppfFormId ?? r.ppfSlotId),
    action: 'maintenance_done',
    dealershipId: Number(r.dealershipId),
    branchId: null,
    changes: { visit: input.visit, doneOn },
  });
  return { ok: true as const };
}

/** The PPF team's list: cars received and not yet delivered, and delivered cars with their maintenance visits. */
export async function listPpfDeliveries(ctx: EntityCtx) {
  const delivered = await ctx.tx.ppfDelivery.findMany({ orderBy: [{ deliveredOn: 'desc' }, { id: 'desc' }], take: 500 });
  const slots = await ctx.tx.ppfSlot.findMany({ where: { cancelledAt: null, blocked: false, receivedOn: { not: null } }, orderBy: [{ slotDate: 'asc' }] });
  // A voucher with no bay day, marked received on the voucher itself.
  const lone = await ctx.tx.ppfForm.findMany({ where: { receivedOn: { not: null }, startDate: null }, select: { id: true } });
  const doneForms = new Set(delivered.flatMap((d) => (d.ppfFormId ? [Number(d.ppfFormId)] : [])));
  const doneSlots = new Set(delivered.flatMap((d) => (d.ppfSlotId ? [Number(d.ppfSlotId)] : [])));
  const waitingSlots = slots.filter((s) => !doneSlots.has(Number(s.id)) && !(s.ppfFormId && doneForms.has(Number(s.ppfFormId))));
  const slotForms = new Set(slots.flatMap((s) => (s.ppfFormId ? [Number(s.ppfFormId)] : [])));
  const waitingLone = lone.map((f) => Number(f.id)).filter((id) => !doneForms.has(id) && !slotForms.has(id));

  const formIds = [...new Set([...doneForms, ...waitingSlots.flatMap((s) => (s.ppfFormId ? [Number(s.ppfFormId)] : [])), ...waitingLone])];
  const forms = formIds.length
    ? await ctx.tx.ppfForm.findMany({
        where: { id: { in: formIds } },
        select: { id: true, dealershipId: true, formNo: true, customerName: true, customerMobile: true, leadId: true, modelId: true, variant: true, chassisNo: true, coverage: true, protectionPackage: true, coverageDetails: true, filmBrand: true },
      })
    : [];
  const formOf = new Map(forms.map((f) => [Number(f.id), f]));
  const slotIds = [...doneSlots];
  const doneSlotRows = slotIds.length ? await ctx.tx.ppfSlot.findMany({ where: { id: { in: slotIds } } }) : [];
  const slotOf = new Map([...slots, ...doneSlotRows].map((s) => [Number(s.id), s]));
  const leadIds = forms.flatMap((f) => (f.leadId ? [f.leadId] : []));
  const leads = leadIds.length ? await ctx.tx.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true, prospectMobile: true } }) : [];
  const leadMobile = new Map(leads.map((l) => [Number(l.id), l.prospectMobile]));
  const modelIds = [...new Set(forms.flatMap((f) => (f.modelId ? [f.modelId] : [])))];
  const models = modelIds.length ? await ctx.tx.vehicleModel.findMany({ where: { id: { in: modelIds } }, select: { id: true, name: true } }) : [];
  const modelName = new Map(models.map((m) => [Number(m.id), m.name]));
  const userIds = [...new Set(delivered.flatMap((d) => (d.createdById ? [d.createdById] : [])))];
  const users = userIds.length ? await ctx.tx.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } }) : [];
  const userName = new Map(users.map((u) => [Number(u.id), u.fullName]));

  const car = (formId: number | null, slotId: number | null) => {
    const f = formId ? formOf.get(formId) : undefined;
    const s = slotId ? slotOf.get(slotId) : undefined;
    const model = f?.modelId ? modelName.get(Number(f.modelId)) : undefined;
    return {
      ppfFormId: formId,
      bookingId: slotId,
      formNo: f?.formNo ?? null,
      customerName: f?.customerName ?? s?.customerName ?? null,
      customerMobile: s?.customerMobile ?? f?.customerMobile ?? (f?.leadId ? (leadMobile.get(Number(f.leadId)) ?? null) : null),
      vehicle: s?.vehicle ?? ([model, f?.variant].filter(Boolean).join(' ') || null),
      chassisNo: f?.chassisNo ?? s?.chassisNo ?? null,
      coverage: f?.coverage ?? null,
      protectionPackage: f?.protectionPackage ?? null,
      coverageDetails: f?.coverageDetails ?? null,
      filmBrand: f?.filmBrand ?? null,
    };
  };
  const id = (v: unknown) => (v == null ? null : Number(v));
  return {
    waiting: [
      ...waitingSlots.filter((s) => canTeam(ctx, Number(s.dealershipId))).map((s) => ({ ...car(id(s.ppfFormId), Number(s.id)), receivedOn: s.receivedOn ? day(s.receivedOn) : null })),
      ...waitingLone.filter((f) => formOf.has(f) && canTeam(ctx, Number(formOf.get(f)!.dealershipId))).map((f) => ({ ...car(f, null), receivedOn: null })),
    ],
    delivered: delivered
      .filter((d) => canTeam(ctx, Number(d.dealershipId)))
      .map((d) => ({ id: Number(d.id), ...car(id(d.ppfFormId), id(d.ppfSlotId)), ...deliveryView(d, d.createdById ? (userName.get(Number(d.createdById)) ?? null) : null) })),
  };
}
