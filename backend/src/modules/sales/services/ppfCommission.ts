/**
 * The salesperson's commission on PPF sold. One record per voucher (sales.ppf_commission), made when the PPF team closes the
 * RO (vouchers delivered before RO closing existed: at the delivery). Its month is that day's and its amount follows the rates
 * of that day (../ppfCommissionRules); the column delivered_on holds that day. Reopening the RO voids an unpaid commission. It
 * belongs to the voucher's Sales Executive. Unpaid until Accounts, the Sales Manager or the System Admin mark it paid; a
 * correction of the voucher changes an unpaid commission, never a paid one. Only the System Admin takes a payment back.
 * Every payment and reversal stays in sales.ppf_commission_payment. Before the delivery the commission is only expected.
 */
import { randomUUID } from 'node:crypto';
import { query, type Tx } from '../../../db/client';
import { join, sql } from '../../../db/sql';
import type { EntityCtx, Row } from '../../../entity/types';
import { pakistanToday } from '../../../lib/dates';
import { conflict, forbidden, notFound, validationError } from '../../../lib/errors';
import { addMoney, cmpMoney, subMoney } from '../../../lib/money';
import type { z } from '../../../lib/zod';
import { CorePerm } from '../../core/permissions';
import { ppfLaterPayments, ppfSalesExecutives, ppfSalesStaff } from '../entities';
import { commissionStructure, NEW_RATES_FROM, PPF_COMMISSION_RATES, ppfCommissionOn, SETTLED_MONTH } from '../ppfCommissionRules';
import { SalesPerm as P } from '../permissions';
import type { PpfCommissionPayBody, PpfCommissionQuery, PpfCommissionReverseBody } from '../schemas';

const tidy = (name: string) => name.trim().replace(/\s+/g, ' ');
const clean = (name: string) => tidy(name).toLowerCase();
const day = (v: unknown) => String(v).slice(0, 10);
const money = (v: unknown) => String(v ?? '0');
const ENTITY = 'sales.ppf_commission';

/** The Sales Executive names offered at the start (set by the owner); older vouchers add none. */
const FIRST_NAMES = ['AQEEL', 'RAHEEL', 'REHAN HUSSAIN MINHAS'];
const NAMES_SINCE = new Date('2026-12-08T12:30:00Z');

/** What the attribution and the ledger need: no permissions, so scripts can use it too. */
export type LedgerCtx = Pick<EntityCtx, 'tx' | 'audit'>;
type CommissionRow = NonNullable<Awaited<ReturnType<Tx['ppfCommission']['findUnique']>>>;
export interface Holder {
  /** In capitals; null: nobody written on the voucher. */
  name: string | null;
  /** The staff member, when the name is certainly theirs. */
  userId: number | null;
  /** An Assistant Manager: no commission. */
  excluded: boolean;
}

/** Whose commission each voucher is: its Sales Executive, matched to the staff member where the name allows. */
export async function ppfCommissionHolders(ctx: Pick<EntityCtx, 'tx'>, vouchers: Row[]): Promise<Holder[]> {
  if (!vouchers.length) return [];
  const executives = await ppfSalesExecutives(ctx as EntityCtx, vouchers);
  // A typed name that is a staff member's full name, or their first name alone when only one has it, is that person.
  const staff = await ppfSalesStaff(ctx as EntityCtx);
  const personOf = (typed: string) => {
    const t = clean(typed);
    const full = staff.find((s) => clean(s) === t);
    if (full) return full;
    const first = staff.filter((s) => clean(s).split(' ')[0] === t);
    return first.length === 1 ? first[0]! : tidy(typed);
  };
  const users = await ctx.tx.user.findMany({ select: { id: true, fullName: true } });
  const idOf = (name: string) => {
    const same = users.filter((u) => clean(u.fullName) === clean(name));
    return same.length === 1 ? Number(same[0]!.id) : null;
  };
  // An Assistant Manager does not sell PPF for commission: what they enter is not part of the list.
  const held = await ctx.tx.userRole.findMany({ where: { role: { name: 'Assistant Manager' } }, select: { userId: true } });
  const managers = new Set(held.map((h) => Number(h.userId)));
  const notEarning = new Set(users.filter((u) => managers.has(Number(u.id))).map((u) => clean(u.fullName)));
  return executives.map((e) => {
    if (!e.name) return { name: null, userId: null, excluded: false };
    const name = personOf(e.name).toUpperCase();
    return { name, userId: e.userId ?? idOf(name), excluded: notEarning.has(clean(name)) };
  });
}

/** What the customer still owes on each voucher. */
async function balances(ctx: Pick<EntityCtx, 'tx'>, forms: Row[]) {
  const later = await ppfLaterPayments(ctx as EntityCtx, forms.map((f) => Number(f.id)));
  return new Map(forms.map((f) => [Number(f.id), subMoney(money(f.totalAmount), addMoney(money(f.advancePaid), later.get(Number(f.id)) ?? '0'))]));
}

/**
 * Makes the commission of a delivered voucher, or brings an unpaid one in line with the voucher (its discount or its Sales
 * Executive was corrected). A paid one is never touched. The caller holds the voucher's row lock.
 */
export async function syncPpfCommission(ctx: LedgerCtx, formId: number): Promise<CommissionRow | null> {
  const form = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId } });
  // Earned when the RO is closed; a voucher delivered before RO closing existed, at its delivery.
  const delivery = form.roClosedOn ? null : await ctx.tx.ppfDelivery.findUnique({ where: { ppfFormId: formId }, select: { deliveredOn: true } });
  const earnedOn = form.roClosedOn ? day(form.roClosedOn) : delivery ? day(delivery.deliveredOn) : null;
  if (!earnedOn) return null;
  const existing = await ctx.tx.ppfCommission.findUnique({ where: { ppfFormId: formId } });
  if (existing?.status === 'paid') return existing;
  const [holder] = await ppfCommissionHolders(ctx, [form]);
  const dealershipId = Number(form.dealershipId);
  const entry = (id: number, action: string, changes: unknown) => ctx.audit({ entityType: ENTITY, entityId: id, action, dealershipId, branchId: null, changes });
  if (holder!.excluded) {
    if (!existing) return null;
    // Once paid (and taken back) its history must stay, so the record does too.
    if (await ctx.tx.ppfCommissionPayment.findFirst({ where: { ppfCommissionId: existing.id }, select: { id: true } })) return existing;
    await ctx.tx.ppfCommission.delete({ where: { id: existing.id } });
    await entry(Number(existing.id), 'remove', { formNo: form.formNo, reason: 'The Sales Executive does not earn commission' });
    return null;
  }
  const deliveredOn = earnedOn;
  const next = {
    salespersonName: holder!.name,
    salespersonId: holder!.userId,
    deliveredOn,
    structure: commissionStructure(deliveredOn) as string,
    discount: addMoney(money(form.discount)),
    // Without a name nobody is owed it yet.
    amount: addMoney(holder!.name ? ppfCommissionOn(deliveredOn, form) : '0'),
  };
  if (!existing) {
    const row = await ctx.tx.ppfCommission.create({ data: { dealershipId, ppfFormId: formId, formNo: form.formNo, ...next } as never });
    await entry(Number(row.id), 'create', { formNo: form.formNo, ...next });
    return row;
  }
  const was = { salespersonName: existing.salespersonName, salespersonId: existing.salespersonId == null ? null : Number(existing.salespersonId), deliveredOn: day(existing.deliveredOn), structure: existing.structure, discount: addMoney(money(existing.discount)), amount: addMoney(money(existing.amount)) };
  const changes = Object.fromEntries((Object.keys(next) as (keyof typeof next)[]).filter((k) => next[k] !== was[k]).map((k) => [k, { from: was[k], to: next[k] }]));
  if (!Object.keys(changes).length) return existing;
  const row = await ctx.tx.ppfCommission.update({ where: { id: existing.id }, data: next as never });
  await entry(Number(row.id), 'recalculate', { formNo: form.formNo, ...changes });
  return row;
}

/**
 * The RO is reopened: its commission is voided (taken off the list; the audit log keeps what it was). Not once money was
 * recorded as paid on it: the System Admin settles that first.
 */
export async function voidPpfCommission(ctx: LedgerCtx, formId: number, reason: string) {
  const c = await ctx.tx.ppfCommission.findUnique({ where: { ppfFormId: formId } });
  if (!c) return;
  if (c.status === 'paid' || (await ctx.tx.ppfCommissionPayment.findFirst({ where: { ppfCommissionId: c.id }, select: { id: true } }))) {
    throw conflict('The commission on this voucher is already paid (or was paid and taken back): the RO cannot be reopened. Ask the System Admin');
  }
  await ctx.tx.ppfCommission.delete({ where: { id: c.id } });
  await ctx.audit({
    entityType: ENTITY,
    entityId: Number(c.id),
    action: 'void',
    dealershipId: Number(c.dealershipId),
    branchId: null,
    changes: { formNo: c.formNo, salesperson: c.salespersonName, earnedOn: day(c.deliveredOn), structure: c.structure, discount: money(c.discount), amount: money(c.amount), reason },
  });
}

/** A voucher is being deleted: its commission goes with it, unless money was ever recorded as paid on it. */
export async function dropPpfCommission(ctx: LedgerCtx, formId: number) {
  const c = await ctx.tx.ppfCommission.findUnique({ where: { ppfFormId: formId } });
  if (!c) return;
  if (c.status === 'paid' || (await ctx.tx.ppfCommissionPayment.findFirst({ where: { ppfCommissionId: c.id }, select: { id: true } }))) {
    throw conflict('This voucher cannot be deleted: a commission payment is recorded on it');
  }
  await ctx.tx.ppfCommission.delete({ where: { id: c.id } });
  await ctx.audit({ entityType: ENTITY, entityId: Number(c.id), action: 'remove', dealershipId: Number(c.dealershipId), branchId: null, changes: { formNo: c.formNo, amount: money(c.amount), reason: 'Voucher deleted' } });
}

/** What each voucher's commission is: the stored one, else what is expected (at the rates of its delivery, or of today). */
export async function ppfCommissionOf(ctx: Pick<EntityCtx, 'tx'>, vouchers: Row[]) {
  const ids = vouchers.map((v) => Number(v.id));
  const rows = ids.length ? await ctx.tx.ppfCommission.findMany({ where: { ppfFormId: { in: ids } } }) : [];
  const deliveries = ids.length ? await ctx.tx.ppfDelivery.findMany({ where: { ppfFormId: { in: ids } }, select: { ppfFormId: true, deliveredOn: true } }) : [];
  const closed = ids.length ? await ctx.tx.ppfForm.findMany({ where: { id: { in: ids }, roClosedOn: { not: null } }, select: { id: true, roClosedOn: true } }) : [];
  const record = new Map(rows.map((r) => [Number(r.ppfFormId), r]));
  // The day the commission is earned: the RO closed, or (before RO closing existed) the delivery.
  const delivered = new Map([...deliveries.map((d) => [Number(d.ppfFormId), day(d.deliveredOn)] as const), ...closed.map((f) => [Number(f.id), day(f.roClosedOn)] as const)]);
  const holders = await ppfCommissionHolders(ctx, vouchers);
  const today = pakistanToday();
  return vouchers.map((v, i) => {
    const r = record.get(Number(v.id)) ?? null;
    const holder = holders[i]!;
    const deliveredOn = r ? day(r.deliveredOn) : (delivered.get(Number(v.id)) ?? null);
    const name = r ? r.salespersonName : holder.name;
    const amount = r ? money(r.amount) : holder.name ? ppfCommissionOn(deliveredOn ?? today, v as never) : '0';
    const status = !name || (!r && holder.excluded) ? null : !deliveredOn ? ('pending' as const) : ((r?.status ?? 'unpaid') as 'unpaid' | 'paid');
    return { record: r, holder, name, userId: r ? (r.salespersonId == null ? null : Number(r.salespersonId)) : holder.userId, excluded: !r && holder.excluded, deliveredOn, amount, status };
  });
}

/** The dealerships whose every commission the caller sees; null: only their own. */
function reach(ctx: EntityCtx): number[] | 'everywhere' | null {
  // The PPF team, the commission right, the sales manager (the team report right) and whoever pays it.
  const grants = [P.ppfSlots, P.commissionView, P.reportsView, P.ppfCommissionPay].flatMap((c) => [...ctx.access.grantsFor(c)]);
  if (!grants.length) return null;
  return grants.some((g) => g.dealershipId === null) ? 'everywhere' : [...new Set(grants.map((g) => g.dealershipId!))];
}

async function me(ctx: EntityCtx) {
  const u = await ctx.tx.user.findUniqueOrThrow({ where: { id: ctx.access.userId }, select: { fullName: true } });
  const name = clean(u.fullName);
  return (c: { userId: number | null; name: string | null }) => (c.userId != null ? c.userId === ctx.access.userId : !!c.name && clean(c.name) === name);
}

export async function listPpfCommission(ctx: EntityCtx, q: z.output<typeof PpfCommissionQuery>) {
  const today = pakistanToday();
  const month = q.month ?? today.slice(0, 7);
  const scope = reach(ctx);
  const all = scope !== null;
  // Every voucher: one sold long ago may be delivered this month, or still be waiting.
  const forms = await ctx.tx.ppfForm.findMany({ where: Array.isArray(scope) ? { dealershipId: { in: scope } } : {}, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  const commissions = await ppfCommissionOf(ctx, forms);
  const due = await balances(ctx, forms);
  const dealershipName = new Map((await ctx.tx.dealership.findMany({ select: { id: true, name: true } })).map((d) => [Number(d.id), d.name]));
  const payers = [...new Set(commissions.flatMap((c) => (c.record?.paidById ? [Number(c.record.paidById)] : [])))];
  const payerName = new Map((payers.length ? await ctx.tx.user.findMany({ where: { id: { in: payers } }, select: { id: true, fullName: true } }) : []).map((u) => [Number(u.id), u.fullName]));
  const mine = await me(ctx);

  // The names to choose from: the starting list, then whatever is written on vouchers made since.
  const written = forms.filter((f) => new Date(f.createdAt) >= NAMES_SINCE).flatMap((f) => [f.salespersonName, f.referredBy]);
  const names = [...new Set([...FIRST_NAMES, ...written.map((n) => tidy(n ?? '').toUpperCase())])].filter(Boolean).sort();

  const voucherOf = (i: number) => {
    const f = forms[i]!;
    const c = commissions[i]!;
    const r = c.record;
    const unpaid = due.get(Number(f.id))!;
    const blocked = !c.deliveredOn
      ? 'The RO is not closed yet'
      : c.status === 'paid'
        ? null
        : !c.name
          ? 'No salesperson on the voucher'
          : !r
            ? 'Not recorded yet: run the PPF commission reconciliation'
            : cmpMoney(unpaid, '0') > 0
              ? 'The customer has not paid the full amount'
              : cmpMoney(c.amount, '0') <= 0
                ? 'No commission on this voucher'
                : null;
    const paidInFull = cmpMoney(unpaid, '0') <= 0 && cmpMoney(money(f.totalAmount), '0') > 0;
    return {
      id: Number(f.id),
      commissionId: r ? Number(r.id) : null,
      formNo: f.formNo,
      soldOn: f.createdAt,
      customer: f.customerName,
      dealershipId: Number(f.dealershipId),
      dealershipName: dealershipName.get(Number(f.dealershipId)) ?? '',
      amount: money(f.amount),
      discount: money(r ? r.discount : f.discount),
      extra: money(f.extraAmount),
      addOns: ((f.addOns as { amount: string }[] | null) ?? []).reduce((sum, a) => addMoney(sum, a.amount), '0'),
      price: money(f.totalAmount),
      unpaid,
      commission: c.amount,
      deliveredOn: c.deliveredOn,
      status: c.status ?? ('pending' as const),
      blocked,
      canPay: !!r && r.status === 'unpaid' && !blocked && ctx.access.canIn(P.ppfCommissionPay, { dealershipId: Number(f.dealershipId) }),
      paidOn: r?.paidOn ? day(r.paidOn) : null,
      paidMethod: r?.paidMethod ?? null,
      paidReference: r?.paidReference ?? null,
      paidByName: r?.paidById ? (payerName.get(Number(r.paidById)) ?? null) : null,
      paidSource: (r?.paidSource ?? null) as 'individual' | 'bulk' | 'reconciliation' | null,
      // Sold before the new rates and paid in full, with no delivery on record: it may have been delivered without being entered.
      review: r?.reviewNote ?? (!c.deliveredOn && paidInFull && day(new Date(f.createdAt).toISOString()) < NEW_RATES_FROM ? 'Paid in full but no delivery to the customer is recorded: check when it was delivered' : null),
    };
  };
  type Voucher = ReturnType<typeof voucherOf>;
  type Person = { key: string; name: string | null; vouchers: Voucher[]; pending: Voucher[]; sales: string; commission: string; paid: string; unpaid: string; pendingCommission: string };
  const people = new Map<string, Person>();
  let owed = { count: 0, total: '0' };
  forms.forEach((f, i) => {
    const c = commissions[i]!;
    if (c.excluded || (!all && !mine(c))) return;
    // Every unpaid commission, whatever its month.
    if (c.deliveredOn && c.status === 'unpaid' && cmpMoney(c.amount, '0') > 0) owed = { count: owed.count + 1, total: addMoney(owed.total, c.amount) };
    // Delivered in another month: not part of this one.
    if (c.deliveredOn && c.deliveredOn.slice(0, 7) !== month) return;
    // A voucher given free earns nothing, so there is nothing to wait for.
    if (!c.deliveredOn && c.name && cmpMoney(c.amount, '0') <= 0) return;
    const key = c.userId != null ? `user-${c.userId}` : c.name ? clean(c.name) : '';
    const person = people.get(key) ?? { key, name: c.name, vouchers: [], pending: [], sales: '0', commission: '0', paid: '0', unpaid: '0', pendingCommission: '0' };
    const v = voucherOf(i);
    if (c.deliveredOn) {
      person.vouchers.push(v);
      person.sales = addMoney(person.sales, v.price);
      person.commission = addMoney(person.commission, v.commission);
      if (v.status === 'paid') person.paid = addMoney(person.paid, v.commission);
      else person.unpaid = addMoney(person.unpaid, v.commission);
    } else {
      person.pending.push(v);
      person.pendingCommission = addMoney(person.pendingCommission, v.commission);
    }
    people.set(key, person);
  });
  // Everyone who sells PPF has a row, even with nothing this month: the names on any voucher and those the PPF team writes.
  if (all) {
    // "ANAS" is "MR ANAS", "RAHEEL" is "RAHEEL AHMED": a typed name that is someone's name without the title, or their first name, is them.
    const bare = (n: string) => clean(n).replace(/^(mr|mrs|ms|miss|sir|dr)\.?\s+/, '');
    const seen: string[] = [];
    const known = { has: (k: string) => seen.some((s) => s === bare(k) || s.split(' ')[0] === bare(k) || bare(k).split(' ')[0] === s), add: (k: string) => seen.push(bare(k)) };
    for (const p of people.values()) if (p.name) known.add(p.name);
    const everyone = [...commissions.filter((c) => !c.excluded && c.name).map((c) => ({ name: c.name!, userId: c.userId })), ...names.map((n) => ({ name: n, userId: null }))];
    for (const e of everyone) {
      const k = clean(e.name);
      if (!k || known.has(k)) continue;
      known.add(k);
      const key = e.userId != null ? `user-${e.userId}` : k;
      if (!people.has(key)) people.set(key, { key, name: e.name.toUpperCase(), vouchers: [], pending: [], sales: '0', commission: '0', paid: '0', unpaid: '0', pendingCommission: '0' });
    }
  }
  // By name; the vouchers with no salesperson last.
  const list = [...people.values()].sort((a, b) => (a.name === null ? 1 : b.name === null ? -1 : a.name.localeCompare(b.name)));
  const total = (pick: (p: Person) => string) => list.reduce((s, p) => addMoney(s, pick(p)), '0');
  return {
    month,
    all,
    structure: commissionStructure(`${month}-01`),
    /** The rates of a car delivered from now on. */
    rates: PPF_COMMISSION_RATES.map((r) => ({ ...r })),
    canPay: ctx.access.has(P.ppfCommissionPay),
    people: list,
    count: list.reduce((n, p) => n + p.vouchers.length, 0),
    total: total((p) => p.commission),
    paidTotal: total((p) => p.paid),
    unpaidTotal: total((p) => p.unpaid),
    owedCount: owed.count,
    owedTotal: owed.total,
    pendingCount: list.reduce((n, p) => n + p.pending.length, 0),
    pendingTotal: total((p) => p.pendingCommission),
    /** The names offered where the PPF team writes who sold it. */
    staff: await ppfSalesStaff(ctx),
    names,
  };
}

/** Loads the commissions locked, so two people cannot pay or reverse the same one. */
async function lockCommissions(ctx: Pick<EntityCtx, 'tx'>, ids: number[]): Promise<CommissionRow[]> {
  await query(ctx.tx, sql`select id from sales.ppf_commission where id in (${join(ids.map((id) => sql`${id}`))}) order by id for update`);
  return ctx.tx.ppfCommission.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' } });
}

interface Paid {
  source: 'individual' | 'bulk' | 'reconciliation';
  batchId: string;
  paidOn: string | null;
  method: string | null;
  reference: string | null;
  userId: number | null;
}
/** One commission paid: the record, its line in the history and the audit entry. */
async function markPaid(ctx: LedgerCtx, c: CommissionRow, p: Paid) {
  const paidOn = p.paidOn ? new Date(`${p.paidOn}T00:00:00Z`) : null;
  const id = Number(c.id);
  await ctx.tx.ppfCommission.update({ where: { id }, data: { status: 'paid', paidOn, paidMethod: p.method, paidReference: p.reference, paidById: p.userId, paidSource: p.source, reviewNote: null } });
  await ctx.tx.ppfCommissionPayment.create({
    data: { dealershipId: c.dealershipId, ppfCommissionId: id, action: 'paid', source: p.source, batchId: p.batchId, formNo: c.formNo, salespersonName: c.salespersonName, amount: c.amount, paidOn, method: p.method, reference: p.reference, createdById: p.userId },
  });
  await ctx.audit({
    entityType: ENTITY,
    entityId: id,
    action: p.source === 'bulk' ? 'bulk_paid' : 'paid',
    dealershipId: Number(c.dealershipId),
    branchId: null,
    changes: { formNo: c.formNo, salesperson: c.salespersonName, amount: money(c.amount), paidOn: p.paidOn, method: p.method, reference: p.reference, batchId: p.batchId, source: p.source },
  });
}

/** One or several commissions of a salesperson marked paid together: all of them, or none if any cannot be paid. */
export async function payPpfCommission(ctx: EntityCtx, input: z.output<typeof PpfCommissionPayBody>) {
  const ids = [...new Set(input.ids)];
  const rows = await lockCommissions(ctx, ids);
  if (rows.length !== ids.length) throw notFound('PPF commission');
  for (const c of rows) {
    if (!ctx.access.canIn(P.ppfCommissionPay, { dealershipId: Number(c.dealershipId) })) throw forbidden('Only Accounts, the Sales Manager or the System Admin mark a commission as paid');
  }
  const refuse = (message: string, list: CommissionRow[]) => {
    if (list.length) throw conflict(`${message}: ${list.map((c) => c.formNo).join(', ')}`);
  };
  refuse('Already paid', rows.filter((c) => c.status === 'paid'));
  refuse('No salesperson on the voucher', rows.filter((c) => !c.salespersonName));
  refuse('No commission on this voucher', rows.filter((c) => cmpMoney(money(c.amount), '0') <= 0));
  if (new Set(rows.map((c) => (c.salespersonId != null ? `user-${Number(c.salespersonId)}` : clean(c.salespersonName!)))).size > 1) throw conflict('Pay one salesperson at a time');
  // The voucher's payments may have been corrected after the delivery.
  const forms = await ctx.tx.ppfForm.findMany({ where: { id: { in: rows.map((c) => Number(c.ppfFormId)) } } });
  const due = await balances(ctx, forms);
  refuse('The customer has not paid the full amount', rows.filter((c) => cmpMoney(due.get(Number(c.ppfFormId)) ?? '0', '0') > 0));
  const wrongDate = (message: string) => validationError([{ in: 'body', path: 'paidOn', message }]);
  if (input.paidOn > pakistanToday()) throw wrongDate('The date cannot be in the future');
  if (rows.some((c) => input.paidOn < day(c.deliveredOn))) throw wrongDate('The date cannot be before the car was delivered');
  const batchId = randomUUID();
  for (const c of rows) await markPaid(ctx, c, { source: ids.length > 1 ? 'bulk' : 'individual', batchId, paidOn: input.paidOn, method: input.method, reference: input.reference ?? null, userId: ctx.access.userId });
  return { count: rows.length, total: rows.reduce((s, c) => addMoney(s, money(c.amount)), '0'), batchId };
}

/** The System Admin takes a payment back: the commission is unpaid again, and both entries stay in its history. */
export async function reversePpfCommission(ctx: EntityCtx, id: number, input: z.output<typeof PpfCommissionReverseBody>) {
  if (!ctx.access.hasGlobal(CorePerm.ppfCommissionReverse)) throw forbidden('Only the System Admin takes a paid commission back');
  const [c] = await lockCommissions(ctx, [id]);
  if (!c) throw notFound('PPF commission');
  if (c.status !== 'paid') throw conflict('This commission is not marked paid');
  await ctx.tx.ppfCommission.update({ where: { id }, data: { status: 'unpaid', paidOn: null, paidMethod: null, paidReference: null, paidById: null, paidSource: null } });
  await ctx.tx.ppfCommissionPayment.create({
    data: { dealershipId: c.dealershipId, ppfCommissionId: id, action: 'reversed', source: 'reversal', formNo: c.formNo, salespersonName: c.salespersonName, amount: c.amount, paidOn: c.paidOn ? new Date(`${day(c.paidOn)}T00:00:00Z`) : null, method: c.paidMethod, reference: c.paidReference, reason: input.reason, createdById: ctx.access.userId },
  });
  await ctx.audit({ entityType: ENTITY, entityId: id, action: 'reversed', dealershipId: Number(c.dealershipId), branchId: null, changes: { formNo: c.formNo, salesperson: c.salespersonName, amount: money(c.amount), reason: input.reason, wasPaidOn: c.paidOn ? day(c.paidOn) : null, wasPaidById: c.paidById == null ? null : Number(c.paidById) } });
  return { id };
}

/** Every payment and reversal of one commission, the oldest first. */
export async function ppfCommissionHistory(ctx: EntityCtx, id: number) {
  const c = await ctx.tx.ppfCommission.findUnique({ where: { id } });
  const scope = reach(ctx);
  const seen = c && (scope === 'everywhere' || (scope ?? []).includes(Number(c.dealershipId)) || (await me(ctx))({ userId: c.salespersonId == null ? null : Number(c.salespersonId), name: c.salespersonName }));
  if (!c || !seen) throw notFound('PPF commission');
  const rows = await ctx.tx.ppfCommissionPayment.findMany({ where: { ppfCommissionId: id }, orderBy: { id: 'asc' } });
  const by = [...new Set(rows.flatMap((r) => (r.createdById ? [Number(r.createdById)] : [])))];
  const name = new Map((by.length ? await ctx.tx.user.findMany({ where: { id: { in: by } }, select: { id: true, fullName: true } }) : []).map((u) => [Number(u.id), u.fullName]));
  return {
    formNo: c.formNo,
    salespersonName: c.salespersonName,
    entries: rows.map((r) => ({
      id: Number(r.id),
      action: r.action as 'paid' | 'reversed',
      source: r.source as 'individual' | 'bulk' | 'reconciliation' | 'reversal',
      batchId: r.batchId,
      amount: money(r.amount),
      paidOn: r.paidOn ? day(r.paidOn) : null,
      method: r.method,
      reference: r.reference,
      reason: r.reason,
      at: r.createdAt,
      byName: r.createdById ? (name.get(Number(r.createdById)) ?? null) : null,
    })),
  };
}

export interface ReconcileResult {
  created: { formNo: string; deliveredOn: string; amount: string; salesperson: string | null }[];
  paid: { formNo: string; deliveredOn: string; amount: string; salesperson: string | null }[];
  review: { formNo: string; reason: string }[];
}

/**
 * Brings the cars delivered before commissions were stored into the ledger, and marks the settled month (November 2026) as
 * paid. Safe to run again: a voucher has one commission, and one that was ever paid or taken back is left alone.
 * A November delivery counts as genuine when the PPF team's "car delivered" action is in the audit log, or when the
 * voucher is named in `confirmed`. Anything uncertain stays unpaid with the reason written on it.
 */
export async function reconcilePpfCommission(ctx: LedgerCtx, confirmed: readonly string[] = []): Promise<ReconcileResult> {
  await ctx.tx.$executeRaw`select pg_advisory_xact_lock(${7003}::int, ${0}::int)`;
  const out: ReconcileResult = { created: [], paid: [], review: [] };
  const named = new Set(confirmed.map((n) => n.trim().toUpperCase()).filter(Boolean));
  const deliveries = await ctx.tx.ppfDelivery.findMany({ where: { ppfFormId: { not: null } }, orderBy: { id: 'asc' } });
  for (const d of deliveries) {
    const formId = Number(d.ppfFormId);
    await query(ctx.tx, sql`select id from sales.ppf_form where id = ${formId} for update`);
    const before = await ctx.tx.ppfCommission.findUnique({ where: { ppfFormId: formId }, select: { id: true } });
    const c = await syncPpfCommission(ctx, formId);
    if (!c) continue;
    const deliveredOn = day(c.deliveredOn);
    const line = { formNo: c.formNo, deliveredOn, amount: money(c.amount), salesperson: c.salespersonName };
    if (!before) out.created.push(line);
    if (deliveredOn.slice(0, 7) !== SETTLED_MONTH) continue;
    const isNamed = named.delete(c.formNo.toUpperCase());
    // Paid already, or taken back by the System Admin: their decision stands.
    if (c.status === 'paid' || (await ctx.tx.ppfCommissionPayment.findFirst({ where: { ppfCommissionId: c.id }, select: { id: true } }))) continue;
    const form = await ctx.tx.ppfForm.findUniqueOrThrow({ where: { id: formId } });
    const logged = await ctx.tx.auditLog.findMany({ where: { entityType: 'sales.ppf_form', entityId: String(formId), action: 'car_delivered' }, select: { changes: true } });
    const genuine = isNamed || logged.some((l) => day((l.changes as { deliveredOn?: unknown } | null)?.deliveredOn) === deliveredOn);
    const reason = !c.salespersonName
      ? 'Delivered in November 2026, but no salesperson is on the voucher'
      : cmpMoney((await balances(ctx, [form])).get(formId)!, '0') > 0
        ? 'Delivered in November 2026, but the customer has not paid the full amount'
        : cmpMoney(money(c.amount), '0') <= 0
          ? 'Delivered in November 2026, but the voucher has no commission'
          : !genuine
            ? 'Delivered in November 2026, but the delivery was not entered by the PPF team: confirm it before marking it paid'
            : null;
    if (reason) {
      if (c.reviewNote !== reason) await ctx.tx.ppfCommission.update({ where: { id: c.id }, data: { reviewNote: reason } });
      out.review.push({ formNo: c.formNo, reason });
      continue;
    }
    // How and when it was paid is not known, so it is left empty.
    await markPaid(ctx, c, { source: 'reconciliation', batchId: `settled-${SETTLED_MONTH}`, paidOn: null, method: null, reference: 'November 2026 settlement', userId: null });
    out.paid.push(line);
  }
  // Sold before December and paid in full, with no delivery on record.
  const open = await ctx.tx.ppfForm.findMany({ where: { createdAt: { lt: new Date(`${NEW_RATES_FROM}T00:00:00+05:00`) }, id: { notIn: deliveries.map((d) => Number(d.ppfFormId)) } }, orderBy: { id: 'asc' } });
  const due = await balances(ctx, open);
  for (const f of open) {
    const isNamed = named.delete(f.formNo.toUpperCase());
    if (isNamed || (cmpMoney(due.get(Number(f.id))!, '0') <= 0 && cmpMoney(money(f.totalAmount), '0') > 0)) out.review.push({ formNo: f.formNo, reason: 'No delivery to the customer is recorded: its delivery date is needed' });
  }
  for (const n of named) out.review.push({ formNo: n, reason: 'Named as paid, but it is not a voucher delivered in November 2026' });
  return out;
}
