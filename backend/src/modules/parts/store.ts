/**
 * The store desk, second part: the manager's catalogue (new parts, part-number and price changes), the
 * open job cards to issue parts to, and the all-parts stock view with in / out per part.
 */
import { priceWithoutTax } from './tax';
import { scopeWhere } from '../../auth/access';
import { query } from '../../db/client';
import { type SQL, and, eq, raw, sql } from '../../db/sql';
import type { EntityCtx } from '../../entity/types';
import { conflict, forbidden, notFound, validationError } from '../../lib/errors';
import { lessPercent, lineAmount } from '../../lib/money';
import type { PageQuery } from '../../lib/pagination';
import { offsetOf } from '../../lib/pagination';
import type { z } from '../../lib/zod';
import { createCounterSaleInvoice } from '../accounts/service';
import { branch as branchTable, user } from '../core/models';
import { normalizeMobile } from '../master/normalize';
import { inventoryTransaction, legacySale, part, stockItem } from './models';
import { normalizePartNo } from './entities';
import { assertNotOnRequest } from './autoRequest';
import { partLineKind } from './lubricant';
import { PartsPerm as P } from './permissions';
import type { AssignModelsBody, DirectIssueBody, InventoryQuery, ManagePartCreate, ManagePartUpdate, PartPrefixQuery, PriceChangeBody, SaleReportQuery, EarlierSalesQuery, StockSettingsBody } from './schemas';
import { assertBranch, resolveLines } from './service';
import { PART_CATEGORIES } from './categories';
import { moveStockLines } from './stock';
import { jobCardTotals } from '../service/taxFree';

const karachiMonth = () => new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 7);

// =============================================================================
// Manager: add parts, change part numbers and prices (for the brands the manager looks after)
// =============================================================================
/** The catalogue is shared by the group; a store manager may change only the parts of their own brand. */
async function assertBrandRight(ctx: EntityCtx, brand: string | null) {
  const sc = ctx.access.scope(P.catalogManage);
  if (sc.global) return;
  const ids = [...new Set([...sc.dealershipIds, ...sc.branches.map((b) => b.dealershipId)])];
  const brands = ids.length ? (await ctx.tx.dealership.findMany({ where: { id: { in: ids } }, select: { brand: true } })).map((d) => d.brand.toLowerCase()) : [];
  if (!brand || !brands.includes(brand.toLowerCase())) throw forbidden(brand ? `You manage the parts of ${brands.join(', ') || 'no brand'}, not ${brand}` : 'This part has no brand: only the head office can change it');
}

export async function createManagedPart(ctx: EntityCtx, input: z.output<typeof ManagePartCreate>) {
  await assertBrandRight(ctx, input.brand);
  const partNo = normalizePartNo(input.partNo);
  const dup = await ctx.tx.part.findFirst({ where: { partNo }, select: { id: true } });
  if (dup) throw conflict(`Part number ${partNo} already exists`, { existingId: dup.id });
  const row = await ctx.tx.part.create({
    data: { partNo, description: input.description, brand: input.brand, category: input.category ?? null, uom: input.uom, sellingPrice: input.sellingPrice, purchasePrice: input.purchasePrice ?? null, modelIds: input.modelIds ?? [], createdById: ctx.access.userId, updatedById: ctx.access.userId },
  });
  await ctx.audit({ entityType: 'parts.part', entityId: row.id, action: 'create', dealershipId: null, branchId: null, changes: { partNo, description: input.description, sellingPrice: input.sellingPrice } });
  return row;
}

export async function updateManagedPart(ctx: EntityCtx, id: number, input: z.output<typeof ManagePartUpdate>) {
  const before = await ctx.tx.part.findFirst({ where: { id } });
  if (!before) throw validationError([{ in: 'params', path: 'id', message: 'Part not found' }]);
  await assertBrandRight(ctx, before.brand);
  const patch: Record<string, unknown> = {};
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  const set = (k: string, to: unknown, from: unknown) => {
    if (to !== undefined && String(to ?? '') !== String(from ?? '')) {
      patch[k] = to;
      changes[k] = { from, to };
    }
  };
  if (input.partNo !== undefined) {
    const partNo = normalizePartNo(input.partNo);
    if (partNo !== before.partNo) {
      const dup = await ctx.tx.part.findFirst({ where: { partNo }, select: { id: true } });
      if (dup) throw conflict(`Part number ${partNo} already exists`, { existingId: dup.id });
      set('partNo', partNo, before.partNo);
    }
  }
  set('description', input.description, before.description);
  set('category', input.category, before.category);
  set('uom', input.uom, before.uom);
  set('isActive', input.isActive, before.isActive);
  if (input.purchasePrice !== undefined) {
    const to = input.purchasePrice;
    const from = before.purchasePrice?.toString() ?? null;
    const [{ same } = { same: 'false' }] = to === null || from === null ? [{ same: String(to === from) }] : await query<{ same: string }>(ctx.tx, sql`select (${from}::numeric = ${to}::numeric)::text as same`);
    if (same !== 'true') {
      patch.purchasePrice = to;
      changes.purchasePrice = { from, to };
    }
  }
  if (input.modelIds !== undefined) {
    const to = [...new Set(input.modelIds)].sort((a, b) => a - b);
    if (to.join() !== [...before.modelIds].sort((a, b) => a - b).join()) {
      patch.modelIds = to;
      changes.modelIds = { from: before.modelIds, to };
    }
  }
  if (input.sellingPrice !== undefined) {
    const [{ same } = { same: 'true' }] = await query<{ same: string }>(ctx.tx, sql`select (${before.sellingPrice.toString()}::numeric = ${input.sellingPrice}::numeric)::text as same`);
    if (same !== 'true') {
      patch.sellingPrice = input.sellingPrice;
      changes.sellingPrice = { from: before.sellingPrice.toString(), to: input.sellingPrice };
    }
  }
  if (!Object.keys(patch).length) return before;
  const row = await ctx.tx.part.update({ where: { id }, data: { ...patch, updatedById: ctx.access.userId } });
  await ctx.audit({ entityType: 'parts.part', entityId: id, action: 'update', dealershipId: null, branchId: null, changes });
  return row;
}

/**
 * Delete an item. One never received, issued, requested or ordered is deleted for good (with its empty stock rows);
 * one with stock or any history cannot be erased without losing that history, so it is taken off the catalogue
 * instead: inactive, no longer offered on the price list, estimates or job cards.
 */
export async function removeManagedPart(ctx: EntityCtx, id: number) {
  const before = await ctx.tx.part.findFirst({ where: { id } });
  if (!before) throw notFound('Part not found');
  await assertBrandRight(ctx, before.brand);
  const [{ used } = { used: true }] = await query<{ used: boolean }>(
    ctx.tx,
    sql`select (exists (select 1 from parts.inventory_transaction where part_id = ${id})
              or exists (select 1 from parts.goods_receipt_line where part_id = ${id})
              or exists (select 1 from parts.purchase_order_line where part_id = ${id})
              or exists (select 1 from parts.parts_request_line where part_id = ${id})
              or exists (select 1 from parts.stock_adjustment_line where part_id = ${id})
              or exists (select 1 from parts.stock_transfer_line where part_id = ${id})
              or exists (select 1 from parts.stock_item where part_id = ${id} and quantity_on_hand <> 0)) as used`,
  );
  if (!used) {
    await ctx.tx.stockItem.deleteMany({ where: { partId: id } });
    await ctx.tx.part.delete({ where: { id } });
    await ctx.audit({ entityType: 'parts.part', entityId: id, action: 'delete', dealershipId: null, branchId: null, changes: { partNo: before.partNo, description: before.description } });
    return { deleted: true, deactivated: false };
  }
  if (before.isActive) {
    await ctx.tx.part.update({ where: { id }, data: { isActive: false, updatedById: ctx.access.userId } });
    await ctx.audit({ entityType: 'parts.part', entityId: id, action: 'update', dealershipId: null, branchId: null, changes: { isActive: { from: true, to: false } } });
  }
  return { deleted: false, deactivated: true };
}

/** Raise (+) or lower (−) the prices of a brand's parts, optionally one category, by a percentage. */
export async function changePrices(ctx: EntityCtx, input: z.output<typeof PriceChangeBody>) {
  await assertBrandRight(ctx, input.brand);
  const cat: SQL = input.category ? sql`and ${part.category} = ${input.category}` : sql``;
  const rows = await query<{ id: number }>(
    ctx.tx,
    sql`update ${part}
           set ${raw('selling_price')} = round(${part.sellingPrice} * (1 + ${input.percent}::numeric / 100), 2),
               ${raw('updated_at')} = now(), ${raw('updated_by_id')} = ${ctx.access.userId}
         where lower(${part.brand}) = lower(${input.brand}) ${cat}
     returning ${part.id} as "id"`,
  );
  await ctx.audit({ entityType: 'parts.part', entityId: 0, action: 'price_change', dealershipId: null, branchId: null, changes: { brand: input.brand, category: input.category ?? null, percent: input.percent, parts: rows.length } });
  return { changed: rows.length };
}

// =============================================================================
// Open job cards, and issuing against one
// =============================================================================
export async function openJobCards(ctx: EntityCtx, dealershipId: number) {
  if (!ctx.access.canIn(P.issuesCreate, { dealershipId })) throw forbidden();
  const cards = await ctx.tx.jobCard.findMany({
    where: { dealershipId, status: { in: ['open', 'in_progress'] } },
    include: { vehicle: true, visit: true },
    orderBy: { id: 'desc' },
    take: 200,
  });
  const entryIds = cards.map((c) => c.visit.scheduleEntryId).filter((x): x is number => !!x);
  const entryNames = new Map((entryIds.length ? await ctx.tx.vehicleSchedule.findMany({ where: { id: { in: entryIds } }, select: { id: true, name: true } }) : []).map((e) => [e.id, e.name]));
  const models = new Map((await ctx.tx.vehicleModel.findMany({ where: { id: { in: [...new Set(cards.map((c) => c.vehicle.modelId))] } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const customers = new Map((await ctx.tx.customer.findMany({ where: { id: { in: [...new Set(cards.map((c) => c.visit.customerId))] } }, select: { id: true, fullName: true } })).map((c) => [c.id, c.fullName]));
  const userIds = [...new Set(cards.flatMap((c) => [c.advisorId, c.technicianId]).filter((x): x is number => !!x))];
  const users = new Map((userIds.length ? await ctx.tx.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } }) : []).map((u) => [Number(u.id), u.fullName]));
  const lines = cards.length ? await ctx.tx.jobCardLine.findMany({ where: { jobCardId: { in: cards.map((c) => c.id) }, billable: true }, select: { jobCardId: true, kind: true, amount: true, description: true, scheduleItemId: true } }) : [];
  const totals = await jobCardTotals(ctx, lines);
  return cards.map((c) => ({
    id: c.id,
    jobCardNo: c.jobCardNo,
    status: c.status,
    registrationNo: c.vehicle.registrationNo,
    vin: c.vehicle.vin,
    engineNo: c.vehicle.engineNo,
    advisorName: users.get(Number(c.advisorId)) ?? null,
    technicianName: c.technicianId ? users.get(Number(c.technicianId)) ?? null : null,
    totalAmount: (totals.get(Number(c.id)) ?? 0).toFixed(2),
    modelName: models.get(c.vehicle.modelId) ?? null,
    customerName: customers.get(c.visit.customerId) ?? null,
    freeService: c.visit.freeService,
    serviceLabel: entryNames.get(c.visit.scheduleEntryId ?? 0) ?? null,
  }));
}

/** What was invoiced each day, per service advisor, by kind (labour, parts, accessories, lubricants); counter sales sit under their own row. */
export async function dailySales(ctx: EntityCtx, q: { dealershipId: number; from?: string; to?: string }) {
  const readers = [P.stockView, 'service.job_cards.view', 'accounts.invoices.view', 'accounts.reports.view'];
  if (!readers.some((perm) => ctx.access.canIn(perm, { dealershipId: q.dealershipId }))) throw forbidden();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const from = q.from ?? q.to ?? today;
  const to = q.to ?? q.from ?? today;
  // Counter sales belong to the store: they show to the store and the accounts, not to the service side. Other invoices (vehicles) are not part of this report.
  const withCounterSales = ctx.access.canIn(P.issuesCreate, { dealershipId: q.dealershipId }) || ctx.access.canIn('accounts.reports.view', { dealershipId: q.dealershipId });
  const sources = withCounterSales ? sql`i.source_type in ('job_card', 'counter_sale')` : sql`i.source_type = 'job_card'`;
  // The "Sales tax 5%" line of a service is tax, not labour.
  return query<{ date: string; invoiceId: number; invoiceNo: string; roNo: string | null; customerName: string | null; advisorName: string | null; labour: string; parts: string; accessories: string; lubricants: string; other: string; tax: string; total: string; amountPaid: string }>(
    ctx.tx,
    sql`select i.invoice_date::text as "date",
              i.id::int as "invoiceId",
              i.invoice_no as "invoiceNo",
              case when i.source_type = 'job_card' then i.source_no end as "roNo",
              c.full_name as "customerName",
              u.full_name as "advisorName",
              coalesce(sum(l.amount) filter (where l.kind in ('labour', 'sublet') and l.description !~* '^sales tax'), 0)::text as "labour",
              coalesce(sum(l.amount) filter (where l.kind = 'part'), 0)::text as "parts",
              coalesce(sum(l.amount) filter (where l.kind = 'accessory'), 0)::text as "accessories",
              coalesce(sum(l.amount) filter (where l.kind = 'lubricant'), 0)::text as "lubricants",
              coalesce(sum(l.amount) filter (where l.kind not in ('labour', 'sublet', 'part', 'accessory', 'lubricant')), 0)::text as "other",
              (coalesce(sum(l.tax_amount), 0) + coalesce(sum(l.amount) filter (where l.kind in ('labour', 'sublet') and l.description ~* '^sales tax'), 0))::text as "tax",
              coalesce(sum(l.amount + l.tax_amount), 0)::text as "total",
              i.amount_paid::text as "amountPaid"
         from accounts.invoice i
         join accounts.invoice_line l on l.invoice_id = i.id
         left join core.customer c on c.id = i.customer_id
         left join service.job_card jc on i.source_type = 'job_card' and jc.id = i.source_id
         left join service.visit v on v.id = jc.visit_id
         left join core."user" u on u.id = v.advisor_id
        where i.dealership_id = ${q.dealershipId} and i.status in ('issued', 'partially_paid', 'paid')
          and ${sources}
          and i.invoice_date between ${from}::date and ${to}::date
        group by i.id, c.full_name, u.full_name
        order by i.invoice_date desc, i.id desc
        limit 2000`,
  );
}

/** One job card as the store sees it (no prices): who and what car, what the customer said, and the lines the workshop has added. */
export async function storeJobCard(ctx: EntityCtx, jobCardId: number) {
  const jc = await ctx.tx.jobCard.findFirst({ where: { id: jobCardId }, include: { vehicle: true, visit: true } });
  if (!jc) throw notFound('JobCard');
  if (!ctx.access.canIn(P.issuesCreate, { dealershipId: Number(jc.dealershipId) })) throw forbidden();
  const [customer, model, advisor, lines, dealership] = await Promise.all([
    ctx.tx.customer.findFirst({ where: { id: jc.visit.customerId }, select: { fullName: true, mobile: true } }),
    ctx.tx.vehicleModel.findFirst({ where: { id: jc.vehicle.modelId }, select: { name: true } }),
    jc.visit.advisorId ? ctx.tx.user.findFirst({ where: { id: jc.visit.advisorId }, select: { fullName: true } }) : null,
    ctx.tx.jobCardLine.findMany({ where: { jobCardId }, orderBy: { id: 'asc' }, take: 200 }),
    ctx.tx.dealership.findFirst({ where: { id: jc.dealershipId }, select: { code: true } }),
  ]);
  return {
    id: jc.id,
    jobCardNo: jc.jobCardNo,
    status: jc.status,
    customerName: customer?.fullName ?? null,
    vehicleLabel: model?.name ?? null,
    registrationNo: jc.vehicle.registrationNo,
    vin: jc.vehicle.vin,
    odometerKm: jc.visit.odometerKm,
    complaints: jc.visit.complaints ?? null,
    advisorName: advisor?.fullName ?? null,
    freeService: jc.visit.freeService,
    createdAt: jc.createdAt,
    dealershipCode: dealership?.code ?? null,
    visitType: jc.visit.visitType,
    customerMobile: customer?.mobile ?? null,
    variant: jc.vehicle.variant ?? null,
    engineNo: jc.vehicle.engineNo ?? null,
    color: jc.vehicle.color ?? null,
    lines: lines.map((l) => ({
      id: l.id,
      kind: l.kind,
      description: l.description,
      partNo: l.partNo ?? null,
      quantity: String(l.quantity),
      unitPrice: String(l.unitPrice),
      amount: String(l.amount),
      billable: l.billable,
      status: l.status,
    })),
  };
}

/**
 * Parts out of the store against an open job card (the workshop's) or a typed repair order (RO) number, or
 * unused parts back. With a job card, its number and the vehicle come from the after-sales record and the
 * parts are added to the job card's lines (priced for the customer's bill).
 */
/** The customer of a counter sale: found (or added) by mobile, or the dealership's shared walk-in customer. */
async function counterCustomer(ctx: EntityCtx, dealershipId: number, name?: string | null, mobile?: string | null, details: { cnic?: string | null; ntn?: string | null; address?: string | null } = {}) {
  // What was typed for the CNIC, NTN and address is kept on the customer (an empty box leaves what is saved).
  const extra = Object.fromEntries(Object.entries({ cnic: details.cnic?.trim(), ntn: details.ntn?.trim(), address: details.address?.trim() }).filter(([, v]) => !!v));
  const given = mobile?.trim();
  const normalized = given ? normalizeMobile(given) : null;
  if (given && !normalized) throw validationError([{ in: 'body', path: 'customerMobile', message: 'Enter a valid mobile number' }]);
  const mobileNormalized = normalized ?? '+920000000000';
  const found = await ctx.tx.customer.findFirst({ where: { dealershipId, mobileNormalized }, select: { id: true } });
  // A CNIC belongs to one customer of the dealership: say so, rather than fail on the database's unique rule.
  if (normalized && extra.cnic) {
    const holder = await ctx.tx.customer.findFirst({ where: { dealershipId, cnic: extra.cnic, ...(found ? { id: { not: found.id } } : {}) }, select: { id: true } });
    if (holder) throw validationError([{ in: 'body', path: 'customerCnic', message: "This CNIC is already saved for another customer with a different mobile number. Use that customer's mobile number, or leave the CNIC empty" }]);
  }
  if (found) {
    if (normalized && Object.keys(extra).length) await ctx.tx.customer.update({ where: { id: found.id }, data: { ...extra, updatedById: ctx.access.userId } });
    return Number(found.id);
  }
  if (normalized && !name?.trim()) throw validationError([{ in: 'body', path: 'customerName', message: 'Enter the customer name' }]);
  const c = await ctx.tx.customer.create({
    data: { dealershipId, kind: 'individual', fullName: normalized ? name!.trim() : 'Walk-in customer', mobile: normalized ? given! : '0000000000', mobileNormalized, ...(normalized ? extra : {}), createdById: ctx.access.userId, updatedById: ctx.access.userId },
  });
  return Number(c.id);
}

export async function issueDirect(ctx: EntityCtx, input: z.output<typeof DirectIssueBody>) {
  const target = { dealershipId: input.dealershipId, branchId: input.branchId };
  if (!ctx.access.canIn(P.issuesCreate, target)) throw forbidden();
  await assertBranch(ctx, input.dealershipId, input.branchId);
  const jc = input.jobCardId
    ? await ctx.tx.jobCard.findFirst({ where: { id: input.jobCardId, dealershipId: input.dealershipId }, include: { vehicle: true } })
    : null;
  if (input.jobCardId && !jc) throw validationError([{ in: 'body', path: 'jobCardId', message: 'Choose a job card of this dealership' }]);
  if (jc && !['open', 'in_progress'].includes(jc.status)) throw conflict(`Job card ${jc.jobCardNo} is ${jc.status}: parts can only be issued to an open job card`);
  const referenceNo = jc ? jc.jobCardNo : (input.referenceNo ?? '').trim() || (input.counterSale ? 'Counter Sale' : '');
  if (referenceNo.length < 2) throw validationError([{ in: 'body', path: 'referenceNo', message: 'Choose the open job card, or enter the repair order number' }]);
  const vehicleRef = jc ? [jc.vehicle.registrationNo, jc.vehicle.vin].filter(Boolean).join(' / ') || null : (input.vehicleRef ?? null);

  const lines = await resolveLines(ctx, input.lines);
  const out = input.kind === 'issue';
  const note = vehicleRef ? `Vehicle ${vehicleRef}` : null;
  const priceOf = (l: (typeof lines)[number]) => l.unitPrice ?? l.part.sellingPrice.toString();

  // The job card's own lines first, so a return can never take back more than was issued to it.
  if (jc) {
    for (const [i, l] of lines.entries()) {
      if (out) {
        await assertNotOnRequest(ctx, Number(jc.id), l.part, `lines.${i}.partNo`);
        continue;
      }
      const existing = await ctx.tx.jobCardLine.findFirst({ where: { jobCardId: jc.id, partNo: l.part.partNo, source: 'parts' } });
      const have = existing ? Number(existing.quantity) : 0;
      if (Number(l.quantity) > have) throw validationError([{ in: 'body', path: `lines.${i}.quantity`, message: `Only ${have} of ${l.part.partNo} were issued to ${jc.jobCardNo}` }]);
    }
  }

  const results = await moveStockLines(
    ctx,
    lines.map((l) => ({
      ...target,
      partId: l.part.id,
      type: out ? ('issue' as const) : ('return' as const),
      quantity: out ? `-${l.quantity}` : l.quantity,
      unitPrice: priceOf(l),
      discountPercent: l.discountPercent ?? null,
      referenceType: jc ? 'job_card' : 'repair_order',
      referenceId: jc ? jc.id : 0,
      referenceNo,
      notes: note,
      invoiceNo: input.invoiceNo?.trim() || null,
      remarks: input.notes?.trim() || null,
    })),
  );

  if (jc) {
    for (const l of lines) {
      const pct = l.discountPercent ?? '0';
      // A line of the same part with the same discount is added to; a different discount is its own line.
      const existing =
        (await ctx.tx.jobCardLine.findFirst({ where: { jobCardId: jc.id, partNo: l.part.partNo, source: 'parts', discountPercent: pct } })) ??
        (out ? null : await ctx.tx.jobCardLine.findFirst({ where: { jobCardId: jc.id, partNo: l.part.partNo, source: 'parts' } }));
      const delta = out ? Number(l.quantity) : -Number(l.quantity);
      const qty = (existing ? Number(existing.quantity) : 0) + delta;
      if (existing) {
        if (qty <= 0) await ctx.tx.jobCardLine.deleteMany({ where: { id: existing.id } });
        else await ctx.tx.jobCardLine.update({ where: { id: existing.id }, data: { quantity: String(qty), amount: lessPercent(lineAmount(existing.unitPrice.toString(), String(qty)), existing.discountPercent.toString()) } });
      } else if (out) {
        // On the job card at the price without tax: the 18% is added once, when it is billed.
        const price = priceWithoutTax(priceOf(l));
        await ctx.tx.jobCardLine.create({
          data: { dealershipId: jc.dealershipId, jobCardId: jc.id, kind: partLineKind(l.part), description: l.part.description, partNo: l.part.partNo, quantity: l.quantity, unitPrice: price, discountPercent: pct, amount: lessPercent(lineAmount(price, l.quantity), pct), source: 'parts', status: 'done', doneById: ctx.access.userId, doneAt: new Date() },
        });
      }
    }
  }
  // A counter sale has no job card to bill on: its own invoice is made for the customer and goes to Accounts.
  const invoice =
    input.counterSale && out && !jc
      ? await createCounterSaleInvoice(ctx, {
          ...target,
          customerId: await counterCustomer(ctx, input.dealershipId, input.customerName, input.customerMobile, { cnic: input.customerCnic, ntn: input.customerNtn, address: input.customerAddress }),
          notes: [input.customerMobile?.trim() ? null : input.customerName?.trim() ? `Customer: ${input.customerName.trim()}` : null, input.notes?.trim()].filter(Boolean).join(' · ') || null,
          lines: lines.map((l) => {
            const pct = l.discountPercent ?? '0';
            return {
              kind: partLineKind(l.part),
              description: Number(pct) > 0 ? `${l.part.description} (${pct}% discount)` : l.part.description,
              partNo: l.part.partNo,
              quantity: l.quantity,
              // The invoice adds the 18% itself: the price without tax.
              unitPrice: lessPercent(priceWithoutTax(priceOf(l)), pct),
            };
          }),
        })
      : null;
  await ctx.audit({ entityType: 'parts.part', entityId: 0, action: out ? 'issue' : 'return', ...target, changes: { referenceNo, jobCardId: jc?.id ?? null, counterInvoiceId: invoice?.id ?? null, lines: input.lines } });
  return {
    referenceNo,
    kind: input.kind,
    invoiceId: invoice?.id ?? null,
    invoiceNo: invoice?.invoiceNo ?? null,
    lines: lines.map((l, i) => ({ partNo: l.part.partNo, description: l.part.description, quantity: l.quantity, unitCost: results[i]!.unitCost, unitPrice: priceOf(l), discountPercent: l.discountPercent ?? '0', netAmount: lessPercent(lineAmount(priceOf(l), l.quantity), l.discountPercent ?? '0'), balanceAfter: results[i]!.balanceAfter })),
  };
}

// =============================================================================
// Every part with its stock, and what came in and went out this month
// =============================================================================
export async function inventory(ctx: EntityCtx, q: PageQuery, f: z.output<typeof InventoryQuery>) {
  const stockConds: SQL[] = [scopeWhere(ctx.access.scope(P.stockView), { dealership: stockItem.dealershipId, branch: stockItem.branchId })];
  const moveConds: SQL[] = [scopeWhere(ctx.access.scope(P.stockView), { dealership: inventoryTransaction.dealershipId, branch: inventoryTransaction.branchId })];
  if (f.dealershipId) {
    stockConds.push(eq(stockItem.dealershipId, f.dealershipId));
    moveConds.push(eq(inventoryTransaction.dealershipId, f.dealershipId));
  }
  if (f.branchId) {
    stockConds.push(eq(stockItem.branchId, f.branchId));
    moveConds.push(eq(inventoryTransaction.branchId, f.branchId));
  }
  moveConds.push(sql`to_char(${inventoryTransaction.occurredAt} at time zone 'Asia/Karachi', 'YYYY-MM') = ${karachiMonth()}`);

  const conds: SQL[] = [sql`${part.isActive}`];
  if (f.brand) conds.push(sql`lower(${part.brand}) = lower(${f.brand})`);
  if (f.category) conds.push(eq(part.category, f.category));
  if (f.modelId) conds.push(sql`${f.modelId}::int = any(${part.modelIds})`);
  if (q.q?.trim()) {
    const like = `%${q.q.trim()}%`;
    conds.push(sql`(${part.partNo} ilike ${like} or ${part.description} ilike ${like})`);
  }
  if (f.inStock) conds.push(sql`coalesce(s.on_hand, 0) > 0`);
  if (f.lowStock) conds.push(sql`(coalesce(s.reorder, 0) > 0 and coalesce(s.on_hand, 0) <= s.reorder)`);
  const joins = sql`
    left join (select ${stockItem.partId} as part_id, sum(${stockItem.quantityOnHand}) as on_hand,
                      sum(${stockItem.quantityOnHand} * ${stockItem.averageCost}) as value, max(${stockItem.reorderLevel}) as reorder, min(${stockItem.binLocation}) as bin
                 from ${stockItem} where ${and(...stockConds)!} group by ${stockItem.partId}) s on s.part_id = ${part.id}
    left join (select ${inventoryTransaction.partId} as part_id,
                      sum(${inventoryTransaction.quantity}) filter (where ${inventoryTransaction.quantity} > 0) as in_qty,
                      -sum(${inventoryTransaction.quantity}) filter (where ${inventoryTransaction.quantity} < 0) as out_qty
                 from ${inventoryTransaction} where ${and(...moveConds)!} group by ${inventoryTransaction.partId}) m on m.part_id = ${part.id}`;
  const where = and(...conds)!;
  const items = await query<{
    partId: number; partNo: string; description: string; brand: string | null; category: string | null; modelIds: number[]; sellingPrice: string;
    onHand: string; stockValue: string; reorderLevel: string; binLocation: string | null; inThisMonth: string; outThisMonth: string;
  }>(
    ctx.tx,
    sql`select ${part.id} as "partId", ${part.partNo} as "partNo", ${part.description} as "description", ${part.brand} as "brand", ${part.category} as "category", ${part.modelIds} as "modelIds",
               ${part.sellingPrice}::text as "sellingPrice", coalesce(s.on_hand, 0)::text as "onHand",
               coalesce(round(s.value, 2), 0)::text as "stockValue", coalesce(s.reorder, 0)::text as "reorderLevel", s.bin as "binLocation",
               coalesce(m.in_qty, 0)::text as "inThisMonth", coalesce(m.out_qty, 0)::text as "outThisMonth"
          from ${part} ${joins}
         where ${where}
         order by (coalesce(s.on_hand, 0) > 0) desc, ${part.partNo}
         limit ${q.pageSize} offset ${offsetOf(q)}`,
  );
  const [{ total } = { total: 0 }] = await query<{ total: number }>(ctx.tx, sql`select count(*)::int as total from ${part} ${joins} where ${where}`);
  const [t] = await query<{ stockValue: string; parts: number }>(
    ctx.tx,
    sql`select coalesce(round(sum(s.value), 2), 0)::text as "stockValue", (count(*) filter (where s.on_hand > 0))::int as "parts" from ${part} ${joins} where ${where}`,
  );
  return { items, total, page: q.page, pageSize: q.pageSize, stockValue: t?.stockValue ?? '0', partsInStock: t?.parts ?? 0 };
}

/** The brand's parts grouped by the first characters of the part code, with the models assigned to each group. */
export async function partPrefixes(ctx: EntityCtx, f: z.output<typeof PartPrefixQuery>) {
  await assertBrandRight(ctx, f.brand);
  return query<{ prefix: string; parts: number; assigned: number; sample: string; modelIds: number[] }>(
    ctx.tx,
    sql`select left(${part.partNo}, ${f.length}::int) as "prefix", count(*)::int as "parts",
               (count(*) filter (where cardinality(${part.modelIds}) > 0))::int as "assigned",
               min(${part.description}) as "sample",
               coalesce(min(${part.modelIds}::text) filter (where cardinality(${part.modelIds}) > 0), '{}')::int[] as "modelIds"
          from ${part}
         where lower(${part.brand}) = lower(${f.brand}) and ${part.isActive}
         group by 1 order by 2 desc, 1 limit 200`,
  );
}

/** Set (or add) the vehicle models of all parts of a brand whose code starts with a prefix. */
export async function assignModels(ctx: EntityCtx, input: z.output<typeof AssignModelsBody>) {
  await assertBrandRight(ctx, input.brand);
  const ids = [...new Set(input.modelIds)];
  if (ids.length) {
    const ok = await ctx.tx.vehicleModel.findMany({ where: { id: { in: ids }, brand: { equals: input.brand, mode: 'insensitive' } }, select: { id: true } });
    if (ok.length !== ids.length) throw validationError([{ in: 'body', path: 'modelIds', message: `Choose ${input.brand} models only` }]);
  }
  const prefix = normalizePartNo(input.prefix);
  const arr = `{${ids.join(',')}}`;
  const set = input.mode === 'add'
    ? sql`(select coalesce(array_agg(distinct x order by x), '{}') from unnest(${part.modelIds} || ${arr}::int[]) x)`
    : sql`${arr}::int[]`;
  const rows = await query<{ id: number }>(
    ctx.tx,
    sql`update ${part} set ${raw('model_ids')} = ${set}, ${raw('updated_at')} = now(), ${raw('updated_by_id')} = ${ctx.access.userId}
         where lower(${part.brand}) = lower(${input.brand}) and ${part.partNo} like ${prefix + '%'} returning ${part.id} as "id"`,
  );
  await ctx.audit({ entityType: 'parts.part', entityId: 0, action: 'assign_models', dealershipId: null, branchId: null, changes: { brand: input.brand, prefix, modelIds: ids, mode: input.mode, parts: rows.length } });
  return { changed: rows.length };
}

/** The active vehicle models of a brand (all brands when none is given), for the Vehicle filter. */
export async function partVehicleModels(ctx: EntityCtx, brand?: string) {
  return ctx.tx.vehicleModel.findMany({
    where: { isActive: true, ...(brand ? { brand: { equals: brand, mode: 'insensitive' as const } } : {}) },
    select: { id: true, brand: true, name: true },
    orderBy: [{ brand: 'asc' }, { name: 'asc' }],
    take: 200,
  });
}

/**
 * The sale report: one line per part issued (a return is a negative line), with the RO / job card number, the
 * invoice, the price charged and the cost, for a period. Within the caller's stores.
 */
export async function saleReport(ctx: EntityCtx, f: z.output<typeof SaleReportQuery>) {
  const conds: SQL[] = [
    scopeWhere(ctx.access.scope(P.stockView), { dealership: inventoryTransaction.dealershipId, branch: inventoryTransaction.branchId }),
    sql`${inventoryTransaction.type} in ('issue', 'return')`,
  ];
  if (f.dealershipId) conds.push(eq(inventoryTransaction.dealershipId, f.dealershipId));
  if (f.branchId) conds.push(eq(inventoryTransaction.branchId, f.branchId));
  const day = sql`(${inventoryTransaction.occurredAt} at time zone 'Asia/Karachi')::date`;
  if (f.from) conds.push(sql`${day} >= ${f.from}::date`);
  if (f.to) conds.push(sql`${day} <= ${f.to}::date`);
  const qty = sql`(-${inventoryTransaction.quantity})`;
  const price = sql`coalesce(${inventoryTransaction.unitPrice}, ${part.sellingPrice})`;
  const disc = sql`coalesce(${inventoryTransaction.discountPercent}, 0)`;
  return query<{
    date: string; roNo: string | null; invoiceNo: string | null; partNo: string; partName: string; quantity: string;
    unitPrice: string; discountPercent: string; totalPrice: string; remarks: string | null; unitCost: string; totalCost: string; vehicle: string | null; store: string; issuedBy: string | null;
  }>(
    ctx.tx,
    sql`select to_char(${day}, 'DD-Mon-YYYY') as "date", ${inventoryTransaction.referenceNo} as "roNo", ${inventoryTransaction.invoiceNo} as "invoiceNo",
               ${part.partNo} as "partNo", ${part.description} as "partName", ${qty}::text as "quantity",
               ${price}::text as "unitPrice", ${disc}::text as "discountPercent", round(${qty} * ${price} * (1 - ${disc} / 100), 2)::text as "totalPrice",
               ${inventoryTransaction.remarks} as "remarks", ${inventoryTransaction.unitCost}::text as "unitCost",
               round(${qty} * ${inventoryTransaction.unitCost}, 2)::text as "totalCost",
               ${inventoryTransaction.notes} as "vehicle", ${branchTable.name} as "store", ${user.fullName} as "issuedBy"
          from ${inventoryTransaction}
          inner join ${part} on ${part.id} = ${inventoryTransaction.partId}
          inner join ${branchTable} on ${branchTable.id} = ${inventoryTransaction.branchId}
          left join ${user} on ${user.id} = ${inventoryTransaction.actorId}
         where ${and(...conds)!}
         order by ${inventoryTransaction.occurredAt} desc, ${inventoryTransaction.id} desc
         limit 20000`,
  );
}

/** The sales recorded before the system (the sale report sheet): a page of lines, with the totals of the whole search. */
export async function earlierSales(ctx: EntityCtx, f: z.output<typeof EarlierSalesQuery>) {
  const conds: SQL[] = [scopeWhere(ctx.access.scope(P.stockView), { dealership: legacySale.dealershipId })];
  if (f.dealershipId) conds.push(eq(legacySale.dealershipId, f.dealershipId));
  if (f.q) {
    const like = `%${f.q}%`;
    conds.push(sql`(${legacySale.invoiceNo} ilike ${like} or ${legacySale.roNo} ilike ${like} or ${legacySale.partNo} ilike ${like} or ${legacySale.partName} ilike ${like} or ${legacySale.remarks} ilike ${like})`);
  }
  const where = and(...conds)!;
  const items = await query<{ lineNo: number; roNo: string | null; invoiceNo: string | null; partNo: string; partName: string; quantity: string; unitPrice: string; totalPrice: string; remarks: string | null }>(
    ctx.tx,
    sql`select ${legacySale.lineNo} as "lineNo", ${legacySale.roNo} as "roNo", ${legacySale.invoiceNo} as "invoiceNo", ${legacySale.partNo} as "partNo",
               ${legacySale.partName} as "partName", ${legacySale.quantity}::text as "quantity", ${legacySale.unitPrice}::text as "unitPrice",
               ${legacySale.totalPrice}::text as "totalPrice", ${legacySale.remarks} as "remarks"
          from ${legacySale} where ${where} order by ${legacySale.lineNo} desc limit ${f.pageSize} offset ${(f.page - 1) * f.pageSize}`,
  );
  const [t] = await query<{ total: number; invoices: number; totalAmount: string; totalQuantity: string }>(
    ctx.tx,
    sql`select count(*)::int as "total", count(distinct ${legacySale.invoiceNo})::int as "invoices",
               coalesce(sum(${legacySale.totalPrice}), 0)::text as "totalAmount", coalesce(sum(${legacySale.quantity}), 0)::text as "totalQuantity"
          from ${legacySale} where ${where}`,
  );
  return { items, page: f.page, pageSize: f.pageSize, total: t?.total ?? 0, invoices: t?.invoices ?? 0, totalAmount: t?.totalAmount ?? '0', totalQuantity: t?.totalQuantity ?? '0' };
}

/** The Store Manager sets a part's bin and reorder level in a store (also for a part with no stock yet). */
export async function setStockSettings(ctx: EntityCtx, input: z.output<typeof StockSettingsBody>) {
  const b = await ctx.tx.branch.findFirst({ where: { id: input.branchId }, select: { dealershipId: true } });
  if (!b) throw validationError([{ in: 'body', path: 'branchId', message: 'Choose a store' }]);
  if (!ctx.access.canIn(P.stockManage, { dealershipId: b.dealershipId, branchId: input.branchId })) throw forbidden();
  const p = await ctx.tx.part.findFirst({ where: { id: input.partId }, select: { id: true } });
  if (!p) throw validationError([{ in: 'body', path: 'partId', message: 'Part not found' }]);
  await ctx.tx.stockItem.createMany({ data: [{ dealershipId: b.dealershipId, branchId: input.branchId, partId: input.partId }], skipDuplicates: true });
  const bin = input.binLocation?.trim() || null;
  const row = await ctx.tx.stockItem.update({
    where: { branchId_partId: { branchId: input.branchId, partId: input.partId } },
    data: { binLocation: bin, reorderLevel: input.reorderLevel },
    select: { id: true, binLocation: true, reorderLevel: true },
  });
  await ctx.audit({ entityType: 'parts.stock_item', entityId: row.id, action: 'update', dealershipId: b.dealershipId, branchId: input.branchId, changes: { binLocation: bin, reorderLevel: input.reorderLevel } });
  return { partId: input.partId, branchId: input.branchId, binLocation: row.binLocation, reorderLevel: row.reorderLevel.toString() };
}

/** Distinct categories of a brand's parts, for the filter lists. */
export async function partCategories(_ctx: EntityCtx, _brand?: string) {
  return [...PART_CATEGORIES];
}

