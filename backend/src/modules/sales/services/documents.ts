/**
 * Customer documents, issued from a lead or on their own (no lead: a price or PPF asked for on the
 * spot; the customer — and for PPF the vehicle — is written on the document):
 *   - Vehicle quotation (e.g. HYD-ISB-QT-2026-00001): the model and the quoted price.
 *   - Paint Protection Film form (e.g. HYD-ISB-PF-2026-00001): filled in when the customer agrees to PPF.
 * Both are stored, so they can be corrected later (salesperson / Assistant Manager) and viewed,
 * downloaded and printed by the Manager and the Admin. The PDF is drawn by the browser from the
 * document endpoints below; every create and change is in the record's history and the activity log.
 */
import type { EntityCtx, Row } from '../../../entity/types';
import { forbidden, validationError } from '../../../lib/errors';
import { subMoney } from '../../../lib/money';
import type { z } from '../../../lib/zod';
import { DocType, nextDocumentNumber } from '../../core/documents';
import { assertActiveModel } from '../../master/entities';
import { assertPpfListPrice, assertVariantCodeGiven, brandOf, leads, money2, ppfForms, ppfSalesExecutives, pricePpf, priceQuotation, quotations, resolveVariant } from '../entities';
import { SalesPerm as P } from '../permissions';
import type { PpfFormCreate, QuotationCreate, StandalonePpfCreate, StandaloneQuotationCreate } from '../schemas';
import { loadTemplate } from './templates';
import { pakistanToday } from '../../../lib/dates';
import { bookPpfDay, ppfEstimateDate } from './ppfSlots';

const karachiDay = (plusDays = 0) => pakistanToday(plusDays);
/** Brands whose quotations must state the freight & transit insurance and the withholding tax. */

/**
 * The lead a document is issued from. Its salesperson issues documents for their own leads; someone
 * with the edit-all right (the Assistant Manager) for any lead they can open.
 */
async function issuingLead(ctx: EntityCtx, leadId: number, editAll: string) {
  const l = await leads.findVisible(ctx, leadId);
  const target = { dealershipId: l.dealershipId as number, branchId: (l.branchId as number | null) ?? null };
  if (l.ownerId !== ctx.access.userId && !ctx.access.canIn(editAll, target)) {
    throw forbidden("Only the lead's salesperson or the Assistant Manager can issue its documents");
  }
  return { l, target };
}

/**
 * What the PPF voucher can take from the lead's sales order once it is raised (processing, vehicle
 * received, delivered): the PBO / order number, chassis and engine. Nulls are entered by hand.
 */
export async function leadOrderVehicle(ctx: EntityCtx, leadId: number) {
  const l = await leads.findVisible(ctx, leadId);
  const order = await leadOrder(ctx, l);
  const v = order?.vehicleId ? await ctx.tx.vehicle.findUnique({ where: { id: order.vehicleId }, select: { vin: true, engineNo: true } }) : null;
  return { orderNo: order?.orderNo ?? null, pboNo: order?.pboNo ?? null, chassisNo: v?.vin ?? null, engineNo: v?.engineNo ?? null };
}

async function leadOrder(ctx: EntityCtx, l: Record<string, unknown>) {
  if (!l.salesOrderId) return undefined;
  const o = await ctx.tx.salesOrder.findUnique({
    where: { id: l.salesOrderId as number },
    select: { orderNo: true, pboNo: true, unitPrice: true, discount: true, bookingAmount: true, vehicleId: true, modelId: true },
  });
  return o ?? undefined;
}

type Target = { dealershipId: number; branchId: number | null };
type Customer = { customerName: string; customerMobile: string | null; customerEmail: string | null };

export async function createQuotation(ctx: EntityCtx, leadId: number, input: z.output<typeof QuotationCreate>) {
  const { l, target } = await issuingLead(ctx, leadId, P.quotationsUpdate);
  return issueQuotation(ctx, target, l.ownerId as number, l, null, input);
}

/**
 * Where a document without a lead belongs: the dealership, and the branch when the person's role is limited to one branch
 * (a role for the whole dealership leaves it empty), so a branch-only user can issue their own documents too.
 */
function standaloneTarget(ctx: EntityCtx, dealershipId: number, permission: string): Target {
  const grants = ctx.access.grantsFor(permission).filter((g) => g.dealershipId === null || g.dealershipId === dealershipId);
  const wide = grants.some((g) => g.branchId === null);
  return { dealershipId, branchId: wide ? null : (grants[0]?.branchId ?? null) };
}

/** A quotation without a lead: whoever issues quotations at the dealership; it is theirs. */
export async function createStandaloneQuotation(ctx: EntityCtx, input: z.output<typeof StandaloneQuotationCreate>) {
  const target = standaloneTarget(ctx, input.dealershipId, P.quotationsCreate);
  if (!ctx.access.canIn(P.quotationsCreate, target)) throw forbidden('You cannot issue quotations at this dealership');
  const { dealershipId: _d, customerName, customerMobile, customerEmail, ...rest } = input;
  return issueQuotation(ctx, target, ctx.access.userId, null, { customerName, customerMobile: customerMobile ?? null, customerEmail: customerEmail ?? null }, rest);
}

async function issueQuotation(ctx: EntityCtx, target: Target, ownerId: number, l: Row | null, customer: Customer | null, input: z.output<typeof QuotationCreate>) {
  const leadId = l ? (l.id as number) : null;
  // The vehicle quoted: a picked variant code's model, else the model chosen on the quotation (the
  // customer may now want another model), else the lead's. A picked code also sets the printed
  // description and goes in the Ref.
  const picked = input.variantCode ? await resolveVariant(ctx, target.dealershipId, input.variantCode) : { variantCode: null };
  if (input.modelId) await assertActiveModel(ctx, input.modelId);
  const modelId = ('modelId' in picked ? picked.modelId : null) ?? input.modelId ?? ((l?.interestedModelId as number | null) ?? null);
  if (!modelId) throw validationError([{ in: 'body', path: 'modelId', message: 'Choose the model' }]);
  // Hyundai (Ref prefix): a code, unless the model has none or the variant is typed ("Other"; the Ref
  // is then the quotation number).
  if (!picked.variantCode && !input.variant) await assertVariantCodeGiven(ctx, target.dealershipId, null, modelId);
  // Once the Admin has raised the order, its price is the default.
  const order = l ? await leadOrder(ctx, l) : undefined;
  const unitPrice = input.unitPrice ?? order?.unitPrice;
  if (!unitPrice) throw validationError([{ in: 'body', path: 'unitPrice', message: 'Enter the price to quote' }]);
  const discount = input.discount ?? order?.discount ?? '0';
  const priced = priceQuotation({
    unitPrice: money2(unitPrice),
    discount: money2(discount),
    quantity: input.quantity,
    freightInsurance: input.freightInsurance == null ? null : money2(input.freightInsurance),
    nevLevy: input.nevLevy == null ? null : money2(input.nevLevy),
    cvt: input.cvt == null ? null : money2(input.cvt),
    withholdingTax: input.withholdingTax == null ? null : money2(input.withholdingTax),
  });
  const booking = input.bookingAmount !== undefined ? input.bookingAmount : (order?.bookingAmount ?? ((l?.paymentAmount as string | null) ?? null));

  return quotations.create(ctx, {
    ...target,
    ...priced,
    quotationNo: await nextDocumentNumber(ctx.tx, target.dealershipId, DocType.quotation),
    taxStatus: input.taxStatus,
    leadId,
    ownerId,
    ...(customer ?? {}),
    modelId,
    // A typed variant belongs to the quoted model; the lead's variant only when the model is the lead's.
    // The salesperson may edit the picked code's description (add a missing word): what they typed is printed.
    variant: input.variant ?? ('variant' in picked ? picked.variant : null) ?? (l && modelId === l.interestedModelId ? l.variant : null) ?? null,
    variantCode: picked.variantCode,
    color: input.color ?? l?.preferredColor ?? null,
    bookingAmount: booking == null ? null : money2(booking),
    validUntil: karachiDay(input.validDays),
    notes: input.notes ?? null,
    billTo: input.billTo ?? null,
    withholdingTaxNonFiler: input.withholdingTaxNonFiler == null ? null : money2(input.withholdingTaxNonFiler),
    deliveryDays: input.deliveryDays ?? null,
    deliveryPeriod: input.deliveryPeriod ?? null,
    paymentMode: input.paymentMode ?? null,
    specs: input.specs ?? null,
    interiorColor: input.interiorColor ?? null,
    employeeName: input.employeeName ?? null,
    employeeNo: input.employeeNo ?? null,
    referredBy: input.referredBy ?? null,
    taxPaidByCustomer: input.taxPaidByCustomer ?? false,
  });
}

export async function createPpfForm(ctx: EntityCtx, leadId: number, input: z.output<typeof PpfFormCreate>) {
  const { l, target } = await issuingLead(ctx, leadId, P.ppfUpdate);
  return issuePpf(ctx, target, l.ownerId as number, l, null, input);
}

/** A PPF voucher without a lead (e.g. a customer who bought elsewhere): the vehicle is written on it. */
export async function createStandalonePpf(ctx: EntityCtx, input: z.output<typeof StandalonePpfCreate>) {
  const target = standaloneTarget(ctx, input.dealershipId, P.ppfCreate);
  if (!ctx.access.canIn(P.ppfCreate, target)) throw forbidden('You cannot issue PPF vouchers at this dealership');
  const { dealershipId: _d, customerMobile, modelId, modelName, variant, color, ...rest } = input;
  if (modelId) await assertActiveModel(ctx, modelId);
  else if (!modelName) throw validationError([{ in: 'body', path: 'modelId', message: 'Choose the model, or type it' }]);
  // A car that is not on the list has no model: its typed name is written in front of the variant.
  const written = (modelId ? variant : [modelName, variant].filter(Boolean).join(' ')) || null;
  return issuePpf(ctx, target, ctx.access.userId, null, { customerMobile, modelId: modelId ?? null, variant: written, color: color ?? null }, rest);
}

async function issuePpf(
  ctx: EntityCtx,
  target: Target,
  ownerId: number,
  l: Row | null,
  standalone: { customerMobile: string; modelId: number | null; variant: string | null; color: string | null } | null,
  input: z.output<typeof PpfFormCreate>,
) {
  const leadId = l ? (l.id as number) : null;
  // PBO, chassis and engine: typed on the voucher, or taken from the lead's sales order.
  const order = leadId ? await leadOrderVehicle(ctx, leadId) : { orderNo: null, pboNo: null, chassisNo: null, engineNo: null };
  const pboNo = input.pboNo || order.pboNo || order.orderNo;
  const chassisNo = input.chassisNo || order.chassisNo;
  const engineNo = input.engineNo || order.engineNo;
  // Chassis and engine are always needed; the PBO number once there is a sales order.
  const missing = [
    !!l?.salesOrderId && !pboNo && { in: 'body' as const, path: 'pboNo', message: 'Enter the PBO number' },
    !chassisNo && { in: 'body' as const, path: 'chassisNo', message: 'Enter the chassis number' },
    !engineNo && { in: 'body' as const, path: 'engineNo', message: 'Enter the engine number' },
  ].filter((x) => !!x);
  if (missing.length) throw validationError(missing);
  await assertPpfListPrice(ctx, { ...input, modelId: standalone?.modelId, leadId, variant: standalone?.variant });
  const priced = pricePpf({ amount: money2(input.amount), discount: money2(input.discount), extraAmount: money2(input.extraAmount), addOns: input.addOns, advancePaid: money2(input.advancePaid) });
  // The bay day the salesperson picked is booked for the whole group (a day taken meanwhile is refused); the estimate
  // date is set 4 working days after it.
  let slotId: number | null = null;
  if (input.slotDate) {
    const modelId = standalone?.modelId ?? (l?.interestedModelId as number | null | undefined) ?? null;
    const model = modelId ? await ctx.tx.vehicleModel.findUnique({ where: { id: modelId }, select: { name: true } }) : null;
    const vehicle = [model?.name, standalone ? standalone.variant : (l?.variant as string | null), standalone ? standalone.color : (l?.preferredColor as string | null), chassisNo && `Chassis ${chassisNo}`]
      .filter(Boolean)
      .join(' · ');
    // The PPF team may pick any day since the bay opened (a voucher entered late), and a day that already has a car
    // (this one is added as one more car that day).
    const team = ctx.access.canIn(P.ppfSlots, { dealershipId: target.dealershipId, branchId: null });
    const slot = await bookPpfDay(
      ctx,
      target.dealershipId,
      input.slotDate,
      { customerName: input.customerName, customerMobile: standalone?.customerMobile ?? (l?.prospectMobile as string | null) ?? null, vehicle: vehicle || null, extra: team },
      team ? 'any' : false,
    );
    slotId = slot.id;
  }
  const form = await ppfForms.create(ctx, {
    ...target,
    ...priced,
    formNo: await nextDocumentNumber(ctx.tx, target.dealershipId, DocType.ppfForm),
    leadId,
    ownerId,
    ...(standalone ?? {}),
    pboNo,
    chassisNo,
    engineNo,
    coverage: input.coverage,
    coverageDetails: input.coverageDetails ?? null,
    protectionPackage: input.protectionPackage,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerAddress: input.customerAddress,
    customerCnic: input.customerCnic ?? null,
    // Typed by the PPF team only; everyone else's voucher names themselves (or the ticked "referred by").
    salespersonName: input.salespersonName?.toUpperCase() ?? null,
    referredBy: input.referredBy?.toUpperCase() ?? null,
    referredAsExecutive: !!input.referredAsExecutive && !!input.referredBy,
    handoverOn: input.handoverOn ?? null,
    handoverNote: input.handoverNote ?? null,
    filmBrand: input.filmBrand ?? null,
    finish: input.finish,
    warrantyYears: input.warrantyYears ?? null,
    startDate: input.slotDate ?? null,
    bayStatus: input.slotDate ? 'booked' : null,
    installationDate: input.installationDate ?? (input.slotDate ? ppfEstimateDate(input.slotDate) : null),
    notes: input.notes ?? null,
    extraFields: cleanExtraFields(input.extraFields),
  });
  if (slotId) await ctx.tx.ppfSlot.update({ where: { id: slotId }, data: { ppfFormId: form.id as number } });
  return form;
}

/** The dealership's own voucher fields: filled-in values only. */
export function cleanExtraFields(values: Record<string, string> | undefined) {
  return Object.fromEntries(Object.entries(values ?? {}).filter(([k, v]) => k.trim() && v.trim()));
}

/** Dealership, customer (as on the lead), salesperson and vehicle printed on a document. */
async function parties(ctx: EntityCtx, doc: Row, modelId: number | null) {
  const lr = !doc.leadId ? null : await ctx.tx.lead.findUnique({
    where: { id: doc.leadId as number },
    select: { prospectName: true, prospectMobile: true, email: true, variant: true, preferredColor: true, interestedModelId: true, salesOrderId: true },
  });
  const l = lr
    ? { name: lr.prospectName, mobile: lr.prospectMobile, email: lr.email, variant: lr.variant, color: lr.preferredColor, modelId: lr.interestedModelId, salesOrderId: lr.salesOrderId }
    : undefined;
  const order = l?.salesOrderId ? await leadOrder(ctx, { salesOrderId: l.salesOrderId }) : undefined;
  const d = await ctx.tx.dealership.findUnique({
    where: { id: doc.dealershipId as number },
    select: { name: true, code: true, brand: true, address: true, city: true, phone: true },
  });
  const spr = await ctx.tx.user.findUnique({ where: { id: doc.ownerId as number }, select: { fullName: true, phone: true, email: true } });
  const sp = spr ? { name: spr.fullName, phone: spr.phone, email: spr.email } : undefined;
  const mId = modelId ?? order?.modelId ?? l?.modelId ?? null;
  const mr = mId ? await ctx.tx.vehicleModel.findUnique({ where: { id: mId }, select: { brand: true, name: true } }) : null;
  const m = mr ? { name: `${mr.brand} ${mr.name}` } : undefined;
  const v = order?.vehicleId ? await ctx.tx.vehicle.findUnique({ where: { id: order.vehicleId }, select: { vin: true, engineNo: true } }) : null;
  // A voucher for a car that is not on the model list: what was typed is the vehicle.
  const typedCar = !m && !doc.leadId ? ((doc.variant as string | null | undefined) ?? null) : null;
  return {
    // A quotation whose date was changed prints that date.
    issuedAt: doc.issuedOn ? new Date(`${doc.issuedOn as string}T09:00:00+05:00`) : (doc.createdAt as Date),
    updatedAt: doc.updatedAt as Date,
    dealership: d!,
    // Without a lead: the customer written on the document.
    customer: {
      name: l?.name ?? ((doc.customerName as string | null) ?? ''),
      mobile: l?.mobile ?? ((doc.customerMobile as string | null) ?? ''),
      email: l?.email ?? ((doc.customerEmail as string | null) ?? null),
    },
    salesperson: sp!,
    vehicle: {
      model: m?.name ?? typedCar ?? 'Vehicle',
      variant: typedCar ? null : ((doc.variant as string | null | undefined) ?? l?.variant) || null,
      color: ((doc.color as string | null | undefined) ?? l?.color) || null,
      vin: v?.vin ?? null,
      engineNo: v?.engineNo ?? null,
    },
    orderNo: order?.orderNo ?? null,
    createdByName: (doc.createdByName as string | null) ?? null,
    updatedByName: (doc.updatedByName as string | null) ?? null,
    notes: (doc.notes as string | null) ?? null,
  };
}

/** Everything the quotation PDF shows (the caller must be able to view the quotation). */
export async function quotationDocument(ctx: EntityCtx, id: number) {
  const q = await quotations.get(ctx, id);
  return {
    quotationNo: q.quotationNo as string,
    validUntil: q.validUntil as string,
    variantCode: (q.variantCode as string | null) ?? null,
    billTo: (q.billTo as string | null) ?? null,
    deliveryDays: (q.deliveryDays as number | null) ?? null,
    deliveryPeriod: (q.deliveryPeriod as string | null) ?? null,
    paymentMode: (q.paymentMode as string | null) ?? null,
    specs: (q.specs as string | null) ?? null,
    interiorColor: (q.interiorColor as string | null) ?? null,
    employeeName: (q.employeeName as string | null) ?? null,
    employeeNo: (q.employeeNo as string | null) ?? null,
    referredBy: (q.referredBy as string | null) ?? null,
    taxPaidByCustomer: !!q.taxPaidByCustomer,
    // Always the dealership's current format, so an edited format shows on every quotation.
    template: await loadTemplate(ctx, q.dealershipId as number, 'quotation'),
    ...(await parties(ctx, q, q.modelId as number)),
    pricing: {
      quantity: q.quantity as number,
      unitPrice: q.unitPrice as string,
      discount: q.discount as string,
      freightInsurance: (q.freightInsurance as string | null) ?? null,
      nevLevy: (q.nevLevy as string | null) ?? null,
      cvt: (q.cvt as string | null) ?? null,
      withholdingTax: (q.withholdingTax as string | null) ?? null,
      taxStatus: q.taxStatus as 'filer',
      withholdingTaxNonFiler: (q.withholdingTaxNonFiler as string | null) ?? null,
      total: q.totalAmount as string,
      bookingAmount: (q.bookingAmount as string | null) ?? null,
    },
  };
}

/** Everything the PPF form PDF shows (the caller must be able to view the form). */
export async function ppfDocument(ctx: EntityCtx, id: number) {
  const f = await ppfForms.get(ctx, id);
  const total = f.totalAmount as string;
  // A voucher without a lead names its own vehicle model.
  const p = await parties(ctx, f, (f.modelId as number | null) ?? null);
  return {
    formNo: f.formNo as string,
    pboNo: (f.pboNo as string | null) || p.orderNo,
    template: await loadTemplate(ctx, f.dealershipId as number, 'quotation'),
    ppfTemplate: await loadTemplate(ctx, f.dealershipId as number, 'ppf'),
    extraFields: (f.extraFields as Record<string, string> | null) ?? {},
    ...p,
    // Sales Executive: the ticked "referred by", else whoever created the voucher (see ppfSalesExecutives).
    salesperson: await ppfSalesExecutives(ctx, [f]).then(([e]) => ({ name: e!.name, phone: e!.phone, email: null })),
    // As written on the voucher (older vouchers: the lead's).
    customer: {
      ...p.customer,
      name: (f.customerName as string | null) || p.customer.name,
      email: (f.customerEmail as string | null) || p.customer.email,
      address: (f.customerAddress as string | null) ?? null,
      cnic: (f.customerCnic as string | null) ?? null,
    },
    // Written on the voucher, else the allocated vehicle's.
    vehicle: { ...p.vehicle, vin: (f.chassisNo as string | null) || p.vehicle.vin, engineNo: (f.engineNo as string | null) || p.vehicle.engineNo },
    coverage: f.coverage as 'full_body',
    coverageDetails: (f.coverageDetails as string | null) ?? null,
    protectionPackage: (f.protectionPackage as 'nenotek_prime' | null) ?? null,
    filmBrand: (f.filmBrand as string | null) ?? null,
    finish: f.finish as 'gloss',
    warrantyYears: (f.warrantyYears as number | null) ?? null,
    startDate: (f.startDate as string | null) ?? null,
    installationDate: (f.installationDate as string | null) ?? null,
    pricing: {
      amount: f.amount as string,
      discount: f.discount as string,
      extra: String(f.extraAmount ?? '0'),
      addOns: (f.addOns as { name: string; amount: string }[] | null) ?? [],
      total,
      // Everything received so far: with the voucher and the payments recorded after.
      advancePaid: (f.receivedAmount as string | undefined) ?? (f.advancePaid as string),
      balance: (f.balanceAmount as string | undefined) ?? subMoney(total, f.advancePaid as string),
    },
  };
}
