/**
 * Commission on cars. A model has a fixed amount (set by the System Admin). It is earned the day the car's vehicle invoice is
 * received at the dealership, and the commission itself is received about a month later: the System Admin marks it received.
 * Shown month by month (the month the invoice was received), with when each month's commission is due.
 */
import type { EntityCtx } from '../../../entity/types';
import { conflict, forbidden, notFound, validationError } from '../../../lib/errors';
import { addMoney } from '../../../lib/money';
import { pakistanToday } from '../../../lib/dates';
import type { z } from '../../../lib/zod';
import { SalesPerm as P } from '../permissions';
import type { CommissionListQuery, CommissionReceiveBody, CommissionReceiveMonthBody, CommissionRateBody } from '../schemas';

/** Commission is tracked from this day: what was earned before it is settled and not shown. */
export const COMMISSION_FROM = '2026-11-01';

const money = (v: unknown) => (v == null ? '0.00' : String(v));
const ymd = (v: unknown) => (v == null ? null : String(v).slice(0, 10));

/** The same day one calendar month later (a day that does not exist there becomes the month's last day). */
export function monthAfter(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}

/** The dealerships the caller may see commission for (null: all of them). */
function reach(ctx: EntityCtx, code: string): number[] | null {
  const s = ctx.access.scope(code);
  if (s.global) return null;
  return [...new Set([...s.dealershipIds, ...s.branches.map((b) => b.dealershipId)])];
}

type Row = NonNullable<Awaited<ReturnType<EntityCtx['tx']['commission']['findUnique']>>>;

async function present(ctx: EntityCtx, rows: Row[]) {
  if (!rows.length) return [];
  const orderIds = rows.map((r) => Number(r.salesOrderId));
  const os = await ctx.tx.salesOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNo: true, pboNo: true, customerId: true, variant: true, color: true, invoiceNo: true, status: true } });
  const customers = await ctx.tx.customer.findMany({ where: { id: { in: [...new Set(os.map((o) => Number(o.customerId)))] } }, select: { id: true, fullName: true } });
  const models = await ctx.tx.vehicleModel.findMany({ where: { id: { in: [...new Set(rows.map((r) => Number(r.modelId)))] } }, select: { id: true, brand: true, name: true } });
  const dealers = await ctx.tx.dealership.findMany({ where: { id: { in: [...new Set(rows.map((r) => Number(r.dealershipId)))] } }, select: { id: true, name: true } });
  const o = new Map(os.map((x) => [Number(x.id), x]));
  const c = new Map(customers.map((x) => [Number(x.id), x.fullName]));
  const m = new Map(models.map((x) => [Number(x.id), `${x.brand} ${x.name}`]));
  const d = new Map(dealers.map((x) => [Number(x.id), x.name]));
  return rows.map((r) => {
    const ord = o.get(Number(r.salesOrderId));
    return {
      id: Number(r.id),
      orderId: Number(r.salesOrderId),
      orderNo: ord?.orderNo ?? null,
      pboNo: ord?.pboNo ?? null,
      customerName: ord ? (c.get(Number(ord.customerId)) ?? null) : null,
      model: m.get(Number(r.modelId)) ?? null,
      variant: ord?.variant ?? null,
      color: ord?.color ?? null,
      invoiceNo: ord?.invoiceNo ?? null,
      dealershipId: Number(r.dealershipId),
      dealershipName: d.get(Number(r.dealershipId)) ?? null,
      amount: money(r.amount),
      earnedOn: ymd(r.earnedOn)!,
      dueOn: ymd(r.dueOn)!,
      status: r.status as 'pending' | 'received',
      receivedOn: ymd(r.receivedOn),
      receivedAmount: r.receivedAmount == null ? null : money(r.receivedAmount),
      reference: r.reference,
    };
  });
}

/** The rates, and every car's commission in the period (by the day its invoice was received), newest first. */
export async function listCommission(ctx: EntityCtx, q: z.output<typeof CommissionListQuery>) {
  const dealerships = reach(ctx, P.commissionView);
  const rates = await ctx.tx.commissionRate.findMany({ orderBy: [{ modelId: 'asc' }] });
  const models = await ctx.tx.vehicleModel.findMany({ where: { id: { in: rates.map((r) => Number(r.modelId)) } }, select: { id: true, brand: true, name: true } });
  const name = new Map(models.map((x) => [Number(x.id), `${x.brand} ${x.name}`]));
  const where = {
    ...(dealerships ? { dealershipId: { in: dealerships } } : {}),
    ...(q.dealershipId ? { dealershipId: q.dealershipId } : {}),
    earnedOn: { gte: new Date(`${q.from && q.from > COMMISSION_FROM ? q.from : COMMISSION_FROM}T00:00:00Z`), ...(q.to ? { lte: new Date(`${q.to}T00:00:00Z`) } : {}) },
  };
  const rows = await ctx.tx.commission.findMany({ where, orderBy: [{ earnedOn: 'desc' }, { id: 'desc' }], take: 5000 });
  return {
    today: pakistanToday(),
    canManage: ctx.access.hasAny([P.commissionManage]),
    rates: rates.map((r) => ({ modelId: Number(r.modelId), model: name.get(Number(r.modelId)) ?? String(r.modelId), amount: money(r.amount) })),
    entries: await present(ctx, rows),
  };
}

async function forEntry(ctx: EntityCtx, id: number) {
  const row = await ctx.tx.commission.findUnique({ where: { id } });
  if (!row) throw notFound('Commission');
  if (!ctx.access.canIn(P.commissionManage, { dealershipId: Number(row.dealershipId) })) throw forbidden('Only the System Admin marks commission as received');
  return row;
}

/** The System Admin marks one car's commission as received (the amount defaults to what was earned). */
export async function receiveCommission(ctx: EntityCtx, id: number, input: z.output<typeof CommissionReceiveBody>) {
  const row = await forEntry(ctx, id);
  if (row.status === 'received') throw conflict('This commission is already marked received');
  if (input.receivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The date cannot be in the future' }]);
  const r = await ctx.tx.commission.update({
    where: { id },
    data: { status: 'received', receivedOn: new Date(`${input.receivedOn}T00:00:00Z`), receivedAmount: input.amount ?? row.amount, reference: input.reference ?? null, receivedById: ctx.access.userId },
  });
  await ctx.audit({ entityType: 'sales.commission', entityId: id, action: 'receive', dealershipId: Number(row.dealershipId), branchId: null, changes: { amount: input.amount ?? money(row.amount), receivedOn: input.receivedOn, reference: input.reference ?? null } });
  return (await present(ctx, [r]))[0]!;
}

/** Mistakenly marked received: back to pending. */
export async function undoCommission(ctx: EntityCtx, id: number) {
  const row = await forEntry(ctx, id);
  if (row.status !== 'received') throw conflict('This commission is not marked received');
  const r = await ctx.tx.commission.update({ where: { id }, data: { status: 'pending', receivedOn: null, receivedAmount: null, reference: null, receivedById: null } });
  await ctx.audit({ entityType: 'sales.commission', entityId: id, action: 'undo_receive', dealershipId: Number(row.dealershipId), branchId: null, changes: {} });
  return (await present(ctx, [r]))[0]!;
}

/** Every pending commission earned in a month (optionally one dealership's), received in one go. */
export async function receiveCommissionMonth(ctx: EntityCtx, input: z.output<typeof CommissionReceiveMonthBody>) {
  if (!ctx.access.hasAny([P.commissionManage])) throw forbidden('Only the System Admin marks commission as received');
  if (input.receivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The date cannot be in the future' }]);
  const dealerships = reach(ctx, P.commissionManage);
  const from = new Date(`${input.month}-01T00:00:00Z`);
  const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0));
  const rows = await ctx.tx.commission.findMany({
    where: { status: 'pending', earnedOn: { gte: from, lte: to }, ...(dealerships ? { dealershipId: { in: dealerships } } : {}), ...(input.dealershipId ? { dealershipId: input.dealershipId } : {}) },
    select: { id: true, amount: true, dealershipId: true },
  });
  for (const r of rows) {
    await ctx.tx.commission.update({ where: { id: r.id }, data: { status: 'received', receivedOn: new Date(`${input.receivedOn}T00:00:00Z`), receivedAmount: r.amount, reference: input.reference ?? null, receivedById: ctx.access.userId } });
  }
  const total = rows.reduce((s, r) => addMoney(s, money(r.amount)), '0.00');
  await ctx.audit({ entityType: 'sales.commission', entityId: 0, action: 'receive_month', dealershipId: input.dealershipId ?? null, branchId: null, changes: { month: input.month, cars: rows.length, total, receivedOn: input.receivedOn } });
  return { cars: rows.length, total };
}

/** The System Admin sets the commission of a model. Cars already counted keep the amount they were earned at. */
export async function setCommissionRate(ctx: EntityCtx, input: z.output<typeof CommissionRateBody>) {
  if (!ctx.access.hasGlobal(P.commissionManage) && !ctx.access.hasAny([P.commissionManage])) throw forbidden('Only the System Admin sets the commission');
  const model = await ctx.tx.vehicleModel.findUnique({ where: { id: input.modelId }, select: { id: true } });
  if (!model) throw notFound('Vehicle model');
  await ctx.tx.commissionRate.upsert({ where: { modelId: input.modelId }, create: { modelId: input.modelId, amount: input.amount, updatedById: ctx.access.userId }, update: { amount: input.amount, updatedById: ctx.access.userId } });
  await ctx.audit({ entityType: 'sales.commission_rate', entityId: input.modelId, action: 'set', dealershipId: null, branchId: null, changes: { amount: input.amount } });
  return listCommission(ctx, {} as never);
}

/** Called when a car's invoice is recorded: its commission is earned (once), due a month later. */
export async function earnCommission(ctx: EntityCtx, order: { id: number; dealershipId: number; modelId: number }, receivedOn: string) {
  const rate = await ctx.tx.commissionRate.findUnique({ where: { modelId: order.modelId } });
  if (!rate || Number(rate.amount) <= 0) return;
  const cur = await ctx.tx.commission.findUnique({ where: { salesOrderId: order.id } });
  const dates = { earnedOn: new Date(`${receivedOn}T00:00:00Z`), dueOn: new Date(`${monthAfter(receivedOn)}T00:00:00Z`) };
  if (!cur) {
    await ctx.tx.commission.create({ data: { dealershipId: order.dealershipId, salesOrderId: order.id, modelId: order.modelId, amount: rate.amount, ...dates } });
  } else if (cur.status === 'pending') {
    await ctx.tx.commission.update({ where: { id: cur.id }, data: dates });
  }
}

/** The invoice was taken back (or the order cancelled): a commission not yet received goes with it. */
export async function dropPendingCommission(ctx: EntityCtx, orderId: number) {
  await ctx.tx.commission.deleteMany({ where: { salesOrderId: orderId, status: 'pending' } });
}
