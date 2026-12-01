/** Accessories vouchers (Jetour): the accessories price list and the voucher given to a customer. */
import { Id, IdQuery, Timestamp, z } from '../../lib/zod';
import { normalizeCnic } from '../master/normalize';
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
  .object({ id: Id, dealershipId: Id, name: z.string(), price: z.number(), installation: z.number(), isActive: z.boolean() })
  .openapi('Accessory');
export const AccessoriesSchema = z.object({ canManagePrices: z.boolean(), items: z.array(AccessorySchema) }).openapi('Accessories');
export const AccessoryCreate = z
  .object({ dealershipId: Id, name: text('Item name', 160), price: rupees, installation: rupees.default(0) })
  .openapi('AccessoryCreate');
export const AccessoryUpdate = z.object({ name: text('Item name', 160), price: rupees, installation: rupees, isActive: z.boolean() }).partial().openapi('AccessoryUpdate');

const line = z.object({ accessoryId: Id, discount: rupees.default(0) });
const voucherFields = {
  customerName: text('Customer name', 160),
  customerMobile: text('Contact number', 30),
  customerEmail: z.string().trim().max(160).pipe(z.email('Enter a valid email address')),
  customerCnic: text('CNIC', 25).refine((v) => normalizeCnic(v) !== null, 'CNIC must be 13 digits, e.g. 35202-1234567-1'),
  chassisNo: text('Chassis number', 40),
  engineNo: text('Engine number', 40),
  referredBy: optional(120),
  pboNo: optional(60),
  vehicle: text('Vehicle', 120),
  items: z.array(line).min(1, 'Choose at least one accessory').max(30),
  /** The overall discount: a percentage off the prices and another off the installation / tax. */
  discountPricePct: percent.default(0),
  discountInstallPct: percent.default(0),
  /** The advance paid, in rupees. */
  advance: rupees.default(0),
  notes: optional(500),
};
export const AccessoryVoucherCreate = z.object({ dealershipId: Id, ...voucherFields }).openapi('AccessoryVoucherCreate');
export const AccessoryVoucherUpdate = z.object(voucherFields).openapi('AccessoryVoucherUpdate');

export const AccessoryVoucherSchema = z
  .object({
    id: Id,
    dealershipId: Id,
    voucherNo: z.string(),
    voucherDate: z.string(),
    customerName: z.string(),
    customerMobile: z.string(),
    customerEmail: z.string().nullable(),
    customerCnic: z.string().nullable(),
    chassisNo: z.string().nullable(),
    engineNo: z.string().nullable(),
    referredBy: z.string().nullable(),
    pboNo: z.string().nullable(),
    vehicle: z.string(),
    items: z.array(z.object({ accessoryId: Id, name: z.string(), price: z.number(), installation: z.number(), discount: z.number() })),
    discountPricePct: z.number(),
    discountInstallPct: z.number(),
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
export const AccessoryVoucherListQuery = z.object({ dealershipId: IdQuery, q: z.string().trim().max(60).optional() });
export const AccessoryVouchersSchema = z.object({ items: z.array(AccessoryVoucherSchema) }).openapi('AccessoryVouchers');
