import { BoolQuery, Id, IdQuery, Money, Timestamp, z } from '../../lib/zod';
import { VEHICLE_STATUSES } from '../master/models';
import { isValidPhone, normalizeCnic, normalizeMobile } from '../master/normalize';
import {
  DELIVERY_DOCUMENTS,
  FILER_STATUSES,
  PDI_CHECKLIST,
  REQUIRED_PDI_CHECKLIST,
  DELIVERY_STATES,
  FOLLOW_UP_OUTCOMES,
  LEAD_SOURCES,
  LEAD_STATES,
  LEAD_TEMPERATURES,
  TAX_STATUSES,
  ORDER_STATES,
  ORDER_TYPES,
  PAYMENT_INSTRUMENTS,
  DOCUMENT_KINDS,
  PPF_HIDEABLE_FIELDS,
  PPF_VOUCHER_FIELDS,
  CUSTOMER_TYPES,
  PAYMENT_TYPES,
  ORDER_PAYMENT_KINDS,
  ORDER_PAYMENT_INSTRUMENTS,
  CLEARANCE_STATES,
  LEAVE_TYPES,
  LEAVE_STATES,
  VEHICLE_PIPELINE,
} from './models';

const optionalText = (max = 200) => z.string().trim().max(max).nullish();
const requiredText = (label: string, max = 120) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max);
const isoDate = z.iso.date();
const mobile = z
  .string({ error: 'Phone number is required' })
  .trim()
  .max(30)
  .refine((v) => isValidPhone(v) && normalizeMobile(v) !== null, 'Enter an 11-digit mobile number (03001234567) or a landline with its area code (0511234567)')
  // Stored as digits only (no dashes or spaces; a leading + kept), so numbers match when searched.
  .transform((v) => (v.startsWith('+') ? '+' : '') + v.replace(/\D/g, ''));
/** A phone that may be left out (a quotation is often asked for on the spot): empty means none. */
const optionalMobile = z.union([mobile, z.literal('').transform(() => null)]).nullish();
const email = z.email('Enter a valid email address').trim().toLowerCase().max(200);

// ---- Leads --------------------------------------------------------------------
export const LeadSchema = z.object({
  id: Id,
  dealershipId: Id,
  branchId: Id.nullable(),
  ownerId: Id,
  ownerName: z.string().nullable().optional(),
  customerId: Id.nullable(),
  prospectName: z.string(),
  prospectMobile: z.string(),
  altPhone: z.string().nullable().optional(),
  email: z.string().nullable(),
  source: z.enum(LEAD_SOURCES),
  interestedModelId: Id.nullable(),
  modelName: z.string().nullable().optional(),
  variant: z.string().nullable(),
  preferredColor: z.string().nullable(),
  expectedCloseDate: z.string().nullable(),
  /** When the customer can expect the car: a date, or a month (stored as its last day). */
  expectedDeliveryDate: z.string().nullable().optional(),
  expectedDeliveryByMonth: z.boolean().optional(),
  notes: z.string().nullable(),
  paymentInstrument: z.enum(PAYMENT_INSTRUMENTS).nullable(),
  paymentInstrumentRef: z.string().nullable(),
  paymentInstrumentBank: z.string().nullable(),
  paymentAmount: z.string().nullable(),
  /** partial | full | emi (set at conversion). */
  paymentType: z.enum(PAYMENT_TYPES).nullable().optional(),
  /** EMI: the Easy Drive plan chosen at conversion. */
  emiPlanId: Id.nullable().optional(),
  /** The total price of the car (partial payment; EMI: the plan's car money), or the amount paid in full. */
  vehiclePrice: z.string().nullable().optional(),
  followUpCount: z.number().int(),
  lastFollowUpAt: Timestamp.nullable(),
  /** A social media lead the customer visited: the salesperson who dealt with them (the lead stays with the CRO). */
  dealtById: Id.nullable().optional(),
  dealtByName: z.string().nullable().optional(),
  dealtAt: Timestamp.nullable().optional(),
  /** hot | warm | cold, and the day the next follow-up is due (null once the schedule is complete). */
  temperature: z.enum(LEAD_TEMPERATURES).nullable().optional(),
  nextFollowUpOn: z.string().nullable().optional(),
  /** Has the customer taken a test drive, and the day. */
  testDriveDone: z.boolean().optional(),
  testDriveOn: z.string().nullable().optional(),
  escalatedAt: Timestamp.nullable(),
  escalatedById: Id.nullable(),
  escalatedByName: z.string().nullable().optional(),
  escalationNote: z.string().nullable(),
  /** An appointment with the customer (showroom visit, test drive…) and who set it. */
  appointmentAt: Timestamp.nullable().optional(),
  appointmentNote: z.string().nullable().optional(),
  appointmentSetById: Id.nullable().optional(),
  appointmentSetByName: z.string().nullable().optional(),
  /** Lost (not interested): when, by whom, why. */
  lostAt: Timestamp.nullable().optional(),
  lostById: Id.nullable().optional(),
  lostByName: z.string().nullable().optional(),
  lostReason: z.string().nullable().optional(),
  /** Social media (Meta ad) leads: the campaign and ad, and the customer's city. */
  campaignName: z.string().nullable().optional(),
  adName: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  /** Individual or corporate (company, the contact's designation, purchase order no.). */
  customerType: z.enum(CUSTOMER_TYPES).optional(),
  companyName: z.string().nullable().optional(),
  contactDesignation: z.string().nullable().optional(),
  purchaseOrderNo: z.string().nullable().optional(),
  /** The customer's address (from the customer record; captured at conversion). */
  customerAddress: z.string().nullable().optional(),
  /** The lead's number, e.g. JET-ITH-LD-2026-11007. */
  leadNo: z.string().nullable().optional(),
  /** The customer's CNIC (entered at conversion): 13 digits, no hyphens. */
  customerCnic: z.string().nullable().optional(),
  customerNtn: z.string().nullable().optional(),
  /** The customer's tax filer status: active (filer) or inactive (non-filer); null until entered. */
  customerFilerStatus: z.string().nullable().optional(),
  customerOccupation: z.string().nullable().optional(),
  /** Who referred the customer (entered at conversion). */
  referredBy: z.string().nullable().optional(),
  /** A returning customer: cars bought before (delivered orders of the same customer / phone at the dealership). */
  previousPurchases: z.number().int().optional(),
  convertedAt: Timestamp.nullable(),
  convertedById: Id.nullable(),
  convertedByName: z.string().nullable().optional(),
  status: z.enum(LEAD_STATES),
  salesOrderId: Id.nullable(),
  orderNo: z.string().nullable().optional(),
  /** Where the car on the lead's sales order is (booked, in_transit, received, ready_for_delivery, hold…); null until a car is on it. */
  vehicleStage: z.string().nullable().optional(),
  /** The vehicle invoice received for the order's car (null until recorded): shown to the salesperson. */
  invoiceNo: z.string().nullable().optional(),
  invoiceReceivedOn: z.string().nullable().optional(),
  /** Who entered the lead: its salesperson, or a team leader who logged it for them. */
  createdById: Id.nullable(),
  createdByName: z.string().nullable().optional(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});

/**
 * Walk-in / first contact: name, phone and the model are required; the rest can be filled in later.
 * Variant, colour and email become required at conversion (ConvertLeadBody).
 */
const leadFields = {
  prospectName: requiredText('Customer name'),
  prospectMobile: mobile,
  /** The customer's other number (office, home, a PTCL line); optional, same rule. */
  altPhone: optionalMobile,
  email: email.nullish().or(z.literal('').transform(() => null)),
  source: z.enum(LEAD_SOURCES).default('walk_in'),
  interestedModelId: Id,
  /** A variant code's description (Hyundai) or free text; required at conversion. */
  variant: optionalText(160),
  preferredColor: optionalText(40),
  expectedCloseDate: isoDate.nullish(),
  notes: optionalText(2000),
  /** The customer has taken a test drive (the day is set automatically). */
  testDriveDone: z.boolean().optional(),
};
export const LeadCreate = z
  .object({
    dealershipId: Id,
    branchId: Id.nullish(),
    ...leadFields,
    /** Team leaders (who see every lead) can log a lead for a salesperson; default: yourself. */
    ownerId: Id.optional(),
    /**
     * What the customer said during the visit (will buy, will not, needs time…). Required when the phone number
     * is a social media lead (it becomes Visited and the salesperson is recorded as dealing with the customer).
     */
    visitRemarks: optionalText(2000),
  })
  .openapi('LeadCreate');
/** What a customer said during / after a visit (for a social media lead the salesperson dealt with). */
export const VisitRemarksBody = z
  .object({ remarks: z.string({ error: 'Write what the customer said' }).trim().min(1, 'Write what the customer said').max(2000) })
  .openapi('VisitRemarksRequest');
export const LeadUpdate = z
  .object({ ...leadFields, source: leadFields.source.optional(), branchId: Id.nullish(), ownerId: Id.optional() })
  .partial()
  .openapi('LeadUpdate');
 
/**
 * Correcting customer details, including after conversion (the owner or the Sales Admin). The model
 * and payment details stay as converted: the sales order is built on them.
 */
export const LeadDetailsBody = z
  .object({
    prospectName: leadFields.prospectName.optional(),
    prospectMobile: mobile.optional(),
    altPhone: optionalMobile,
    email: leadFields.email,
    preferredColor: optionalText(40),
    variant: requiredText('Variant', 160).optional(),
    notes: optionalText(2000),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Change at least one detail' })
  .openapi('LeadDetailsRequest');

// ---- Customer documents: vehicle quotation and Paint Protection Film (PPF) form -----------------
/** Who created / last changed a document (shown on it and in its history). */
const docTrail = {
  createdAt: Timestamp,
  updatedAt: Timestamp,
  createdById: Id.nullable(),
  createdByName: z.string().nullable().optional(),
  updatedById: Id.nullable(),
  updatedByName: z.string().nullable().optional(),
};

export const QuotationSchema = z.object({
  id: Id,
  dealershipId: Id,
  branchId: Id.nullable(),
  quotationNo: z.string(),
  /** Null: issued without a lead (the customer written on the quotation). */
  leadId: Id.nullable(),
  customerName: z.string().nullable().optional(),
  customerMobile: z.string().nullable().optional(),
  customerEmail: z.string().nullable().optional(),
  ownerId: Id,
  ownerName: z.string().nullable().optional(),
  modelId: Id,
  modelName: z.string().nullable().optional(),
  variantCode: z.string().nullable(),
  billTo: z.string().nullable(),
  variant: z.string().nullable(),
  color: z.string().nullable(),
  interiorColor: z.string().nullable().optional(),
  employeeName: z.string().nullable().optional(),
  employeeNo: z.string().nullable().optional(),
  referredBy: z.string().nullable().optional(),
  taxPaidByCustomer: z.boolean().optional(),
  /** filer | non_filer: which tax the withholding / advance tax line is. */
  taxStatus: z.enum(TAX_STATUSES),
  quantity: z.number().int(),
  unitPrice: z.string(),
  discount: z.string(),
  freightInsurance: z.string().nullable(),
  withholdingTax: z.string().nullable(),
  /** NEV levy and CVT (1%), part of the total; null = not quoted. */
  nevLevy: z.string().nullable().optional(),
  cvt: z.string().nullable().optional(),
  /** CSM: specification lines printed under the vehicle (one per line). */
  specs: z.string().nullable().optional(),
  withholdingTaxNonFiler: z.string().nullable(),
  totalAmount: z.string(),
  bookingAmount: z.string().nullable(),
  validUntil: z.string(),
  /** The date printed on the quotation when changed from its creation day; null = the creation day. */
  issuedOn: z.string().nullable().optional(),
  deliveryDays: z.number().int().nullable(),
  /** Free text (Jetour: "ONE MONTH AFTER FULL PAYMENT."), printed instead of the days when given. */
  deliveryPeriod: z.string().nullable(),
  paymentMode: z.string().nullable(),
  notes: z.string().nullable(),
  ...docTrail,
});

export const VehicleVariantSchema = z
  .object({
    id: Id,
    dealershipId: Id,
    modelId: Id.nullable(),
    modelName: z.string().nullable().optional(),
    code: z.string(),
    description: z.string(),
    /** The price list (PKR); null when not set. Net price = ex-factory + advance tax + freight. */
    exFactoryPrice: z.string().nullable().optional(),
    advanceTaxFiler: z.string().nullable().optional(),
    advanceTaxNonFiler: z.string().nullable().optional(),
    freightCharges: z.string().nullable().optional(),
    /** NEV levy and CVT (1%) of the price list (hybrid / electric cars). */
    nevLevy: z.string().nullable().optional(),
    cvt: z.string().nullable().optional(),
    specs: z.string().nullable().optional(),
    bookingPrice: z.string().nullable().optional(),
    isActive: z.boolean(),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .openapi('VehicleVariant');
const variantPrices = {
  exFactoryPrice: Money.nullish(),
  advanceTaxFiler: Money.nullish(),
  advanceTaxNonFiler: Money.nullish(),
  freightCharges: Money.nullish(),
  nevLevy: Money.nullish(),
  cvt: Money.nullish(),
  specs: optionalText(600),
  bookingPrice: Money.nullish(),
};
const variantCode = z.string().trim().min(2).max(40).transform((v) => v.toUpperCase().replace(/\s+/g, ''));
const variantDescription = z.string().trim().min(2).max(160);
export const VehicleVariantCreate = z
  .object({ dealershipId: Id, code: variantCode, description: variantDescription, modelId: Id.nullish(), ...variantPrices, isActive: z.boolean().default(true) })
  .openapi('VehicleVariantCreate');
export const VehicleVariantUpdate = z
  .object({ code: variantCode, description: variantDescription, modelId: Id.nullable(), ...variantPrices, isActive: z.boolean() })
  .partial()
  .openapi('VehicleVariantUpdate');
/** Rows pasted from Excel (Code / Description). */
export const VariantImportBody = z
  .object({ dealershipId: Id, rows: z.array(z.object({ code: variantCode, description: variantDescription })).min(1).max(500) })
  .openapi('VariantImport');
export const VariantImportResultSchema = z
  .object({ added: z.number().int(), updated: z.number().int(), unchanged: z.number().int() })
  .openapi('VariantImportResult');

/** Fields both issuing and correcting a quotation accept. */
const quotationTerms = {
  taxStatus: z.enum(TAX_STATUSES),
  /** Picked from the dealership's variant codes (Hyundai); its description becomes the variant. */
  variantCode: z.string().trim().max(40).nullish(),
  billTo: optionalText(200),
  quantity: z.number().int().min(1).max(50),
  /** Empty / null: the row is not printed; 0: printed as 0. */
  freightInsurance: Money.nullish(),
  withholdingTax: Money.nullish(),
  nevLevy: Money.nullish(),
  cvt: Money.nullish(),
  withholdingTaxNonFiler: Money.nullish(),
  deliveryDays: z.number().int().min(0).max(365).nullish(),
  deliveryPeriod: optionalText(120),
  paymentMode: optionalText(80),
  specs: optionalText(600),
  /** Jetour: the interior colour, and the customer's employee name and ID (all optional). */
  interiorColor: optionalText(40),
  employeeName: optionalText(120),
  employeeNo: optionalText(40),
  /** Who asked for the quotation, typed by hand (e.g. the General Manager, who is not on the portal). */
  referredBy: optionalText(120),
  /** Jetour: print "Will be paid by customer" after the withholding tax row. */
  taxPaidByCustomer: z.boolean().optional(),
};
/**
 * Issuing a quotation from a lead. The vehicle comes from the lead; the price is what the salesperson
 * quotes (defaults to the sales order's price once one exists). Discount follows the order policy.
 */
export const QuotationCreate = z
  .object({
    unitPrice: Money.optional(),
    discount: Money.optional(),
    bookingAmount: Money.nullish(),
    /** The vehicle quoted, when it differs from the lead's (a picked variant code sets it too). */
    modelId: Id.optional(),
    /** Typed when no code fits ("Other"); a picked code's description takes its place. */
    variant: optionalText(160),
    color: optionalText(40),
    validDays: z.number().int().min(1).max(60).default(7),
    notes: optionalText(1000),
    ...quotationTerms,
    taxStatus: quotationTerms.taxStatus.default('filer'),
    quantity: quotationTerms.quantity.default(1),
  })
  .openapi('QuotationCreate');
/** A quotation without a lead (a price asked for on the spot): the dealership, the customer and the model. */
export const StandaloneQuotationCreate = QuotationCreate.extend({
  dealershipId: Id,
  customerName: requiredText('Customer name'),
  customerMobile: optionalMobile,
  customerEmail: email.nullish(),
  modelId: Id,
}).openapi('StandaloneQuotationCreate');
export const QuotationUpdate = z
  .object({
    /** The model quoted (a picked variant code must belong to it). */
    modelId: Id,
    /** Only for a quotation without a lead: the customer written on it. */
    customerName: requiredText('Customer name'),
    customerMobile: optionalMobile,
    customerEmail: email.nullish(),
    unitPrice: Money,
    discount: Money,
    bookingAmount: Money.nullable(),
    variant: optionalText(160),
    color: optionalText(40),
    validUntil: isoDate,
    /** The quotation date as printed (e.g. to send the quotation again); empty = the day it was created. */
    issuedOn: isoDate.nullable(),
    notes: optionalText(1000),
    ...quotationTerms,
  })
  .partial()
  .openapi('QuotationUpdate');

/** The lead's sales order details a PPF voucher takes (null until known). */
export const LeadOrderVehicleSchema = z.object({ orderNo: z.string().nullable(), pboNo: z.string().nullable(), chassisNo: z.string().nullable(), engineNo: z.string().nullable() }).openapi('LeadOrderVehicle');

export const PpfFormSchema = z.object({
  id: Id,
  dealershipId: Id,
  branchId: Id.nullable(),
  formNo: z.string(),
  /** Null: issued without a lead (the customer and the vehicle written on the voucher). */
  leadId: Id.nullable(),
  customerName: z.string().nullable().optional(),
  customerMobile: z.string().nullable().optional(),
  modelId: Id.nullable().optional(),
  modelName: z.string().nullable().optional(),
  variant: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
  ownerId: Id,
  ownerName: z.string().nullable().optional(),
  pboNo: z.string().nullable(),
  chassisNo: z.string().nullable(),
  engineNo: z.string().nullable(),
  coverage: z.string(),
  coverageDetails: z.string().nullable(),
  protectionPackage: z.string().nullable(),
  /** The customer as printed on the voucher (older vouchers: null, the lead's details print). */
  customerEmail: z.string().nullable(),
  customerAddress: z.string().nullable(),
  customerCnic: z.string().nullable().optional(),
  salespersonName: z.string().nullable().optional(),
  referredBy: z.string().nullable().optional(),
  referredAsExecutive: z.boolean().optional(),
  /** The name shown and printed as Sales Executive. */
  salesExecutiveName: z.string().nullable().optional(),
  extraAmount: z.string(),
  addOns: z.array(z.object({ name: z.string(), amount: z.string() })),
  /** The Sales Executive's commission on this voucher (null: no name on it). Never printed. */
  commissionAmount: z.string().nullable().optional(),
  /** Pending until the car is delivered to the customer, then unpaid until it is paid to the salesperson. */
  commissionStatus: z.enum(['pending', 'unpaid', 'paid']).nullable().optional(),
  /** The day it was earned (the car delivered to the customer); null: still pending. */
  commissionEarnedOn: z.string().nullable().optional(),
  /** Everything received (with the voucher and later), and what is still due. */
  receivedAmount: z.string().optional(),
  balanceAmount: z.string().optional(),
  handoverOn: z.string().nullable().optional(),
  handoverNote: z.string().nullable().optional(),
  filmBrand: z.string().nullable(),
  finish: z.string(),
  warrantyYears: z.number().int().nullable(),
  amount: z.string(),
  discount: z.string(),
  totalAmount: z.string(),
  advancePaid: z.string(),
  /** The day the car comes to the PPF bay (its slot). */
  startDate: z.string().nullable().optional(),
  /** Where the car is in the PPF bay: booked, received (the PPF team has it) or done. */
  bayStatus: z.enum(['booked', 'received', 'done']).nullable().optional(),
  receivedOn: z.string().nullable().optional(),
  finishedOn: z.string().nullable().optional(),
  installationDate: z.string().nullable(),
  notes: z.string().nullable(),
  /** The dealership's own voucher fields, by name. */
  extraFields: z.record(z.string(), z.string()),
  ...docTrail,
});
const ppfFields = {
  pboNo: optionalText(40),
  chassisNo: optionalText(40),
  engineNo: optionalText(40),
  /** One of PPF_COVERAGES, PPF_PACKAGES and PPF_FINISHES, or what was typed instead. */
  coverage: requiredText('Coverage', 80),
  coverageDetails: optionalText(500),
  protectionPackage: z.string({ error: 'Choose the film brand' }).trim().min(1, 'Choose the film brand').max(200),
  /** The customer as printed on the voucher: name, email and address are required. */
  customerName: requiredText('Customer name'),
  customerEmail: email,
  customerAddress: requiredText('Address', 300),
  /** The customer's CNIC (required): printed on the voucher. */
  /** The customer's CNIC (13 digits), or the NTN (7 or 8 digits) of a company. */
  customerCnic: requiredText('CNIC / NTN', 25).refine((v) => normalizeCnic(v) !== null || /^\d{7,8}$/.test(v.replace(/[\s-]/g, '')), 'Enter a CNIC (13 digits) or an NTN (7 or 8 digits)'),
  /** PPF team vouchers: the salesperson who referred the car, printed as Sales Executive. Not kept on a salesperson's own voucher. */
  salespersonName: optionalText(120),
  /** Who referred the customer. */
  referredBy: optionalText(120),
  /** Ticked: the referred-by name is the Sales Executive; else whoever created the voucher. */
  referredAsExecutive: z.boolean().optional(),
  /** When the customer will hand the car over, and any details about it (not printed). */
  handoverOn: isoDate.nullish(),
  handoverNote: optionalText(500),
  filmBrand: optionalText(80),
  finish: requiredText('Finish', 40),
  /** No longer on the form; kept for older vouchers. */
  warrantyYears: z.number().int().min(0).max(15).nullish(),
  amount: Money,
  discount: Money,
  /** Charged above the price (sold higher than the list): added to the total. */
  extraAmount: Money,
  addOns: z.array(z.object({ name: z.string().trim().min(1, 'Name the add-on').max(80), amount: Money })).max(10),
  advancePaid: Money,
  installationDate: isoDate.nullish(),
  notes: optionalText(1000),
  /** Values for the dealership's own voucher fields (PPF format), by field name. */
  extraFields: z.record(z.string().trim().max(40), z.string().trim().max(200)).optional(),
};
/** The PPF bay calendar: the days from today, free or booked. */
export const PpfSlotsQuery = z.object({
  /** The dealership the caller acts for (the calendar itself is shared by every dealership). */
  dealershipId: z.coerce.number().int().positive(),
  from: isoDate.optional(),
  days: z.coerce.number().int().min(1).max(90).default(21),
  /** Also the cars that started up to this many days ago and are still in the bay (their estimate date has not passed). */
  back: z.coerce.number().int().min(0).max(120).default(0),
});
export const PpfSlotExtraSchema = z.object({
  bookingId: Id,
  customerName: z.string(),
  customerMobile: z.string().nullable(),
  vehicle: z.string().nullable(),
  salespersonName: z.string().nullable(),
  chassisNo: z.string().nullable(),
  engineNo: z.string().nullable(),
  registrationNo: z.string().nullable(),
  amount: z.string().nullable(),
  dealershipName: z.string().nullable(),
});
export const PpfSlotDaySchema = z.object({
  date: z.string(),
  booked: z.boolean(),
  /** Places the PPF team opened for one more car on this booked day: a voucher can book the day while one is left. */
  openPlaces: z.number().int(),
  /** The opened places (the PPF team, to close one again). */
  openingIds: z.array(Id),
  /** Booked by the caller (a salesperson sees their own bookings). */
  mine: z.boolean(),
  /** The estimate date of a car starting that day. */
  estimateDate: z.string(),
  /** Details of a booked day: for the PPF team (and the booker's own days). */
  bookingId: Id.nullable(),
  ppfFormId: Id.nullable().optional(),
  customerName: z.string().nullable(),
  customerMobile: z.string().nullable(),
  vehicle: z.string().nullable(),
  formNo: z.string().nullable(),
  dealershipName: z.string().nullable(),
  bookedByName: z.string().nullable(),
  /** A day the PPF team closed; and the day the work was finished (marked by the PPF team). */
  blocked: z.boolean(),
  receivedOn: z.string().nullable(),
  finishedOn: z.string().nullable(),
  /** The PPF team may book this past day (a car already in the bay). */
  past: z.boolean(),
  /** The salesperson of the voucher, and the car's numbers from it. */
  salespersonName: z.string().nullable(),
  chassisNo: z.string().nullable(),
  engineNo: z.string().nullable(),
  registrationNo: z.string().nullable(),
  amount: z.string().nullable(),
  /** Extra cars the PPF team added on this day (PPF team only). */
  extras: z.array(PpfSlotExtraSchema),
});
export const PpfSlotsSchema = z.object({ canManage: z.boolean(), days: z.array(PpfSlotDaySchema) }).openapi('PpfSlots');
/** The PPF team books a car into the bay directly (a car from our own reference). */
export const PpfSlotOpenBody = z.object({ dealershipId: Id, slotDate: z.iso.date() }).openapi('PpfSlotOpen');
export const PpfSlotBookBody = z
  .object({
    dealershipId: Id,
    slotDate: isoDate,
    /** Optional: a car can be booked without any details (shown as "PPF car"). */
    customerName: optionalText(120),
    customerMobile: optionalText(25),
    vehicle: optionalText(160),
    notes: optionalText(300),
    /** The car: model and variant (the vehicle line is built from them), engine, chassis and registration numbers. */
    modelId: Id.optional(),
    variant: optionalText(160),
    chassisNo: optionalText(40),
    engineNo: optionalText(40),
    registrationNo: optionalText(40),
    /** Who pitched the PPF and is responsible for it (optional; typed). */
    salespersonName: optionalText(120),
    /** The agreed amount (PKR), optional. */
    amount: Money.nullish(),
    /** An extra car on a day that is already booked or closed. */
    extra: z.boolean().optional(),
    /** Close the day instead of booking a car on it (reopen it by cancelling). */
    blocked: z.boolean().optional(),
  })
  .openapi('PpfSlotBook');
/** The day the PPF team received the car: empty is today; an earlier day is allowed, a later one is not. */
export const PpfReceiveBody = z.object({ receivedOn: isoDate.nullish() }).openapi('PpfReceive');
/** The day the PPF work on the car was finished: empty is today; not before the car was received, not a later day. */
export const PpfDoneBody = z.object({ finishedOn: isoDate.nullish() }).openapi('PpfDone');
/** The day the RO was closed: empty is today; not before the PPF was done, not a later day. */
export const PpfRoCloseBody = z.object({ closedOn: isoDate.nullish() }).openapi('PpfRoClose');
/** Correct a booking: only what is sent changes (an empty text clears it). */
export const PpfSlotUpdateBody = z
  .object({
    customerName: optionalText(120),
    customerMobile: optionalText(25),
    vehicle: optionalText(160),
    chassisNo: optionalText(40),
    engineNo: optionalText(40),
    registrationNo: optionalText(40),
    salespersonName: optionalText(120),
    amount: Money.nullish(),
    notes: optionalText(300),
  })
  .partial()
  .openapi('PpfSlotUpdate');
export const PpfSlotBookedSchema = z.object({ id: Id, slotDate: z.string(), estimateDate: z.string() }).openapi('PpfSlotBooked');
/** The car goes back to the customer: which car (its voucher or its bay booking), when and any note. */
export const PpfDeliverBody = z
  .object({ ppfFormId: Id.optional(), bookingId: Id.optional(), deliveredOn: isoDate.optional(), note: optionalText(1000) })
  .openapi('PpfDeliverRequest');
/** doneOn: the day it was done (default today; an earlier day when entered later). */
export const PpfMaintenanceBody = z.object({ visit: z.union([z.literal(1), z.literal(2)]), doneOn: isoDate.optional() }).openapi('PpfMaintenanceRequest');
const ppfDeliveryFields = {
  deliveredOn: z.string(),
  note: z.string().nullable(),
  byName: z.string().nullable(),
  visits: z.array(z.object({ visit: z.number().int(), dueOn: z.string(), doneOn: z.string().nullable(), remind: z.boolean() })),
};
const ppfCarFields = {
  ppfFormId: Id.nullable(),
  bookingId: Id.nullable(),
  formNo: z.string().nullable(),
  customerName: z.string().nullable(),
  customerMobile: z.string().nullable(),
  vehicle: z.string().nullable(),
  chassisNo: z.string().nullable(),
  /** The PPF done on the car (from its voucher): coverage, film brand and package. */
  coverage: z.string().nullable(),
  protectionPackage: z.string().nullable(),
  coverageDetails: z.string().nullable(),
  filmBrand: z.string().nullable(),
};
export const PpfDeliveriesSchema = z
  .object({
    waiting: z.array(z.object({ ...ppfCarFields, receivedOn: z.string().nullable() })),
    delivered: z.array(z.object({ id: Id, ...ppfCarFields, ...ppfDeliveryFields })),
  })
  .openapi('PpfDeliveries');

/** Money received on a PPF voucher after what was paid with it. */
export const PpfPaymentCreate = z
  .object({ amount: z.number().positive('Enter the amount received').max(100_000_000), method: z.enum(PAYMENT_INSTRUMENTS), reference: optionalText(80), receivedOn: isoDate })
  .openapi('PpfPaymentCreate');
export const PpfPaymentParams = z.object({ id: IdQuery, paymentId: IdQuery });
export const PpfPaymentsSchema = z
  .object({
    formNo: z.string(),
    customerName: z.string().nullable(),
    total: z.number(),
    /** Paid with the voucher itself, and who created it. */
    advance: z.number(),
    advanceByName: z.string().nullable(),
    advanceOn: z.string(),
    received: z.number(),
    balance: z.number(),
    canAdd: z.boolean(),
    canRemove: z.boolean(),
    payments: z.array(z.object({ id: Id, amount: z.number(), method: z.enum(PAYMENT_INSTRUMENTS), reference: z.string().nullable(), receivedOn: z.string(), receivedByName: z.string().nullable() })),
  })
  .openapi('PpfPayments');

/** A picture (and its small copy) as JPEG data URLs, already shrunk by the browser. */
export const PpfPhotoBody = z.object({ data: z.string().max(900_000, 'The picture is too large'), thumb: z.string().max(60_000, 'The picture is too large') }).openapi('PpfPhotoRequest');
export const PpfPhotoParams = z.object({ id: IdQuery, photoId: IdQuery });
export const PpfPhotoDataSchema = z.object({ data: z.string() }).openapi('PpfPhotoData');
export const PpfCarSchema = z
  .object({
    handoverOn: z.string().nullable(),
    handoverNote: z.string().nullable(),
    salesReceivedAt: Timestamp.nullable(),
    salesReceivedByName: z.string().nullable(),
    bayReceivedOn: z.string().nullable(),
    bayReceivedByName: z.string().nullable(),
    /** The day the PPF team finished the work on the car (null: not yet). */
    bayDoneOn: z.string().nullable(),
    /** The day the PPF team closed the RO (the commission is earned then; null: not yet). */
    roClosedOn: z.string().nullable(),
    roClosedByName: z.string().nullable(),
    /** Which side the caller is (null: may only look). */
    side: z.enum(['sales', 'ppf']).nullable(),
    maxPerSide: z.number().int(),
    /** The car handed back to the customer (null: not yet). */
    delivery: z.object({ id: Id, ...ppfDeliveryFields }).nullable(),
    photos: z.array(
      z.object({ id: Id, side: z.enum(['sales', 'ppf']), thumb: z.string().nullable(), createdByName: z.string().nullable(), createdAt: Timestamp, canRemove: z.boolean() }),
    ),
  })
  .openapi('PpfCar');

/** The customer agreed to Paint Protection Film: what is covered and what it costs. */
export const PpfFormCreate = z
  .object({
    ...ppfFields,
    finish: ppfFields.finish.default('gloss'),
    discount: Money.default('0'),
    extraAmount: Money.default('0'),
    addOns: ppfFields.addOns.default([]),
    advancePaid: Money.default('0'),
    /** The bay day the car comes (a free day of the PPF slots); the estimate date is set 4 working days after it. */
    slotDate: isoDate.optional(),
  })
  .openapi('PpfFormCreate');
export const PpfFormUpdate = z
  .object({
    ...ppfFields,
    /** The car, where the voucher says something else than the lead (or has no lead). */
    modelId: Id.nullable(),
    variant: optionalText(160),
    color: optionalText(40),
    /** The PPF team moves the car to another bay day (the old booking is cancelled, the new day booked). */
    slotDate: isoDate.nullish(),
  })
  .partial()
  .openapi('PpfFormUpdate');
/** A PPF voucher without a lead: the dealership, the customer's phone and the vehicle (model, variant, colour). */
export const StandalonePpfCreate = PpfFormCreate.extend({
  dealershipId: Id,
  customerMobile: mobile,
  /** A listed model, or the car's name typed when it is not on the list. */
  modelId: Id.optional(),
  modelName: optionalText(80),
  variant: optionalText(160),
  color: optionalText(40),
}).openapi('StandalonePpfCreate');

/** Everything printed on a document (dealership, customer, consultant, vehicle, who created / changed it). */
const documentParties = {
  issuedAt: Timestamp,
  dealership: z.object({ name: z.string(), code: z.string(), brand: z.string(), address: z.string().nullable(), city: z.string().nullable(), phone: z.string().nullable() }),
  customer: z.object({ name: z.string(), mobile: z.string(), email: z.string().nullable(), address: z.string().nullable().optional(), cnic: z.string().nullable().optional() }),
  salesperson: z.object({ name: z.string(), phone: z.string().nullable(), email: z.string() }),
  vehicle: z.object({ model: z.string(), variant: z.string().nullable(), color: z.string().nullable(), vin: z.string().nullable(), engineNo: z.string().nullable() }),
  orderNo: z.string().nullable(),
  createdByName: z.string().nullable(),
  updatedByName: z.string().nullable(),
  updatedAt: Timestamp,
  notes: z.string().nullable(),
};
/**
 * A dealership's quotation format. Lines may use **bold** and the placeholders {vehicle},
 * {nonFilerTax}, {validityDays}, {deliveryStation}, {dealership}; a line starting "[Hybrid only]"
 * prints only for hybrid vehicles, and a line with {nonFilerTax} only when that amount is set.
 */
/** A small PNG / JPEG image as a data URL (stamp, signature). */
const templateImage = z
  .string()
  .max(1_400_000, 'The image is too large')
  .regex(/^data:image\/(png|jpe?g);base64,/, 'A PNG or JPEG image')
  .nullish();
const templateLines = (max: number) => z.array(z.string().trim().min(1).max(600)).max(max);
const templateFields = {
  companyName: z.string().trim().min(2).max(120),
  refPrefix: optionalText(12),
  tagline: optionalText(120),
  address: optionalText(200),
  phone: optionalText(80),
  email: optionalText(120),
  deliveryNotes: templateLines(10),
  deliveryStation: optionalText(120),
  defaultPaymentMode: optionalText(80),
  defaultValidityDays: z.number().int().min(1).max(60),
  defaultDeliveryDays: z.number().int().min(0).max(365).nullish(),
  highlightLine: optionalText(200),
  standardEquipment: optionalText(120),
  terms: templateLines(40),
  closingLines: templateLines(10),
  signOff: templateLines(4),
  /** PPF voucher only: title, renamed labels (by field), fields left off, the dealership's own fields. */
  title: optionalText(80),
  fieldLabels: z
    .record(z.string(), z.string().trim().min(1).max(40))
    .refine((r) => Object.keys(r).every((k) => (PPF_VOUCHER_FIELDS as readonly string[]).includes(k)), { message: 'Unknown voucher field' })
    .default({}),
  hiddenFields: z.array(z.enum(PPF_HIDEABLE_FIELDS)).max(PPF_HIDEABLE_FIELDS.length).default([]),
  customFields: z
    .array(z.string().trim().min(1).max(40))
    .max(10)
    .refine((a) => new Set(a.map((x) => x.toLowerCase())).size === a.length, { message: 'Each field name only once' })
    .default([]),
  /** Quotation, full page: the dealership stamp and the Manager's signature (PNG / JPEG data URLs, at most ~1 MB). */
  stampImage: templateImage,
  signatureImage: templateImage,
};
export const DocumentTemplateSchema = z
  .object({
    dealershipId: Id,
    kind: z.enum(DOCUMENT_KINDS),
    ...templateFields,
    /** True while the dealership still uses the built-in format (never edited). */
    isDefault: z.boolean(),
    updatedAt: Timestamp.nullable(),
    updatedByName: z.string().nullable(),
  })
  .openapi('DocumentTemplate');
export const DocumentTemplateBody = z.object({ dealershipId: Id, ...templateFields }).openapi('DocumentTemplateUpdate');
export const DocumentTemplateQuery = z.object({ dealershipId: z.coerce.number().int().positive() });
export const DocumentKindParam = z.object({ kind: z.enum(DOCUMENT_KINDS) });

export const QuotationDocumentSchema = z
  .object({
    quotationNo: z.string(),
    validUntil: z.string(),
    variantCode: z.string().nullable(),
    billTo: z.string().nullable(),
    deliveryDays: z.number().int().nullable(),
    deliveryPeriod: z.string().nullable(),
    paymentMode: z.string().nullable(),
    specs: z.string().nullable().optional(),
    interiorColor: z.string().nullable().optional(),
    employeeName: z.string().nullable().optional(),
    employeeNo: z.string().nullable().optional(),
    referredBy: z.string().nullable().optional(),
    taxPaidByCustomer: z.boolean().optional(),
    /** The dealership's current quotation format. */
    template: DocumentTemplateSchema,
    ...documentParties,
    pricing: z.object({
      quantity: z.number().int(),
      unitPrice: z.string(),
      discount: z.string(),
      freightInsurance: z.string().nullable(),
      withholdingTax: z.string().nullable(),
      nevLevy: z.string().nullable().optional(),
      cvt: z.string().nullable().optional(),
      taxStatus: z.enum(TAX_STATUSES),
      withholdingTaxNonFiler: z.string().nullable(),
      total: z.string(),
      bookingAmount: z.string().nullable(),
    }),
  })
  .openapi('QuotationDocument');
export const PpfDocumentSchema = z
  .object({
    formNo: z.string(),
    /** The form's PBO number, else the sales order's. */
    pboNo: z.string().nullable(),
    /** Letterhead (the dealership's quotation format). */
    template: DocumentTemplateSchema,
    /** The voucher's own format: title, field labels, hidden / extra fields, notes, sign lines. */
    ppfTemplate: DocumentTemplateSchema,
    extraFields: z.record(z.string(), z.string()),
    ...documentParties,
    coverage: z.string(),
    coverageDetails: z.string().nullable(),
    protectionPackage: z.string().nullable(),
    filmBrand: z.string().nullable(),
    finish: z.string(),
    warrantyYears: z.number().int().nullable(),
    startDate: z.string().nullable().optional(),
    installationDate: z.string().nullable(),
    pricing: z.object({
      amount: z.string(),
      discount: z.string(),
      extra: z.string(),
      addOns: z.array(z.object({ name: z.string(), amount: z.string() })),
      total: z.string(),
      advancePaid: z.string(),
      balance: z.string(),
    }),
  })
  .openapi('PpfDocument');

export const LeadFollowUpSchema = z
  .object({
    id: Id,
    leadId: Id,
    outcome: z.enum(FOLLOW_UP_OUTCOMES),
    remarks: z.string().nullable(),
    temperature: z.enum(LEAD_TEMPERATURES).nullable().optional(),
    nextFollowUpOn: z.string().nullable().optional(),
    createdById: Id,
    createdByName: z.string().nullable(),
    createdAt: Timestamp,
    /** Questions on the follow-up (Manager, AM…) and the answers, oldest first. */
    comments: z
      .array(z.object({ id: Id, body: z.string(), createdById: Id, createdByName: z.string().nullable(), createdAt: Timestamp }))
      .optional(),
  })
  .openapi('LeadFollowUp');
export const FollowUpCommentBody = z
  .object({ body: z.string({ error: 'Write the comment' }).trim().min(1, 'Write the comment').max(1000) })
  .openapi('FollowUpCommentRequest');
export const LeadFollowUpCreate = z
  .object({
    outcome: z.enum(FOLLOW_UP_OUTCOMES),
    remarks: optionalText(2000),
    /** How interested the customer is now. */
    temperature: z.enum(LEAD_TEMPERATURES).optional(),
    /** The next follow-up; empty: the schedule's day (3 days later, then 6; none after the third). */
    nextFollowUpOn: isoDate.nullish(),
    /** With "not interested": the lead is lost (out of the leads list); the remarks are the reason. */
    markLost: z.boolean().optional(),
    /** Test drive done (true) or not done (false) with this follow-up; left out: unchanged. */
    testDriveDone: z.boolean().optional(),
  })
  .refine((v) => !v.markLost || v.outcome === 'not_interested', { message: 'Only a "not interested" follow-up marks the lead lost', path: ['markLost'] })
  .openapi('LeadFollowUpCreate');

/** "Convert to Lead": the qualifying details required before the Admin can raise the order. */
export const ConvertLeadBody = z
  .object({
    /** The customer's name and phone can be corrected while converting (a new phone is checked for duplicates). */
    prospectName: requiredText('Customer name').optional(),
    prospectMobile: mobile.optional(),
    interestedModelId: Id,
    preferredColor: requiredText('Vehicle colour', 40),
    variant: requiredText('Variant', 160),
    /** The customer's email, if they have one. */
    email: email.nullish().or(z.literal('').transform(() => null)),
    /** What the customer paid now: part (a booking amount, the rest before delivery) or the full price. */
    paymentType: z.enum(PAYMENT_TYPES, { error: 'Choose Partial payment, Full payment or EMI' }),
    /** EMI (Easy Drive): the plan (12 / 18 / 24 months) of the model; required with EMI. */
    emiPlanId: Id.nullish(),
    paymentInstrument: z.enum(PAYMENT_INSTRUMENTS),
    /** The instrument number and bank: required, except for cash (and EMI with nothing paid yet). */
    paymentInstrumentRef: optionalText(60),
    paymentInstrumentBank: optionalText(80),
    /** What was paid now (EMI: the down payment pay order if it was given now, else 0). */
    paymentAmount: Money,
    /** Partial payment: the total price of the car (required); the balance is paid before delivery. */
    vehiclePrice: Money.nullish(),
    /** Expected delivery told to the customer (carried to the sales order): a date, or a month. */
    expectedDeliveryDate: isoDate.nullish(),
    expectedDeliveryByMonth: z.boolean().optional(),
    /** The booking date (default today): an earlier day for an old booking entered late. The sales order is booked on it. */
    bookedOn: isoDate.nullish(),
    /** The CNIC: required for an individual, optional for a company. Saved on the customer; the Admin checks it against the copy. */
    customerCnic: z
      .string()
      .trim()
      .max(20)
      .optional()
      .refine((v) => !v || normalizeCnic(v) !== null, 'CNIC must be 13 digits, e.g. 35202-1234567-1'),
    /** The National Tax Number: required for a company, optional for an individual. */
    ntn: optionalText(20),
    /** The customer's address (required): saved on the customer. */
    customerAddress: requiredText('Address', 300),
    /** The customer's occupation (required): saved on the customer. */
    customerOccupation: requiredText('Occupation', 120),
    /** Optional: who referred the customer (e.g. the General Manager, the CEO); shown as the Reference on the bookings report. */
    referredBy: optionalText(120),
    /** The customer's filer status: optional here (the salesperson may not know it); the Sales Admin must have it when raising the order. */
    filerStatus: z.enum(FILER_STATUSES).nullish(),
    /** Individual, or corporate: the company (billing name), the contact's designation, and a purchase order if they brought one. */
    customerType: z.enum(CUSTOMER_TYPES).default('individual'),
    companyName: optionalText(160),
    contactDesignation: optionalText(80),
    purchaseOrderNo: optionalText(60),
    notes: optionalText(2000),
  })
  .superRefine((v, c) => {
    if (v.paymentType === 'emi') {
      if (!v.emiPlanId) c.addIssue({ code: 'custom', path: ['emiPlanId'], message: 'Choose the EMI plan (12, 18 or 24 months)' });
      if (Number(v.paymentAmount) < 0) c.addIssue({ code: 'custom', path: ['paymentAmount'], message: 'Enter the amount paid (or 0)' });
    } else if (!(Number(v.paymentAmount) > 0)) c.addIssue({ code: 'custom', path: ['paymentAmount'], message: 'Enter the amount paid' });
    if (v.paymentType === 'partial') {
      if (!v.vehiclePrice || Number(v.vehiclePrice) <= 0) c.addIssue({ code: 'custom', path: ['vehiclePrice'], message: 'Enter the total amount of the car' });
      else if (Number(v.paymentAmount) >= Number(v.vehiclePrice)) c.addIssue({ code: 'custom', path: ['paymentAmount'], message: 'A partial payment is less than the total amount (otherwise choose Full payment)' });
    }
    if (v.paymentInstrument !== 'cash' && (v.paymentType !== 'emi' || Number(v.paymentAmount) > 0)) {
      if (!v.paymentInstrumentRef) c.addIssue({ code: 'custom', path: ['paymentInstrumentRef'], message: 'Enter the instrument number' });
      if (!v.paymentInstrumentBank) c.addIssue({ code: 'custom', path: ['paymentInstrumentBank'], message: 'Enter the bank' });
    }
    if (v.customerType !== 'corporate') {
      if (!v.customerCnic) c.addIssue({ code: 'custom', path: ['customerCnic'], message: "Enter the customer's CNIC" });
      return;
    }
    if (!v.ntn) c.addIssue({ code: 'custom', path: ['ntn'], message: 'NTN is required for a corporate customer' });
    if (!v.companyName) c.addIssue({ code: 'custom', path: ['companyName'], message: 'Company name is required for a corporate customer' });
    if (!v.contactDesignation) c.addIssue({ code: 'custom', path: ['contactDesignation'], message: "The contact's designation is required for a corporate customer" });
  })
  .openapi('ConvertLeadRequest');

/**
 * The Assistant Manager / Manager correct what was entered at conversion (while no order is raised yet):
 * any of these fields. The same rules as "Convert to Lead" apply to the result.
 */
export const ConversionCorrectionBody = z
  .object({
    prospectName: requiredText('Customer name'),
    prospectMobile: mobile,
    email: email.nullish().or(z.literal('').transform(() => null)),
    customerAddress: requiredText('Address', 300),
    customerOccupation: requiredText('Occupation', 120),
    /** Optional: who referred the customer (e.g. the General Manager, the CEO); shown as the Reference on the bookings report. */
    referredBy: optionalText(120),
    /** The customer's filer status: optional here (the salesperson may not know it); the Sales Admin must have it when raising the order. */
    filerStatus: z.enum(FILER_STATUSES).nullish(),
    customerCnic: z
      .string()
      .trim()
      .max(20)
      .optional()
      .refine((v) => !v || normalizeCnic(v) !== null, 'CNIC must be 13 digits, e.g. 35202-1234567-1'),
    ntn: optionalText(20),
    interestedModelId: Id,
    variant: requiredText('Variant', 160),
    preferredColor: requiredText('Vehicle colour', 40),
    paymentType: z.enum(PAYMENT_TYPES),
    paymentInstrument: z.enum(PAYMENT_INSTRUMENTS),
    paymentInstrumentRef: optionalText(60),
    paymentInstrumentBank: optionalText(80),
    paymentAmount: Money.refine((v) => Number(v) >= 0, 'Enter the amount paid'),
    /** Partial payment: the total price of the car. */
    vehiclePrice: Money.nullish(),
    customerType: z.enum(CUSTOMER_TYPES),
    companyName: optionalText(160),
    contactDesignation: optionalText(80),
    purchaseOrderNo: optionalText(60),
    expectedDeliveryDate: isoDate.nullish(),
    expectedDeliveryByMonth: z.boolean().optional(),
    notes: optionalText(2000),
  })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Change at least one detail' })
  .openapi('ConversionCorrectionRequest');

/** An appointment with the customer: when, and a note (e.g. "test drive"). appointmentAt null clears it. */
export const LeadAppointmentBody = z
  .object({ appointmentAt: z.iso.datetime({ offset: true }).nullable(), note: optionalText(500) })
  .openapi('LeadAppointmentRequest');
/** Several leads at once to one salesperson / CRO (a CRO with too much work, a manager sharing the day's leads). */
export const BulkReassignBody = z
  .object({ leadIds: z.array(Id).min(1, 'Select at least one lead').max(100), ownerId: Id, note: optionalText(500) })
  .openapi('BulkReassignRequest');
export const BulkReassignResultSchema = z
  .object({
    moved: z.number().int(),
    toName: z.string(),
    /** Leads that were left as they are (e.g. already with that person, completed, or not yours to transfer). */
    skipped: z.array(z.object({ leadId: Id, reason: z.string() })),
  })
  .openapi('BulkReassignResult');
/** The Assistant Manager / Manager give the lead to another salesperson. */
export const ReassignLeadBody = z.object({ ownerId: Id, note: optionalText(500) }).openapi('ReassignLeadRequest');

/** A salesperson hit a duplicate phone number: flag the existing lead for the Assistant Manager. */
export const EscalateDuplicateBody = z
  .object({ dealershipId: Id, prospectMobile: mobile, note: optionalText(500) })
  .openapi('EscalateDuplicateRequest');
export const EscalationResultSchema = z.object({ leadId: Id, escalatedAt: Timestamp }).openapi('EscalationResult');

/** The Admin raises the sales order from a converted lead. */
export const RaiseOrderBody = z
  .object({
    orderType: z.enum(ORDER_TYPES).default('pbo'),
    /** The PBO number from the head-office system (required). */
    pboNo: requiredText('PBO number', 40),
    branchId: Id.nullish(),
    unitPrice: Money,
    discount: Money.default('0'),
    bookingAmount: Money.nullish(),
    paymentReference: optionalText(80),
    /**
     * The customer's CNIC: required on every sales order. Empty when the customer already has one;
     * a new or corrected CNIC is saved on the customer.
     */
    customerCnic: z
      .string()
      .trim()
      .max(20)
      .optional()
      .refine((v) => !v || normalizeCnic(v) !== null, 'CNIC must be 13 digits, e.g. 35202-1234567-1'),
    /** The customer's filer status: required unless the salesperson already entered it at conversion. */
    filerStatus: z.enum(FILER_STATUSES).nullish(),
    /** Empty: from the lead (what the salesperson told the customer). */
    expectedDeliveryDate: isoDate.nullish(),
    /** The expected delivery is a month (the date is its last day), not an exact date. */
    expectedDeliveryByMonth: z.boolean().optional(),
    notes: optionalText(2000),
  })
  .openapi('RaiseOrderRequest');

// ---- Team report (Sales Manager) -------------------------------------------------------------
const trackCounts = {
  leadsLogged: z.number().int(),
  /** Leads converted (credited to the lead's salesperson), before any order is raised. */
  converted: z.number().int(),
  carsBooked: z.number().int(),
  carsDelivered: z.number().int(),
  ppfSold: z.number().int(),
  ppfAmount: z.string(),
  ppfAdvance: z.string(),
  quotations: z.number().int(),
};
/** A lead in the track record details (logged or converted in the period). */
const TrackLeadRow = z.object({
  userId: Id,
  customer: z.string(),
  phone: z.string(),
  vehicle: z.string().nullable(),
  source: z.string(),
  status: z.string(),
  loggedOn: z.string(),
  convertedOn: z.string().nullable(),
  /** Who entered the lead (e.g. the Assistant Manager for a salesperson) and who converted it. */
  enteredBy: z.string().nullable(),
  convertedBy: z.string().nullable(),
});
// ---- Delivery pipeline (Deliveries page) ----------------------------------------------------------
const PIPELINE_STAGE = z.enum(['waiting', 'in_transit', 'received', 'delivered']);
export const DeliveryPipelineQuery = z
  .object({
    stage: PIPELINE_STAGE.optional(),
    dealershipId: z.coerce.number().int().positive().optional(),
    /** Order number, customer name, chassis or engine number. */
    q: z.string().trim().max(100).optional(),
    /** Only orders past their expected delivery whose car has not arrived. */
    overdue: BoolQuery.optional(),
    /** Period (Pakistan days, inclusive): booked then — for delivered cars, delivered then. */
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .openapi('DeliveryPipelineQuery');
export const DeliveryPipelineSchema = z
  .object({
    stage: PIPELINE_STAGE,
    counts: z.object({ waiting: z.number().int(), in_transit: z.number().int(), received: z.number().int(), delivered: z.number().int() }),
    items: z.array(
      z.object({
        orderId: Id,
        orderNo: z.string(),
        pboNo: z.string().nullable(),
        orderStatus: z.string(),
        leadId: Id.nullable(),
        dealershipId: Id,
        dealershipName: z.string(),
        customerName: z.string().nullable(),
        salespersonName: z.string().nullable(),
        model: z.string().nullable(),
        variant: z.string().nullable(),
        color: z.string().nullable(),
        vehicleId: Id.nullable(),
        chassisNo: z.string().nullable(),
        engineNo: z.string().nullable(),
        vehicleStatus: z.string().nullable(),
        deliveryId: Id.nullable(),
        deliveryNo: z.string().nullable(),
        scheduledDate: z.string().nullable(),
        deliveredOn: z.string().nullable(),
        approvedAt: z.string().nullable(),
        expectedDeliveryDate: z.string().nullable(),
        expectedDeliveryByMonth: z.boolean(),
        bookedAt: z.string(),
        /** Delivery clearance by the Sales Admin (none, requested, approved, rejected). */
        clearanceStatus: z.enum(CLEARANCE_STATES),
        balanceDue: z.string(),
        stage: PIPELINE_STAGE,
      }),
    ),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  })
  .openapi('DeliveryPipeline');

// ---- Delivery report --------------------------------------------------------------------------------
export const DeliveryReportQuery = z
  .object({
    /** One dealership; omitted = every dealership the caller sees, and all together. */
    dealershipId: z.coerce.number().int().positive().optional(),
    /** The chosen period (default: this month). */
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((q) => !q.from === !q.to, { message: 'Give both a start and an end date', path: ['from'] })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'The start date must be on or before the end date', path: ['from'] })
  .openapi('DeliveryReportQuery');
const DeliveryCounts = {
  thisMonth: z.number().int(),
  thisYear: z.number().int(),
  last30Days: z.number().int(),
  allTime: z.number().int(),
  inPeriod: z.number().int(),
  scheduled: z.number().int(),
  /** Average days from the order's approval to delivery (cars delivered in the period). */
  avgDaysToDeliver: z.number().nullable(),
};
export const DeliveryReportSchema = z
  .object({
    asOf: z.string(),
    period: z.object({ from: z.string(), to: z.string() }),
    dealerships: z.array(z.object({ id: Id, code: z.string(), name: z.string(), brand: z.string(), ...DeliveryCounts })),
    total: z.object(DeliveryCounts),
    byModel: z.array(z.object({ brand: z.string(), model: z.string(), delivered: z.number().int(), avgDaysToDeliver: z.number().nullable() })),
    /** Per month of the period: orders booked (not cancelled) and cars delivered. */
    byMonth: z.array(z.object({ month: z.string(), booked: z.number().int(), delivered: z.number().int() })),
  })
  .openapi('DeliveryReport');

export const TrackRecordQuery = z
  .object({
    dealershipId: z.coerce.number().int().positive(),
    year: z.coerce.number().int().min(2020).max(2100),
    /** 1-12; omitted = the whole year. */
    month: z.coerce.number().int().min(1).max(12).optional(),
    /** A custom period instead of the month / year (the chart still shows the year). */
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    /** One person's record (someone the caller can see). */
    userId: z.coerce.number().int().positive().optional(),
    /** Sales Manager: all Salespersons together, or all CROs together (ignored with `userId`). */
    group: z.enum(['salespeople', 'cros']).optional(),
    /** Also the customers behind the figures (for the downloaded report). */
    details: BoolQuery.optional(),
  })
  .refine((q) => !q.from === !q.to, { message: 'Give both a start and an end date', path: ['from'] })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'The start date must be on or before the end date', path: ['from'] })
  .refine((q) => !q.from || !q.to || (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 < 366, { message: 'Choose a period of at most a year', path: ['from'] });
export const TrackRecordSchema = z
  .object({
    dealershipId: Id,
    year: z.number().int(),
    month: z.number().int().nullable(),
    /** The custom period, when one was chosen. */
    from: z.string().nullable(),
    to: z.string().nullable(),
    /** team: everyone (Sales Manager); salespeople: the Salespersons only (Assistant Manager, Sales Admin); own. */
    scope: z.enum(['team', 'salespeople', 'own']),
    /** The people the record can be narrowed to (the filter). */
    people: z.array(
      z.object({
        userId: Id,
        fullName: z.string(),
        /** salesperson / cro; leader = Assistant Manager or a manager with leads of their own in the period. */
        kind: z.enum(['salesperson', 'cro', 'leader']),
      }),
    ),
    userId: Id.nullable(),
    group: z.enum(['salespeople', 'cros']).nullable(),
    totals: z.object(trackCounts),
    members: z.array(z.object({ userId: Id, fullName: z.string(), isActive: z.boolean(), ...trackCounts })),
    months: z.array(z.object({ month: z.string(), ...trackCounts })),
    /** With `details`: the customers behind the figures, per salesperson, in the same period. */
    details: z
      .object({
        leads: z.array(TrackLeadRow),
        converted: z.array(TrackLeadRow),
        ppf: z.array(
          z.object({
            userId: Id,
            formNo: z.string(),
            customer: z.string(),
            phone: z.string(),
            soldOn: z.string(),
            coverage: z.string(),
            price: z.string(),
            paid: z.string(),
            unpaid: z.string(),
          }),
        ),
      })
      .optional(),
  })
  .openapi('TrackRecord');

export const TeamReportQuery = z.object({
  dealershipId: z.coerce.number().int().positive(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export const TeamReportSchema = z
  .object({
    dealershipId: Id,
    period: z.object({ from: z.string(), to: z.string() }),
    totals: z.object({
      leads: z.number().int(),
      walkIns: z.number().int(),
      converted: z.number().int(),
      ordersRaised: z.number().int(),
      ordersCompleted: z.number().int(),
      salespeopleWithOrders: z.number().int(),
    }),
    members: z.array(
      z.object({
        userId: Id,
        fullName: z.string(),
        roles: z.string(),
        leads: z.number().int(),
        walkIns: z.number().int(),
        followUps: z.number().int(),
        converted: z.number().int(),
        escalationsConverted: z.number().int(),
        ordersRaised: z.number().int(),
        ordersCompleted: z.number().int(),
      }),
    ),
    daily: z.array(z.object({ date: z.string(), walkIns: z.number().int(), leads: z.number().int(), converted: z.number().int() })),
  })
  .openapi('SalesTeamReport');
export const HandOverLeadsBody = z
  .object({
    dealershipId: Id,
    /** The person leaving (or moving on): their leads at the dealership. */
    fromUserId: Id,
    /** Who takes them: an active member of the sales team there. */
    toUserId: Id,
    /** Also the converted / in-progress leads (the customer's contact until delivery). */
    includeInProgress: z.boolean().default(false),
  })
  .openapi('HandOverLeadsRequest');
export const HandOverLeadsQuery = z.object({ dealershipId: z.coerce.number().int().positive(), userId: z.coerce.number().int().positive() });
export const LeadsToHandOverSchema = z.object({ open: z.number().int(), inProgress: z.number().int() }).openapi('LeadsToHandOver');
export const HandOverResultSchema = z.object({ moved: z.number().int(), toName: z.string() }).openapi('HandOverResult');

export const TeamMemberSchema = z
  .object({ id: Id, fullName: z.string(), /** A salesperson: converts and sees only their own leads; not a CRO or a manager. */ sellsCars: z.boolean(),
    /** Can be given a lead by a team leader (Salesperson, CRO). */ takesLeads: z.boolean() })
  .openapi('SalesTeamMember');

// ---- Personal dashboard ------------------------------------------------------------
/**
 * One call for a sales user's home page. Every section is computed within the caller's own view
 * scope (own leads, all leads, converted-only, ...) and is omitted when they cannot see that area.
 */
/** Either the last `days` days, or a custom from/to range (Pakistan dates, up to 92 days). */
export const DashboardQuery = z
  .object({
    days: z.coerce.number().int().min(1).max(92).default(14),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    /** Team views only: one salesperson's leads, orders and deliveries. */
    ownerId: z.coerce.number().int().positive().optional(),
  })
  .refine((q) => !q.from === !q.to, { message: 'Give both a start and an end date', path: ['from'] })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'The start date must be on or before the end date', path: ['from'] })
  .refine((q) => !q.from || !q.to || (Date.parse(q.to) - Date.parse(q.from)) / 86400_000 < 92, { message: 'Choose a range of at most 92 days', path: ['from'] });
const counts = z.record(z.string(), z.number().int());

/** Something waiting for the signed-in person ("Action needed": bell, dashboard panel, pop-up). */
export const ActionItemSchema = z
  .object({
    key: z.string(),
    title: z.string(),
    count: z.number().int(),
    /** The list to open to act on it. */
    to: z.string(),
    /** Needs doing now (e.g. a car ready to hand over); shown first and in the pop-up. */
    urgent: z.boolean(),
  })
  .openapi('ActionItem');

/** Totals above the leads list: the same filters as the list (latest-activity dates, salesperson, source), all statuses. */
export const LeadSummaryQuery = z
  .object({
    activityFrom: z.iso.date().optional(),
    activityTo: z.iso.date().optional(),
    ownerId: z.coerce.number().int().positive().optional(),
    source: z.enum(LEAD_SOURCES).optional(),
    escalated: BoolQuery.optional(),
    /** Social media (Meta ad) leads, or the other leads, like the leads list's group filter. */
    group: z.enum(['social', 'salespeople']).optional(),
  })
  .refine((q) => !q.activityFrom || !q.activityTo || q.activityFrom <= q.activityTo, {
    message: 'The start date must be on or before the end date',
    path: ['activityFrom'],
  });
export const LeadSummarySchema = z.object({ total: z.number().int(), byStatus: counts }).openapi('LeadSummary');

/** Totals above the sales orders list: booked in the list's period (and dealership), all statuses. */
export const OrderSummaryQuery = z
  .object({ bookedFrom: z.iso.date().optional(), bookedTo: z.iso.date().optional(), dealershipId: z.coerce.number().int().positive().optional() })
  .refine((q) => !q.bookedFrom || !q.bookedTo || q.bookedFrom <= q.bookedTo, { message: 'The start date must be on or before the end date', path: ['bookedFrom'] });
/** By status, and "processing": raised and not yet delivered (draft, submitted or approved), as on the lead. */
export const OrderSummarySchema = z.object({ total: z.number().int(), processing: z.number().int(), byStatus: counts }).openapi('OrderSummary');
export const SalesDashboardSchema = z
  .object({
    period: z.object({ from: z.string(), to: z.string(), days: z.number().int() }),
    leads: z
      .object({
        byStatus: counts,
        /** Every lead in your scope, all time. */
        total: z.number().int(),
        /** Leads logged within the chosen period. */
        loggedInPeriod: z.number().int(),
        open: z.number().int(),
        loggedToday: z.number().int(),
        escalatedOpen: z.number().int(),
        myFollowUpsToday: z.number().int(),
        /** Test drives done in the chosen period, and open leads still waiting for one. */
        testDrivesInPeriod: z.number().int(),
        testDrivesPending: z.number().int(),
        daily: z.array(z.object({ date: z.string(), logged: z.number().int(), converted: z.number().int() })),
      })
      .optional(),
    /** The CRO: every social media (Meta ad) lead of the dealership, separate from "leads". */
    social: z
      .object({
        byStatus: counts,
        total: z.number().int(),
        loggedInPeriod: z.number().int(),
        open: z.number().int(),
        loggedToday: z.number().int(),
        testDrivesInPeriod: z.number().int(),
        testDrivesPending: z.number().int(),
        daily: z.array(z.object({ date: z.string(), logged: z.number().int(), converted: z.number().int() })),
      })
      .optional(),
    orders: z.object({ byStatus: counts, awaitingVehicle: z.number().int(), invoicesPending: z.number().int(), invoicesReceived: z.number().int() }).optional(),
    stock: z.object({ byStatus: counts, free: z.number().int() }).optional(),
    deliveries: z.object({ scheduled: z.number().int(), deliveredInPeriod: z.number().int() }).optional(),
  })
  .openapi('SalesDashboard');

// ---- Sales orders ------------------------------------------------------------------
export const SalesOrderSchema = z.object({
  id: Id,
  orderNo: z.string(),
  pboNo: z.string().nullable(),
  orderType: z.enum(ORDER_TYPES),
  /** The car is on lease (the Sales Admin sets it), and who holds the lease. */
  onLease: z.boolean(),
  leaseHolder: z.string().nullable(),
  dealershipId: Id,
  branchId: Id.nullable(),
  legalEntityId: Id.nullable(),
  accountingEntityId: Id.nullable(),
  leadId: Id.nullable(),
  customerId: Id,
  customerName: z.string().optional(),
  salespersonId: Id,
  salespersonName: z.string().optional(),
  modelId: Id,
  modelName: z.string().optional(),
  variant: z.string().nullable(),
  color: z.string().nullable(),
  unitPrice: z.string(),
  discount: z.string(),
  totalAmount: z.string(),
  bookingAmount: z.string(),
  expectedDeliveryDate: z.string().nullable(),
  expectedDeliveryByMonth: z.boolean(),
  vehicleId: Id.nullable(),
  vehicleLabel: z.string().nullable().optional(),
  vehicleStatus: z.enum(VEHICLE_STATUSES).nullable().optional(),
  financingRef: z.string().nullable(),
  paymentReference: z.string().nullable(),
  vehicleVin: z.string().nullable().optional(),
  vehicleEngineNo: z.string().nullable().optional(),
  /** The day the car was received into stock, and how many days it has been there. */
  vehicleReceivedOn: z.string().nullable().optional(),
  vehicleDaysInStock: z.number().int().nullable().optional(),
  notes: z.string().nullable(),
  status: z.enum(ORDER_STATES),
  /** Payments received against the order, and what is still due. */
  amountReceived: z.string().optional(),
  balanceDue: z.string().optional(),
  /** Delivery clearance by the Sales Admin (all payments clear) before the car is handed over. */
  clearanceStatus: z.enum(CLEARANCE_STATES).optional(),
  clearanceRequestedAt: Timestamp.nullable().optional(),
  clearanceRequestedByName: z.string().nullable().optional(),
  clearanceRequestNote: z.string().nullable().optional(),
  clearanceDecidedAt: Timestamp.nullable().optional(),
  clearanceDecidedByName: z.string().nullable().optional(),
  clearanceDecisionNote: z.string().nullable().optional(),
  /** The vehicle invoice received from the manufacturer / head office for the car: its number, the day, who recorded it. */
  invoiceNo: z.string().nullable().optional(),
  invoiceReceivedOn: z.string().nullable().optional(),
  /** The date printed on the invoice (typed in). */
  invoiceDate: z.string().nullable().optional(),
  /** When the invoice was handed to the customer (set when the box is ticked). */
  invoiceDeliveredAt: Timestamp.nullable().optional(),
  /** When someone other than the customer took the invoice: their name, contact and CNIC. */
  invoiceTakenByName: z.string().nullable().optional(),
  invoiceTakenByContact: z.string().nullable().optional(),
  invoiceTakenByCnic: z.string().nullable().optional(),
  invoiceReceivedByName: z.string().nullable().optional(),
  invoiceNotes: z.string().nullable().optional(),
  /** The customer's CNIC (from the customer record): 13 digits, no hyphens. */
  customerCnic: z.string().nullable().optional(),
  customerNtn: z.string().nullable().optional(),
  customerFilerStatus: z.string().nullable().optional(),
  /** Entered with the lead and its conversion (order page). */
  customerEmail: z.string().nullable().optional(),
  customerAddress: z.string().nullable().optional(),
  customerOccupation: z.string().nullable().optional(),
  leadNo: z.string().nullable().optional(),
  contactName: z.string().nullable().optional(),
  paymentInstrument: z.string().nullable().optional(),
  paymentInstrumentRef: z.string().nullable().optional(),
  paymentInstrumentBank: z.string().nullable().optional(),
  conversionNotes: z.string().nullable().optional(),
  /** The customer's phone, and who referred them (entered at conversion): shown in the orders list. */
  customerMobile: z.string().nullable().optional(),
  referredBy: z.string().nullable().optional(),
  /** Corporate customer (from the lead): billed to the company. */
  customerType: z.enum(CUSTOMER_TYPES).optional(),
  companyName: z.string().nullable().optional(),
  contactDesignation: z.string().nullable().optional(),
  purchaseOrderNo: z.string().nullable().optional(),
  /** Partial or full payment at conversion (from the lead); emi for an order on an EMI plan. */
  paymentType: z.enum(PAYMENT_TYPES).nullable().optional(),
  /** EMI (Easy Drive): the plan and its months (null: not on EMI). */
  emiPlanId: Id.nullable().optional(),
  emiMonths: z.number().int().nullable().optional(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});

// ---- Leave applications ---------------------------------------------------------------------
export const LeaveApplicationSchema = z
  .object({
    id: Id,
    dealershipId: Id,
    dealershipName: z.string(),
    applicationNo: z.string(),
    employeeId: Id,
    employeeName: z.string(),
    employeeNo: z.string().nullable(),
    department: z.string(),
    leaveType: z.enum(LEAVE_TYPES),
    fromDate: z.string(),
    toDate: z.string(),
    days: z.number().int(),
    reason: z.string().nullable(),
    status: z.enum(LEAVE_STATES),
    decidedAt: Timestamp.nullable(),
    decidedByName: z.string().nullable(),
    decisionNote: z.string().nullable(),
    createdAt: Timestamp,
  })
  .openapi('LeaveApplication');
export const LeaveApplicationCreate = z
  .object({
    dealershipId: Id,
    leaveType: z.enum(LEAVE_TYPES),
    fromDate: isoDate,
    toDate: isoDate,
    department: requiredText('Department', 80),
    employeeNo: optionalText(30),
    reason: optionalText(1000),
  })
  .openapi('LeaveApplicationCreate');
export const LeaveDecisionBody = z.object({ approve: z.boolean(), note: optionalText(500) }).openapi('LeaveDecision');
export const LeaveListQuery = z.object({
  dealershipId: z.coerce.number().int().positive().optional(),
  status: z.enum(LEAVE_STATES).optional(),
  /** Only my own applications. */
  mine: BoolQuery.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export const LeavePageSchema = z
  .object({ items: z.array(LeaveApplicationSchema), total: z.number().int(), page: z.number().int(), pageSize: z.number().int() })
  .openapi('LeaveApplicationPage');
export const LeaveDocumentSchema = LeaveApplicationSchema.extend({ template: DocumentTemplateSchema }).openapi('LeaveDocument');

// ---- Exports (CSV / Excel, PDF) ------------------------------------------------------------------
/** A period (booked / logged between two Pakistan days), a dealership and a status — all optional. */
export const ExportQuery = z.object({
  dealershipId: z.coerce.number().int().positive().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  status: z.string().trim().max(30).optional(),
  /** Leads only: social media (Meta ad) leads, or the other leads ("all": no split). */
  group: z.enum(['social', 'salespeople', 'all']).optional(),
  /** Leads only: hot, warm or cold. */
  temperature: z.enum(LEAD_TEMPERATURES).optional(),
});
/** One row per record, every detail as named columns (orders: with their payments). */
export const ExportRowsSchema = z.array(z.record(z.string(), z.any())).openapi('ExportRows');

// ---- Order intake report -------------------------------------------------------------------
/** One dealership and a period of Pakistan days (at most about three months). */
export const OrderIntakeQuery = z.object({
  dealershipId: z.coerce.number().int().positive(),
  from: isoDate,
  to: isoDate,
});
export const OrderIntakeSchema = z
  .object({
    dealershipName: z.string().nullable(),
    brand: z.string().nullable(),
    from: z.string(),
    to: z.string(),
    days: z.array(z.string()),
    rows: z.array(
      z.object({
        model: z.string(),
        variant: z.string().nullable(),
        /** Orders booked on each day of the period (cancelled orders left out). */
        intake: z.array(z.number().int()),
        /** Orders whose balance (final) payment was received on each day. */
        balance: z.array(z.number().int()),
        /** The balance payments received in the period, in rupees. */
        balanceAmount: z.number(),
      }),
    ),
  })
  .openapi('OrderIntake');

// ---- Today at a glance (dashboard) ------------------------------------------------------------
const TodayAppointment = z.object({
  leadId: Id,
  customerName: z.string(),
  mobile: z.string(),
  at: Timestamp,
  note: z.string().nullable(),
  salespersonName: z.string().nullable(),
  status: z.string(),
});
const TodayDelivery = z.object({
  orderId: Id,
  orderNo: z.string(),
  leadId: Id.nullable(),
  customerName: z.string().nullable(),
  model: z.string().nullable(),
  scheduledDate: z.string(),
  deliveryId: Id,
  clearanceStatus: z.enum(CLEARANCE_STATES),
  salespersonName: z.string().nullable(),
});
export const TodayQuery = z.object({ dealershipId: z.coerce.number().int().positive().optional() });
export const TodaySchema = z
  .object({
    today: z.string(),
    tomorrow: z.string(),
    appointmentsToday: z.array(TodayAppointment),
    appointmentsTomorrow: z.array(TodayAppointment),
    deliveriesToday: z.array(TodayDelivery),
    deliveriesTomorrow: z.array(TodayDelivery),
  })
  .openapi('SalesToday');

// ---- Payments and delivery clearance -------------------------------------------------------
const OrderPaymentBody = z.object({
  kind: z.enum(ORDER_PAYMENT_KINDS),
  amount: Money.refine((v) => Number(v) > 0, 'Enter the amount received'),
  instrument: z.enum(ORDER_PAYMENT_INSTRUMENTS),
  /** The instrument number; for a CPR, the CPR number. */
  reference: optionalText(60),
  bank: optionalText(80),
  /** The day the payment was received; for a CPR, the day the CPR was received. */
  receivedOn: isoDate,
  /** CPR only: the day the tax was paid at the bank. */
  paidOn: isoDate.nullish(),
  note: optionalText(500),
});
// Cash has no number and no bank; every other instrument is recorded with its number or reference, and its bank.
// A CPR has its CPR number, its bank and the day it was paid.
const instrumentDetails = (v: { kind: string; instrument: string; reference?: string | null; bank?: string | null; paidOn?: string | null }, c: z.core.$RefinementCtx) => {
  if (v.kind === 'cpr' && v.instrument !== 'cpr') c.addIssue({ code: 'custom', path: ['instrument'], message: 'A CPR payment is recorded with the CPR instrument' });
  if (v.kind !== 'cpr' && v.instrument === 'cpr') c.addIssue({ code: 'custom', path: ['kind'], message: 'Choose CPR as the payment' });
  if (v.kind === 'cpr' && !v.reference) c.addIssue({ code: 'custom', path: ['reference'], message: 'Enter the CPR number' });
  if (v.kind === 'cpr' && !v.paidOn) c.addIssue({ code: 'custom', path: ['paidOn'], message: 'Enter the payment date' });
  if (v.instrument !== 'cash' && !v.reference) c.addIssue({ code: 'custom', path: ['reference'], message: 'Enter the instrument number or reference' });
  if (v.instrument !== 'cash' && !v.bank) c.addIssue({ code: 'custom', path: ['bank'], message: 'Choose the bank' });
};
export const OrderPaymentCreate = OrderPaymentBody.superRefine(instrumentDetails).openapi('OrderPaymentCreate');
/** The Sales Admin corrects a payment: the same details, and why. */
export const OrderPaymentUpdate = OrderPaymentBody.extend({ reason: z.string().trim().min(3, 'Say why the payment is being changed').max(300) })
  .superRefine(instrumentDetails)
  .openapi('OrderPaymentUpdate');
export const OrderPaymentsSchema = z
  .object({
    total: z.string(),
    received: z.string(),
    balance: z.string(),
    items: z.array(
      z.object({
        id: Id,
        kind: z.enum(ORDER_PAYMENT_KINDS),
        amount: z.string(),
        instrument: z.enum(ORDER_PAYMENT_INSTRUMENTS),
        reference: z.string().nullable(),
        bank: z.string().nullable(),
        receivedOn: z.string(),
        paidOn: z.string().nullable(),
        note: z.string().nullable(),
        createdAt: Timestamp,
        createdByName: z.string().nullable(),
      }),
    ),
  })
  .openapi('OrderPayments');
export const ClearanceRequestBody = z.object({ note: optionalText(500) }).openapi('ClearanceRequest');
export const ClearanceDecisionBody = z.object({ approve: z.boolean(), note: optionalText(500) }).openapi('ClearanceDecision');

const orderFields = {
  pboNo: optionalText(40),
  customerId: Id,
  modelId: Id,
  variant: optionalText(80),
  color: optionalText(40),
  unitPrice: Money,
  discount: Money.default('0'),
  bookingAmount: Money.default('0'),
  expectedDeliveryDate: isoDate.nullish(),
  expectedDeliveryByMonth: z.boolean().optional(),
  salespersonId: Id.optional(),
  /** Bank / leasing reference, for orders financed rather than paid outright. */
  financingRef: optionalText(80),
  paymentReference: optionalText(80),
  orderType: z.enum(ORDER_TYPES).optional(),
  notes: optionalText(2000),
};
export const SalesOrderCreate = z
  .object({ dealershipId: Id, branchId: Id.nullish(), ...orderFields })
  .openapi('SalesOrderCreate');
export const SalesOrderUpdate = z
  .object({
    ...orderFields,
    discount: Money.optional(),
    bookingAmount: Money.optional(),
    branchId: Id.nullish(),
    /** The customer's filer status (kept on the customer): only the Sales Admin's value is used. */
    filerStatus: z.enum(FILER_STATUSES).optional(),
    /** The customer's details (kept on the customer, so their other orders show them too). */
    customerName: optionalText(160),
    customerMobile: optionalText(20),
    customerCnic: optionalText(20),
    customerNtn: optionalText(20),
    customerAddress: optionalText(300),
    customerEmail: optionalText(160),
    customerOccupation: optionalText(120),
    /** A corporate order's company details (kept on its lead). */
    companyName: optionalText(160),
    contactDesignation: optionalText(80),
    purchaseOrderNo: optionalText(60),
    referredBy: optionalText(120),
    /** The booking date (Sales Admin): the day the order counts as booked in every list and report. */
    bookedOn: z.iso.date(),
    /** The day the car was received (kept on the car; the Admin or a Manager corrects it). */
    carReceivedOn: z.iso.date(),
    /** The car is on lease, and who holds the lease (the Sales Admin, at any stage). */
    onLease: z.boolean(),
    leaseHolder: optionalText(160),
  })
  .partial()
  .openapi('SalesOrderUpdate');

/**
 * Vehicle identifiers entered on the order by the Admin when the vehicle is in stock. Any subset:
 * unknown fields stay pending and can be completed later (also by the future Delivery Team).
 */
const identifier = (label: string) =>
  z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((v) => (v ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') || null : null))
    .refine((v) => v === null || (v.length >= 3 && v.length <= 25), `${label} must be 3-25 letters/digits`);
export const OrderVehicleBody = z
  .object({
    vin: identifier('Chassis number'),
    engineNo: identifier('Engine number'),
    registrationNo: identifier('Registration number'),
    color: optionalText(40),
    modelYear: z.number().int().min(1950).max(2100).nullish(),
  })
  .openapi('OrderVehicleRequest');

// ---- Open stock (Delivery Team) -------------------------------------------------------------
/** A dealership's undelivered vehicle, with the live order holding it (if any). */
export const StockVehicleSchema = z
  .object({
    id: Id,
    vin: z.string().nullable(),
    engineNo: z.string().nullable(),
    registrationNo: z.string().nullable(),
    modelId: Id,
    modelName: z.string().optional(),
    variant: z.string().nullable(),
    color: z.string().nullable(),
    modelYear: z.number().int().nullable(),
    status: z.enum(VEHICLE_STATUSES),
    notes: z.string().nullable(),
    stockRemarks: z.string().nullable().optional(),
    dealershipId: Id.nullable().optional(),
    dealershipName: z.string().nullable().optional(),
    /** PDI when the car was received: done, pending, or issue (not clear: see pdiIssue). */
    pdiStatus: z.enum(['done', 'pending', 'issue']).nullable().optional(),
    pdiIssue: z.string().nullable().optional(),
    pdiRecordedAt: Timestamp.nullable().optional(),
    orderId: Id.nullable().optional(),
    orderNo: z.string().nullable().optional(),
    orderStatus: z.enum(ORDER_STATES).nullable().optional(),
    customerName: z.string().nullable().optional(),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .openapi('StockVehicle');

const requiredIdentifier = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .max(40)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .refine((v) => v.length >= 3 && v.length <= 25, `${label} must be 3-25 letters/digits`);
const stockFields = {
  modelId: Id,
  variant: optionalText(160),
  color: optionalText(40),
  modelYear: z.number().int().min(1950).max(2100).nullish(),
  notes: optionalText(2000),
};
/**
 * The PDI (pre-delivery inspection) of the car, entered by the Delivery Team when it is received: PDI done
 * and / or an issue found (then the description is required).
 */
export const PdiBody = z
  .object({ done: z.boolean(), issue: z.boolean(), notes: optionalText(2000), /** The day the car arrived (marking it received): empty is today; an earlier day is allowed. */ receivedOn: isoDate.nullish() })
  .superRefine((v, c) => {
    // Neither done nor an issue = PDI pending.
    if (v.issue && !v.notes?.trim()) c.addIssue({ code: 'custom', path: ['notes'], message: 'Describe the issue found in the PDI' });
  })
  .openapi('PdiRequest');
/** Registering an incoming vehicle: the chassis and engine numbers are both required. */
export const StockVehicleCreate = z
  .object({
    dealershipId: Id,
    vin: requiredIdentifier('Chassis number'),
    engineNo: requiredIdentifier('Engine number'),
    ...stockFields,
    /** The booked order this car arrived for: linked to it and marked received. Empty: free stock. */
    orderId: Id.nullish(),
    /** The PDI at receiving: done, pending, or an issue found (then described). */
    pdi: PdiBody.optional(),
  })
  .openapi('StockVehicleCreate');
export const StockVehicleUpdate = z
  .object({ vin: requiredIdentifier('Chassis number'), engineNo: requiredIdentifier('Engine number'), ...stockFields, stockRemarks: optionalText(500) })
  .partial()
  .openapi('StockVehicleUpdate');

export const AllocationBody = z.object({ vehicleId: Id }).openapi('AllocationRequest');
/** The invoice received from the manufacturer / head office for a delivered car. */
export const VehicleInvoiceBody = z
  .object({
    invoiceNo: z.string({ error: 'Enter the invoice number' }).trim().min(1, 'Enter the invoice number').max(40),
    /** The date printed on the invoice (typed in by hand). */
    invoiceDate: z.iso.date().nullish(),
    /** The day the invoice arrived; empty: today. */
    receivedOn: z.iso.date().nullish(),
    notes: optionalText(500),
  })
  .openapi('VehicleInvoiceRequest');
/** Tick (true) or untick (false): the invoice has been handed to the customer; the date and time are taken from now. */
export const InvoiceDeliveredBody = z
  .object({
    delivered: z.boolean(),
    /** The day it was handed over (empty: today). It may be a day or more ago, never a future day. */
    deliveredOn: isoDate.nullish(),
    /** Who takes the invoice: the customer himself (default), or someone else (their name, contact and CNIC are then required). */
    takenBy: z.enum(['customer', 'other']).default('customer'),
    receiverName: optionalText(120),
    receiverContact: optionalText(25),
    receiverCnic: optionalText(20),
  })
  .openapi('InvoiceDeliveredRequest');
export const PdiCommentBody = z
  .object({ body: z.string({ error: 'Write the comment' }).trim().min(1, 'Write the comment').max(1000) })
  .openapi('PdiCommentRequest');
export const PdiSchema = z
  .object({
    recorded: z.boolean(),
    done: z.boolean(),
    issue: z.boolean(),
    notes: z.string().nullable(),
    recordedAt: Timestamp.nullable(),
    recordedByName: z.string().nullable(),
    /** When the car was marked received at the dealership, and by whom. */
    receivedAt: Timestamp.nullable(),
    /** The day the car was received (as entered by the Delivery Team). */
    receivedOn: z.string().nullable().optional(),
    receivedByName: z.string().nullable(),
    /** When the car was handed over to the customer, and by whom. */
    deliveredAt: Timestamp.nullable(),
    deliveredByName: z.string().nullable(),
    carStatus: z.string().nullable(),
    comments: z.array(z.object({ id: Id, body: z.string(), createdById: Id, createdByName: z.string().nullable(), createdAt: Timestamp })),
  })
  .openapi('Pdi');
/** Advances the allocated vehicle through logistics (or pauses it on hold); see VEHICLE_PIPELINE. "received" needs the PDI. */
export const AdvanceVehicleStatusBody = z.object({ status: z.enum([...VEHICLE_PIPELINE, 'hold']), pdi: PdiBody.optional() }).openapi('AdvanceVehicleStatusRequest');
export const AllocatableVehicleSchema = z
  .object({ id: Id, vin: z.string().nullable(), engineNo: z.string().nullable(), registrationNo: z.string().nullable(), variant: z.string().nullable(), color: z.string().nullable(), modelYear: z.number().int().nullable(), receivedOn: z.string(), daysInStock: z.number().int() })
  .openapi('AllocatableVehicle');

// ---- Deliveries ------------------------------------------------------------------------
export const DeliverySchema = z.object({
  id: Id,
  deliveryNo: z.string(),
  dealershipId: Id,
  branchId: Id.nullable(),
  salesOrderId: Id,
  orderNo: z.string().optional(),
  vehicleId: Id,
  vehicleLabel: z.string().optional(),
  customerId: Id,
  customerName: z.string().optional(),
  salespersonId: Id,
  salespersonName: z.string().optional(),
  scheduledDate: z.string(),
  /** Who handed the car over, and their designation (e.g. Delivery Team, Sales Admin). */
  deliveredByName: z.string().nullable().optional(),
  deliveredByRole: z.string().nullable().optional(),
  deliveredOn: z.string().nullable(),
  deliveredAt: Timestamp.nullable(),
  odometerKm: z.number().int().nullable(),
  documentsHandedOver: z.array(z.enum(DELIVERY_DOCUMENTS)),
  accessoriesHandedOver: z.array(z.string()),
  /** The pre-delivery checklist ticked at hand-over. */
  checklist: z.array(z.enum(PDI_CHECKLIST)),
  customerAcknowledged: z.boolean(),
  customerAcknowledgedAt: Timestamp.nullable(),
  notes: z.string().nullable(),
  status: z.enum(DELIVERY_STATES),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});

/** The delivery note: who takes delivery, against which PBO, the vehicle (blank where not known). */
export const DeliveryNoteSchema = z
  .object({
    deliveryNo: z.string(),
    status: z.string(),
    scheduledDate: z.string(),
    deliveredAt: z.string().nullable(),
    dealership: z.object({ name: z.string(), code: z.string(), brand: z.string() }),
    customer: z.object({ name: z.string().nullable(), cnic: z.string().nullable() }),
    /** Corporate customer: the company the car is taken on behalf of. */
    onBehalfOf: z.string().nullable().optional(),
    pboNo: z.string().nullable(),
    orderNo: z.string().nullable(),
    vehicle: z.object({
      brand: z.string().nullable(),
      model: z.string().nullable(),
      variant: z.string().nullable(),
      color: z.string().nullable(),
      chassisNo: z.string().nullable(),
      engineNo: z.string().nullable(),
    }),
    accessories: z.array(z.string()),
  })
  .openapi('DeliveryNote');

/** What the Vehicle Delivery Acceptance Note starts with: the order, the car and the customer (the receiver's details are typed when it is printed). */
export const AcceptanceNoteSchema = z
  .object({
    dealership: z.object({ name: z.string(), code: z.string(), brand: z.string() }),
    pboNo: z.string().nullable(),
    orderNo: z.string().nullable(),
    invoiceNo: z.string().nullable(),
    /** The customer, or the company of a corporate customer. */
    owner: z.string().nullable(),
    /** The customer's phone as on the order. */
    ownerContact: z.string().nullable(),
    /** The customer's CNIC, as written on the order. */
    ownerCnic: z.string().nullable(),
    address: z.string().nullable(),
    /** For the SSI form: the customer's email and city (from the customer, else from the lead), the salesperson, and the car's delivery. */
    ownerEmail: z.string().nullable(),
    city: z.string().nullable(),
    salesperson: z.string().nullable(),
    deliveredOn: z.string().nullable(),
    odometerKm: z.number().nullable(),
    vehicle: z.object({
      make: z.string().nullable(),
      model: z.string().nullable(),
      variant: z.string().nullable(),
      year: z.number().nullable(),
      color: z.string().nullable(),
      chassisNo: z.string().nullable(),
      engineNo: z.string().nullable(),
      registrationNo: z.string().nullable(),
    }),
  })
  .openapi('AcceptanceNote');

/** A saved delivery document ('acceptance' note, delivery 'note', or the two 'undertakings'): which one, for which order, and every field as typed. */
export const DeliveryDocumentSchema = z
  .object({
    id: Id,
    kind: z.enum(['acceptance', 'note', 'undertakings', 'gatepass', 'ssi', 'nvd', 'all']),
    dealershipId: Id,
    orderId: Id.nullable(),
    orderNo: z.string().nullable(),
    label: z.string(),
    data: z.record(z.string(), z.string()),
    createdByName: z.string().nullable(),
    createdAt: Timestamp,
    updatedByName: z.string().nullable(),
    updatedAt: Timestamp,
  })
  .openapi('DeliveryDocument');
export const DeliveryDocumentsSchema = z.array(DeliveryDocumentSchema).openapi('DeliveryDocuments');
export const DeliveryDocumentsQuery = z.object({ orderId: z.coerce.number().int().positive().optional(), kind: z.enum(['acceptance', 'note', 'undertakings', 'gatepass', 'ssi', 'nvd', 'all']).optional(), q: z.string().trim().max(80).optional() });
export const DeliveryDocumentBody = z
  .object({
    kind: z.enum(['acceptance', 'note', 'undertakings', 'gatepass', 'ssi', 'nvd', 'all']),
    dealershipId: Id,
    orderId: Id.nullish(),
    label: z.string().trim().max(200).default(''),
    data: z.record(z.string(), z.string().max(500)),
  })
  .openapi('DeliveryDocumentRequest');

export const ScheduleDeliveryBody = z
  .object({ scheduledDate: isoDate, branchId: Id.nullish(), notes: optionalText(2000) })
  .openapi('ScheduleDeliveryRequest');

export const CompleteDeliveryBody = z
  .object({
    deliveredOn: isoDate.optional(),
    odometerKm: z.number().int().min(0).max(100000),
    /** Registration plate issued at delivery, if any (recorded on the vehicle). */
    registrationNo: z.string().trim().max(40).nullish(),
    documentsHandedOver: z.array(z.enum(DELIVERY_DOCUMENTS)).max(DELIVERY_DOCUMENTS.length).default([]),
    accessoriesHandedOver: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    /** Pre-delivery checklist: every item must be ticked (PDI done, documents ready). */
    checklist: z
      .array(z.enum(PDI_CHECKLIST))
      .refine((v) => REQUIRED_PDI_CHECKLIST.every((i) => v.includes(i)), 'Tick every item of the pre-delivery checklist (PDI done, documents ready)'),
    /** Whether the customer's acknowledgement was recorded (the hand-over form no longer asks for it). */
    customerAcknowledged: z.boolean(),
    notes: optionalText(2000),
  })
  .openapi('CompleteDeliveryRequest');

// ---- Cancelled orders ----------------------------------------------------------------------
export const CANCELLED_BY = ['customer', 'dealership', 'head_office'] as const;
export const REFUND_STATES = ['none', 'pending', 'cheque_received', 'given'] as const;
/** Cancel an order: who cancelled it, why, who the salesperson was, remarks, and how much is refunded (default: all that was received). */
export const CancelOrderBody = z
  .object({
    cancelledBy: z.enum(CANCELLED_BY),
    reason: requiredText('Reason', 120),
    docDate: isoDate.optional(),
    salespersonId: Id.nullish(),
    remarks: optionalText(1000),
    refundAmount: Money.optional(),
  })
  .openapi('CancelOrderRequest');
export const ChequeReceivedBody = z.object({ chequeNo: requiredText('Cheque number', 60), chequeBank: optionalText(80), receivedOn: isoDate }).openapi('ChequeReceivedRequest');
export const ChequeGivenBody = z.object({ givenOn: isoDate, givenTo: optionalText(120), note: optionalText(300) }).openapi('ChequeGivenRequest');
export const CancellationSchema = z
  .object({
    id: Id,
    orderId: Id,
    orderNo: z.string().nullable(),
    pboNo: z.string().nullable(),
    dealershipId: Id,
    dealershipName: z.string().nullable(),
    customerName: z.string().nullable(),
    customerMobile: z.string().nullable(),
    model: z.string().nullable(),
    variant: z.string().nullable(),
    color: z.string().nullable(),
    totalAmount: z.string(),
    received: z.string(),
    /** False: cancelled before cancellations were recorded; who, when and why are not known (null). */
    recorded: z.boolean(),
    cancelledBy: z.enum(CANCELLED_BY).nullable(),
    reason: z.string().nullable(),
    docDate: z.string().nullable(),
    remarks: z.string().nullable(),
    salespersonName: z.string().nullable(),
    cancelledByName: z.string().nullable(),
    cancelledAt: Timestamp.nullable(),
    refundAmount: z.string(),
    refundStatus: z.enum(REFUND_STATES),
    chequeNo: z.string().nullable(),
    chequeBank: z.string().nullable(),
    chequeReceivedOn: z.string().nullable(),
    chequeReceivedByName: z.string().nullable(),
    givenOn: z.string().nullable(),
    givenByName: z.string().nullable(),
    givenTo: z.string().nullable(),
    givenNote: z.string().nullable(),
  })
  .openapi('Cancellation');
export const CancellationListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(REFUND_STATES).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  dealershipId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(2000).default(25),
});
export const CancellationListSchema = z.object({ items: z.array(CancellationSchema), total: z.number(), page: z.number(), pageSize: z.number() }).openapi('CancellationList');

// ---- Commission ----------------------------------------------------------------------------
export const CommissionListQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  dealershipId: z.coerce.number().int().positive().optional(),
});
const CommissionEntry = z
  .object({
    id: Id,
    orderId: Id,
    orderNo: z.string().nullable(),
    pboNo: z.string().nullable(),
    customerName: z.string().nullable(),
    model: z.string().nullable(),
    variant: z.string().nullable(),
    color: z.string().nullable(),
    invoiceNo: z.string().nullable(),
    dealershipId: Id,
    dealershipName: z.string().nullable(),
    amount: z.string(),
    earnedOn: z.string(),
    dueOn: z.string(),
    status: z.enum(['pending', 'received']),
    receivedOn: z.string().nullable(),
    receivedAmount: z.string().nullable(),
    reference: z.string().nullable(),
  })
  .openapi('CommissionEntry');
export const CommissionListSchema = z
  .object({
    today: z.string(),
    canManage: z.boolean(),
    rates: z.array(z.object({ modelId: Id, model: z.string(), amount: z.string() })),
    entries: z.array(CommissionEntry),
  })
  .openapi('CommissionList');
export const CommissionReceiveBody = z.object({ receivedOn: isoDate, amount: Money.optional(), reference: optionalText(80) }).openapi('CommissionReceiveRequest');
export const CommissionReceiveMonthBody = z
  .object({ month: z.string().regex(/^\d{4}-\d{2}$/, 'A month as YYYY-MM'), receivedOn: isoDate, reference: optionalText(80), dealershipId: Id.nullish() })
  .openapi('CommissionReceiveMonthRequest');
export const CommissionRateBody = z.object({ modelId: Id, amount: Money.refine((v) => Number(v) >= 0, 'The amount cannot be negative') }).openapi('CommissionRateRequest');
export const CommissionReceiveMonthResult = z.object({ cars: z.number(), total: z.string() }).openapi('CommissionReceiveMonthResult');

export const PpfCommissionQuery = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'A month, e.g. 2026-12').optional() });
const ppfCommissionVoucher = z.object({
  id: Id,
  /** The stored commission; null before the car is delivered. */
  commissionId: Id.nullable(),
  formNo: z.string(),
  soldOn: Timestamp,
  customer: z.string().nullable(),
  dealershipId: Id,
  dealershipName: z.string(),
  amount: z.string(),
  discount: z.string(),
  extra: z.string(),
  addOns: z.string(),
  price: z.string(),
  unpaid: z.string(),
  commission: z.string(),
  /** Delivered to the customer: decides the month and the rates. */
  deliveredOn: z.string().nullable(),
  status: z.enum(['pending', 'unpaid', 'paid']),
  /** Why it cannot be paid yet. */
  blocked: z.string().nullable(),
  /** The caller can mark it paid now. */
  canPay: z.boolean(),
  paidOn: z.string().nullable(),
  paidMethod: z.string().nullable(),
  paidReference: z.string().nullable(),
  paidByName: z.string().nullable(),
  paidSource: z.enum(['individual', 'bulk', 'reconciliation']).nullable(),
  /** Something about this record to check. */
  review: z.string().nullable(),
});
export const PpfCommissionPayBody = z
  .object({ ids: z.array(Id).min(1, 'Choose the commissions to pay').max(200), paidOn: isoDate, method: z.enum(PAYMENT_INSTRUMENTS), reference: optionalText(80) })
  .openapi('PpfCommissionPayRequest');
export const PpfCommissionPayResult = z.object({ count: z.number().int(), total: z.string(), batchId: z.string() }).openapi('PpfCommissionPayResult');
export const PpfCommissionReverseBody = z.object({ reason: z.string({ error: 'Write the reason' }).trim().min(3, 'Write the reason').max(300) }).openapi('PpfCommissionReverseRequest');
export const PpfCommissionHistorySchema = z
  .object({
    formNo: z.string(),
    salespersonName: z.string().nullable(),
    entries: z.array(
      z.object({
        id: Id,
        action: z.enum(['paid', 'reversed']),
        source: z.enum(['individual', 'bulk', 'reconciliation', 'reversal']),
        batchId: z.string().nullable(),
        amount: z.string(),
        paidOn: z.string().nullable(),
        method: z.string().nullable(),
        reference: z.string().nullable(),
        reason: z.string().nullable(),
        at: Timestamp,
        byName: z.string().nullable(),
      }),
    ),
  })
  .openapi('PpfCommissionHistory');
export const PpfCommissionSchema = z
  .object({
    month: z.string(),
    /** Everyone's (the PPF team, the commission right); otherwise only the caller's own. */
    all: z.boolean(),
    /** The rates of the month: the old structure before December 2026. */
    structure: z.enum(['old', 'new']),
    /** The rates by discount for a car delivered from now on (upTo null: any bigger discount). */
    rates: z.array(z.object({ upTo: z.number().nullable(), amount: z.string() })),
    canPay: z.boolean(),
    /** Cars delivered in the month. */
    count: z.number().int(),
    total: z.string(),
    paidTotal: z.string(),
    unpaidTotal: z.string(),
    /** Delivered in any month and not paid to the salesperson yet. */
    owedCount: z.number().int(),
    owedTotal: z.string(),
    /** Not earned yet, from any month: the car is not delivered. */
    pendingCount: z.number().int(),
    pendingTotal: z.string(),
    staff: z.array(z.string()),
    /** Names to choose as Sales Executive or "referred by", in capitals. */
    names: z.array(z.string()),
    people: z.array(
      z.object({
        key: z.string(),
        name: z.string().nullable(),
        sales: z.string(),
        commission: z.string(),
        paid: z.string(),
        unpaid: z.string(),
        pendingCommission: z.string(),
        vouchers: z.array(ppfCommissionVoucher),
        pending: z.array(ppfCommissionVoucher),
      }),
    ),
  })
  .openapi('PpfCommission');

/** A car in open stock swapped to another dealership: the receiver's name is required. */
export const VehicleSwapBody = z
  .object({
    toDealership: requiredText('Dealership swapped with', 160),
    receiverName: requiredText('Receiver name'),
    receiverMobile: optionalText(30),
    receiverCnic: optionalText(30),
    swappedOn: isoDate.nullish(),
    notes: optionalText(1000),
  })
  .openapi('VehicleSwapRequest');
export const VehicleSwapResultSchema = z.object({ id: Id }).openapi('VehicleSwapResult');
export const VehicleSwapsSchema = z
  .object({
    items: z.array(
      z.object({
        id: Id,
        vehicleId: Id,
        model: z.string().nullable(),
        variant: z.string().nullable(),
        modelYear: z.number().int().nullable(),
        color: z.string().nullable(),
        vin: z.string().nullable(),
        engineNo: z.string().nullable(),
        fromDealership: z.string().nullable(),
        toDealership: z.string(),
        receiverName: z.string(),
        receiverMobile: z.string().nullable(),
        receiverCnic: z.string().nullable(),
        receivedOn: z.string().nullable(),
        swappedOn: z.string(),
        notes: z.string().nullable(),
        swappedBy: z.string().nullable(),
        createdAt: Timestamp,
      }),
    ),
  })
  .openapi('VehicleSwaps');
