/**
 * The order intake report (Sales Admin, Managers): per model and variant, how many orders were booked on each day of the
 * period (the booking date) and, kept apart, how many orders had their balance (final) payment received on each day.
 * Cancelled orders are left out of the intake. Within the caller's view of the orders of one dealership.
 */
import { query } from '../../../db/client';
import { and, sql } from '../../../db/sql';
import type { EntityCtx } from '../../../entity/types';
import { validationError } from '../../../lib/errors';
import { addDays } from '../../../lib/dates';
import type { z } from '../../../lib/zod';
import { orders } from '../entities';
import { salesOrder } from '../models';
import type { OrderIntakeQuery } from '../schemas';

/** The longest period one report covers. */
export const ORDER_INTAKE_MAX_DAYS = 93;

export async function orderIntake(ctx: EntityCtx, q: z.output<typeof OrderIntakeQuery>) {
  if (q.to < q.from) throw validationError([{ in: 'query', path: 'to', message: 'The last day is before the first' }]);
  const days: string[] = [];
  for (let d = q.from; d <= q.to; d = addDays(d, 1)) {
    days.push(d);
    if (days.length > ORDER_INTAKE_MAX_DAYS) throw validationError([{ in: 'query', path: 'to', message: `Choose at most ${ORDER_INTAKE_MAX_DAYS} days` }]);
  }
  const seen = and(orders.viewCondition(ctx.access), sql`${salesOrder.dealershipId} = ${q.dealershipId}`)!;
  const dealer = await ctx.tx.dealership.findUnique({ where: { id: q.dealershipId }, select: { name: true, brand: true, city: true } });

  // Every model and variant the dealership has sold (so the rows stay the same from day to day), and its active variants.
  const lines = await query<{ model: string; variant: string | null; n: number }>(
    ctx.tx,
    sql`select m.name as model, ${salesOrder.variant} as variant, count(*)::int as n
          from ${salesOrder} join core.vehicle_model m on m.id = ${salesOrder.modelId}
         where ${seen} group by 1, 2`,
  );
  const variants = await query<{ model: string; variant: string }>(
    ctx.tx,
    sql`select m.name as model, v.description as variant from sales.vehicle_variant v join core.vehicle_model m on m.id = v.model_id
         where v.dealership_id = ${q.dealershipId} and v.is_active`,
  );
  const key = (model: string, variant: string | null) => `${model}|${variant ?? ''}`;
  const rows = new Map<string, { model: string; variant: string | null; n: number }>();
  for (const l of lines) rows.set(key(l.model, l.variant), l);
  for (const v of variants) if (!rows.has(key(v.model, v.variant))) rows.set(key(v.model, v.variant), { model: v.model, variant: v.variant, n: 0 });

  const intake = await query<{ model: string; variant: string | null; day: string; n: number }>(
    ctx.tx,
    sql`select m.name as model, ${salesOrder.variant} as variant, (${salesOrder.createdAt} at time zone 'Asia/Karachi')::date::text as day, count(*)::int as n
          from ${salesOrder} join core.vehicle_model m on m.id = ${salesOrder.modelId}
         where ${seen} and ${salesOrder.status} <> 'cancelled'
           and (${salesOrder.createdAt} at time zone 'Asia/Karachi')::date between ${q.from}::date and ${q.to}::date
         group by 1, 2, 3`,
  );
  // An order counts once on a day, however many balance payments came in that day.
  const balance = await query<{ model: string; variant: string | null; day: string; n: number; amount: string }>(
    ctx.tx,
    sql`select m.name as model, ${salesOrder.variant} as variant, p.received_on::text as day, count(distinct p.sales_order_id)::int as n, sum(p.amount)::text as amount
          from sales.order_payment p join ${salesOrder} on ${salesOrder.id} = p.sales_order_id join core.vehicle_model m on m.id = ${salesOrder.modelId}
         where ${seen} and p.kind = 'final' and p.received_on between ${q.from}::date and ${q.to}::date
         group by 1, 2, 3`,
  );
  for (const r of [...intake, ...balance]) if (!rows.has(key(r.model, r.variant))) rows.set(key(r.model, r.variant), { model: r.model, variant: r.variant, n: 0 });

  const at = new Map(days.map((d, i) => [d, i]));
  const out = [...rows.values()]
    .sort((a, b) => b.n - a.n || a.model.localeCompare(b.model) || (a.variant ?? '').localeCompare(b.variant ?? ''))
    .map((r) => {
      const perDay = (list: { model: string; variant: string | null; day: string; n: number }[]) => {
        const counts = days.map(() => 0);
        for (const x of list) { const i = at.get(x.day); if (i !== undefined && key(x.model, x.variant) === key(r.model, r.variant)) counts[i] = (counts[i] ?? 0) + x.n; }
        return counts;
      };
      const paid = balance.filter((x) => key(x.model, x.variant) === key(r.model, r.variant)).reduce((s, x) => s + Number(x.amount), 0);
      return { model: r.model, variant: r.variant, intake: perDay(intake), balance: perDay(balance), balanceAmount: Math.round(paid) };
    });
  const place = dealer?.city && !dealer.name.toLowerCase().includes(dealer.city.toLowerCase()) ? ` ${dealer.city}` : '';
  return { dealershipName: dealer ? dealer.name + place : null, brand: dealer?.brand ?? null, from: q.from, to: q.to, days, rows: out };
}
