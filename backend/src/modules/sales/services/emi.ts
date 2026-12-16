/**
 * EMI (Easy Drive, Jetour Dashing and X70 Plus): the customer pays
 *   Step 1  the down payment (advance, WHT, freight, admin charges): a pay order to United Motors, recorded as an
 *           ordinary order payment (kind down_payment);
 *   Step 3  vehicle insurance & tracker: a pay order to TPL Insurance Ltd WTO PTF;
 *   Step 4  guarantee & security (insurance guarantee + cash margin): a pay order to TPL Insurance Ltd;
 * and gives one cheque per month (12 / 18 / 24). The order total is the car money only: the down payment plus every
 * instalment; the TPL pay orders are kept apart. A cheque marked realized becomes an order payment, so the balance
 * comes down month by month. The car can be handed over once the down payment, both pay orders and every cheque
 * number are in (the cheques need not be realized yet).
 */
import type { EntityCtx } from '../../../entity/types';
import { conflict, forbidden, notFound, validationError } from '../../../lib/errors';
import { pakistanToday } from '../../../lib/dates';
import type { z } from '../../../lib/zod';
import type { EmiChequeStatusBody, EmiInstallmentsBody, EmiOrdersQuery, EmiPayOrderBody, EmiPlanCreate, EmiPlanListQuery, EmiPlanUpdate, EmiScheduleBody } from '../emiSchemas';
import { orders } from '../entities';
import { SalesPerm as P } from '../permissions';

const num = (v: unknown) => (v == null ? 0 : Number(v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const day = (v: unknown) => (v == null ? null : String(v).slice(0, 10));
const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const targetOf = (o: Record<string, unknown>) => ({ dealershipId: o.dealershipId as number, branchId: (o.branchId as number | null) ?? null });

const FIGURES = ['exDealershipPrice', 'downPaymentPct', 'advanceAmount', 'wht', 'freight', 'adminCharges', 'monthlyInstallment', 'deferredAmount', 'vehicleInsurance', 'trackerCharges', 'insuranceGuarantee', 'cashMargin'] as const;
type Figures = { months: number } & Record<(typeof FIGURES)[number], number>;
export type EmiTerms = Figures & ReturnType<typeof planTotals> & { planId: number; modelName: string };

/** What the figures add up to (see the plan PDFs): the down payment, the car total, the two TPL pay orders, the last cheque. */
export function planTotals(f: Figures) {
  const downPaymentTotal = round2(f.advanceAmount + f.wht + f.freight + f.adminCharges);
  return {
    downPaymentTotal,
    carTotal: round2(downPaymentTotal + f.deferredAmount),
    tplInsuranceTotal: round2(f.vehicleInsurance + f.trackerCharges),
    tplGuaranteeTotal: round2(f.insuranceGuarantee + f.cashMargin),
    lastInstallment: round2(f.deferredAmount - f.monthlyInstallment * (f.months - 1)),
  };
}

function figuresOf(p: Record<string, unknown>): Figures {
  const out = { months: Number(p.months) } as Figures;
  for (const k of FIGURES) out[k] = num(p[k]);
  return out;
}

async function modelNames(ctx: EntityCtx, ids: number[]) {
  const ms = ids.length ? await ctx.tx.vehicleModel.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, name: true } }) : [];
  return new Map(ms.map((m) => [Number(m.id), m.name]));
}

function planOut(p: Record<string, unknown>, modelName: string) {
  const f = figuresOf(p);
  return { id: Number(p.id), dealershipId: Number(p.dealershipId), modelId: Number(p.modelId), modelName, ...f, ...planTotals(f), isActive: Boolean(p.isActive) };
}

// ---- The plan list -------------------------------------------------------------------------
export async function listEmiPlans(ctx: EntityCtx, q: z.output<typeof EmiPlanListQuery>) {
  const rows = await ctx.tx.emiPlan.findMany({
    where: { dealershipId: q.dealershipId, ...(q.modelId ? { modelId: q.modelId } : {}), ...(q.activeOnly === 'true' ? { isActive: true } : {}) },
    orderBy: [{ modelId: 'asc' }, { months: 'asc' }],
  });
  const names = await modelNames(ctx, rows.map((r) => Number(r.modelId)));
  return { items: rows.map((r) => planOut(r as unknown as Record<string, unknown>, names.get(Number(r.modelId)) ?? '')) };
}

function assertPlanFigures(f: Figures) {
  if (f.monthlyInstallment * (f.months - 1) > f.deferredAmount) {
    throw validationError([{ in: 'body', path: 'monthlyInstallment', message: 'The instalments come to more than the deferred amount: check the monthly instalment' }]);
  }
}

export async function createEmiPlan(ctx: EntityCtx, input: z.output<typeof EmiPlanCreate>) {
  if (!ctx.access.canIn(P.emiManage, { dealershipId: input.dealershipId, branchId: null })) throw forbidden('Only the Sales Admin or Manager keeps the EMI plans');
  assertPlanFigures(input);
  const same = await ctx.tx.emiPlan.findFirst({ where: { dealershipId: input.dealershipId, modelId: input.modelId, months: input.months }, select: { id: true } });
  if (same) throw conflict(`This model already has a ${input.months}-month plan: change that one`);
  const row = await ctx.tx.emiPlan.create({ data: { ...input, createdById: ctx.access.userId, updatedById: ctx.access.userId } });
  await ctx.audit({ entityType: 'sales.emi_plan', entityId: Number(row.id), action: 'create', dealershipId: input.dealershipId, changes: input });
  const names = await modelNames(ctx, [input.modelId]);
  return planOut(row as unknown as Record<string, unknown>, names.get(input.modelId) ?? '');
}

export async function updateEmiPlan(ctx: EntityCtx, id: number, input: z.output<typeof EmiPlanUpdate>) {
  const p = await ctx.tx.emiPlan.findFirst({ where: { id } });
  if (!p) throw notFound('EMI plan');
  if (!ctx.access.canIn(P.emiManage, { dealershipId: Number(p.dealershipId), branchId: null })) throw forbidden('Only the Sales Admin or Manager keeps the EMI plans');
  const next = { ...figuresOf(p as unknown as Record<string, unknown>), ...input };
  assertPlanFigures(next);
  if (input.months !== undefined && input.months !== p.months) {
    const same = await ctx.tx.emiPlan.findFirst({ where: { dealershipId: p.dealershipId, modelId: p.modelId, months: input.months, id: { not: id } }, select: { id: true } });
    if (same) throw conflict(`This model already has a ${input.months}-month plan`);
  }
  const row = await ctx.tx.emiPlan.update({ where: { id }, data: { ...input, updatedById: ctx.access.userId } });
  await ctx.audit({ entityType: 'sales.emi_plan', entityId: id, action: 'update', dealershipId: Number(p.dealershipId), changes: input });
  const names = await modelNames(ctx, [Number(p.modelId)]);
  return planOut(row as unknown as Record<string, unknown>, names.get(Number(p.modelId)) ?? '');
}

/** An active plan for this model at this dealership (conversion and putting an order on EMI). */
export async function activePlan(ctx: EntityCtx, planId: number, dealershipId: number, modelId: number, path = 'emiPlanId') {
  const p = await ctx.tx.emiPlan.findFirst({ where: { id: planId, dealershipId } });
  if (!p || !p.isActive) throw validationError([{ in: 'body', path, message: 'Choose one of the EMI plans' }]);
  if (Number(p.modelId) !== modelId) throw validationError([{ in: 'body', path, message: 'This EMI plan is for another model' }]);
  return p;
}

export async function termsOfPlan(ctx: EntityCtx, plan: Record<string, unknown>): Promise<EmiTerms> {
  const f = figuresOf(plan);
  const names = await modelNames(ctx, [Number(plan.modelId)]);
  return { planId: Number(plan.id), modelName: names.get(Number(plan.modelId)) ?? '', ...f, ...planTotals(f) };
}

// ---- An order on EMI ---------------------------------------------------------------------
/**
 * Puts the order on the plan: its terms are copied onto it, the order total becomes the car money (down payment + every
 * instalment; any discount still comes off), and the two TPL pay orders and the cheques are laid out (dates come later).
 */
export async function applyEmiPlan(ctx: EntityCtx, o: Record<string, unknown>, plan: Record<string, unknown>) {
  const orderId = Number(o.id);
  const terms = await termsOfPlan(ctx, plan);
  const total = round2(terms.carTotal - num(o.discount));
  const received = await ctx.tx.orderPayment.aggregate({ where: { salesOrderId: orderId }, _sum: { amount: true } });
  if (num(received._sum.amount) > total) throw conflict(`More is already received (Rs ${num(received._sum.amount).toLocaleString('en-US')}) than this plan's total (Rs ${total.toLocaleString('en-US')})`);
  await ctx.tx.salesOrder.update({
    where: { id: orderId },
    data: { emiPlanId: terms.planId, emiMonths: terms.months, emiTerms: terms, unitPrice: String(terms.carTotal), totalAmount: String(total), updatedById: ctx.access.userId },
    select: { id: true },
  });
  await ctx.tx.emiPayment.deleteMany({ where: { salesOrderId: orderId } });
  const base = { dealershipId: Number(o.dealershipId), salesOrderId: orderId, createdById: ctx.access.userId, updatedById: ctx.access.userId };
  await ctx.tx.emiPayment.createMany({
    data: [
      { ...base, kind: 'tpl_insurance', seq: 1, amount: String(terms.tplInsuranceTotal), instrument: 'pay_order' },
      { ...base, kind: 'tpl_guarantee', seq: 1, amount: String(terms.tplGuaranteeTotal), instrument: 'pay_order' },
      ...Array.from({ length: terms.months }, (_, i) => ({
        ...base,
        kind: 'installment',
        seq: i + 1,
        amount: String(i === terms.months - 1 ? terms.lastInstallment : terms.monthlyInstallment),
        instrument: 'cheque',
      })),
    ],
  });
  if (o.leadId) await ctx.tx.lead.update({ where: { id: Number(o.leadId) }, data: { paymentType: 'emi', emiPlanId: terms.planId, vehiclePrice: String(terms.carTotal) }, select: { id: true } });
  return terms;
}

function assertEmiManager(ctx: EntityCtx, o: Record<string, unknown>) {
  if (!ctx.access.canIn(P.emiManage, targetOf(o))) throw forbidden('Only the Sales Admin or Manager handles EMI orders');
}

async function emiOrder(ctx: EntityCtx, orderId: number, lock = false) {
  const o = await orders.findVisible(ctx, orderId, { lock });
  if (!o.emiMonths) throw conflict('This order is not on EMI');
  return o;
}

/** Sales Admin / Manager: put an order on an EMI plan (or move it to another plan while no cheque is realized). */
export async function setOrderEmi(ctx: EntityCtx, orderId: number, planId: number) {
  const o = await orders.findVisible(ctx, orderId, { lock: true });
  assertEmiManager(ctx, o);
  if (o.status === 'cancelled' || o.status === 'delivered') throw conflict(`The order is ${o.status as string}`);
  const realized = await ctx.tx.emiPayment.count({ where: { salesOrderId: orderId, kind: 'installment', status: 'realized' } });
  if (realized) throw conflict('Cheques of this order are already realized: its plan can no longer be changed');
  const plan = await activePlan(ctx, planId, Number(o.dealershipId), Number(o.modelId), 'planId');
  const terms = await applyEmiPlan(ctx, o, plan as unknown as Record<string, unknown>);
  await ctx.audit({
    entityType: 'sales.order',
    entityId: orderId,
    action: 'emi.set',
    ...targetOf(o),
    changes: { planId, months: terms.months, total: { from: String(o.totalAmount), to: terms.carTotal - num(o.discount) } },
  });
  return orderEmi(ctx, orderId);
}

type EmiRow = Awaited<ReturnType<EntityCtx['tx']['emiPayment']['findMany']>>[number];
const rowOut = (r: EmiRow) => ({
  id: Number(r.id),
  kind: r.kind as 'installment',
  seq: r.seq,
  amount: num(r.amount),
  dueOn: day(r.dueOn),
  instrument: r.instrument,
  reference: r.reference,
  bank: r.bank,
  receivedOn: day(r.receivedOn),
  status: r.status as 'pending',
  note: r.note,
});

/** What is still missing before the car can be handed over (empty: ready). */
function readiness(terms: EmiTerms, downReceived: number, rows: EmiRow[]) {
  const missing: string[] = [];
  if (downReceived < terms.downPaymentTotal) missing.push(`Down payment (Step 1): Rs ${downReceived.toLocaleString('en-US')} of Rs ${terms.downPaymentTotal.toLocaleString('en-US')} received`);
  if (!rows.find((r) => r.kind === 'tpl_insurance')?.reference) missing.push('Step 3 pay order (vehicle insurance & tracker, TPL Insurance Ltd WTO PTF)');
  if (!rows.find((r) => r.kind === 'tpl_guarantee')?.reference) missing.push('Step 4 pay order (guarantee & security, TPL Insurance Ltd)');
  const cheques = rows.filter((r) => r.kind === 'installment');
  const noNo = cheques.filter((r) => !r.reference).length;
  if (noNo) missing.push(`${noNo} of ${cheques.length} cheque numbers not entered`);
  const noDate = cheques.filter((r) => !r.dueOn).length;
  if (noDate) missing.push('Cheque dates not set (choose the first cheque date)');
  return missing;
}

async function downReceivedOf(ctx: EntityCtx, orderId: number) {
  const s = await ctx.tx.orderPayment.aggregate({ where: { salesOrderId: orderId, kind: { not: 'installment' } }, _sum: { amount: true } });
  return num(s._sum.amount);
}

/** For the delivery gate: null when the EMI order is ready to be handed over, else what is missing. */
export async function emiMissing(ctx: EntityCtx, o: Record<string, unknown>) {
  const orderId = Number(o.id);
  const rows = await ctx.tx.emiPayment.findMany({ where: { salesOrderId: orderId } });
  const missing = readiness(o.emiTerms as EmiTerms, await downReceivedOf(ctx, orderId), rows);
  return missing.length ? missing : null;
}

export async function orderEmi(ctx: EntityCtx, orderId: number) {
  const o = await emiOrder(ctx, orderId);
  const terms = o.emiTerms as EmiTerms;
  const rows = await ctx.tx.emiPayment.findMany({ where: { salesOrderId: orderId }, orderBy: [{ kind: 'asc' }, { seq: 'asc' }] });
  const downPaymentReceived = await downReceivedOf(ctx, orderId);
  const missing = readiness(terms, downPaymentReceived, rows);
  const installments = rows.filter((r) => r.kind === 'installment');
  return {
    orderId,
    orderNo: o.orderNo as string,
    terms,
    downPaymentReceived,
    payOrders: rows.filter((r) => r.kind !== 'installment').sort((a, b) => (a.kind === 'tpl_insurance' ? -1 : 1) - (b.kind === 'tpl_insurance' ? -1 : 1)).map(rowOut),
    installments: installments.map(rowOut),
    realizedAmount: round2(installments.filter((r) => r.status === 'realized').reduce((s, r) => s + num(r.amount), 0)),
    ready: missing.length === 0,
    missing,
    canManage: ctx.access.canIn(P.emiManage, targetOf(o)),
  };
}

/** Steps 3 and 4: the TPL pay order's number, bank, date and amount. */
export async function recordEmiPayOrder(ctx: EntityCtx, orderId: number, input: z.output<typeof EmiPayOrderBody>) {
  const o = await emiOrder(ctx, orderId, true);
  assertEmiManager(ctx, o);
  if (o.status === 'cancelled') throw conflict('This order is cancelled');
  if (input.receivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The pay order date cannot be in the future' }]);
  const row = await ctx.tx.emiPayment.findFirst({ where: { salesOrderId: orderId, kind: input.kind, seq: 1 } });
  if (!row) throw notFound('Pay order');
  await ctx.tx.emiPayment.update({
    where: { id: row.id },
    data: { amount: String(input.amount), instrument: input.instrument, reference: input.reference, bank: input.bank, receivedOn: asDate(input.receivedOn), status: 'realized', note: input.note, updatedById: ctx.access.userId },
  });
  await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'emi.pay_order', ...targetOf(o), changes: { kind: input.kind, amount: input.amount, reference: input.reference, bank: input.bank, receivedOn: input.receivedOn } });
  return orderEmi(ctx, orderId);
}

/** A pay order recorded by mistake: back to not received. */
export async function clearEmiPayOrder(ctx: EntityCtx, orderId: number, kind: 'tpl_insurance' | 'tpl_guarantee') {
  const o = await emiOrder(ctx, orderId, true);
  assertEmiManager(ctx, o);
  const row = await ctx.tx.emiPayment.findFirst({ where: { salesOrderId: orderId, kind, seq: 1 } });
  if (!row) throw notFound('Pay order');
  const terms = o.emiTerms as EmiTerms;
  await ctx.tx.emiPayment.update({
    where: { id: row.id },
    data: { amount: String(kind === 'tpl_insurance' ? terms.tplInsuranceTotal : terms.tplGuaranteeTotal), reference: null, bank: null, receivedOn: null, status: 'pending', note: null, updatedById: ctx.access.userId },
  });
  await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'emi.pay_order_clear', ...targetOf(o), changes: { kind, reference: row.reference } });
  return orderEmi(ctx, orderId);
}

/** The same day of the month, k months on (the 31st falls on the month's last day in a shorter month). */
export function addMonths(iso: string, k: number) {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + k, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** The first cheque's date: the others fall on the same day of each following month. */
export async function setEmiSchedule(ctx: EntityCtx, orderId: number, input: z.output<typeof EmiScheduleBody>) {
  const o = await emiOrder(ctx, orderId, true);
  assertEmiManager(ctx, o);
  if (o.status === 'cancelled') throw conflict('This order is cancelled');
  const cheques = await ctx.tx.emiPayment.findMany({ where: { salesOrderId: orderId, kind: 'installment' }, orderBy: { seq: 'asc' } });
  for (const c of cheques) {
    await ctx.tx.emiPayment.update({ where: { id: c.id }, data: { dueOn: asDate(addMonths(input.firstDueOn, c.seq - 1)), updatedById: ctx.access.userId }, select: { id: true } });
  }
  await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'emi.schedule', ...targetOf(o), changes: { firstDueOn: input.firstDueOn, cheques: cheques.length } });
  return orderEmi(ctx, orderId);
}

/** The cheque numbers (and bank, or a date moved) typed in for the instalments. */
export async function updateEmiInstallments(ctx: EntityCtx, orderId: number, input: z.output<typeof EmiInstallmentsBody>) {
  const o = await emiOrder(ctx, orderId, true);
  assertEmiManager(ctx, o);
  if (o.status === 'cancelled') throw conflict('This order is cancelled');
  const cheques = await ctx.tx.emiPayment.findMany({ where: { salesOrderId: orderId, kind: 'installment' } });
  const byId = new Map(cheques.map((c) => [Number(c.id), c]));
  const changed: Record<string, unknown>[] = [];
  for (const it of input.items) {
    const c = byId.get(it.id);
    if (!c) throw validationError([{ in: 'body', path: 'items', message: 'A cheque that is not on this order' }]);
    const dueOn = it.dueOn === undefined ? undefined : it.dueOn;
    if (c.reference === it.reference && c.bank === it.bank && (dueOn === undefined || day(c.dueOn) === dueOn)) continue;
    await ctx.tx.emiPayment.update({
      where: { id: c.id },
      data: { reference: it.reference, bank: it.bank, ...(dueOn !== undefined ? { dueOn: dueOn ? asDate(dueOn) : null } : {}), updatedById: ctx.access.userId },
      select: { id: true },
    });
    // A realized cheque is also an order payment: keep its number in step.
    if (c.orderPaymentId) await ctx.tx.orderPayment.updateMany({ where: { id: c.orderPaymentId }, data: { reference: it.reference, bank: it.bank } });
    changed.push({ seq: c.seq, reference: { from: c.reference, to: it.reference }, ...(dueOn !== undefined ? { dueOn: { from: day(c.dueOn), to: dueOn } } : {}) });
  }
  if (changed.length) await ctx.audit({ entityType: 'sales.order', entityId: orderId, action: 'emi.cheques', ...targetOf(o), changes: { cheques: changed } });
  return orderEmi(ctx, orderId);
}

/** A cheque realized (it becomes an order payment), back to pending, or bounced. */
export async function setEmiChequeStatus(ctx: EntityCtx, orderId: number, installmentId: number, input: z.output<typeof EmiChequeStatusBody>) {
  const o = await emiOrder(ctx, orderId, true);
  assertEmiManager(ctx, o);
  if (o.status === 'cancelled') throw conflict('This order is cancelled');
  const c = await ctx.tx.emiPayment.findFirst({ where: { id: installmentId, salesOrderId: orderId, kind: 'installment' } });
  if (!c) throw notFound('Cheque');
  const months = Number(o.emiMonths);
  if (input.status === 'realized') {
    if (!c.reference) throw conflict('Enter the cheque number first');
    const on = input.realizedOn ?? pakistanToday();
    if (on > pakistanToday()) throw validationError([{ in: 'body', path: 'realizedOn', message: 'The day the cheque was realized cannot be in the future' }]);
    let paymentId = c.orderPaymentId;
    if (paymentId) {
      await ctx.tx.orderPayment.updateMany({ where: { id: paymentId }, data: { receivedOn: asDate(on) } });
    } else {
      const p = await ctx.tx.orderPayment.create({
        data: {
          dealershipId: Number(o.dealershipId),
          salesOrderId: orderId,
          kind: 'installment',
          amount: String(c.amount),
          instrument: 'cheque',
          reference: c.reference,
          bank: c.bank,
          receivedOn: asDate(on),
          note: `EMI instalment ${c.seq} of ${months}`,
          createdById: ctx.access.userId,
        },
        select: { id: true },
      });
      paymentId = p.id;
    }
    await ctx.tx.emiPayment.update({ where: { id: c.id }, data: { status: 'realized', receivedOn: asDate(on), orderPaymentId: paymentId, note: input.note ?? c.note, updatedById: ctx.access.userId } });
  } else {
    if (c.orderPaymentId) await ctx.tx.orderPayment.deleteMany({ where: { id: c.orderPaymentId } });
    await ctx.tx.emiPayment.update({ where: { id: c.id }, data: { status: input.status, receivedOn: null, orderPaymentId: null, note: input.note ?? c.note, updatedById: ctx.access.userId } });
  }
  await ctx.audit({
    entityType: 'sales.order',
    entityId: orderId,
    action: 'emi.cheque_status',
    ...targetOf(o),
    changes: { seq: c.seq, reference: c.reference, status: { from: c.status, to: input.status }, realizedOn: input.status === 'realized' ? (input.realizedOn ?? pakistanToday()) : null, note: input.note ?? null },
  });
  return orderEmi(ctx, orderId);
}

// ---- EMI orders (sidebar) and their report --------------------------------------------------
export async function listEmiOrders(ctx: EntityCtx, q: z.output<typeof EmiOrdersQuery>) {
  if (!ctx.access.canIn(P.emiManage, { dealershipId: q.dealershipId, branchId: null })) throw forbidden('Only the Sales Admin or Manager sees the EMI orders');
  const os = await ctx.tx.salesOrder.findMany({
    where: { dealershipId: q.dealershipId, emiMonths: { not: null }, status: { not: 'cancelled' } },
    orderBy: { createdAt: 'desc' },
  });
  const ids = os.map((o) => Number(o.id));
  const [customers, users, vehicles, payments, rows] = await Promise.all([
    ctx.tx.customer.findMany({ where: { id: { in: os.map((o) => o.customerId) } }, select: { id: true, fullName: true, mobile: true } }),
    ctx.tx.user.findMany({ where: { id: { in: os.map((o) => o.salespersonId) } }, select: { id: true, fullName: true } }),
    ctx.tx.vehicle.findMany({ where: { id: { in: os.map((o) => o.vehicleId).filter((x): x is NonNullable<typeof x> => x != null) } }, select: { id: true, status: true } }),
    ctx.tx.orderPayment.findMany({ where: { salesOrderId: { in: ids } }, select: { salesOrderId: true, kind: true, amount: true } }),
    ctx.tx.emiPayment.findMany({ where: { salesOrderId: { in: ids } }, orderBy: [{ seq: 'asc' }] }),
  ]);
  const cById = new Map(customers.map((c) => [Number(c.id), c]));
  const uById = new Map(users.map((u) => [Number(u.id), u.fullName]));
  const vById = new Map(vehicles.map((v) => [Number(v.id), v.status]));
  const today = pakistanToday();
  const month = today.slice(0, 7);
  const items = os.map((o) => {
    const id = Number(o.id);
    const terms = o.emiTerms as unknown as EmiTerms;
    const pays = payments.filter((p) => Number(p.salesOrderId) === id);
    const received = round2(pays.reduce((s, p) => s + num(p.amount), 0));
    const down = round2(pays.filter((p) => p.kind !== 'installment').reduce((s, p) => s + num(p.amount), 0));
    const mine = rows.filter((r) => Number(r.salesOrderId) === id);
    const cheques = mine.filter((r) => r.kind === 'installment');
    const next = cheques.find((r) => r.status !== 'realized');
    const c = cById.get(Number(o.customerId));
    return {
      orderId: id,
      orderNo: o.orderNo,
      pboNo: o.pboNo,
      customerName: c?.fullName ?? '',
      customerMobile: c?.mobile ?? null,
      salespersonName: uById.get(Number(o.salespersonId)) ?? null,
      modelName: terms.modelName,
      variant: o.variant,
      months: Number(o.emiMonths),
      monthlyInstallment: terms.monthlyInstallment,
      carTotal: num(o.totalAmount),
      downPaymentTotal: terms.downPaymentTotal,
      received,
      balance: round2(num(o.totalAmount) - received),
      status: o.status,
      vehicleStatus: o.vehicleId ? (vById.get(Number(o.vehicleId)) ?? null) : null,
      bookedOn: new Date(o.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }),
      ready: readiness(terms, down, mine).length === 0,
      chequesRealized: cheques.filter((r) => r.status === 'realized').length,
      chequesPending: cheques.filter((r) => r.status === 'pending').length,
      chequesBounced: cheques.filter((r) => r.status === 'bounced').length,
      chequesWithoutNo: cheques.filter((r) => !r.reference).length,
      nextDueOn: next ? day(next.dueOn) : null,
      nextDueAmount: next ? num(next.amount) : null,
      overdue: cheques.filter((r) => r.status !== 'realized' && r.dueOn && day(r.dueOn)! < today).length,
      installments: cheques.map((r) => ({ id: Number(r.id), seq: r.seq, dueOn: day(r.dueOn), amount: num(r.amount), reference: r.reference, status: r.status as 'pending' })),
      _thisMonth: cheques.filter((r) => day(r.dueOn)?.slice(0, 7) === month),
    };
  });
  const plans = new Map<string, { modelName: string; months: number; orders: number }>();
  for (const it of items) {
    const k = `${it.modelName}|${it.months}`;
    const p = plans.get(k) ?? { modelName: it.modelName, months: it.months, orders: 0 };
    p.orders += 1;
    plans.set(k, p);
  }
  const thisMonth = items.flatMap((i) => i._thisMonth);
  return {
    items: items.map(({ _thisMonth: _, ...rest }) => rest),
    summary: {
      orders: items.length,
      byPlan: [...plans.values()].sort((a, b) => a.modelName.localeCompare(b.modelName) || a.months - b.months),
      carTotal: round2(items.reduce((s, i) => s + i.carTotal, 0)),
      received: round2(items.reduce((s, i) => s + i.received, 0)),
      outstanding: round2(items.reduce((s, i) => s + Math.max(0, i.balance), 0)),
      dueThisMonth: thisMonth.length,
      dueThisMonthAmount: round2(thisMonth.reduce((s, r) => s + num(r.amount), 0)),
      realizedThisMonth: thisMonth.filter((r) => r.status === 'realized').length,
      overdue: items.reduce((s, i) => s + i.overdue, 0),
      bounced: items.reduce((s, i) => s + i.chequesBounced, 0),
    },
  };
}
