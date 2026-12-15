/** Accessories vouchers (Jetour): the accessories price list and the voucher given to a customer. */
import { Id, IdQuery, Timestamp, z } from '../../lib/zod';
import { isValidPhone, normalizeCnic } from '../master/normalize';
import { PAYMENT_INSTRUMENTS } from './models';

const rupees = z.number().min(0).max(100_000_000);
const percent = z.number().min(0).max(100);
const text = (label: string, max: number) => z.string().trim().min(1, `${label} is required`).max(max);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

export const AccessoryListQuery = z.object({ dealershipId: IdQuery });
export const AccessorySchema = z
  .object({
    id: Id,
    dealershipId: Id,
    partNo: z.string().nullable(),
    name: z.string(),
    /** Only for the price-list keepers (null for everyone else, or when not entered). */
    costPrice: z.number().nullable(),
    /** The customer (retail) price. */
    price: z.number(),
    installation: z.number(),
    /** Pieces in hand. */
    stock: z.number().int(),
    /** Pieces sold on vouchers while out of stock, taken from the next stock added. */
    waiting: z.number().int(),
    isActive: z.boolean(),
  })
  .openapi('Accessory');
export const AccessoriesSchema = z.object({ canManagePrices: z.boolean(), items: z.array(AccessorySchema) }).openapi('Accessories');
export const AccessoryCreate = z
  .object({ dealershipId: Id, partNo: optional(60), name: text('Item name', 160), costPrice: rupees.nullish().transform((v) => v ?? null), price: rupees, installation: rupees.default(0) })
  .openapi('AccessoryCreate');
export const AccessoryUpdate = z
  .object({ partNo: optional(60), name: text('Item name', 160), costPrice: rupees.nullable(), price: rupees, installation: rupees, isActive: z.boolean() })
  .partial()
  .openapi('AccessoryUpdate');
/** Stock received (a positive quantity) or a correction (negative). */
export const AccessoryStockCreate = z
  .object({
    quantity: z.number().int().min(-10_000).max(10_000).refine((n) => n !== 0, 'Enter the quantity'),
    receivedOn: z.iso.date(),
    note: optional(300),
  })
  .openapi('AccessoryStockCreate');
export const AccessoryStockResult = z.object({ item: AccessorySchema, filled: z.number().int() }).openapi('AccessoryStockResult');
export const AccessoryStockEntries = z
  .object({ items: z.array(z.object({ id: Id, quantity: z.number().int(), receivedOn: z.string(), note: z.string().nullable(), byName: z.string().nullable(), createdAt: Timestamp })) })
  .openapi('AccessoryStockEntries');

const line = z.object({ accessoryId: Id, discount: rupees.default(0) });
/** The customer's CNIC (13 digits), when given. */
const cnicField = z
  .string()
  .trim()
  .max(25)
  .nullish()
  .transform((v) => v || null)
  .refine((v) => v === null || normalizeCnic(v) !== null, 'CNIC must be 13 digits, e.g. 35202-1234567-1');
/** The customer's NTN (7 or 8 digits, dashes and spaces ignored), when given. Stored as digits. */
const ntnField = z
  .string()
  .trim()
  .max(15)
  .nullish()
  .transform((v) => (v ? v.replace(/[\s-]/g, '') : null))
  .refine((v) => v === null || /^\d{7,8}$/.test(v), 'NTN must be 7 or 8 digits');
const voucherFields = {
  customerName: text('Customer name', 160),
  customerMobile: text('Contact number', 30).refine(isValidPhone, 'Enter an 11-digit mobile number (03001234567) or a landline with its area code (0511234567)'),
  // Required, but written as the customer gives it: an address, or NA when they have none (no pattern is checked).
  customerEmail: text('Email (or NA)', 160),
  customerCnic: cnicField,
  customerNtn: ntnField,
  chassisNo: optional(40),
  engineNo: optional(40),
  referredBy: optional(120),
  pboNo: optional(60),
  vehicle: text('Vehicle', 120),
  items: z.array(line).min(1, 'Choose at least one accessory').max(30),
  /** The overall discount: a percentage off the prices and another off the installation / tax. */
  discountPricePct: percent.default(0),
  discountInstallPct: percent.default(0),
  /** A discount in rupees off the prices, after the percentage. */
  discountAmount: rupees.default(0),
  /** The advance paid, in rupees. */
  advance: rupees.default(0),
  notes: optional(500),
};
/** estimate: a quotation (no payments, no stock taken, CNIC / NTN not needed); voucher: the sale. */
export const ACCESSORY_KINDS = ['estimate', 'voucher'] as const;
// A voucher needs the customer's CNIC or NTN (or both): checked by the service, since an estimate does not.
export const AccessoryVoucherCreate = z.object({ dealershipId: Id, kind: z.enum(ACCESSORY_KINDS).default('voucher'), ...voucherFields }).openapi('AccessoryVoucherCreate');
export const AccessoryVoucherUpdate = z.object(voucherFields).openapi('AccessoryVoucherUpdate');
/** Converting an estimate: the advance the customer pays now (at least half of the total). */
export const AccessoryConvertBody = z.object({ advance: rupees }).openapi('AccessoryConvert');

export const AccessoryVoucherSchema = z
  .object({
    id: Id,
    dealershipId: Id,
    kind: z.enum(ACCESSORY_KINDS),
    /** The voucher (or, for an estimate, the estimate) number. */
    voucherNo: z.string(),
    /** The estimate number it had, once converted to a voucher. */
    estimateNo: z.string().nullable(),
    voucherDate: z.string(),
    customerName: z.string(),
    customerMobile: z.string(),
    customerEmail: z.string().nullable(),
    customerCnic: z.string().nullable(),
    customerNtn: z.string().nullable(),
    chassisNo: z.string().nullable(),
    engineNo: z.string().nullable(),
    referredBy: z.string().nullable(),
    pboNo: z.string().nullable(),
    vehicle: z.string(),
    items: z.array(
      z.object({ accessoryId: Id, partNo: z.string().nullish(), name: z.string(), price: z.number(), installation: z.number(), discount: z.number(), outOfStock: z.boolean().optional() }),
    ),
    discountPricePct: z.number(),
    discountInstallPct: z.number(),
    discountAmount: z.number(),
    advance: z.number(),
    priceTotal: z.number(),
    installationTotal: z.number(),
    itemDiscount: z.number(),
    priceDiscount: z.number(),
    installationDiscount: z.number(),
    installationTaxPct: z.number(),
    installationTax: z.number(),
    total: z.number(),
    /** The advance and every later payment. */
    received: z.number(),
    balance: z.number(),
    payments: z.array(
      z.object({ id: Id, amount: z.number(), method: z.enum(PAYMENT_INSTRUMENTS), reference: z.string().nullable(), receivedOn: z.string(), receivedByName: z.string().nullable() }),
    ),
    canRemovePayments: z.boolean(),
    notes: z.string().nullable(),
    ownerId: Id,
    ownerName: z.string().nullable(),
    canEdit: z.boolean(),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .openapi('AccessoryVoucher');
/** Money received against a voucher after (or besides) its advance. */
export const AccessoryPaymentCreate = z
  .object({
    amount: z.number().positive('Enter the amount received').max(100_000_000),
    method: z.enum(PAYMENT_INSTRUMENTS),
    reference: optional(80),
    receivedOn: z.iso.date(),
  })
  .openapi('AccessoryPaymentCreate');
export const AccessoryPaymentParams = z.object({ id: IdQuery, paymentId: IdQuery });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A date, e.g. 2026-12-31');
/** from / to: the voucher dates wanted (both days included). */
export const AccessoryVoucherListQuery = z.object({
  dealershipId: IdQuery,
  kind: z.enum(ACCESSORY_KINDS).default('voucher'),
  q: z.string().trim().max(60).optional(),
  from: day.optional(),
  to: day.optional(),
});
export const AccessoryVouchersSchema = z.object({ items: z.array(AccessoryVoucherSchema) }).openapi('AccessoryVouchers');

/** Finding a customer (from the leads and the sales orders) to fill a voucher with. */
export const CustomerLookupQuery = z.object({ dealershipId: IdQuery, q: z.string().trim().min(2).max(60) });
export const CustomerLookupSchema = z
  .object({
    items: z.array(
      z.object({
        key: z.string(),
        source: z.enum(['lead', 'order']),
        ref: z.string().nullable(),
        name: z.string(),
        mobile: z.string(),
        email: z.string().nullable(),
        cnic: z.string().nullable(),
        ntn: z.string().nullable(),
        address: z.string().nullable(),
        pboNo: z.string().nullable(),
        chassisNo: z.string().nullable(),
        engineNo: z.string().nullable(),
        modelId: Id.nullable(),
        modelName: z.string().nullable(),
        variant: z.string().nullable(),
        color: z.string().nullable(),
        referredBy: z.string().nullable(),
        salespersonName: z.string().nullable(),
        status: z.string().nullable(),
      }),
    ),
  })
  .openapi('CustomerLookup');
