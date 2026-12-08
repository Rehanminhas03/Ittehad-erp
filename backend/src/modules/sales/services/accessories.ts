/**
 * Accessories vouchers (Jetour only). The sales team (Salesperson, CRO, Assistant Manager, Managers; not the Sales Admin)
 * issues a voucher from the dealership's accessories price list; the Managers keep that list.
 */
import type { EntityCtx } from '../../../entity/types';
import { forbidden, notFound, validationError } from '../../../lib/errors';
import { pakistanToday } from '../../../lib/dates';
import type { z } from '../../../lib/zod';
import { DocType, nextDocumentNumber } from '../../core/documents';
import type { AccessoryCreate, AccessoryListQuery, AccessoryPaymentCreate, AccessoryUpdate, AccessoryVoucherCreate, AccessoryVoucherListQuery, AccessoryVoucherUpdate } from '../accessorySchemas';
import { SalesPerm as P } from '../permissions';

type Line = { accessoryId: number; name: string; price: number; installation: number; discount: number };

const holds = (ctx: EntityCtx, dealershipId: number, code: string) => ctx.access.grantsFor(code).some((g) => g.dealershipId === null || g.dealershipId === dealershipId);
const sees = (ctx: EntityCtx, d: number) => [P.accessoriesViewOwn, P.accessoriesViewAll, P.accessoriesCreate, P.accessoriesManage].some((c) => holds(ctx, d, c));

async function jetour(ctx: EntityCtx, dealershipId: number) {
  if (!sees(ctx, dealershipId)) throw forbidden('You cannot use accessories vouchers here');
  const d = await ctx.tx.dealership.findUnique({ where: { id: dealershipId }, select: { brand: true } });
  if (d?.brand !== 'Jetour') throw forbidden('Accessories vouchers are for Jetour');
}

// ---- the price list ----
const item = (r: { id: unknown; dealershipId: unknown; name: string; price: unknown; installation: unknown; isActive: boolean }) => ({
  id: Number(r.id),
  dealershipId: Number(r.dealershipId),
  name: r.name,
  price: Number(r.price),
  installation: Number(r.installation),
  isActive: r.isActive,
});

export async function listAccessories(ctx: EntityCtx, q: z.output<typeof AccessoryListQuery>) {
  await jetour(ctx, q.dealershipId);
  const canManagePrices = holds(ctx, q.dealershipId, P.accessoriesManage);
  const rows = await ctx.tx.accessory.findMany({
    where: { dealershipId: q.dealershipId, ...(canManagePrices ? {} : { isActive: true }) },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  });
  return { canManagePrices, items: rows.map(item) };
}

async function sameName(ctx: EntityCtx, dealershipId: number, name: string, except?: number) {
  const other = await ctx.tx.accessory.findFirst({ where: { dealershipId, name: { equals: name, mode: 'insensitive' }, ...(except ? { id: { not: except } } : {}) }, select: { id: true } });
  if (other) throw validationError([{ in: 'body', path: 'name', message: 'This item is already on the price list' }]);
}

export async function createAccessory(ctx: EntityCtx, input: z.output<typeof AccessoryCreate>) {
  await jetour(ctx, input.dealershipId);
  if (!holds(ctx, input.dealershipId, P.accessoriesManage)) throw forbidden('Only a Manager changes the accessories price list');
  await sameName(ctx, input.dealershipId, input.name);
  const sortOrder = (await ctx.tx.accessory.count({ where: { dealershipId: input.dealershipId } })) + 1;
  const row = await ctx.tx.accessory.create({ data: { ...input, sortOrder, updatedById: ctx.access.userId } });
  await ctx.audit({ entityType: 'sales.accessory', entityId: Number(row.id), action: 'create', dealershipId: input.dealershipId, branchId: null, changes: { name: input.name, price: input.price, installation: input.installation } });
  return item(row);
}

export async function updateAccessory(ctx: EntityCtx, id: number, input: z.output<typeof AccessoryUpdate>) {
  const row = await ctx.tx.accessory.findUnique({ where: { id } });
  if (!row) throw notFound('Accessory not found');
  const dealershipId = Number(row.dealershipId);
  if (!holds(ctx, dealershipId, P.accessoriesManage)) throw forbidden('Only a Manager changes the accessories price list');
  if (input.name) await sameName(ctx, dealershipId, input.name, id);
  const updated = await ctx.tx.accessory.update({ where: { id }, data: { ...input, updatedAt: new Date(), updatedById: ctx.access.userId } });
  const before = item(row);
  await ctx.audit({
    entityType: 'sales.accessory',
    entityId: id,
    action: 'update',
    dealershipId,
    branchId: null,
    changes: Object.fromEntries(Object.entries(input).map(([k, v]) => [k, { from: before[k as keyof typeof before], to: v }])),
  });
  return item(updated);
}

// ---- vouchers ----
/** Tax added on the installation charges. */
export const INSTALLATION_TAX_PCT = 5;

/** Whole rupees. The overall discount applies to the prices (after the item discounts) and to the installation; the tax is on the installation after its discount. */
export function voucherTotals(lines: Line[], pricePct: number, installPct: number, advance: number, discountAmount = 0) {
  const sum = (f: (l: Line) => number) => lines.reduce((n, l) => n + f(l), 0);
  const priceTotal = sum((l) => l.price);
  const installationTotal = sum((l) => l.installation);
  const itemDiscount = sum((l) => l.discount);
  const pctDiscount = Math.round(((priceTotal - itemDiscount) * pricePct) / 100);
  const priceDiscount = pctDiscount + Math.min(discountAmount, Math.max(0, priceTotal - itemDiscount - pctDiscount));
  const installationDiscount = Math.round((installationTotal * installPct) / 100);
  const installationTaxPct = INSTALLATION_TAX_PCT;
  const installationTax = Math.round(((installationTotal - installationDiscount) * installationTaxPct) / 100);
  const total = priceTotal - itemDiscount - priceDiscount + installationTotal - installationDiscount + installationTax;
  return { priceTotal, installationTotal, itemDiscount, priceDiscount, installationDiscount, installationTaxPct, installationTax, total, balance: total - advance };
}

type VoucherRow = Awaited<ReturnType<EntityCtx['tx']['accessoryVoucher']['findMany']>>[number];

async function present(ctx: EntityCtx, rows: VoucherRow[]) {
  const ids = [...new Set(rows.map((r) => Number(r.ownerId)))];
  const users = ids.length ? await ctx.tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } }) : [];
  const paid = rows.length ? await ctx.tx.accessoryPayment.findMany({ where: { voucherId: { in: rows.map((r) => r.id) } }, orderBy: [{ receivedOn: 'asc' }, { id: 'asc' }] }) : [];
  const receivers = [...new Set(paid.map((p) => Number(p.createdById)))].filter((x) => !ids.includes(x));
  const more = receivers.length ? await ctx.tx.user.findMany({ where: { id: { in: receivers } }, select: { id: true, fullName: true } }) : [];
  const name = new Map([...users, ...more].map((u) => [Number(u.id), u.fullName]));
  return rows.map((r) => {
    const dealershipId = Number(r.dealershipId);
    const items = r.items as unknown as Line[];
    const pricePct = Number(r.discountPricePct);
    const installPct = Number(r.discountInstallPct);
    const discountAmount = Number(r.discountAmount);
    const advance = Number(r.advance);
    const payments = paid
      .filter((p) => Number(p.voucherId) === Number(r.id))
      .map((p) => ({
        id: Number(p.id),
        amount: Number(p.amount),
        method: p.method as 'cash',
        reference: p.reference,
        receivedOn: String(p.receivedOn).slice(0, 10),
        receivedByName: name.get(Number(p.createdById)) ?? null,
      }));
    const totals = voucherTotals(items, pricePct, installPct, advance, discountAmount);
    const received = advance + payments.reduce((n, p) => n + p.amount, 0);
    return {
      id: Number(r.id),
      dealershipId,
      voucherNo: r.voucherNo,
      voucherDate: String(r.voucherDate).slice(0, 10),
      customerName: r.customerName,
      customerMobile: r.customerMobile,
      customerEmail: r.customerEmail,
      customerCnic: r.customerCnic,
      customerNtn: r.customerNtn,
      chassisNo: r.chassisNo,
      engineNo: r.engineNo,
      referredBy: r.referredBy,
      pboNo: r.pboNo,
      vehicle: r.vehicle,
      items,
      discountPricePct: pricePct,
      discountInstallPct: installPct,
      discountAmount,
      advance,
      ...totals,
      received,
      balance: totals.total - received,
      payments,
      canRemovePayments: holds(ctx, dealershipId, P.accessoriesManage),
      notes: r.notes,
      ownerId: Number(r.ownerId),
      ownerName: name.get(Number(r.ownerId)) ?? null,
      canEdit: canEdit(ctx, dealershipId, Number(r.ownerId)),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  });
}

const canEdit = (ctx: EntityCtx, dealershipId: number, ownerId: number) =>
  holds(ctx, dealershipId, P.accessoriesManage) || (ownerId === ctx.access.userId && holds(ctx, dealershipId, P.accessoriesCreate));

export async function listAccessoryVouchers(ctx: EntityCtx, q: z.output<typeof AccessoryVoucherListQuery>) {
  await jetour(ctx, q.dealershipId);
  const all = holds(ctx, q.dealershipId, P.accessoriesViewAll);
  const like = q.q ? { contains: q.q, mode: 'insensitive' as const } : null;
  const rows = await ctx.tx.accessoryVoucher.findMany({
    where: {
      dealershipId: q.dealershipId,
      ...(all ? {} : { ownerId: ctx.access.userId }),
      ...(q.from || q.to ? { voucherDate: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00Z`) } : {}), ...(q.to ? { lte: new Date(`${q.to}T00:00:00Z`) } : {}) } } : {}),
      ...(like ? { OR: [{ customerName: like }, { customerMobile: like }, { voucherNo: like }, { pboNo: like }, { chassisNo: like }, { customerCnic: like }, { customerNtn: like }] } : {}),
    },
    orderBy: [{ id: 'desc' }],
    take: 1000,
  });
  return { items: await present(ctx, rows) };
}

async function visible(ctx: EntityCtx, id: number) {
  const r = await ctx.tx.accessoryVoucher.findUnique({ where: { id } });
  if (!r) throw notFound('Voucher not found');
  const d = Number(r.dealershipId);
  if (!holds(ctx, d, P.accessoriesViewAll) && !(Number(r.ownerId) === ctx.access.userId && sees(ctx, d))) throw notFound('Voucher not found');
  return r;
}

export async function getAccessoryVoucher(ctx: EntityCtx, id: number) {
  return (await present(ctx, [await visible(ctx, id)]))[0]!;
}

/** Each chosen item with the list's price; an item already on the voucher keeps the price it was issued at. */
async function linesOf(ctx: EntityCtx, dealershipId: number, chosen: { accessoryId: number; discount: number }[], before: Line[] = []) {
  const ids = chosen.map((c) => c.accessoryId);
  if (new Set(ids).size !== ids.length) throw validationError([{ in: 'body', path: 'items', message: 'An item is chosen twice' }]);
  const list = await ctx.tx.accessory.findMany({ where: { dealershipId, id: { in: ids } } });
  return chosen.map((c): Line => {
    const kept = before.find((l) => l.accessoryId === c.accessoryId);
    const now = list.find((a) => Number(a.id) === c.accessoryId);
    if (!kept && (!now || !now.isActive)) throw validationError([{ in: 'body', path: 'items', message: 'An item is no longer on the price list' }]);
    const base = kept ?? { accessoryId: c.accessoryId, name: now!.name, price: Number(now!.price), installation: Number(now!.installation) };
    if (c.discount > base.price) throw validationError([{ in: 'body', path: 'items', message: `The discount on ${base.name} is more than its price` }]);
    return { accessoryId: base.accessoryId, name: base.name, price: base.price, installation: base.installation, discount: c.discount };
  });
}

function checkAdvance(lines: Line[], input: { discountPricePct: number; discountInstallPct: number; discountAmount: number; advance: number }) {
  const base = voucherTotals(lines, input.discountPricePct, 0, 0);
  if (input.discountAmount > base.priceTotal - base.itemDiscount - base.priceDiscount) {
    throw validationError([{ in: 'body', path: 'discountAmount', message: 'The discount on amount is more than the prices left after the other discounts' }]);
  }
  if (voucherTotals(lines, input.discountPricePct, input.discountInstallPct, input.advance, input.discountAmount).balance < 0) {
    throw validationError([{ in: 'body', path: 'advance', message: 'The advance is more than the total' }]);
  }
}

export async function createAccessoryVoucher(ctx: EntityCtx, input: z.output<typeof AccessoryVoucherCreate>) {
  const { dealershipId, items: chosen, ...rest } = input;
  await jetour(ctx, dealershipId);
  if (!holds(ctx, dealershipId, P.accessoriesCreate)) throw forbidden('You cannot issue accessories vouchers');
  const items = await linesOf(ctx, dealershipId, chosen);
  if (input.discountAmount && !holds(ctx, dealershipId, P.accessoriesManage)) throw forbidden('Only a Manager gives a discount in rupees');
  checkAdvance(items, input);
  const row = await ctx.tx.accessoryVoucher.create({
    data: {
      ...rest,
      dealershipId,
      items,
      voucherNo: await nextDocumentNumber(ctx.tx, dealershipId, DocType.accessoryVoucher),
      voucherDate: new Date(`${pakistanToday()}T00:00:00Z`),
      ownerId: ctx.access.userId,
      updatedById: ctx.access.userId,
    },
    select: { id: true, voucherNo: true },
  });
  await ctx.audit({ entityType: 'sales.accessory_voucher', entityId: Number(row.id), action: 'create', dealershipId, branchId: null, changes: { voucherNo: row.voucherNo, customerName: input.customerName } });
  return getAccessoryVoucher(ctx, Number(row.id));
}

export async function updateAccessoryVoucher(ctx: EntityCtx, id: number, input: z.output<typeof AccessoryVoucherUpdate>) {
  const r = await visible(ctx, id);
  const dealershipId = Number(r.dealershipId);
  if (!canEdit(ctx, dealershipId, Number(r.ownerId))) throw forbidden('Only whoever issued the voucher, or a Manager, changes it');
  const { items: chosen, ...rest } = input;
  const items = await linesOf(ctx, dealershipId, chosen, r.items as unknown as Line[]);
  if (input.discountAmount !== Number(r.discountAmount) && !holds(ctx, dealershipId, P.accessoriesManage)) throw forbidden('Only a Manager gives a discount in rupees');
  checkAdvance(items, input);
  // The total cannot drop below what has already been received.
  const later = (await ctx.tx.accessoryPayment.findMany({ where: { voucherId: id }, select: { amount: true } })).reduce((n, p) => n + Number(p.amount), 0);
  if (voucherTotals(items, input.discountPricePct, input.discountInstallPct, input.advance + later, input.discountAmount).balance < 0) {
    throw validationError([{ in: 'body', path: 'advance', message: 'The total would be less than what has already been received' }]);
  }
  await ctx.tx.accessoryVoucher.update({ where: { id }, data: { ...rest, items, updatedAt: new Date(), updatedById: ctx.access.userId }, select: { id: true } });
  await ctx.audit({ entityType: 'sales.accessory_voucher', entityId: id, action: 'update', dealershipId, branchId: null, changes: { voucherNo: r.voucherNo } });
  return getAccessoryVoucher(ctx, id);
}

// ---- payments ----
export async function addAccessoryPayment(ctx: EntityCtx, id: number, input: z.output<typeof AccessoryPaymentCreate>) {
  const r = await visible(ctx, id);
  const dealershipId = Number(r.dealershipId);
  if (!canEdit(ctx, dealershipId, Number(r.ownerId))) throw forbidden('Only whoever issued the voucher, or a Manager, records its payments');
  const v = (await present(ctx, [r]))[0]!;
  if (input.amount > v.balance) throw validationError([{ in: 'body', path: 'amount', message: `Only PKR ${v.balance.toLocaleString('en-US')} is still due` }]);
  if (input.receivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'receivedOn', message: 'The date cannot be in the future' }]);
  await ctx.tx.accessoryPayment.create({
    data: { dealershipId, voucherId: id, amount: input.amount, method: input.method, reference: input.reference, receivedOn: new Date(`${input.receivedOn}T00:00:00Z`), createdById: ctx.access.userId },
    select: { id: true },
  });
  await ctx.audit({ entityType: 'sales.accessory_voucher', entityId: id, action: 'payment_received', dealershipId, branchId: null, changes: { amount: input.amount, method: input.method, reference: input.reference } });
  return getAccessoryVoucher(ctx, id);
}

export async function removeAccessoryPayment(ctx: EntityCtx, id: number, paymentId: number) {
  const r = await visible(ctx, id);
  const dealershipId = Number(r.dealershipId);
  if (!holds(ctx, dealershipId, P.accessoriesManage)) throw forbidden('Only a Manager removes a recorded payment');
  const p = await ctx.tx.accessoryPayment.findUnique({ where: { id: paymentId } });
  if (!p || Number(p.voucherId) !== id) throw notFound('Payment not found');
  await ctx.tx.accessoryPayment.delete({ where: { id: paymentId } });
  await ctx.audit({ entityType: 'sales.accessory_voucher', entityId: id, action: 'payment_removed', dealershipId, branchId: null, changes: { amount: Number(p.amount), method: p.method } });
  return getAccessoryVoucher(ctx, id);
}
