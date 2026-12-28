// Tables: defined in prisma/schema.prisma (Prisma ORM); these are their generated identifiers for
// hand-written SQL (see src/db/tables.generated.ts). Prisma Client: tx.<table>.findMany(...).
export { lead, leadFollowUp, salesOrder, delivery, quotation, ppfForm, documentTemplate, vehicleVariant, orderCancellation, commission, commissionRate } from '../../db/tables.generated';

import { addDays } from '../../lib/dates';

export const LEAD_SOURCES = ['walk_in', 'phone', 'website', 'social', 'referral', 'event', 'other'] as const;
/**
 * new → follow_up / visited (follow-ups recorded) → converted ("Convert to Lead": qualified, visible
 * to Admin) → processing (Admin raised the order) → completed (order delivered).
 * exhausted: given up after at least MIN_FOLLOW_UPS_TO_EXHAUST follow-ups.
 * lost: the customer said they are not interested (at any follow-up); hidden from the leads list
 * unless "Lost leads" is chosen. The same phone can be logged again as a new lead later.
 */
export const LEAD_STATES = ['new', 'follow_up', 'visited', 'converted', 'processing', 'completed', 'exhausted', 'lost'] as const;
/** Individual customer, or a company (corporate order: company name, the contact's designation, purchase order). */
export const CUSTOMER_TYPES = ['individual', 'corporate'] as const;
/** Payments against a sales order: the booking amount, part payments, the final payment. */
/** cpr: the CPR (computerized payment receipt) of the tax the customer paid at the bank. */
export const ORDER_PAYMENT_KINDS = ['booking', 'partial', 'final', 'down_payment', 'installment', 'cpr'] as const;
/** EMI order: the two TPL pay orders (Steps 3 and 4) and the instalment cheques. */
export const EMI_PAYMENT_KINDS = ['tpl_insurance', 'tpl_guarantee', 'installment'] as const;
/** An instalment cheque: waiting for its date, realized (cleared), or bounced. */
export const EMI_CHEQUE_STATUSES = ['pending', 'realized', 'bounced'] as const;
/** Delivery clearance by the Sales Admin (all payments clear) before the car is handed over. */
export const CLEARANCE_STATES = ['none', 'requested', 'approved', 'rejected'] as const;
/** Leave applications (all staff): sick or emergency leave. */
export const LEAVE_TYPES = ['sick', 'emergency'] as const;
export const LEAVE_STATES = ['submitted', 'approved', 'rejected'] as const;
/** A phone number can have only one lead in these states per dealership (duplicate control). */
export const ACTIVE_LEAD_STATES = ['new', 'follow_up', 'visited', 'converted', 'processing'] as const;
/** Which advance / withholding tax a quotation uses (the price list has both). */
export const TAX_STATUSES = ['filer', 'non_filer'] as const;
/** How interested the customer is, set with each follow-up. */
export const LEAD_TEMPERATURES = ['hot', 'warm', 'cold'] as const;
/**
 * Follow-up schedule: days from the previous step. The first follow-up is due 2 days after the lead is
 * logged, the second 3 days after the first (day 5), the third 6 days after the second (about day 11).
 */
export const FOLLOW_UP_GAP_DAYS = [2, 3, 6] as const;
/** When the next follow-up is due, once `done` follow-ups have been made (null: the schedule is complete). */
export function nextFollowUpAfter(done: number, from: string): string | null {
  const gap = FOLLOW_UP_GAP_DAYS[done];
  return gap === undefined ? null : addDays(from, gap);
}
export const FOLLOW_UP_OUTCOMES = ['interested', 'not_interested', 'visited'] as const;
/** At conversion: part of the price (a booking amount; the rest before delivery), the full price, or EMI (Easy Drive instalments). */
export const PAYMENT_TYPES = ['partial', 'full', 'emi'] as const;
export const PAYMENT_INSTRUMENTS = ['pay_order', 'bank_draft', 'cheque', 'online_transfer', 'cash'] as const;
/** An order payment may also be a CPR (its number is the reference). */
export const ORDER_PAYMENT_INSTRUMENTS = [...PAYMENT_INSTRUMENTS, 'cpr'] as const;
export const ORDER_TYPES = ['pbo', 'cbo'] as const;
export const ORDER_STATES = ['draft', 'submitted', 'approved', 'delivered', 'cancelled'] as const;
export const DELIVERY_STATES = ['scheduled', 'delivered', 'cancelled'] as const;
/** A vehicle's logistics pipeline while an order holds it (see master.VEHICLE_STATUSES). */
export const VEHICLE_PIPELINE = ['booked', 'in_transit', 'received', 'ready_for_delivery'] as const;
/** Fixed checklist of documents handed over at delivery (kept small and controlled for compliance). */
export const DELIVERY_DOCUMENTS = ['invoice', 'registration_book', 'warranty_card', 'owners_manual', 'insurance_cover_note'] as const;
/** Pre-delivery checklist: every item is ticked before the car is handed over. */
/** Older deliveries may carry `accessories_fitted`; it is no longer asked for. */
/** The customer's tax filer status: an active filer, or an inactive one (non-filer). */
export const FILER_STATUSES = ['active', 'inactive'] as const;

export const PDI_CHECKLIST = ['pdi_done', 'documents_ready', 'accessories_fitted'] as const;
/** The items that must be ticked before the car is handed over. */
export const REQUIRED_PDI_CHECKLIST = ['pdi_done', 'documents_ready'] as const;

/** Paint Protection Film: coverage the customer agreed to, with its price. */
export const PPF_COVERAGES = ['full_body', 'front_package', 'partial', 'custom'] as const;
export const PPF_FINISHES = ['gloss', 'matte'] as const;
/** Protection packages (film products) offered: Nanotek, ProSkin. */
export const PPF_PACKAGES = ['nenotek_prime', 'proskin_platinum'] as const;
/**
 * The old structure, for cars delivered before 1 December 2026 (see ppfCommissionRules.ts for the current one).
 * The salesperson's commission on one PPF, in rupees: 8,000 sold at the full price, 6,000 with a discount of up to
 * 30,000, 4,000 with more. Nothing on a voucher with no price (given free).
 */
export function ppfCommission(discount: string, total: string, extra: string, addOns: unknown = []) {
  if (Number(total) <= 0) return '0';
  // Sold above the price (the extra amount and the add-ons, more than any discount): 10,000 however much more it was.
  const above = ((addOns as { amount: string }[] | null) ?? []).reduce((sum, a) => sum + Number(a.amount), Number(extra));
  if (above > Number(discount)) return '10000';
  const given = Number(discount);
  return given <= 0 ? '8000' : given <= 30000 ? '6000' : '4000';
}
/** The PPF voucher's printed fields (in order). Labels can be renamed in the dealership's PPF format. */
export const PPF_VOUCHER_FIELDS = ['pbo', 'customerName', 'email', 'address', 'phone', 'chassis', 'engine', 'vehicle', 'salesExecutive', 'startDate', 'promiseDate', 'ppf', 'price', 'paid', 'unpaid', 'notes'] as const;
/** Fields the format may leave off the voucher (PBO, customer, chassis, engine and the amounts always print). */
export const PPF_HIDEABLE_FIELDS = ['email', 'phone', 'vehicle', 'salesExecutive', 'startDate', 'promiseDate', 'ppf', 'notes'] as const;
// ---- Document formats (letterhead, terms) per dealership ---------------------------------------
/** Documents whose printed format a dealership can edit.  */
export const DOCUMENT_KINDS = ['quotation', 'ppf', 'leave'] as const;
