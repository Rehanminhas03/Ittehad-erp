import type { PpfCommission } from '../salesApi';

export type CommissionVoucher = PpfCommission['people'][number]['vouchers'][number];
export type CommissionRates = PpfCommission['rates'];

const pkr = (v: string | number) => Number(v).toLocaleString('en-US');
const sum = (rows: CommissionVoucher[], pick: (v: CommissionVoucher) => string) => rows.reduce((n, v) => n + Number(pick(v)), 0);

/** The commission of a voucher at the rates the server sends: only the discount counts, and PPF given free earns nothing. */
export function commissionFor(rates: CommissionRates | undefined, price: number, discount: number): number | null {
  if (!rates?.length) return null;
  if (price - discount <= 0) return 0;
  return Number(rates.find((r) => r.upTo === null || discount <= r.upTo)?.amount ?? 0);
}

/** The rates in one line, for the month shown. */
export function ratesText(structure: PpfCommission['structure'], rates: CommissionRates): string {
  if (structure === 'old') return 'Rates before December 2026: 10,000 above the price · 8,000 at the full price · 6,000 with a discount up to 30,000 · 4,000 with a bigger discount';
  return rates.map((r) => `${pkr(r.amount)} ${r.upTo === 0 ? 'without a discount' : r.upTo === null ? 'with a bigger discount' : `with a discount up to ${pkr(r.upTo)}`}`).join(' · ');
}

/** The people and vouchers that match the filters, with the totals of what is shown. */
/** keepEmpty: someone with nothing this month stays (the every-salesperson table), unless a dealership or status is chosen. */
export function narrowPeople(people: PpfCommission['people'], f: { dealershipId: string; person: string; status: string }, keepEmpty = false) {
  const keep = (v: CommissionVoucher) => (!f.dealershipId || v.dealershipId === Number(f.dealershipId)) && (!f.status || v.status === f.status);
  return people
    .filter((p) => !f.person || p.key === f.person)
    .map((p) => {
      const vouchers = p.vouchers.filter(keep);
      const pending = p.pending.filter(keep);
      return {
        key: p.key,
        name: p.name,
        vouchers,
        pending,
        sales: sum(vouchers, (v) => v.price),
        total: sum(vouchers, (v) => v.commission),
        paid: sum(vouchers.filter((v) => v.status === 'paid'), (v) => v.commission),
        unpaid: sum(vouchers.filter((v) => v.status === 'unpaid'), (v) => v.commission),
        pendingTotal: sum(pending, (v) => v.commission),
      };
    })
    .filter((p) => p.vouchers.length || p.pending.length || (keepEmpty && !f.dealershipId && !f.status));
}

export const commissionTotals = (people: ReturnType<typeof narrowPeople>) =>
  people.reduce(
    (t, p) => ({ count: t.count + p.vouchers.length, total: t.total + p.total, paid: t.paid + p.paid, unpaid: t.unpaid + p.unpaid, pendingCount: t.pendingCount + p.pending.length, pending: t.pending + p.pendingTotal }),
    { count: 0, total: 0, paid: 0, unpaid: 0, pendingCount: 0, pending: 0 },
  );
