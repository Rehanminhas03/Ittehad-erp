// Puts the PPF cars already delivered into the commission ledger and marks November 2026 as paid (see
// reconcilePpfCommission in modules/sales/services/ppfCommission.ts). Run once after the migration; running again is safe.
//   npm run ppf:reconcile                                       shows what would change, changes nothing
//   npm run ppf:reconcile -- --confirm JET-ITH-PF-2026-00020    vouchers known to be paid, separated by commas
//   npm run ppf:reconcile -- --apply                            saves it
import { env } from '../config/env';
import { createDb, transaction } from '../db/client';
import { writeAudit } from '../modules/core/audit';
import '../modules';
import { reconcilePpfCommission, type ReconcileResult } from '../modules/sales/services/ppfCommission';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const at = args.indexOf('--confirm');
const confirmed = at >= 0 ? (args[at + 1] ?? '').split(',').filter(Boolean) : [];
if (at >= 0 && (!confirmed.length || confirmed[0]!.startsWith('--'))) {
  console.error('--confirm needs the voucher numbers, separated by commas');
  process.exit(1);
}

class DryRun extends Error {
  constructor(readonly result: ReconcileResult) {
    super('dry run');
  }
}
const { db, disconnect } = createDb(env.MIGRATION_DATABASE_URL, 1);
let failed = false;
try {
  const result = await transaction(db, async (tx) => {
    const r = await reconcilePpfCommission({ tx, audit: (e) => writeAudit(tx, { actorId: null }, e) }, confirmed);
    // The same work is done and then rolled back, so the preview is exact.
    if (!apply) throw new DryRun(r);
    return r;
  }).catch((e: unknown) => {
    if (e instanceof DryRun) return e.result;
    throw e;
  });
  console.log(apply ? 'SAVED' : 'PREVIEW ONLY: nothing was changed (add --apply to save)');
  console.log(`\nCommissions created: ${result.created.length}`);
  for (const c of result.created) console.log(`  ${c.formNo}  delivered ${c.deliveredOn}  Rs ${c.amount}`);
  console.log(`\nMarked paid (November 2026): ${result.paid.length}`);
  for (const c of result.paid) console.log(`  ${c.formNo}  delivered ${c.deliveredOn}  Rs ${c.amount}`);
  console.log(`\nTo review: ${result.review.length}`);
  for (const r of result.review) console.log(`  ${r.formNo}  ${r.reason}`);
} catch (err) {
  failed = true;
  console.error(err instanceof Error ? err.message : err);
} finally {
  await disconnect();
}
process.exit(failed ? 1 : 0);
