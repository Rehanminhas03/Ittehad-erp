/**
 * Cancelled orders. Cancelling an order records who cancelled it and why (the head office's cancellation form, without the
 * refund request), frees its car and returns its lead, and starts the refund: the head office sends a cheque, the dealership
 * records its number and that it was received, then that it was given to the customer.
 */
import { query } from '../../../db/client';
import { and, ilike, or, sql } from '../../../db/sql';
import { escapeLike } from '../../../entity/entityService';
import type { EntityCtx } from '../../../entity/types';
import { conflict, forbidden, notFound, validationError } from '../../../lib/errors';
import { addMoney, cmpMoney } from '../../../lib/money';
import { pakistanToday } from '../../../lib/dates';
import type { z } from '../../../lib/zod';
import { customer } from '../../master/models';
import { orders } from '../entities';
import { CANCELLING } from './cancelFlag';
import { dropPendingCommission } from './commission';
import { salesOrder } from '../models';
import { SalesPerm as P } from '../permissions';
import type { CancelOrderBody, CancellationListQuery, ChequeGivenBody, ChequeReceivedBody } from '../schemas';

const money = (v: unknown) => (v == null ? '0.00' : String(v));
const ymd = (v: unknown) => (v == null ? null : String(v).slice(0, 10));
const targetOf = (o: Record<string, unknown>) => ({ dealershipId: o.dealershipId as number, branchId: (o.branchId as number | null) ?? null });

type Row = NonNullable<Awaited<ReturnType<EntityCtx['tx']['orderCancellation']['findUnique']>>>;

/** The cancellations with the order, the customer, the car and the people they refer to. */
async function present(ctx: EntityCtx, rows: Row[]) {
  if (!rows.length) return [];
  const orderIds = rows.map((r) => Number(r.salesOrderId));
  const [os, pays] = await Promise.all([
    ctx.tx.salesOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNo: true, pboNo: true, customerId: true, modelId: true, variant: true, color: true, totalAmount: true, status: true, salespersonId: true } }),
    ctx.tx.orderPayment.findMany({ where: { salesOrderId: { in: orderIds } }, select: { salesOrderId: true, amount: true } }),
  ]);
  const customers = await ctx.tx.customer.findMany({ where: { id: { in: [...new Set(os.map((o) => Number(o.customerId)))] } }, select: { id: true, fullName: true, mobile: true } });
  const models = await ctx.tx.vehicleModel.findMany({ where: { id: { in: [...new Set(os.map((o) => Number(o.modelId)))] } }, select: { id: true, brand: true, name: true } });
  const userIds = [...new Set(rows.flatMap((r) => [r.createdById, r.salespersonId, r.chequeReceivedById, r.givenById]).filter((x): x is number => x != null))];
  const users = userIds.length ? await ctx.tx.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } }) : [];
  const dealers = await ctx.tx.dealership.findMany({ where: { id: { in: [...new Set(rows.map((r) => Number(r.dealershipId)))] } }, select: { id: true, name: true } });
  const o = new Map(os.map((x) => [Number(x.id), x]));
  const c = new Map(customers.map((x) => [Number(x.id), x]));
  const m = new Map(models.map((x) => [Number(x.id), x]));
  const u = new Map(users.map((x) => [Number(x.id), x.fullName]));
  const d = new Map(dealers.map((x) => [Number(x.id), x.name]));
  const received = new Map<number, string>();
  for (const p of pays) received.set(Number(p.salesOrderId), addMoney(received.get(Number(p.salesOrderId)) ?? '0', money(p.amount)));
  const name = (id: unknown) => (id == null ? null : (u.get(Number(id)) ?? null));
  return rows.map((r) => {
    const ord = o.get(Number(r.salesOrderId));
    const cu = ord ? c.get(Number(ord.customerId)) : undefined;
    const mo = ord ? m.get(Number(ord.modelId)) : undefined;
    return {
      id: Number(r.id),
      orderId: Number(r.salesOrderId),
      orderNo: ord?.orderNo ?? null,
      pboNo: ord?.pboNo ?? null,
      dealershipId: Number(r.dealershipId),
      dealershipName: d.get(Number(r.dealershipId)) ?? null,
      customerName: cu?.fullName ?? null,
      customerMobile: cu?.mobile ?? null,
      model: mo ? `${mo.brand} ${mo.name}` : null,
      variant: ord?.variant ?? null,
      color: ord?.color ?? null,
      totalAmount: money(ord?.totalAmount),
      received: received.get(Number(r.salesOrderId)) ?? '0.00',
      recorded: !('blank' in r),
      cancelledBy: r.cancelledBy as 'customer' | null,
      reason: r.reason,
      docDate: ymd(r.docDate),
      remarks: r.remarks,
      salespersonName: name(r.salespersonId) ?? name(ord?.salespersonId),
      cancelledByName: name(r.createdById),
      cancelledAt: r.createdAt,
      refundAmount: money(r.refundAmount),
      refundStatus: r.refundStatus as 'none',
      chequeNo: r.chequeNo,
      chequeBank: r.chequeBank,
      chequeReceivedOn: ymd(r.chequeReceivedOn),
      chequeReceivedByName: name(r.chequeReceivedById),
      givenOn: ymd(r.givenOn),
      givenByName: name(r.givenById),
      givenTo: r.givenTo,
      givenNote: r.givenNote,
    };
  });
}

/** Cancel an order: who cancelled, why, the refund. The car is freed and the lead returns, as with any cancellation. */
export async function cancelOrder(ctx: EntityCtx, orderId: number, input: z.output<typeof CancelOrderBody>) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  if (!orders.canOnRow(ctx.access, o, P.ordersCancel)) throw forbidden('Only the Sales Admin or the Manager cancels an order');
  if (await ctx.tx.orderCancellation.findUnique({ where: { salesOrderId: orderId }, select: { id: true } })) throw conflict('This order is already cancelled');
  const docDate = input.docDate ?? pakistanToday();
  if (docDate > pakistanToday()) throw validationError([{ in: 'body', path: 'docDate', message: 'The date cannot be in the future' }]);
  const pays = await ctx.tx.orderPayment.findMany({ where: { salesOrderId: orderId }, select: { amount: true } });
  const received = pays.reduce((s, p) => addMoney(s, money(p.amount)), '0.00');
  const refund = input.refundAmount ?? received;
  if (cmpMoney(refund, '0') < 0 || cmpMoney(refund, received) > 0) {
    throw validationError([{ in: 'body', path: 'refundAmount', message: `The refund cannot be more than what was received (${received})` }]);
  }
  // The workflow moves the order to cancelled, frees its car and returns its lead. An order cancelled before cancellations
  // were recorded is already there: only its details are written.
  if (o.status !== 'cancelled') {
    CANCELLING.add(ctx);
    await dropPendingCommission(ctx, orderId);
    await orders.transition(ctx, orderId, 'cancel', input.remarks ? `${input.reason}: ${input.remarks}` : input.reason);
  }
  const row = await ctx.tx.orderCancellation.create({
    data: {
      dealershipId: o.dealershipId as number,
      salesOrderId: orderId,
      cancelledBy: input.cancelledBy,
      reason: input.reason,
      docDate: new Date(`${docDate}T00:00:00Z`),
      salespersonId: input.salespersonId ?? (o.salespersonId as number | null) ?? null,
      remarks: input.remarks ?? '',
      refundAmount: refund,
      refundStatus: cmpMoney(refund, '0') > 0 ? 'pending' : 'none',
      createdById: ctx.access.userId,
    },
  });
  await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'cancellation.create', ...targetOf(o), changes: { cancelledBy: input.cancelledBy, reason: input.reason, refund } });
  return (await present(ctx, [row]))[0]!;
}

export async function getCancellation(ctx: EntityCtx, orderId: number) {
  await orders.findVisible(ctx, orderId);
  const row = await ctx.tx.orderCancellation.findUnique({ where: { salesOrderId: orderId } });
  return row ? (await present(ctx, [row]))[0]! : null;
}

async function forStep(ctx: EntityCtx, orderId: number) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  if (!orders.canOnRow(ctx.access, o, P.ordersCancel)) throw forbidden('Only the Sales Admin or the Manager records the refund cheque');
  const row = await ctx.tx.orderCancellation.findUnique({ where: { salesOrderId: orderId } });
  if (!row) throw notFound('Cancellation');
  return { o, row };
}

/** The head office's refund cheque reached the dealership: its number, bank and the day it came. */
export async function chequeReceived(ctx: EntityCtx, orderId: number, input: z.output<typeof ChequeReceivedBody>) {
  const { o, row } = await forStep(ctx, orderId);
  if (row.refundStatus !== 'pending') throw conflict(row.refundStatus === 'none' ? 'There is nothing to refund on this order' : 'The cheque is already marked received');
  if (input.receivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The date cannot be in the future' }]);
  const r = await ctx.tx.orderCancellation.update({
    where: { id: row.id },
    data: { refundStatus: 'cheque_received', chequeNo: input.chequeNo, chequeBank: input.chequeBank ?? null, chequeReceivedOn: new Date(`${input.receivedOn}T00:00:00Z`), chequeReceivedById: ctx.access.userId },
  });
  await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'cancellation.cheque_received', ...targetOf(o), changes: { chequeNo: input.chequeNo, bank: input.chequeBank ?? null, receivedOn: input.receivedOn } });
  return (await present(ctx, [r]))[0]!;
}

/** The refund cheque was handed to the customer. */
export async function chequeGiven(ctx: EntityCtx, orderId: number, input: z.output<typeof ChequeGivenBody>) {
  const { o, row } = await forStep(ctx, orderId);
  if (row.refundStatus !== 'cheque_received') throw conflict(row.refundStatus === 'given' ? 'The cheque is already given to the customer' : 'Mark the cheque received first');
  if (input.givenOn > pakistanToday()) throw validationError([{ in: 'body', path: 'givenOn', message: 'The date cannot be in the future' }]);
  const r = await ctx.tx.orderCancellation.update({
    where: { id: row.id },
    data: { refundStatus: 'given', givenOn: new Date(`${input.givenOn}T00:00:00Z`), givenById: ctx.access.userId, givenTo: input.givenTo ?? null, givenNote: input.note ?? null },
  });
  await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'cancellation.cheque_given', ...targetOf(o), changes: { givenOn: input.givenOn, givenTo: input.givenTo ?? null } });
  return (await present(ctx, [r]))[0]!;
}

/** The cancelled orders the caller may see (a salesperson: their own customers'), newest first, with the refund status. */
export async function listCancellations(ctx: EntityCtx, q: z.output<typeof CancellationListQuery>) {
  const conds = [orders.viewCondition(ctx.access), sql`${salesOrder.status} = 'cancelled'`];
  if (q.dealershipId) conds.push(sql`${salesOrder.dealershipId} = ${q.dealershipId}`);
  if (q.q) {
    const p = `%${escapeLike(q.q.trim())}%`;
    conds.push(or(ilike(salesOrder.orderNo, p), ilike(salesOrder.pboNo, p), ilike(customer.fullName, p), ilike(customer.mobile, p))!);
  }
  const found = await query<{ id: number; dealershipId: number }>(
    ctx.tx,
    sql`select ${salesOrder.id} as "id", ${salesOrder.dealershipId} as "dealershipId" from ${salesOrder} inner join ${customer} on ${customer.id} = ${salesOrder.customerId} where ${and(...conds)!}`,
  );
  const ids = found.map((r) => Number(r.id));
  const where = {
    salesOrderId: { in: ids },
    ...(q.status ? { refundStatus: q.status } : {}),
    ...(q.from || q.to ? { docDate: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00Z`) } : {}), ...(q.to ? { lte: new Date(`${q.to}T00:00:00Z`) } : {}) } } : {}),
  };
  const skip = (q.page - 1) * q.pageSize;
  const [recorded, rows] = await Promise.all([
    ctx.tx.orderCancellation.count({ where }),
    ctx.tx.orderCancellation.findMany({ where, orderBy: [{ docDate: 'desc' }, { id: 'desc' }], skip, take: q.pageSize }),
  ]);
  // Orders cancelled with nothing recorded (older ones) follow; they have no date or refund to filter by.
  let bare: { id: number; dealershipId: number }[] = [];
  if (!q.status && !q.from && !q.to) {
    const has = new Set((await ctx.tx.orderCancellation.findMany({ where: { salesOrderId: { in: ids } }, select: { salesOrderId: true } })).map((r) => Number(r.salesOrderId)));
    bare = found.filter((r) => !has.has(Number(r.id))).sort((a, b) => Number(b.id) - Number(a.id));
  }
  const from = Math.max(0, skip - recorded);
  const blanks = bare.slice(from, from + q.pageSize - rows.length).map(
    (r) =>
      ({
        id: Number(r.id),
        blank: true,
        salesOrderId: r.id,
        dealershipId: r.dealershipId,
        cancelledBy: null,
        reason: null,
        docDate: null,
        remarks: null,
        salespersonId: null,
        createdById: null,
        createdAt: null,
        refundAmount: null,
        refundStatus: 'none',
        chequeNo: null,
        chequeBank: null,
        chequeReceivedOn: null,
        chequeReceivedById: null,
        givenOn: null,
        givenById: null,
        givenTo: null,
        givenNote: null,
      }) as unknown as Row,
  );
  return { items: await present(ctx, [...rows, ...blanks]), total: recorded + bare.length, page: q.page, pageSize: q.pageSize };
}
