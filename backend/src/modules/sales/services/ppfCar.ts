/**
 * The car on a PPF voucher: when the customer hands it over, the salesperson's and the PPF team's "received" marks, and
 * its pictures (a record only: they are never printed). The pictures are files in UPLOAD_DIR; the database keeps who
 * added each one and when.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../../config/env';
import type { EntityCtx, Row } from '../../../entity/types';
import { conflict, forbidden, notFound, validationError } from '../../../lib/errors';
import type { z } from '../../../lib/zod';
import { ppfForms } from '../entities';
import { SalesPerm as P } from '../permissions';
import type { PpfDoneBody, PpfPhotoBody, PpfReceiveBody } from '../schemas';
import { finishPpfSlot, receivedDay, receivePpfSlot, unreceivePpfSlot } from './ppfSlots';
import { syncPpfCommission, voidPpfCommission } from './ppfCommission';
import { query } from '../../../db/client';
import { sql } from '../../../db/sql';
import type { PpfRoCloseBody } from '../schemas';
import { pakistanToday } from '../../../lib/dates';
import { deliveryView } from './ppfDelivery';

/** Pictures per voucher for each side (the salesperson's, the PPF team's). */
export const PPF_PHOTOS_PER_SIDE = 25;
type Side = 'sales' | 'ppf';

const root = () => path.resolve(env.UPLOAD_DIR);
const fileOf = (formId: number, name: string) => path.join(root(), 'ppf', String(formId), name);
const thumbName = (name: string) => name.replace(/\.jpg$/, '.thumb.jpg');
const PREFIX = 'data:image/jpeg;base64,';

function jpeg(value: string, field: string) {
  const bytes = value.startsWith(PREFIX) ? Buffer.from(value.slice(PREFIX.length), 'base64') : null;
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw validationError([{ in: 'body', path: field, message: 'The picture could not be read: add a photo (JPG or PNG)' }]);
  }
  return bytes;
}
async function dataUrl(file: string) {
  try {
    return PREFIX + (await readFile(file)).toString('base64');
  } catch {
    return null; // the file is not on this server (e.g. the storage folder was not kept)
  }
}

/** The voucher the caller may see, and which side of it they are: the PPF team, or the salesperson's side. */
async function open(ctx: EntityCtx, formId: number) {
  const form = await ppfForms.findVisible(ctx, formId);
  const dealershipId = form.dealershipId as number;
  const holds = (code: string) => ctx.access.grantsFor(code).some((g) => g.dealershipId === null || g.dealershipId === dealershipId);
  const team = holds(P.ppfSlots);
  const sales = !team && ((Number(form.ownerId) === ctx.access.userId && holds(P.ppfUpdateOwn)) || holds(P.ppfUpdate));
  return { form, dealershipId, team, sales };
}
const audit = (ctx: EntityCtx, form: Row, action: string, changes: Record<string, unknown>) =>
  ctx.audit({ entityType: 'sales.ppf_form', entityId: form.id, action, dealershipId: form.dealershipId as number, branchId: null, changes });

export async function getPpfCar(ctx: EntityCtx, formId: number) {
  const { team, sales } = await open(ctx, formId);
  const f = await ctx.tx.ppfForm.findUniqueOrThrow({
    where: { id: formId },
    select: { handoverOn: true, handoverNote: true, salesReceivedAt: true, salesReceivedById: true, bayStatus: true, receivedOn: true, bayReceivedById: true, finishedOn: true, roClosedOn: true, roClosedById: true },
  });
  const photos = await ctx.tx.ppfPhoto.findMany({ where: { ppfFormId: formId }, orderBy: [{ id: 'asc' }] });
  const slot = await ctx.tx.ppfSlot.findFirst({ where: { ppfFormId: formId, cancelledAt: null }, select: { id: true } });
  const delivery = await ctx.tx.ppfDelivery.findFirst({ where: { OR: [{ ppfFormId: formId }, ...(slot ? [{ ppfSlotId: slot.id }] : [])] } });
  const ids = [delivery?.createdById, f.salesReceivedById, f.bayReceivedById, f.roClosedById, ...photos.map((p) => p.createdById)].filter((x) => x != null).map(Number);
  const users = ids.length ? await ctx.tx.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, fullName: true } }) : [];
  const name = new Map(users.map((u) => [Number(u.id), u.fullName]));
  const by = (id: unknown) => (id == null ? null : (name.get(Number(id)) ?? null));
  return {
    handoverOn: f.handoverOn ? String(f.handoverOn).slice(0, 10) : null,
    handoverNote: f.handoverNote,
    salesReceivedAt: f.salesReceivedAt,
    salesReceivedByName: by(f.salesReceivedById),
    bayReceivedOn: f.receivedOn ? String(f.receivedOn).slice(0, 10) : null,
    bayReceivedByName: by(f.bayReceivedById),
    bayDoneOn: f.finishedOn ? String(f.finishedOn).slice(0, 10) : null,
    roClosedOn: f.roClosedOn ? String(f.roClosedOn).slice(0, 10) : null,
    roClosedByName: by(f.roClosedById),
    side: team ? ('ppf' as const) : sales ? ('sales' as const) : null,
    maxPerSide: PPF_PHOTOS_PER_SIDE,
    delivery: delivery ? { id: Number(delivery.id), ...deliveryView(delivery, by(delivery.createdById)) } : null,
    photos: await Promise.all(
      photos.map(async (p) => ({
        id: Number(p.id),
        side: p.side as Side,
        thumb: await dataUrl(fileOf(formId, thumbName(p.fileName))),
        createdByName: by(p.createdById),
        createdAt: p.createdAt,
        canRemove: team || (sales && Number(p.createdById) === ctx.access.userId),
      })),
    ),
  };
}

async function photoOf(ctx: EntityCtx, formId: number, photoId: number) {
  const p = await ctx.tx.ppfPhoto.findUnique({ where: { id: photoId } });
  if (!p || Number(p.ppfFormId) !== formId) throw notFound('Picture not found');
  return p;
}

export async function getPpfPhoto(ctx: EntityCtx, formId: number, photoId: number) {
  await open(ctx, formId);
  const p = await photoOf(ctx, formId, photoId);
  const data = await dataUrl(fileOf(formId, p.fileName));
  if (!data) throw notFound('The picture file is missing on the server');
  return { data };
}

export async function addPpfPhoto(ctx: EntityCtx, formId: number, input: z.output<typeof PpfPhotoBody>) {
  const { form, dealershipId, team, sales } = await open(ctx, formId);
  if (!team && !sales) throw forbidden('You cannot add pictures to this voucher');
  const side: Side = team ? 'ppf' : 'sales';
  if ((await ctx.tx.ppfPhoto.count({ where: { ppfFormId: formId, side } })) >= PPF_PHOTOS_PER_SIDE) {
    throw conflict(`${PPF_PHOTOS_PER_SIDE} pictures are already added: remove one to add another`);
  }
  const full = jpeg(input.data, 'data');
  const thumb = jpeg(input.thumb, 'thumb');
  const name = `${randomUUID()}.jpg`;
  await mkdir(path.dirname(fileOf(formId, name)), { recursive: true });
  await writeFile(fileOf(formId, name), full);
  await writeFile(fileOf(formId, thumbName(name)), thumb);
  await ctx.tx.ppfPhoto.create({ data: { dealershipId, ppfFormId: formId, side, fileName: name, createdById: ctx.access.userId }, select: { id: true } });
  await audit(ctx, form, 'photo_added', { side });
  return { ok: true as const };
}

export async function removePpfPhoto(ctx: EntityCtx, formId: number, photoId: number) {
  const { form, team, sales } = await open(ctx, formId);
  const p = await photoOf(ctx, formId, photoId);
  if (!team && !(sales && Number(p.createdById) === ctx.access.userId)) throw forbidden('Only whoever added the picture, or the PPF team, removes it');
  await ctx.tx.ppfPhoto.delete({ where: { id: photoId } });
  await Promise.all([fileOf(formId, p.fileName), fileOf(formId, thumbName(p.fileName))].map((f) => unlink(f).catch(() => undefined)));
  await audit(ctx, form, 'photo_removed', { side: p.side });
  return { ok: true as const };
}

/** The salesperson has the customer's car. */
export async function markHandoverReceived(ctx: EntityCtx, formId: number) {
  const { form, sales } = await open(ctx, formId);
  if (!sales) throw forbidden('Only the salesperson side marks the car received from the customer');
  const f = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId }, select: { salesReceivedAt: true } });
  if (f.salesReceivedAt) throw conflict('The car is already marked received');
  await ctx.tx.ppfForm.update({ where: { id: formId }, data: { salesReceivedAt: new Date(), salesReceivedById: ctx.access.userId }, select: { id: true } });
  await audit(ctx, form, 'car_received_from_customer', {});
  return { ok: true as const };
}

/** The PPF team has the car: the same mark as on the bay day's booking. */
export async function markBayReceived(ctx: EntityCtx, formId: number, input: z.infer<typeof PpfReceiveBody> = {}) {
  const { form, team } = await open(ctx, formId);
  if (!team) throw forbidden('Only the PPF team marks the car received in the bay');
  const f = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId }, select: { receivedOn: true } });
  if (f.receivedOn) throw conflict('The car is already marked received');
  const slot = await ctx.tx.ppfSlot.findFirst({ where: { ppfFormId: formId, cancelledAt: null }, select: { id: true } });
  if (slot) return receivePpfSlot(ctx, Number(slot.id), input);
  const day = receivedDay(input.receivedOn);
  await ctx.tx.ppfForm.update({ where: { id: formId }, data: { bayStatus: 'received', receivedOn: day, bayReceivedById: ctx.access.userId }, select: { id: true } });
  await audit(ctx, form, 'bay_received', { bayStatus: 'received', receivedOn: day.toISOString().slice(0, 10) });
  return { ok: true as const };
}

/** The PPF team finished the work on a received car (today, or the day given): it can then be delivered to the customer. */
export async function markBayDone(ctx: EntityCtx, formId: number, input: z.infer<typeof PpfDoneBody> = {}) {
  const { form, team } = await open(ctx, formId);
  if (!team) throw forbidden('Only the PPF team marks the PPF work done');
  const f = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId }, select: { receivedOn: true, finishedOn: true } });
  if (!f.receivedOn) throw conflict('Mark the car received first');
  if (f.finishedOn) throw conflict('The PPF work is already marked done');
  const slot = await ctx.tx.ppfSlot.findFirst({ where: { ppfFormId: formId, cancelledAt: null }, select: { id: true } });
  if (slot) return finishPpfSlot(ctx, Number(slot.id), input);
  const on = input.finishedOn || pakistanToday();
  if (on > pakistanToday()) throw validationError([{ in: 'body', path: 'finishedOn', message: 'The done date cannot be in the future' }]);
  if (on < String(f.receivedOn).slice(0, 10)) throw validationError([{ in: 'body', path: 'finishedOn', message: 'The done date cannot be before the car was received' }]);
  const d = new Date(`${on}T00:00:00Z`);
  await ctx.tx.ppfForm.update({ where: { id: formId }, data: { installationDate: d, bayStatus: 'done', finishedOn: d }, select: { id: true } });
  await audit(ctx, form, 'bay_done', { bayStatus: 'done', finishedOn: on });
  return { ok: true as const };
}

/** The PPF team undoes a "received" mark made by mistake. */
export async function undoBayReceived(ctx: EntityCtx, formId: number) {
  const { form, team } = await open(ctx, formId);
  if (!team) throw forbidden('Only the PPF team undoes the received mark');
  const f = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId }, select: { receivedOn: true, finishedOn: true, roClosedOn: true } });
  if (!f.receivedOn) throw conflict('The car is not marked received');
  if (f.roClosedOn) throw conflict('The RO is closed: reopen it first');
  const slot = await ctx.tx.ppfSlot.findFirst({ where: { ppfFormId: formId, cancelledAt: null }, select: { id: true } });
  if (slot) return unreceivePpfSlot(ctx, Number(slot.id));
  if (f.finishedOn) throw conflict('The work on this car is already done: the received mark cannot be undone');
  if (await ctx.tx.ppfDelivery.findFirst({ where: { ppfFormId: formId }, select: { id: true } })) throw conflict('The car is already delivered to the customer: the received mark cannot be undone');
  await ctx.tx.ppfForm.update({ where: { id: formId }, data: { bayStatus: 'booked', receivedOn: null, bayReceivedById: null }, select: { id: true } });
  await audit(ctx, form, 'bay_unreceived', { bayStatus: { from: 'received', to: 'booked' } });
  return { ok: true as const };
}

/** One change at a time on a voucher: the same lock as adding a payment or delivering the car. */
async function lockForm(ctx: EntityCtx, formId: number) {
  await ctx.tx.$executeRaw`select pg_advisory_xact_lock(${7002}::int, ${formId}::int)`;
  await query(ctx.tx, sql`select id from sales.ppf_form where id = ${formId} for update`);
}
const delivered = (ctx: EntityCtx, formId: number) => ctx.tx.ppfDelivery.findFirst({ where: { ppfFormId: formId }, select: { id: true } });

/** Undo "PPF done" marked by mistake: the car is back in the bay (received). Not once the RO is closed or the car delivered. */
export async function undoBayDone(ctx: EntityCtx, formId: number) {
  const { form, team } = await open(ctx, formId);
  if (!team) throw forbidden('Only the PPF team undoes PPF done');
  await lockForm(ctx, formId);
  const f = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId }, select: { receivedOn: true, finishedOn: true, roClosedOn: true } });
  if (!f.finishedOn) throw conflict('The PPF is not marked done');
  if (f.roClosedOn) throw conflict('The RO is closed: reopen it first');
  if (await delivered(ctx, formId)) throw conflict('The car is already delivered to the customer: undo the delivery first');
  await ctx.tx.ppfForm.update({ where: { id: formId }, data: { bayStatus: f.receivedOn ? 'received' : 'booked', finishedOn: null }, select: { id: true } });
  await ctx.tx.ppfSlot.updateMany({ where: { ppfFormId: formId, cancelledAt: null }, data: { finishedOn: null } });
  await audit(ctx, form, 'bay_done_undone', { bayStatus: { from: 'done', to: f.receivedOn ? 'received' : 'booked' }, finishedOn: { from: String(f.finishedOn).slice(0, 10), to: null } });
  return { ok: true as const };
}

/**
 * The PPF team closes the RO once the PPF is done (payment is not required: it can be added in the same step). The
 * salesperson's commission is made now, once (one per voucher), at the rates of the closing day.
 */
export async function closePpfRo(ctx: EntityCtx, formId: number, input: z.infer<typeof PpfRoCloseBody> = {}) {
  const { form, team } = await open(ctx, formId);
  if (!team) throw forbidden('Only the PPF team closes the RO');
  await lockForm(ctx, formId);
  const f = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId }, select: { finishedOn: true, roClosedOn: true } });
  if (f.roClosedOn) throw conflict('The RO is already closed');
  if (!f.finishedOn) throw conflict('Mark the PPF done first');
  const today = pakistanToday();
  const on = input.closedOn || today;
  if (on > today) throw validationError([{ in: 'body', path: 'closedOn', message: 'The RO close date cannot be in the future' }]);
  if (on < String(f.finishedOn).slice(0, 10)) throw validationError([{ in: 'body', path: 'closedOn', message: 'The RO close date cannot be before the PPF was done' }]);
  await ctx.tx.ppfForm.update({ where: { id: formId }, data: { roClosedOn: new Date(`${on}T00:00:00Z`), roClosedAt: new Date(), roClosedById: ctx.access.userId }, select: { id: true } });
  await audit(ctx, form, 'ro_closed', { roClosedOn: on });
  await syncPpfCommission(ctx, formId);
  return { ok: true as const };
}

/** Undo the RO close: its unpaid commission is voided. Not once the car is delivered, or its commission paid. */
export async function reopenPpfRo(ctx: EntityCtx, formId: number) {
  const { form, team } = await open(ctx, formId);
  if (!team) throw forbidden('Only the PPF team reopens the RO');
  await lockForm(ctx, formId);
  const f = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId }, select: { roClosedOn: true } });
  if (!f.roClosedOn) throw conflict('The RO is not closed');
  if (await delivered(ctx, formId)) throw conflict('The car is already delivered to the customer: undo the delivery first');
  await voidPpfCommission(ctx, formId, 'RO reopened');
  await ctx.tx.ppfForm.update({ where: { id: formId }, data: { roClosedOn: null, roClosedAt: null, roClosedById: null }, select: { id: true } });
  await audit(ctx, form, 'ro_reopened', { roClosedOn: { from: String(f.roClosedOn).slice(0, 10), to: null } });
  return { ok: true as const };
}

/** Undo "Car delivered to the customer" marked by mistake. The RO stays closed and the commission stays. Not once a maintenance visit is recorded. */
export async function undoPpfDelivery(ctx: EntityCtx, formId: number) {
  const { form, team } = await open(ctx, formId);
  if (!team) throw forbidden('Only the PPF team undoes a delivery');
  await lockForm(ctx, formId);
  const d = await ctx.tx.ppfDelivery.findFirst({ where: { ppfFormId: formId } });
  if (!d) throw conflict('The car is not marked delivered');
  if (d.firstDoneOn || d.secondDoneOn) throw conflict('A PPF maintenance visit is already recorded on this delivery: it cannot be undone');
  await ctx.tx.ppfDelivery.delete({ where: { id: d.id } });
  await audit(ctx, form, 'delivery_undone', { deliveredOn: String(d.deliveredOn).slice(0, 10), note: d.note });
  return { ok: true as const };
}
