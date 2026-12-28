/**
 * The money received on a PPF voucher. What was paid with the voucher stays on it (advance_paid, entered by whoever
 * created it); each later payment is its own line with who recorded it. The salesperson, a manager and the PPF team
 * (e.g. when the customer brings the car) can record one; only a manager removes a wrong entry.
 */
import type { EntityCtx } from '../../../entity/types';
import { forbidden, notFound, validationError } from '../../../lib/errors';
import { pakistanToday } from '../../../lib/dates';
import { addMoney, subMoney } from '../../../lib/money';
import type { z } from '../../../lib/zod';
import { ppfForms } from '../entities';
import { SalesPerm as P } from '../permissions';
import type { PpfPaymentCreate } from '../schemas';

async function open(ctx: EntityCtx, formId: number) {
  const form = await ppfForms.findVisible(ctx, formId);
  const dealershipId = form.dealershipId as number;
  const holds = (code: string) => ctx.access.grantsFor(code).some((g) => g.dealershipId === null || g.dealershipId === dealershipId);
  const own = Number(form.ownerId) === ctx.access.userId || Number(form.createdById) === ctx.access.userId;
  const canAdd = holds(P.ppfSlots) || holds(P.ppfUpdate) || (own && holds(P.ppfUpdateOwn));
  const canRemove = holds(P.ppfUpdate) && !(holds(P.ppfSlots) && !holds(P.leadsViewAll));
  return { form, dealershipId, canAdd, canRemove };
}

/** What the customer still owes on a voucher (the caller has checked the right to see it). */
export async function ppfBalance(ctx: Pick<EntityCtx, 'tx'>, formId: number) {
  const form = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId }, select: { totalAmount: true, advancePaid: true } });
  const later = await ctx.tx.ppfPayment.findMany({ where: { ppfFormId: formId }, select: { amount: true } });
  return Number(subMoney(String(form.totalAmount), addMoney(String(form.advancePaid ?? '0'), ...later.map((p) => String(p.amount)))));
}

export async function getPpfPayments(ctx: EntityCtx, formId: number) {
  const { form, canAdd, canRemove } = await open(ctx, formId);
  const rows = await ctx.tx.ppfPayment.findMany({ where: { ppfFormId: formId }, orderBy: [{ receivedOn: 'asc' }, { id: 'asc' }] });
  const ids = [...new Set([...rows.map((r) => Number(r.createdById)), ...(form.createdById ? [Number(form.createdById)] : [])])];
  const users = ids.length ? await ctx.tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } }) : [];
  const name = new Map(users.map((u) => [Number(u.id), u.fullName]));
  const total = Number(form.totalAmount);
  const advance = Number(form.advancePaid);
  const received = advance + rows.reduce((n, r) => n + Number(r.amount), 0);
  return {
    formNo: form.formNo as string,
    customerName: (form.customerName as string | null) ?? null,
    total,
    advance,
    advanceByName: form.createdById ? (name.get(Number(form.createdById)) ?? null) : null,
    advanceOn: new Date(form.createdAt as string | Date).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }),
    received,
    balance: Math.max(0, Math.round((total - received) * 100) / 100),
    canAdd,
    canRemove,
    payments: rows.map((r) => ({
      id: Number(r.id),
      amount: Number(r.amount),
      method: r.method as 'cash',
      reference: r.reference,
      receivedOn: String(r.receivedOn).slice(0, 10),
      receivedByName: name.get(Number(r.createdById)) ?? null,
    })),
  };
}

export async function addPpfPayment(ctx: EntityCtx, formId: number, input: z.output<typeof PpfPaymentCreate>) {
  const { dealershipId, canAdd } = await open(ctx, formId);
  if (!canAdd) throw forbidden('You cannot record payments on this voucher');
  // One payment at a time on a voucher, so two people cannot both take the same balance.
  await ctx.tx.$executeRaw`select pg_advisory_xact_lock(${7002}::int, ${formId}::int)`;
  const now = await getPpfPayments(ctx, formId);
  if (input.amount > now.balance) throw validationError([{ in: 'body', path: 'amount', message: `Only PKR ${now.balance.toLocaleString('en-US')} is still due` }]);
  if (input.receivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The date cannot be in the future' }]);
  await ctx.tx.ppfPayment.create({
    data: { dealershipId, ppfFormId: formId, amount: input.amount, method: input.method, reference: input.reference ?? null, receivedOn: new Date(`${input.receivedOn}T00:00:00Z`), createdById: ctx.access.userId },
    select: { id: true },
  });
  await ctx.audit({ entityType: 'sales.ppf_form', entityId: formId, action: 'payment_received', dealershipId, branchId: null, changes: { amount: input.amount, method: input.method, reference: input.reference ?? null } });
  return getPpfPayments(ctx, formId);
}

export async function removePpfPayment(ctx: EntityCtx, formId: number, paymentId: number) {
  const { dealershipId, canRemove } = await open(ctx, formId);
  if (!canRemove) throw forbidden('Only a Manager removes a recorded payment');
  await ctx.tx.$executeRaw`select pg_advisory_xact_lock(${7002}::int, ${formId}::int)`;
  const p = await ctx.tx.ppfPayment.findUnique({ where: { id: paymentId } });
  if (!p || Number(p.ppfFormId) !== formId) throw notFound('Payment not found');
  await ctx.tx.ppfPayment.delete({ where: { id: paymentId } });
  await ctx.audit({ entityType: 'sales.ppf_form', entityId: formId, action: 'payment_removed', dealershipId, branchId: null, changes: { amount: Number(p.amount), method: p.method } });
  return getPpfPayments(ctx, formId);
}
