/**
 * The names offered in "Referred by": the two the owner started with, then every name typed on a lead or an order since.
 * A new name typed once is on the list for everyone after it.
 */
import { query } from '../../../db/client';
import { sql } from '../../../db/sql';
import type { EntityCtx } from '../../../entity/types';

const FIRST_NAMES = ['Sir Shaban', 'Sir Tahir Hassan'];
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export async function listReferrers(ctx: EntityCtx) {
  const rows = await query<{ name: string }>(
    ctx.tx,
    sql`select name from (
          select btrim(referred_by) as name, max(created_at) as at from sales.lead where referred_by is not null and btrim(referred_by) <> '' group by 1
          union all
          select btrim(referred_by) as name, max(created_at) as at from sales.sales_order where referred_by is not null and btrim(referred_by) <> '' group by 1
        ) t group by name order by max(at) desc limit 200`,
  );
  const seen = new Set<string>();
  const names: string[] = [];
  for (const n of [...FIRST_NAMES, ...rows.map((r) => r.name.replace(/\s+/g, ' ')).sort((a, b) => a.localeCompare(b))]) {
    if (seen.has(norm(n))) continue;
    seen.add(norm(n));
    names.push(n);
  }
  return { names };
}
