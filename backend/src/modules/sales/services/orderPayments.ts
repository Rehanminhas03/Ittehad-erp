/**
 * Payments against a sales order, and the delivery clearance.
 *  - Payments: the booking amount (from the conversion, when the order is raised), part payments,
 *    and the final payment — entered by the Sales Admin. The order shows its total, what has been
 *    received and the balance.
 *  - Delivery clearance: once the car is at the dealership, the Delivery Team asks the Sales Admin
 *    to confirm that everything is clear (all payments received). The car is handed over only after
 *    the Admin approves (Hyundai, Jetour and CSM alike).
 */
import type { EntityCtx } from '../../../entity/types';
import { conflict, forbidden, notFound, validationError } from '../../../lib/errors';
import { addMoney, cmpMoney, subMoney } from '../../../lib/money';
import type { z } from '../../../lib/zod';
import { orders } from '../entities';
import { SalesPerm as P } from '../permissions';
import type { ClearanceDecisionBody, ClearanceRequestBody, OrderPaymentCreate, OrderPaymentUpdate } from '../schemas';
import { pakistanToday } from '../../../lib/dates';
import { emiMissing } from './emi';

const targetOf = (o: Record<string, unknown>) => ({ dealershipId: o.dealershipId as number, branchId: (o.branchId as number | null) ?? null });
const money = (v: unknown) => (v == null ? '0.00' : String(v));
/** The Sales Admin records payments; on an EMI order the Sales Manager does too. */
const canPay = (ctx: EntityCtx, o: Record<string, unknown>) => ctx.access.canIn(P.paymentsManage, targetOf(o)) || (!!o.emiMonths && ctx.access.canIn(P.emiManage, targetOf(o)));
const INSTALMENT_FROM_EMI = 'An EMI instalment is changed from the cheques in the EMI section (mark it pending or bounced there)';

/** The order's payments (oldest first) with its total, what has been received and the balance. */
export async function orderPayments(ctx: EntityCtx, orderId: number) {
  const o = await orders.findVisible(ctx, orderId);
  const rows = await ctx.tx.orderPayment.findMany({ where: { salesOrderId: orderId }, orderBy: [{ receivedOn: 'asc' }, { id: 'asc' }] });
  const users = await ctx.tx.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdById).filter((x): x is number => x != null))] } }, select: { id: true, fullName: true } });
  const nameOf = new Map(users.map((u) => [u.id, u.fullName]));
  const received = rows.reduce((sum, r) => addMoney(sum, money(r.amount)), '0.00');
  const total = money(o.totalAmount);
  return {
    total,
    received,
    balance: subMoney(total, received),
    items: rows.map((r) => ({
      id: r.id,
      kind: r.kind as 'booking',
      amount: money(r.amount),
      instrument: r.instrument as 'pay_order',
      reference: r.reference,
      bank: r.bank,
      // Dates come back as 'YYYY-MM-DD' text (see db/resultExtension).
      receivedOn: String(r.receivedOn).slice(0, 10),
      paidOn: r.paidOn ? String(r.paidOn).slice(0, 10) : null,
      note: r.note,
      createdAt: r.createdAt,
      createdByName: r.createdById ? (nameOf.get(r.createdById) ?? null) : null,
    })),
  };
}

/** CPR: the day the tax was paid at the bank (never in the future); other payments have none. */
const paidOnOf = (input: { kind: string; paidOn?: string | null }) => (input.kind === 'cpr' && input.paidOn ? new Date(`${input.paidOn}T00:00:00Z`) : null);
function assertPaidOn(input: { kind: string; paidOn?: string | null }) {
  if (input.kind === 'cpr' && input.paidOn && input.paidOn > pakistanToday()) {
    throw validationError([{ in: 'body', path: 'paidOn', message: 'The payment date cannot be in the future' }]);
  }
}

/** What has been received against an order (for the clearance check). */
async function receivedOn(ctx: EntityCtx, orderId: number) {
  const rows = await ctx.tx.orderPayment.findMany({ where: { salesOrderId: orderId }, select: { amount: true } });
  return rows.reduce((sum, r) => addMoney(sum, money(r.amount)), '0.00');
}

export async function addOrderPayment(ctx: EntityCtx, orderId: number, input: z.output<typeof OrderPaymentCreate>) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  if (!canPay(ctx, o)) throw forbidden('Only the Sales Admin records payments');
  if (o.status === 'cancelled') throw conflict('This order is cancelled');
  if (input.kind === 'installment') throw conflict('EMI instalments are recorded by marking their cheque realized in the EMI section');
  if (input.receivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The payment date cannot be in the future' }]);
  assertPaidOn(input);
  const after = addMoney(await receivedOn(ctx, orderId), input.amount);
  if (cmpMoney(after, money(o.totalAmount)) > 0) {
    throw validationError([{ in: 'body', path: 'amount', message: `More than the order total (${money(o.totalAmount)}): check the amount` }]);
  }
  const row = await ctx.tx.orderPayment.create({
    data: {
      dealershipId: o.dealershipId as number,
      salesOrderId: orderId,
      kind: input.kind,
      amount: input.amount,
      instrument: input.instrument,
      reference: input.reference ?? null,
      bank: input.bank ?? null,
      receivedOn: new Date(`${input.receivedOn}T00:00:00Z`),
      paidOn: paidOnOf(input),
      note: input.note ?? null,
      createdById: ctx.access.userId,
    },
    select: { id: true },
  });
  await ctx.audit({
    entityType: 'sales.order',
    entityId: orderId,
    action: 'payment.add',
    ...targetOf(o),
    changes: { paymentId: row.id, kind: input.kind, amount: input.amount, instrument: input.instrument, reference: input.reference ?? null },
  });
  return orderPayments(ctx, orderId);
}

/** The most the Sales Admin may clear with one click (the last few rupees left over on an order). */
export const SMALL_BALANCE_MAX = '5.00';

/**
 * Sales Admin: clear a balance of Rs 1 to 5 in one click. No money is recorded as received: the order total comes down by
 * that amount (it shows as a discount on the order and in the history), so the order is fully paid.
 */
export async function clearSmallBalance(ctx: EntityCtx, orderId: number) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  if (!ctx.access.canIn(P.paymentsManage, targetOf(o))) throw forbidden('Only the Sales Admin records payments');
  if (o.status === 'cancelled') throw conflict('This order is cancelled');
  const balance = subMoney(money(o.totalAmount), await receivedOn(ctx, orderId));
  if (cmpMoney(balance, '0') <= 0) throw conflict('There is no balance due on this order');
  if (cmpMoney(balance, SMALL_BALANCE_MAX) > 0) throw conflict(`The balance is Rs ${balance}: only a balance of Rs 5 or less is cleared this way. Record the payment instead.`);
  await ctx.tx.salesOrder.update({
    where: { id: orderId },
    data: { totalAmount: subMoney(money(o.totalAmount), balance), discount: addMoney(money(o.discount), balance) },
    select: { id: true },
  });
  await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'payment.clear_balance', ...targetOf(o), changes: { cleared: balance, totalBefore: money(o.totalAmount) } });
  return orderPayments(ctx, orderId);
}

/** Sales Admin: correct a payment (amount, date, instrument, reference, bank, note). A reason is required and is kept in the history. */
export async function updateOrderPayment(ctx: EntityCtx, orderId: number, paymentId: number, input: z.output<typeof OrderPaymentUpdate>) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  if (!canPay(ctx, o)) throw forbidden('Only the Sales Admin changes payments');
  if (o.status === 'cancelled') throw conflict('This order is cancelled');
  const p = await ctx.tx.orderPayment.findFirst({ where: { id: paymentId, salesOrderId: orderId } });
  if (!p) throw notFound('Payment');
  if (p.kind === 'installment' || input.kind === 'installment') throw conflict(INSTALMENT_FROM_EMI);
  if (input.receivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The payment date cannot be in the future' }]);
  assertPaidOn(input);
  const others = subMoney(await receivedOn(ctx, orderId), money(p.amount));
  if (cmpMoney(addMoney(others, input.amount), money(o.totalAmount)) > 0) {
    throw validationError([{ in: 'body', path: 'amount', message: `More than the order total (${money(o.totalAmount)}): check the amount` }]);
  }
  await ctx.tx.orderPayment.update({
    where: { id: paymentId },
    data: {
      kind: input.kind,
      amount: input.amount,
      instrument: input.instrument,
      reference: input.reference ?? null,
      bank: input.bank ?? null,
      receivedOn: new Date(`${input.receivedOn}T00:00:00Z`),
      paidOn: paidOnOf(input),
      note: input.note ?? null,
    },
    select: { id: true },
  });
  await ctx.audit({
    entityType: 'sales.order',
    entityId: orderId,
    action: 'payment.edit',
    ...targetOf(o),
    changes: {
      paymentId,
      reason: input.reason,
      amount: { from: money(p.amount), to: input.amount },
      instrument: { from: p.instrument, to: input.instrument },
      reference: { from: p.reference, to: input.reference ?? null },
      bank: { from: p.bank, to: input.bank ?? null },
      receivedOn: { from: String(p.receivedOn).slice(0, 10), to: input.receivedOn },
    },
  });
  return orderPayments(ctx, orderId);
}

export async function removeOrderPayment(ctx: EntityCtx, orderId: number, paymentId: number) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  if (!canPay(ctx, o)) throw forbidden('Only the Sales Admin records payments');
  const p = await ctx.tx.orderPayment.findFirst({ where: { id: paymentId, salesOrderId: orderId } });
  if (!p) throw notFound('Payment');
  if (p.kind === 'installment') throw conflict(INSTALMENT_FROM_EMI);
  await ctx.tx.orderPayment.delete({ where: { id: paymentId } });
  await ctx.audit({
    entityType: 'sales.order',
    entityId: orderId,
    action: 'payment.remove',
    ...targetOf(o),
    changes: { paymentId, kind: p.kind, amount: money(p.amount) },
  });
  return orderPayments(ctx, orderId);
}

/** The booking amount taken at conversion becomes the order's first payment when the order is raised. */
export async function recordBookingPayment(
  ctx: EntityCtx,
  order: { id: number; dealershipId: number },
  booking: { amount: string; instrument: string | null; reference: string | null; bank: string | null; full?: boolean; emi?: boolean },
) {
  if (cmpMoney(booking.amount, '0') <= 0) return;
  await ctx.tx.orderPayment.create({
    data: {
      dealershipId: order.dealershipId,
      salesOrderId: order.id,
      // Paid in full at conversion: the final payment; otherwise the booking amount.
      kind: booking.emi ? 'down_payment' : booking.full ? 'final' : 'booking',
      amount: booking.amount,
      instrument: booking.instrument ?? 'pay_order',
      reference: booking.reference,
      bank: booking.bank,
      receivedOn: new Date(`${pakistanToday()}T00:00:00Z`),
      note: booking.emi ? 'EMI down payment (at conversion)' : booking.full ? 'Full payment (at conversion)' : 'Booking amount (at conversion)',
      createdById: ctx.access.userId,
    },
  });
}

// ---- Delivery clearance ---------------------------------------------------------------------
/** Delivery Team: ask the Sales Admin to confirm everything is clear for this car (payments). */
export async function requestClearance(ctx: EntityCtx, orderId: number, input: z.output<typeof ClearanceRequestBody>) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  if (!ctx.access.canIn(P.deliveriesComplete, targetOf(o)) && !ctx.access.canIn(P.deliveriesSchedule, targetOf(o))) throw forbidden();
  if (o.status !== 'approved') throw conflict('The order has to be booked first');
  if (o.clearanceStatus === 'requested') throw conflict('Clearance is already requested; the Sales Admin will check it');
  if (o.clearanceStatus === 'approved') throw conflict('This car is already cleared for delivery');
  const car = o.vehicleId ? await ctx.tx.vehicle.findFirst({ where: { id: o.vehicleId as number }, select: { status: true } }) : null;
  if (!car || !['received', 'ready_for_delivery'].includes(car.status)) throw conflict('The car has to be received at the dealership first');
  await ctx.tx.salesOrder.update({
    where: { id: orderId },
    data: {
      clearanceStatus: 'requested',
      clearanceRequestedAt: new Date(),
      clearanceRequestedById: ctx.access.userId,
      clearanceRequestNote: input.note ?? null,
      clearanceDecidedAt: null,
      clearanceDecidedById: null,
      clearanceDecisionNote: null,
    },
  });
  await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'clearance.request', ...targetOf(o), changes: { note: input.note ?? null } });
  return orders.get(ctx, orderId);
}

/** Sales Admin: approve (everything is clear: the full amount received) or reject with a reason. */
export async function decideClearance(ctx: EntityCtx, orderId: number, input: z.output<typeof ClearanceDecisionBody>) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  if (!ctx.access.canIn(P.ordersClear, targetOf(o))) throw forbidden('Only the Sales Admin clears cars for delivery');
  if (o.clearanceStatus !== 'requested') throw conflict('There is no clearance request to decide');
  if (input.approve && o.emiMonths) {
    // EMI: the down payment, both TPL pay orders and every cheque number are in (the cheques are realized month by month).
    const missing = await emiMissing(ctx, o);
    if (missing) throw conflict(`EMI is not complete: ${missing.join('; ')}`);
  } else if (input.approve) {
    const balance = subMoney(money(o.totalAmount), await receivedOn(ctx, orderId));
    if (cmpMoney(balance, '0') > 0) throw conflict(`Payment is not clear: balance Rs ${balance} is still due. Record the payments first, or reject the request.`);
  } else if (!input.note) {
    throw validationError([{ in: 'body', path: 'note', message: 'Say what is not clear (e.g. balance payment pending)' }]);
  }
  await ctx.tx.salesOrder.update({
    where: { id: orderId },
    data: {
      clearanceStatus: input.approve ? 'approved' : 'rejected',
      clearanceDecidedAt: new Date(),
      clearanceDecidedById: ctx.access.userId,
      clearanceDecisionNote: input.note ?? null,
    },
  });
  await ctx.audit({
    entityType: 'sales.order',
    entityId: orderId,
    action: input.approve ? 'clearance.approve' : 'clearance.reject',
    ...targetOf(o),
    changes: { note: input.note ?? null },
  });
  return orders.get(ctx, orderId);
}

/**
 * Handing over needs the payments to be clear: either the Sales Admin cleared the car, or the order is fully paid
 * (everything received), in which case there is nothing to check and no request is needed.
 */
export async function assertCleared(ctx: EntityCtx, o: Record<string, unknown>) {
  if (o.clearanceStatus === 'approved') return;
  if (o.emiMonths) {
    const missing = await emiMissing(ctx, o);
    if (!missing) return;
    throw conflict(`EMI is not complete for delivery: ${missing.join('; ')}`);
  }
  const received = await receivedOn(ctx, o.id as number);
  if (cmpMoney(received, '0') > 0 && cmpMoney(subMoney(money(o.totalAmount), received), '0') <= 0) return;
  throw conflict(
    o.clearanceStatus === 'requested'
      ? 'Waiting for the Sales Admin to clear this car for delivery (payments)'
      : 'Request delivery clearance from the Sales Admin first: the car is handed over only once all payments are clear',
  );
}
