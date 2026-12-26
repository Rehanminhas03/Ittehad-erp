import { GOODS_TAX_PERCENT, goodsTax, withGoodsTax } from '@/shared/lib';

/** Sales tax on parts (18%). Stock is entered and costed without it; reports show the cost both ways. */
export const PART_TAX = 0.18;
const round2 = (n: number) => Math.round(n * 100) / 100;
/** An amount without sales tax -> with it. */
export const withTax = (v: string | number | null | undefined) => round2(Number(v ?? 0) * (1 + PART_TAX));
/** A price with sales tax -> without it. */
export const withoutTax = (v: string | number | null | undefined) => round2(Number(v ?? 0) / (1 + PART_TAX));

/** The sales tax on a purchase order and on its goods receipt: shown on top of the cost, which is kept without it. */
export const TAX_LABEL = `Sales tax @ ${GOODS_TAX_PERCENT}%`;
/** The tax on one piece, and its cost with it. */
export const unitTax = (_kind: string, cost: number) => (Number.isFinite(cost) ? { tax: goodsTax(cost), total: withGoodsTax(cost) } : null);
/** The totals of the lines: the tax is worked out per line, as the printed purchase order does. */
export function linesTax(lines: { amount?: string | number | null }[]) {
  const net = round2(lines.reduce((s, l) => s + Number(l.amount ?? 0), 0));
  const tax = round2(lines.reduce((s, l) => s + goodsTax(Number(l.amount ?? 0)), 0));
  return { net, tax, total: round2(net + tax) };
}
