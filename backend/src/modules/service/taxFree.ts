import type { EntityCtx } from '../../entity/types';

/**
 * No sales tax is charged on the labour of a free service in the service schedule (the free check-up at 1,000 km and
 * the 1st service at 5,000 km: `is_free` on the schedule item). Of the given schedule item ids, the free ones.
 */
export async function freeServiceItemIds(ctx: Pick<EntityCtx, 'tx'>, ids: (number | bigint | null | undefined)[]): Promise<Set<number>> {
  const wanted = [...new Set(ids.filter((x): x is number | bigint => x !== null && x !== undefined).map(Number))];
  if (!wanted.length) return new Set();
  const rows = await ctx.tx.scheduleItem.findMany({ where: { id: { in: wanted }, isFree: true }, select: { id: true } });
  return new Set(rows.map((r) => Number(r.id)));
}

/** A job card's own "Sales tax 5% on the service charges" line: tax, not labour. */
export const isServiceTaxLine = (l: { kind: string; description: string }) => (l.kind === 'labour' || l.kind === 'sublet') && /^sales tax/i.test(l.description);

type TotalLine = { jobCardId: number | bigint; kind: string; description: string; amount: { toString(): string } | string | number; scheduleItemId: number | bigint | null };

/**
 * What the customer pays per job card, as the invoice will charge it: the billable lines with their sales tax (services
 * 5%, goods 18%; none on the labour of a free service). The job card's own "Sales tax" line is left out: the tax is
 * worked out here, line by line. `lines` are the billable lines of the job cards.
 */
export async function jobCardTotals(ctx: Pick<EntityCtx, 'tx'>, lines: TotalLine[]): Promise<Map<number, number>> {
  const free = await freeServiceItemIds(ctx, lines.map((l) => l.scheduleItemId));
  const totals = new Map<number, number>();
  for (const l of lines) {
    if (isServiceTaxLine(l)) continue;
    const labour = l.kind === 'labour' || l.kind === 'sublet';
    const rate = labour ? (l.scheduleItemId && free.has(Number(l.scheduleItemId)) ? 0 : 0.05) : ['part', 'lubricant', 'accessory'].includes(l.kind) ? 0.18 : 0;
    totals.set(Number(l.jobCardId), (totals.get(Number(l.jobCardId)) ?? 0) + Number(l.amount) * (1 + rate));
  }
  return totals;
}
