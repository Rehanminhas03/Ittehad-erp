/**
 * The salesperson's commission on PPF sold: a fixed amount per voucher that falls with the discount given
 * (see ppfCommission in ../models). It belongs to the voucher's Sales Executive and is earned only when the voucher is
 * paid in full and the car is delivered back to the customer, counting in the month that happens; until then it is
 * pending. The PPF team and those who hold the commission right see everyone's; anyone else sees their own.
 */
import type { EntityCtx } from '../../../entity/types';
import { pakistanToday } from '../../../lib/dates';
import { addMoney, subMoney } from '../../../lib/money';
import type { z } from '../../../lib/zod';
import { ppfCommissionDates, ppfLaterPayments, ppfSalesExecutives, ppfSalesStaff } from '../entities';
import { ppfCommission } from '../models';
import { SalesPerm as P } from '../permissions';
import type { PpfCommissionQuery } from '../schemas';

const clean = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** The Sales Executive names offered at the start (set by the owner); older vouchers add none. */
const FIRST_NAMES = ['AQEEL', 'RAHEEL', 'REHAN HUSSAIN MINHAS'];
const NAMES_SINCE = new Date('2026-12-08T12:30:00Z');

export async function listPpfCommission(ctx: EntityCtx, q: z.output<typeof PpfCommissionQuery>) {
  const month = q.month ?? pakistanToday().slice(0, 7);
  // The PPF team, the commission right and the sales manager (the team report right) see every salesperson of their dealership.
  const grants = [...ctx.access.grantsFor(P.ppfSlots), ...ctx.access.grantsFor(P.commissionView), ...ctx.access.grantsFor(P.reportsView)];
  const all = grants.length > 0;
  const everywhere = grants.some((g) => g.dealershipId === null);
  const dealerships = all && !everywhere ? [...new Set(grants.map((g) => g.dealershipId!))] : null;
  // Every voucher: one sold long ago may be earned this month, or still be waiting.
  const forms = await ctx.tx.ppfForm.findMany({ where: dealerships ? { dealershipId: { in: dealerships } } : {}, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  const executives = await ppfSalesExecutives(ctx, forms);
  const later = await ppfLaterPayments(ctx, forms.map((f) => Number(f.id)));
  const dealershipRows = await ctx.tx.dealership.findMany({ select: { id: true, name: true } });
  const dealershipName = new Map(dealershipRows.map((d) => [Number(d.id), d.name]));

  // A typed name that is a staff member's full name, or their first name alone when only one has it, is that person.
  const staff = await ppfSalesStaff(ctx);
  const personOf = (typed: string) => {
    const t = clean(typed);
    const full = staff.find((s) => clean(s) === t);
    if (full) return full;
    const first = staff.filter((s) => clean(s).split(' ')[0] === t);
    return first.length === 1 ? first[0]! : typed.trim().replace(/\s+/g, ' ');
  };
  // The names to choose from: the starting list, then whatever is written on vouchers made since.
  const written = forms.filter((f) => new Date(f.createdAt) >= NAMES_SINCE).flatMap((f) => [f.salespersonName, f.referredBy]);
  const names = [...new Set([...FIRST_NAMES, ...written.map((n) => (n ?? '').trim().replace(/\s+/g, ' ').toUpperCase())])].filter(Boolean).sort();
  // An Assistant Manager does not sell PPF for commission: what they enter is not part of the list.
  const held = await ctx.tx.userRole.findMany({ where: { role: { name: 'Assistant Manager' } }, select: { userId: true } });
  const managers = await ctx.tx.user.findMany({ where: { id: { in: held.map((h) => Number(h.userId)) } }, select: { fullName: true } });
  const notEarning = new Set(managers.map((m) => clean(m.fullName)));
  const own = clean((await ctx.tx.user.findUniqueOrThrow({ where: { id: ctx.access.userId }, select: { fullName: true } })).fullName);

  const dates = await ppfCommissionDates(ctx, forms);
  type Voucher = { id: number; formNo: string; soldOn: Date; customer: string | null; dealershipName: string; amount: string; discount: string; extra: string; price: string; unpaid: string; commission: string; deliveredOn: string | null; earnedOn: string | null };
  const people = new Map<string, { name: string | null; vouchers: Voucher[]; pending: Voucher[]; sales: string; commission: string; pendingCommission: string }>();
  forms.forEach((f, i) => {
    const { deliveredOn, earnedOn } = dates[i]!;
    // Earned in another month: not part of this one.
    if (earnedOn && earnedOn.slice(0, 7) !== month) return;
    const price = String(f.totalAmount);
    // A voucher given free earns nothing, so there is nothing to wait for.
    if (!earnedOn && Number(price) <= 0) return;
    const name = executives[i]!.name ? personOf(executives[i]!.name).toUpperCase() : null;
    if (!all && (!name || clean(name) !== own)) return;
    if (name && notEarning.has(clean(name))) return;
    const received = addMoney(String(f.advancePaid ?? '0'), later.get(Number(f.id)) ?? '0');
    // Without a name nobody is owed it yet.
    const commission = name ? ppfCommission(String(f.discount), price, String(f.extraAmount), f.addOns) : '0';
    const key = name ? clean(name) : '';
    const person = people.get(key) ?? { name, vouchers: [], pending: [], sales: '0', commission: '0', pendingCommission: '0' };
    const voucher = {
      id: Number(f.id),
      formNo: f.formNo,
      soldOn: f.createdAt,
      customer: f.customerName,
      dealershipName: dealershipName.get(Number(f.dealershipId)) ?? '',
      amount: String(f.amount),
      discount: String(f.discount),
      extra: String(f.extraAmount),
      addOns: ((f.addOns as { amount: string }[] | null) ?? []).reduce((sum, a) => addMoney(sum, a.amount), '0'),
      price,
      unpaid: subMoney(price, received),
      commission,
      deliveredOn,
      earnedOn,
    };
    if (earnedOn) {
      person.vouchers.push(voucher);
      person.sales = addMoney(person.sales, price);
      person.commission = addMoney(person.commission, commission);
    } else {
      person.pending.push(voucher);
      person.pendingCommission = addMoney(person.pendingCommission, commission);
    }
    people.set(key, person);
  });
  // By name; the vouchers with no salesperson last.
  const list = [...people.values()].sort((a, b) => (a.name === null ? 1 : b.name === null ? -1 : a.name.localeCompare(b.name)));
  return {
    month,
    all,
    people: list,
    count: list.reduce((n, p) => n + p.vouchers.length, 0),
    total: list.reduce((s, p) => addMoney(s, p.commission), '0'),
    pendingCount: list.reduce((n, p) => n + p.pending.length, 0),
    pendingTotal: list.reduce((s, p) => addMoney(s, p.pendingCommission), '0'),
    /** The names offered where the PPF team writes who sold it. */
    staff,
    names,
  };
}
