/**
 * The salesperson's commission on PPF sold: a fixed amount per voucher that falls with the discount given
 * (see ppfCommission in ../models). It belongs to the voucher's Sales Executive and counts in the month the voucher
 * was made. The PPF team and those who hold the commission right see everyone's; anyone else sees their own.
 */
import type { EntityCtx } from '../../../entity/types';
import { pakistanToday } from '../../../lib/dates';
import { addMoney, subMoney } from '../../../lib/money';
import type { z } from '../../../lib/zod';
import { ppfLaterPayments, ppfSalesExecutives, ppfSalesStaff } from '../entities';
import { ppfCommission } from '../models';
import { SalesPerm as P } from '../permissions';
import type { PpfCommissionQuery } from '../schemas';

const clean = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

export async function listPpfCommission(ctx: EntityCtx, q: z.output<typeof PpfCommissionQuery>) {
  const month = q.month ?? pakistanToday().slice(0, 7);
  const [y, m] = month.split('-').map(Number) as [number, number];
  // The month in Pakistan time (UTC+5).
  const from = new Date(Date.UTC(y, m - 1, 1, -5));
  const to = new Date(Date.UTC(y, m, 1, -5));
  const grants = [...ctx.access.grantsFor(P.ppfSlots), ...ctx.access.grantsFor(P.commissionView)];
  const all = grants.length > 0;
  const everywhere = grants.some((g) => g.dealershipId === null);
  const dealerships = all && !everywhere ? [...new Set(grants.map((g) => g.dealershipId!))] : null;
  const forms = await ctx.tx.ppfForm.findMany({
    where: { createdAt: { gte: from, lt: to }, ...(dealerships ? { dealershipId: { in: dealerships } } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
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
  const own = clean((await ctx.tx.user.findUniqueOrThrow({ where: { id: ctx.access.userId }, select: { fullName: true } })).fullName);

  type Voucher = { id: number; formNo: string; soldOn: Date; customer: string | null; dealershipName: string; amount: string; discount: string; price: string; unpaid: string; commission: string };
  const people = new Map<string, { name: string | null; vouchers: Voucher[]; sales: string; commission: string }>();
  forms.forEach((f, i) => {
    const name = executives[i]!.name ? personOf(executives[i]!.name) : null;
    if (!all && (!name || clean(name) !== own)) return;
    const price = String(f.totalAmount);
    const received = addMoney(String(f.advancePaid ?? '0'), later.get(Number(f.id)) ?? '0');
    // Without a name nobody is owed it yet.
    const commission = name ? ppfCommission(String(f.discount), price) : '0';
    const key = name ? clean(name) : '';
    const person = people.get(key) ?? { name, vouchers: [], sales: '0', commission: '0' };
    person.vouchers.push({
      id: Number(f.id),
      formNo: f.formNo,
      soldOn: f.createdAt,
      customer: f.customerName,
      dealershipName: dealershipName.get(Number(f.dealershipId)) ?? '',
      amount: String(f.amount),
      discount: String(f.discount),
      price,
      unpaid: subMoney(price, received),
      commission,
    });
    person.sales = addMoney(person.sales, price);
    person.commission = addMoney(person.commission, commission);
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
    /** The names offered where the PPF team writes who sold it. */
    staff,
  };
}
