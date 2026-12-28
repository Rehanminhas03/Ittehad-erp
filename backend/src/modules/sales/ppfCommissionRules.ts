/**
 * What a PPF commission is worth. The rates follow the day the car was delivered to the customer: cars delivered before
 * 1 December 2026 keep the old structure (ppfCommission in ./models), later ones are paid by the discount alone.
 * The website shows these same rates (they are sent with the commission list), so they are written only here.
 */
import { cmpMoney, subMoney } from '../../lib/money';
import { ppfCommission } from './models';

/** The first delivery day of the new rates. */
export const NEW_RATES_FROM = '2026-12-01';
/** The month settled before payments were recorded here: its delivered cars' commission is already paid. */
export const SETTLED_MONTH = '2026-11';

export type CommissionStructure = 'old' | 'new';
export const commissionStructure = (deliveredOn: string): CommissionStructure => (deliveredOn < NEW_RATES_FROM ? 'old' : 'new');

/** The new rates: the first line whose limit the discount does not pass (null: no limit). */
export const PPF_COMMISSION_RATES: readonly { upTo: number | null; amount: string }[] = [
  { upTo: 0, amount: '10000' },
  { upTo: 30000, amount: '8000' },
  { upTo: null, amount: '6000' },
];

type Priced = { amount: unknown; discount: unknown; totalAmount: unknown; extraAmount: unknown; addOns: unknown };

/** The commission on a voucher whose car is delivered on this day. */
export function ppfCommissionOn(deliveredOn: string, v: Priced): string {
  const discount = String(v.discount ?? '0');
  if (commissionStructure(deliveredOn) === 'old') return ppfCommission(discount, String(v.totalAmount ?? '0'), String(v.extraAmount ?? '0'), v.addOns);
  // PPF given free earns nothing; otherwise only the discount counts (never the extra amount or the add-ons).
  if (cmpMoney(subMoney(String(v.amount ?? '0'), discount), '0') <= 0) return '0';
  return PPF_COMMISSION_RATES.find((r) => r.upTo === null || cmpMoney(discount, String(r.upTo)) <= 0)!.amount;
}
