/**
 * EMI (Easy Drive, Jetour): instalment plans per model, and on an EMI order the down payment (Step 1, United Motors),
 * the two TPL pay orders (Step 3 vehicle insurance & tracker, Step 4 guarantee & security) and the instalment cheques.
 */
import { Id, IdQuery, z } from '../../lib/zod';
import { EMI_CHEQUE_STATUSES, EMI_PAYMENT_KINDS, PAYMENT_INSTRUMENTS } from './models';

const rupees = z.number().min(0).max(1_000_000_000);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);
const isoDate = z.iso.date();

/** A plan's figures, as kept on the plan and copied onto an EMI order (its terms). */
const planFigures = {
  months: z.number().int().min(1).max(120),
  exDealershipPrice: rupees,
  downPaymentPct: z.number().min(0).max(100),
  advanceAmount: rupees,
  wht: rupees,
  freight: rupees,
  adminCharges: rupees,
  monthlyInstallment: rupees,
  deferredAmount: rupees,
  vehicleInsurance: rupees,
  trackerCharges: rupees,
  insuranceGuarantee: rupees,
  cashMargin: rupees,
};
/** Worked out from the figures. */
const planTotals = {
  /** Step 1, paid to United Motors: advance + WHT + freight + admin charges. */
  downPaymentTotal: z.number(),
  /** What the car costs the customer: the down payment + every instalment (the order total). */
  carTotal: z.number(),
  /** Step 3 (TPL Insurance Ltd WTO PTF): vehicle insurance + tracker. */
  tplInsuranceTotal: z.number(),
  /** Step 4 (TPL Insurance Ltd): insurance guarantee + cash margin. */
  tplGuaranteeTotal: z.number(),
  /** The last cheque: the deferred amount less the others (it takes up the rounding). */
  lastInstallment: z.number(),
};

export const EmiPlanSchema = z
  .object({
    id: Id,
    dealershipId: Id,
    modelId: Id,
    modelName: z.string(),
    ...planFigures,
    ...planTotals,
    isActive: z.boolean(),
  })
  .openapi('EmiPlan');
export const EmiPlansSchema = z.object({ items: z.array(EmiPlanSchema) }).openapi('EmiPlans');
export const EmiPlanListQuery = z.object({ dealershipId: IdQuery, modelId: IdQuery.optional(), activeOnly: z.enum(['true', 'false']).optional() });
export const EmiPlanCreate = z.object({ dealershipId: Id, modelId: Id, ...planFigures, isActive: z.boolean().default(true) }).openapi('EmiPlanCreate');
export const EmiPlanUpdate = z
  .object({ ...planFigures, isActive: z.boolean() })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Change at least one figure' })
  .openapi('EmiPlanUpdate');

export const EmiTermsSchema = z.object({ planId: Id, modelName: z.string(), ...planFigures, ...planTotals }).openapi('EmiTerms');

export const EmiPaymentRowSchema = z
  .object({
    id: Id,
    kind: z.enum(EMI_PAYMENT_KINDS),
    seq: z.number().int(),
    amount: z.number(),
    dueOn: z.string().nullable(),
    instrument: z.string().nullable(),
    /** The pay order / cheque number. */
    reference: z.string().nullable(),
    bank: z.string().nullable(),
    /** The pay order's date (TPL), or the day the cheque was realized. */
    receivedOn: z.string().nullable(),
    status: z.enum(EMI_CHEQUE_STATUSES),
    note: z.string().nullable(),
  })
  .openapi('EmiPaymentRow');

export const OrderEmiSchema = z
  .object({
    orderId: Id,
    orderNo: z.string(),
    terms: EmiTermsSchema,
    /** Step 1: what the order's down payments add up to so far (payments other than realized cheques). */
    downPaymentReceived: z.number(),
    payOrders: z.array(EmiPaymentRowSchema),
    installments: z.array(EmiPaymentRowSchema),
    realizedAmount: z.number(),
    /** Everything is in for delivery: the down payment, both TPL pay orders and every cheque number. */
    ready: z.boolean(),
    /** What is still missing for delivery. */
    missing: z.array(z.string()),
    canManage: z.boolean(),
  })
  .openapi('OrderEmi');

export const SetOrderEmiBody = z.object({ planId: Id }).openapi('SetOrderEmiRequest');
export const EmiPayOrderBody = z
  .object({
    kind: z.enum(['tpl_insurance', 'tpl_guarantee']),
    amount: z.number().positive('Enter the amount').max(1_000_000_000),
    instrument: z.enum(PAYMENT_INSTRUMENTS).default('pay_order'),
    reference: z.string().trim().min(1, 'Enter the pay order number').max(60),
    bank: optional(80),
    receivedOn: isoDate,
    note: optional(500),
  })
  .openapi('EmiPayOrderRequest');
export const EmiPayOrderParams = z.object({ id: IdQuery, kind: z.enum(['tpl_insurance', 'tpl_guarantee']) });
export const EmiScheduleBody = z.object({ firstDueOn: isoDate }).openapi('EmiScheduleRequest');
export const EmiInstallmentsBody = z
  .object({
    items: z
      .array(z.object({ id: Id, reference: optional(40), bank: optional(80), dueOn: isoDate.nullish() }))
      .min(1)
      .max(120),
  })
  .openapi('EmiInstallmentsRequest');
export const EmiChequeStatusBody = z
  .object({ status: z.enum(EMI_CHEQUE_STATUSES), realizedOn: isoDate.nullish(), note: optional(500) })
  .openapi('EmiChequeStatusRequest');
export const EmiInstallmentParams = z.object({ id: IdQuery, installmentId: IdQuery });

export const EmiOrdersQuery = z.object({ dealershipId: IdQuery });
const EmiOrderRow = z.object({
  orderId: Id,
  orderNo: z.string(),
  pboNo: z.string().nullable(),
  customerName: z.string(),
  customerMobile: z.string().nullable(),
  salespersonName: z.string().nullable(),
  modelName: z.string(),
  variant: z.string().nullable(),
  months: z.number().int(),
  monthlyInstallment: z.number(),
  carTotal: z.number(),
  downPaymentTotal: z.number(),
  received: z.number(),
  balance: z.number(),
  status: z.string(),
  vehicleStatus: z.string().nullable(),
  bookedOn: z.string(),
  ready: z.boolean(),
  chequesRealized: z.number().int(),
  chequesPending: z.number().int(),
  chequesBounced: z.number().int(),
  /** Cheques whose number is not entered yet. */
  chequesWithoutNo: z.number().int(),
  /** The next cheque not yet realized: its date and amount. */
  nextDueOn: z.string().nullable(),
  nextDueAmount: z.number().nullable(),
  /** Cheques dated before today that are still pending. */
  overdue: z.number().int(),
  installments: z.array(z.object({ id: Id, seq: z.number().int(), dueOn: z.string().nullable(), amount: z.number(), reference: z.string().nullable(), status: z.enum(EMI_CHEQUE_STATUSES) })),
});
export const EmiOrdersSchema = z
  .object({
    items: z.array(EmiOrderRow),
    summary: z.object({
      orders: z.number().int(),
      byPlan: z.array(z.object({ modelName: z.string(), months: z.number().int(), orders: z.number().int() })),
      carTotal: z.number(),
      received: z.number(),
      outstanding: z.number(),
      /** Cheques dated this month: how many and how much; how many of them are realized. */
      dueThisMonth: z.number().int(),
      dueThisMonthAmount: z.number(),
      realizedThisMonth: z.number().int(),
      overdue: z.number().int(),
      bounced: z.number().int(),
    }),
  })
  .openapi('EmiOrders');
