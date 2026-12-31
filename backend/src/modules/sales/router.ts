import { buildEntityRouter } from '../../entity/buildEntityRouter';
import './activityLabels'; // readable names of sales records in the activity log
import { ApiRouter } from '../../http/apiRouter';
import { IdParam, z } from '../../lib/zod';
import { deliveryEntity, leadEntity, ppfFormEntity, quotationEntity, salesOrderEntity, stockVehicleEntity, vehicleVariantEntity } from './entities';
import { CorePerm } from '../core/permissions';
import { SalesPerm as P } from './permissions';
import { EmiChequeStatusBody, EmiInstallmentParams, EmiInstallmentsBody, EmiOrdersQuery, EmiOrdersSchema, EmiPayOrderBody, EmiPayOrderParams, EmiPlanCreate, EmiPlanListQuery, EmiPlanSchema, EmiPlansSchema, EmiPlanUpdate, EmiScheduleBody, OrderEmiSchema, SetOrderEmiBody } from './emiSchemas';
import { CustomerLookupQuery, CustomerLookupSchema, AccessoryPaymentCreate, AccessoryPaymentParams, AccessoriesSchema, AccessoryCreate, AccessoryListQuery, AccessorySchema, AccessoryUpdate, AccessoryConvertBody, AccessoryStockCreate, AccessoryStockEntries, AccessoryStockResult, AccessoryVoucherCreate, AccessoryVoucherListQuery, AccessoryVoucherSchema, AccessoryVouchersSchema, AccessoryVoucherUpdate } from './accessorySchemas';
import {
  ActionItemSchema,
  AdvanceVehicleStatusBody,
  AllocatableVehicleSchema,
  AllocationBody,
  BulkReassignBody,
  BulkReassignResultSchema,
  CompleteDeliveryBody,
  ConversionCorrectionBody,
  ConvertLeadBody,
  DashboardQuery,
  DocumentKindParam,
  DocumentTemplateBody,
  DocumentTemplateQuery,
  DocumentTemplateSchema,
  AcceptanceNoteSchema,
  DeliveryDocumentBody,
  DeliveryDocumentSchema,
  DeliveryDocumentsQuery,
  DeliveryDocumentsSchema,
  DeliveryNoteSchema,
  DeliveryPipelineQuery,
  DeliveryPipelineSchema,
  DeliveryReportQuery,
  DeliveryReportSchema,
  DeliverySchema,
  EscalateDuplicateBody,
  EscalationResultSchema,
  HandOverLeadsBody,
  HandOverLeadsQuery,
  HandOverResultSchema,
  ClearanceDecisionBody,
  ClearanceRequestBody,
  OrderPaymentCreate,
  OrderPaymentUpdate,
  CancelOrderBody,
  CommissionListQuery,
  CommissionListSchema,
  PpfCommissionHistorySchema,
  PpfCommissionPayBody,
  PpfCommissionPayResult,
  PpfCommissionQuery,
  PpfCommissionReverseBody,
  PpfCommissionSchema,
  CommissionRateBody,
  CommissionReceiveBody,
  CommissionReceiveMonthBody,
  CommissionReceiveMonthResult,
  CancellationListQuery,
  CancellationListSchema,
  CancellationSchema,
  ChequeGivenBody,
  ChequeReceivedBody,
  OrderPaymentsSchema,
  ExportQuery,
  ExportRowsSchema,
  OrderIntakeQuery,
  OrderIntakeSchema,
  StandalonePpfCreate,
  StandaloneQuotationCreate,
  LeaveApplicationCreate,
  LeaveApplicationSchema,
  LeaveDecisionBody,
  LeaveDocumentSchema,
  LeaveListQuery,
  LeavePageSchema,
  TodayQuery,
  TodaySchema,
  LeadAppointmentBody,
  LeadsToHandOverSchema,
  ReassignLeadBody,
  LeadDetailsBody,
  LeadOrderVehicleSchema,
  LeadFollowUpCreate,
  FollowUpCommentBody,
  LeadFollowUpSchema,
  LeadSchema,
  LeadSummaryQuery,
  LeadSummarySchema,
  OrderSummaryQuery,
  OrderSummarySchema,
  OrderVehicleBody,
  PdiBody,
  PdiCommentBody,
  PdiSchema,
  PpfDocumentSchema,
  PpfSlotBookBody, PpfSlotOpenBody,
  PpfSlotUpdateBody,
  PpfReceiveBody,
  PpfDoneBody,
  PpfRoCloseBody,
  PpfSlotBookedSchema,
  PpfSlotsQuery,
  PpfSlotsSchema,
  PpfFormCreate,
  PpfFormSchema,
  QuotationCreate,
  QuotationDocumentSchema,
  QuotationSchema,
  RaiseOrderBody,
  SalesDashboardSchema,
  SalesOrderSchema,
  ScheduleDeliveryBody,
  StockVehicleCreate,
  StockVehicleSchema,
  TeamMemberSchema,
  TeamReportQuery,
  TeamReportSchema,
  TrackRecordQuery,
  TrackRecordSchema,
  VariantImportBody,
  VehicleInvoiceBody,
  InvoiceDeliveredBody,
  VisitRemarksBody,
  VariantImportResultSchema,
  PpfCarSchema,
  PpfDeliverBody,
  PpfDeliveriesSchema,
  PpfMaintenanceBody,
  PpfPaymentCreate,
  PpfPaymentParams,
  PpfPaymentsSchema,
  PpfPhotoBody,
  PpfPhotoDataSchema,
  PpfPhotoParams,
} from './schemas';
import * as svc from './services';
import { VehicleSwapBody, VehicleSwapResultSchema, VehicleSwapsSchema } from './schemas';

/** Everyone who may open some leads (the CRO also sees social media and the salespeople's leads, read-only). */
const LEAD_VIEWERS = [P.leadsViewAll, P.leadsViewOwn, P.leadsViewConverted, P.leadsViewSocial, P.leadsViewTeam];

// Read schemas as returned by the generic routers (with workflow actions).
const OrderRead = SalesOrderSchema.extend({ availableActions: z.array(z.string()) });
const DeliveryRead = DeliverySchema.extend({ availableActions: z.array(z.string()) });
const LeadRead = LeadSchema.extend({ availableActions: z.array(z.string()) });
const DealershipQuery = z.object({ dealershipId: z.coerce.number().int().positive() });

// ---- Leads: follow-ups, Convert to Lead, duplicate escalation, Admin raises the order ----
const leadActions = new ApiRouter('/sales/leads', 'Lead')
  .route({
    method: 'get',
    path: '/export',
    operationId: 'exportLeads',
    summary: 'Every detail of the leads logged in a period (for CSV / Excel and PDF)',
    permission: LEAD_VIEWERS,
    query: ExportQuery,
    response: ExportRowsSchema,
    handler: (ctx) => svc.exportLeads(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/summary',
    operationId: 'getLeadSummary',
    summary: 'Total leads and the split by status, with the same filters as the leads list',
    permission: LEAD_VIEWERS,
    query: LeadSummaryQuery,
    response: LeadSummarySchema,
    handler: (ctx) => svc.leadSummary(ctx, ctx.query),
  })
  .route({
    method: 'post',
    path: '/escalations',
    operationId: 'escalateDuplicateLead',
    summary: 'Duplicate phone number: flag the existing lead for the Assistant Manager',
    permission: P.leadsCreate,
    body: EscalateDuplicateBody,
    response: EscalationResultSchema,
    handler: (ctx) => svc.escalateDuplicate(ctx, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/follow-ups',
    operationId: 'listLeadFollowUps',
    summary: "A lead's follow-ups, latest first (bounded)",
    permission: LEAD_VIEWERS,
    params: IdParam,
    response: z.array(LeadFollowUpSchema),
    handler: (ctx) => svc.listFollowUps(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/follow-ups',
    operationId: 'recordLeadFollowUp',
    summary: 'Record a follow-up (interested / not interested / visited) with remarks',
    permission: [P.leadsUpdate, P.leadsUpdateOwn],
    params: IdParam,
    body: LeadFollowUpCreate,
    response: LeadRead,
    status: 201,
    handler: (ctx) => svc.recordFollowUp(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/visit-remarks',
    operationId: 'addLeadVisitRemarks',
    summary: 'The salesperson who dealt with a social media lead\'s customer adds what the customer said (during or after the visit)',
    permission: LEAD_VIEWERS,
    params: IdParam,
    body: VisitRemarksBody,
    response: z.array(LeadFollowUpSchema),
    status: 201,
    handler: (ctx) => svc.addVisitRemarks(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/follow-ups/:followUpId/comments',
    operationId: 'commentOnFollowUp',
    summary: 'Comment on a follow-up (e.g. the Manager asks to clarify; the salesperson answers); everyone following the lead sees it',
    permission: LEAD_VIEWERS,
    params: IdParam.extend({ followUpId: z.coerce.number().int().positive() }),
    body: FollowUpCommentBody,
    response: z.array(LeadFollowUpSchema),
    status: 201,
    handler: (ctx) => svc.commentOnFollowUp(ctx, ctx.params.id, ctx.params.followUpId, ctx.body),
  })
  .route({
    method: 'patch',
    path: '/:id/details',
    operationId: 'correctLeadDetails',
    summary: "Correct the customer's name, phone, email, colour or notes, also after conversion (owner or Sales Admin)",
    permission: [P.leadsUpdate, P.leadsUpdateOwn, P.leadsUpdateConverted],
    params: IdParam,
    body: LeadDetailsBody,
    response: LeadRead,
    handler: (ctx) => svc.correctLeadDetails(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'patch',
    path: '/:id/conversion',
    operationId: 'correctLeadConversion',
    summary: 'Assistant Manager / Manager: correct what was entered at conversion (contact, price, payment…) until the sales order is raised',
    permission: P.leadsCorrectConversion,
    params: IdParam,
    body: ConversionCorrectionBody,
    response: LeadRead,
    handler: (ctx) => svc.correctLeadConversion(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/quotations',
    operationId: 'createLeadQuotation',
    summary: "Issue a vehicle quotation for a lead (its salesperson, or the Assistant Manager); numbered and kept for later edits",
    permission: P.quotationsCreate,
    params: IdParam,
    body: QuotationCreate,
    response: QuotationSchema,
    status: 201,
    handler: (ctx) => svc.createQuotation(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/order-vehicle',
    operationId: 'getLeadOrderVehicle',
    summary: "PBO / order number, chassis and engine from the lead's sales order (for the PPF voucher)",
    permission: [P.ppfCreate, P.ppfViewAll, P.ppfViewOwn],
    params: IdParam,
    response: LeadOrderVehicleSchema,
    handler: (ctx) => svc.leadOrderVehicle(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/ppf-forms',
    operationId: 'createLeadPpfForm',
    summary: 'The customer agreed to Paint Protection Film: record coverage and amount (its salesperson, or the Assistant Manager)',
    permission: P.ppfCreate,
    params: IdParam,
    body: PpfFormCreate,
    response: PpfFormSchema,
    status: 201,
    handler: (ctx) => svc.createPpfForm(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'put',
    path: '/:id/appointment',
    operationId: 'setLeadAppointment',
    summary: "Set (or clear) the customer's appointment; everyone following the lead is reminded on the day",
    permission: [P.leadsUpdateOwn, P.leadsAppointment],
    params: IdParam,
    body: LeadAppointmentBody,
    response: LeadRead,
    handler: (ctx) => svc.setLeadAppointment(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/bulk-reassign',
    operationId: 'bulkReassignLeads',
    summary: 'Give several selected leads to one salesperson / CRO (same rules as a single transfer; the others are skipped and listed)',
    permission: [P.leadsReassign, P.leadsTransfer],
    body: BulkReassignBody,
    response: BulkReassignResultSchema,
    handler: (ctx) => svc.bulkReassignLeads(ctx, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/reassign',
    operationId: 'reassignLead',
    summary: 'Give the lead (with its quotations and PPF vouchers) to another salesperson',
    permission: [P.leadsReassign, P.leadsTransfer],
    params: IdParam,
    body: ReassignLeadBody,
    response: LeadRead,
    handler: (ctx) => svc.reassignLead(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/convert',
    operationId: 'convertLead',
    summary: 'Convert to Lead: capture model, colour, email and payment instrument; hands the lead to the Admin',
    permission: [P.leadsConvertOwn, P.leadsConvertEscalated, P.leadsConvertAny],
    params: IdParam,
    body: ConvertLeadBody,
    response: LeadRead,
    handler: (ctx) => svc.convertLead(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/order',
    operationId: 'raiseSalesOrder',
    summary: 'Admin: raise the sales order (PBO / CBO) for a converted lead; the lead moves to Processing',
    permission: P.ordersCreate,
    params: IdParam,
    body: RaiseOrderBody,
    response: OrderRead,
    status: 201,
    handler: (ctx) => svc.raiseOrder(ctx, ctx.params.id, ctx.body),
  });

// ---- Printable documents (what the PDF shows) ----
const quotationActions = new ApiRouter('/sales/quotations', 'Quotation')
  .route({
    method: 'post',
    path: '/standalone',
    operationId: 'createStandaloneQuotation',
    summary: 'Issue a quotation without a lead (a price asked for on the spot): the customer and the model are written on it',
    permission: P.quotationsCreate,
    body: StandaloneQuotationCreate,
    response: QuotationSchema,
    status: 201,
    handler: (ctx) => svc.createStandaloneQuotation(ctx, ctx.body),
  })
  .route({
  method: 'get',
  path: '/:id/document',
  operationId: 'getQuotationDocument',
  summary: 'Everything printed on the quotation: dealership, customer, salesperson, vehicle, price, who created / changed it',
  permission: [P.quotationsViewAll, P.quotationsViewOwn],
  params: IdParam,
  response: QuotationDocumentSchema,
  handler: (ctx) => svc.quotationDocument(ctx, ctx.params.id),
});
const referrerRoutes = new ApiRouter('/sales/referrers', 'Referrers').route({
  method: 'get',
  path: '/',
  operationId: 'listReferrers',
  summary: 'The names offered in "Referred by": the starting names and every name typed on a lead or an order',
  permission: [P.leadsConvertOwn, P.leadsViewAll, P.leadsViewOwn, P.ordersUpdate, P.ordersViewAll],
  response: z.object({ names: z.array(z.string()) }),
  handler: (ctx) => svc.listReferrers(ctx),
});
const ppfCommissionRoutes = new ApiRouter('/sales/ppf-commission', 'PPF commission').route({
  method: 'get',
  path: '/',
  operationId: 'listPpfCommission',
  summary: "The salespeople's commission on the PPF cars delivered in a month and whether it is paid: everyone's for the PPF team, Accounts and managers, else your own",
  permission: [P.ppfViewAll, P.ppfViewOwn, P.ppfSlots, P.ppfCommissionPay],
  query: PpfCommissionQuery,
  response: PpfCommissionSchema,
  handler: (ctx) => svc.listPpfCommission(ctx, ctx.query),
})
  .route({
    method: 'post',
    path: '/pay',
    operationId: 'payPpfCommission',
    summary: 'Accounts, Sales Manager, System Admin: mark one or several commissions of a salesperson as paid',
    permission: P.ppfCommissionPay,
    body: PpfCommissionPayBody,
    response: PpfCommissionPayResult,
    handler: (ctx) => svc.payPpfCommission(ctx, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/reverse',
    operationId: 'reversePpfCommission',
    summary: 'System Admin: a paid commission goes back to unpaid, with the reason',
    permission: CorePerm.ppfCommissionReverse,
    params: IdParam,
    body: PpfCommissionReverseBody,
    response: z.object({ id: z.number().int() }),
    handler: (ctx) => svc.reversePpfCommission(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/history',
    operationId: 'getPpfCommissionHistory',
    summary: 'Every payment and reversal of one PPF commission',
    permission: [P.ppfViewAll, P.ppfViewOwn, P.ppfSlots, P.ppfCommissionPay],
    params: IdParam,
    response: PpfCommissionHistorySchema,
    handler: (ctx) => svc.ppfCommissionHistory(ctx, ctx.params.id),
  });

const ppfActions = new ApiRouter('/sales/ppf-forms', 'PPF form')
  .route({
    method: 'get',
    path: '/:id/payments',
    operationId: 'getPpfPayments',
    summary: 'Everything received on a PPF voucher, who recorded each payment, and what is still due',
    permission: [P.ppfViewAll, P.ppfViewOwn, P.ppfSlots],
    params: IdParam,
    response: PpfPaymentsSchema,
    handler: (ctx) => svc.getPpfPayments(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/payments',
    operationId: 'addPpfPayment',
    summary: 'Record a payment received on a PPF voucher',
    permission: [P.ppfUpdate, P.ppfUpdateOwn, P.ppfSlots],
    params: IdParam,
    body: PpfPaymentCreate,
    response: PpfPaymentsSchema,
    handler: (ctx) => svc.addPpfPayment(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'delete',
    path: '/:id/payments/:paymentId',
    operationId: 'removePpfPayment',
    summary: 'Remove a wrongly recorded payment (a Manager)',
    permission: P.ppfUpdate,
    params: PpfPaymentParams,
    response: PpfPaymentsSchema,
    handler: (ctx) => svc.removePpfPayment(ctx, ctx.params.id, ctx.params.paymentId),
  })
  .route({
    method: 'post',
    path: '/standalone',
    operationId: 'createStandalonePpfForm',
    summary: 'Issue a PPF voucher without a lead: the customer and the vehicle are written on it',
    permission: P.ppfCreate,
    body: StandalonePpfCreate,
    response: PpfFormSchema,
    status: 201,
    handler: (ctx) => svc.createStandalonePpf(ctx, ctx.body),
  })
  .route({
  method: 'get',
  path: '/:id/document',
  operationId: 'getPpfDocument',
  summary: 'Everything printed on the PPF form: dealership, customer, vehicle, coverage, amount, who created / changed it',
  permission: [P.ppfViewAll, P.ppfViewOwn],
  params: IdParam,
  response: PpfDocumentSchema,
  handler: (ctx) => svc.ppfDocument(ctx, ctx.params.id),
  })
  // The car: hand-over, the two "received" marks and its pictures (never printed).
  .route({
    method: 'get',
    path: '/:id/car',
    operationId: 'getPpfCar',
    summary: 'The car of a PPF voucher: hand-over, who received it, and its pictures',
    permission: [P.ppfViewAll, P.ppfViewOwn],
    params: IdParam,
    response: PpfCarSchema,
    handler: (ctx) => svc.getPpfCar(ctx, ctx.params.id),
  })
  .route({
    method: 'get',
    path: '/:id/photos/:photoId',
    operationId: 'getPpfPhoto',
    summary: 'One picture, full size',
    permission: [P.ppfViewAll, P.ppfViewOwn],
    params: PpfPhotoParams,
    response: PpfPhotoDataSchema,
    handler: (ctx) => svc.getPpfPhoto(ctx, ctx.params.id, ctx.params.photoId),
  })
  .route({
    method: 'post',
    path: '/:id/photos',
    operationId: 'addPpfPhoto',
    summary: 'Add a picture of the car',
    permission: [P.ppfUpdate, P.ppfUpdateOwn, P.ppfSlots],
    params: IdParam,
    body: PpfPhotoBody,
    response: z.object({ ok: z.literal(true) }),
    status: 201,
    handler: (ctx) => svc.addPpfPhoto(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'delete',
    path: '/:id/photos/:photoId',
    operationId: 'removePpfPhoto',
    summary: 'Remove a picture',
    permission: [P.ppfUpdate, P.ppfUpdateOwn, P.ppfSlots],
    params: PpfPhotoParams,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.removePpfPhoto(ctx, ctx.params.id, ctx.params.photoId),
  })
  .route({
    method: 'post',
    path: '/:id/handover-received',
    operationId: 'markPpfHandoverReceived',
    summary: 'The salesperson received the car from the customer',
    permission: [P.ppfUpdate, P.ppfUpdateOwn],
    params: IdParam,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.markHandoverReceived(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/bay-received',
    operationId: 'markPpfBayReceived',
    summary: 'The PPF team received the car (today, or the day given)',
    permission: P.ppfSlots,
    params: IdParam,
    body: PpfReceiveBody.optional(),
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.markBayReceived(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/bay-done',
    operationId: 'markPpfBayDone',
    summary: 'The PPF team finished the work on the received car (today, or the day given); it can then be delivered',
    permission: P.ppfSlots,
    params: IdParam,
    body: PpfDoneBody.optional(),
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.markBayDone(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/bay-undone',
    operationId: 'undoPpfBayDone',
    summary: 'The PPF team undoes PPF done marked by mistake (not once the RO is closed or the car delivered)',
    permission: P.ppfSlots,
    params: IdParam,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.undoBayDone(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/ro-close',
    operationId: 'closePpfRo',
    summary: "The PPF team closes the RO after the PPF is done (payment not required); the salesperson's commission is made now",
    permission: P.ppfSlots,
    params: IdParam,
    body: PpfRoCloseBody.optional(),
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.closePpfRo(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/ro-reopen',
    operationId: 'reopenPpfRo',
    summary: 'The PPF team undoes the RO close (its unpaid commission is voided; not once the car is delivered or the commission paid)',
    permission: P.ppfSlots,
    params: IdParam,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.reopenPpfRo(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/delivery-undo',
    operationId: 'undoPpfDelivery',
    summary: 'The PPF team undoes a delivery marked by mistake (the RO and the commission stay)',
    permission: P.ppfSlots,
    params: IdParam,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.undoPpfDelivery(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/bay-unreceived',
    operationId: 'undoPpfBayReceived',
    summary: 'The PPF team undoes a received mark made by mistake (not once the work is done or the car delivered)',
    permission: P.ppfSlots,
    params: IdParam,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.undoBayReceived(ctx, ctx.params.id),
  });

// ---- PPF bay slots: one car starts per day; the salesperson sees the free days, the PPF team books and cancels ----
const ppfSlotActions = new ApiRouter('/sales/ppf-slots', 'PpfSlot')
  .route({
    method: 'get',
    path: '/',
    operationId: 'listPpfSlots',
    summary: 'The bay days from today: free or booked (who booked it only for the PPF team), with the estimate date of a car starting that day',
    permission: [P.ppfViewAll, P.ppfViewOwn, P.ppfCreate, P.ppfSlots],
    query: PpfSlotsQuery,
    response: PpfSlotsSchema,
    handler: (ctx) => svc.listPpfSlots(ctx, ctx.query),
  })
  .route({
    method: 'post',
    path: '/',
    operationId: 'bookPpfSlot',
    summary: 'Book a car into the bay directly (a car from our own reference) on a free day',
    permission: P.ppfSlots,
    body: PpfSlotBookBody,
    response: PpfSlotBookedSchema,
    status: 201,
    handler: (ctx) => svc.bookPpfSlot(ctx, ctx.body),
  })
  .route({
    method: 'post',
    path: '/open',
    operationId: 'openPpfDay',
    summary: 'Open a booked day for one more car: salespeople can then book it with a voucher (the PPF team)',
    permission: P.ppfSlots,
    body: PpfSlotOpenBody,
    response: z.object({ ok: z.literal(true) }),
    status: 201,
    handler: (ctx) => svc.openPpfDay(ctx, ctx.body),
  })
  .route({
    method: 'get',
    path: '/deliveries',
    operationId: 'listPpfDeliveries',
    summary: 'Cars received and not yet delivered, and delivered cars with their maintenance visits',
    permission: P.ppfSlots,
    response: PpfDeliveriesSchema,
    handler: (ctx) => svc.listPpfDeliveries(ctx),
  })
  .route({
    method: 'post',
    path: '/deliveries',
    operationId: 'deliverPpfCar',
    summary: 'The car is delivered to the customer, with any note; starts the maintenance reminders',
    permission: P.ppfSlots,
    body: PpfDeliverBody,
    response: z.object({ id: z.number().int() }),
    status: 201,
    handler: (ctx) => svc.deliverPpfCar(ctx, ctx.body),
  })
  .route({
    method: 'post',
    path: '/deliveries/:id/maintenance',
    operationId: 'markPpfMaintenance',
    summary: 'The first or second maintenance of a delivered car is done',
    permission: P.ppfSlots,
    params: IdParam,
    body: PpfMaintenanceBody,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.markPpfMaintenance(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'patch',
    path: '/:id',
    operationId: 'updatePpfSlot',
    summary: 'Correct the details of a booking (customer, car, numbers, salesperson, amount)',
    permission: P.ppfSlots,
    params: IdParam,
    body: PpfSlotUpdateBody,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.updatePpfSlot(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/receive',
    operationId: 'receivePpfSlot',
    summary: 'The PPF team marks that the car has come to the bay; the salesperson of its voucher sees the status',
    permission: P.ppfSlots,
    params: IdParam,
    body: PpfReceiveBody.optional(),
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.receivePpfSlot(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/unreceive',
    operationId: 'unreceivePpfSlot',
    summary: 'The PPF team undoes a received mark made by mistake (not once the work is done or the car delivered)',
    permission: P.ppfSlots,
    params: IdParam,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.unreceivePpfSlot(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/finish',
    operationId: 'finishPpfSlot',
    summary: 'The PPF team marks the work on a booked car as finished today (before its estimate date, if so); the estimate date of its voucher follows',
    permission: P.ppfSlots,
    params: IdParam,
    body: PpfDoneBody.optional(),
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.finishPpfSlot(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'delete',
    path: '/:id',
    operationId: 'cancelPpfSlot',
    summary: 'Cancel a booking and free the day',
    permission: P.ppfSlots,
    params: IdParam,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.cancelPpfSlot(ctx, ctx.params.id),
  });

// ---- Saved delivery documents (Acceptance Note, Delivery Note) ----
const deliveryDocumentActions = new ApiRouter('/sales/delivery-documents', 'DeliveryDocument')
  .route({
    method: 'get',
    path: '/',
    operationId: 'listDeliveryDocuments',
    summary: 'The saved delivery documents (of an order, of one kind, or found by their label), newest first',
    permission: P.ordersViewAll,
    query: DeliveryDocumentsQuery,
    response: DeliveryDocumentsSchema,
    handler: (ctx) => svc.listDeliveryDocuments(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/:id',
    operationId: 'getDeliveryDocument',
    summary: 'One saved delivery document with the data entered',
    permission: P.ordersViewAll,
    params: IdParam,
    response: DeliveryDocumentSchema,
    handler: (ctx) => svc.getDeliveryDocument(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/',
    operationId: 'saveDeliveryDocument',
    summary: 'Save a delivery document with the data entered',
    permission: [P.ordersUpdate, P.deliveriesComplete, P.deliveriesSchedule],
    body: DeliveryDocumentBody,
    response: DeliveryDocumentSchema,
    status: 201,
    handler: (ctx) => svc.saveDeliveryDocument(ctx, ctx.body),
  })
  .route({
    method: 'patch',
    path: '/:id',
    operationId: 'updateDeliveryDocument',
    summary: 'Save the corrected data of a saved delivery document',
    permission: [P.ordersUpdate, P.deliveriesComplete, P.deliveriesSchedule],
    params: IdParam,
    body: DeliveryDocumentBody,
    response: DeliveryDocumentSchema,
    handler: (ctx) => svc.updateDeliveryDocument(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'delete',
    path: '/:id',
    operationId: 'removeDeliveryDocument',
    summary: 'Remove a saved delivery document',
    permission: [P.ordersUpdate, P.deliveriesComplete, P.deliveriesSchedule],
    params: IdParam,
    response: z.object({ ok: z.literal(true) }),
    handler: (ctx) => svc.removeDeliveryDocument(ctx, ctx.params.id),
  });

// ---- Document formats (letterhead, terms, sign-off) per dealership ----
const templateActions = new ApiRouter('/sales/document-templates', 'DocumentTemplate')
  .route({
    method: 'get',
    path: '/:kind',
    operationId: 'getDocumentTemplate',
    summary: "The dealership's current quotation format (saved, or the built-in default)",
    permission: [P.templatesManage, P.quotationsCreate, P.quotationsViewAll, P.quotationsViewOwn],
    params: DocumentKindParam,
    query: DocumentTemplateQuery,
    response: DocumentTemplateSchema,
    handler: (ctx) => svc.getTemplate(ctx, ctx.params.kind, ctx.query.dealershipId),
  })
  .route({
    method: 'put',
    path: '/:kind',
    operationId: 'saveDocumentTemplate',
    summary: 'Assistant Manager / Sales Manager: change the format; every quotation of the dealership prints with it',
    permission: P.templatesManage,
    params: DocumentKindParam,
    body: DocumentTemplateBody,
    response: DocumentTemplateSchema,
    handler: (ctx) => svc.saveTemplate(ctx, ctx.params.kind, ctx.body),
  });

// ---- Variant codes pasted from Excel ----
const variantActions = new ApiRouter('/sales/variants', 'Variant code').route({
  method: 'post',
  path: '/import',
  operationId: 'importVariantCodes',
  summary: 'Paste variant codes from Excel (Code / Description): adds new codes, updates descriptions',
  permission: P.templatesManage,
  body: VariantImportBody,
  response: VariantImportResultSchema,
  handler: (ctx) => svc.importVariants(ctx, ctx.body),
});

// ---- Personal dashboard (every sales role; computed within the caller's own scope) ----
const SALES_VIEWERS = [...LEAD_VIEWERS, P.ordersViewAll, P.ordersViewOwn, P.stockView, P.deliveriesViewAll, P.deliveriesViewOwn];
const dashboardActions = new ApiRouter('/sales/dashboard', 'SalesDashboard')
  .route({
    method: 'get',
    path: '/',
    operationId: 'getSalesDashboard',
    summary: 'Counts and a daily series for your home dashboard, within your own view scope',
    permission: SALES_VIEWERS,
    query: DashboardQuery,
    response: SalesDashboardSchema,
    handler: (ctx) => svc.salesDashboard(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/actions',
    operationId: 'getSalesActionItems',
    summary: 'Action needed: what is waiting for you now (approvals, cars to hand over, orders to raise…)',
    permission: SALES_VIEWERS,
    response: z.array(ActionItemSchema),
    handler: (ctx) => svc.actionItems(ctx),
  })
  .route({
    method: 'get',
    path: '/today',
    operationId: 'getSalesToday',
    summary: 'Today and tomorrow at a glance: customer appointments and car deliveries (within your own view scope)',
    permission: SALES_VIEWERS,
    query: TodayQuery,
    response: TodaySchema,
    handler: (ctx) => svc.todayAtAGlance(ctx, ctx.query.dealershipId),
  });

// ---- Team (Assistant Manager / Sales Manager) ----
const teamActions = new ApiRouter('/sales/team', 'SalesTeam')
  .route({
    method: 'get',
    path: '/members',
    operationId: 'listSalesTeamMembers',
    summary: "The dealership's sales staff (for filters)",
    permission: [P.leadsViewAll, P.reportsView, P.quotationsViewAll, P.ppfViewAll, P.leadsTransfer],
    query: DealershipQuery,
    response: z.array(TeamMemberSchema),
    handler: (ctx) => svc.teamMembers(ctx, ctx.query.dealershipId),
  })
  .route({
    method: 'get',
    path: '/document-owners',
    operationId: 'listDocumentOwners',
    summary: 'Who owns the PPF vouchers or quotations the caller sees (the Salesperson filter): of one dealership, or all',
    permission: [P.ppfViewAll, P.ppfViewOwn, P.quotationsViewAll, P.quotationsViewOwn],
    query: z.object({ kind: z.enum(['ppf', 'quotation']), dealershipId: z.coerce.number().int().positive().optional() }),
    response: z.array(z.object({ id: z.number().int(), fullName: z.string() }).openapi('DocumentOwner')),
    handler: (ctx) => svc.documentOwners(ctx, ctx.query.kind, ctx.query.dealershipId),
  })
  .route({
    method: 'get',
    path: '/ppf-executives',
    operationId: 'listPpfExecutives',
    summary: 'The Sales executives on the PPF vouchers the caller sees (logins and names typed by the PPF team), for the filter',
    permission: [P.ppfViewAll, P.ppfViewOwn],
    query: z.object({ dealershipId: z.coerce.number().int().positive().optional() }),
    response: z.array(z.string()),
    handler: (ctx) => svc.ppfExecutives(ctx, ctx.query.dealershipId),
  })
  .route({
    method: 'get',
    path: '/report',
    operationId: 'getSalesTeamReport',
    summary: 'Track record per person, daily walk-ins, orders raised and completed',
    permission: P.reportsView,
    query: TeamReportQuery,
    response: TeamReportSchema,
    handler: (ctx) => svc.teamReport(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/track-record',
    operationId: 'getSalesTrackRecord',
    summary: 'Month by month: cars booked and delivered, PPF sold (count and amount), quotations; per salesperson (own record for salespeople)',
    permission: [P.ppfViewAll, P.ppfViewOwn, P.reportsView],
    query: TrackRecordQuery,
    response: TrackRecordSchema,
    handler: (ctx) => svc.trackRecord(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/hand-over',
    operationId: 'getLeadsToHandOver',
    summary: "How many leads a staff member still owns at the dealership (open; converted / in progress)",
    permission: P.teamManage,
    query: HandOverLeadsQuery,
    response: LeadsToHandOverSchema,
    handler: (ctx) => svc.leadsToHandOver(ctx, ctx.query.userId, ctx.query.dealershipId),
  })
  .route({
    method: 'post',
    path: '/hand-over',
    operationId: 'handOverLeads',
    summary: "Give a staff member's leads (with their quotations and PPF vouchers) to someone else in the sales team",
    permission: P.teamManage,
    body: HandOverLeadsBody,
    response: HandOverResultSchema,
    handler: (ctx) => svc.handOverLeads(ctx, ctx.body),
  });

// ---- Orders: vehicle identifiers, stock allocation, deliveries ----
const orderActions = new ApiRouter('/sales/orders', 'SalesOrder')
  .route({
    method: 'get',
    path: '/summary',
    operationId: 'getOrderSummary',
    summary: 'Orders booked in a period by status, and those still processing (raised, not yet delivered)',
    permission: [P.ordersViewAll, P.ordersViewOwn],
    query: OrderSummaryQuery,
    response: OrderSummarySchema,
    handler: (ctx) => svc.orderSummary(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/export',
    operationId: 'exportSalesOrders',
    summary: 'Every detail of the sales orders booked in a period, with each payment received (for CSV / Excel and PDF)',
    permission: [P.ordersViewAll, P.ordersViewOwn],
    query: ExportQuery,
    response: ExportRowsSchema,
    handler: (ctx) => svc.exportOrders(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/order-intake',
    operationId: 'orderIntake',
    summary: 'Order intake report: orders booked per model and variant on each day of a period, and the balance payments received',
    permission: [P.ordersViewAll],
    query: OrderIntakeQuery,
    response: OrderIntakeSchema,
    handler: (ctx) => svc.orderIntake(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/:id/payments',
    operationId: 'listOrderPayments',
    summary: "The order's payments (booking, part, final) with its total, received and balance",
    permission: [P.ordersViewAll, P.ordersViewOwn],
    params: IdParam,
    response: OrderPaymentsSchema,
    handler: (ctx) => svc.orderPayments(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/payments',
    operationId: 'addOrderPayment',
    summary: 'Sales Admin: record a payment received against the order',
    permission: P.paymentsManage,
    params: IdParam,
    body: OrderPaymentCreate,
    response: OrderPaymentsSchema,
    status: 201,
    handler: (ctx) => svc.addOrderPayment(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/payments/clear-balance',
    operationId: 'clearOrderBalance',
    summary: 'Sales Admin: clear a balance of Rs 1 to 5 in one click (the order total comes down by it)',
    permission: P.paymentsManage,
    params: IdParam,
    response: OrderPaymentsSchema,
    handler: (ctx) => svc.clearSmallBalance(ctx, ctx.params.id),
  })
  .route({
    method: 'get',
    path: '/:id/emi',
    operationId: 'getOrderEmi',
    summary: 'EMI order: its plan, the down payment, the TPL pay orders, the cheques and what is missing for delivery',
    permission: [P.ordersViewAll, P.ordersViewOwn],
    params: IdParam,
    response: OrderEmiSchema,
    handler: (ctx) => svc.orderEmi(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/emi',
    operationId: 'setOrderEmi',
    summary: 'Sales Admin / Manager: put the order on an EMI plan (its total becomes the plan\'s car money)',
    permission: P.emiManage,
    params: IdParam,
    body: SetOrderEmiBody,
    response: OrderEmiSchema,
    handler: (ctx) => svc.setOrderEmi(ctx, ctx.params.id, ctx.body.planId),
  })
  .route({
    method: 'post',
    path: '/:id/emi/pay-orders',
    operationId: 'recordEmiPayOrder',
    summary: 'Sales Admin / Manager: record a TPL pay order (Step 3 insurance & tracker, Step 4 guarantee & security)',
    permission: P.emiManage,
    params: IdParam,
    body: EmiPayOrderBody,
    response: OrderEmiSchema,
    handler: (ctx) => svc.recordEmiPayOrder(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'delete',
    path: '/:id/emi/pay-orders/:kind',
    operationId: 'clearEmiPayOrder',
    summary: 'Sales Admin / Manager: a TPL pay order recorded by mistake goes back to not received',
    permission: P.emiManage,
    params: EmiPayOrderParams,
    response: OrderEmiSchema,
    handler: (ctx) => svc.clearEmiPayOrder(ctx, ctx.params.id, ctx.params.kind),
  })
  .route({
    method: 'post',
    path: '/:id/emi/schedule',
    operationId: 'setEmiSchedule',
    summary: 'Sales Admin / Manager: the first cheque date (the others fall on the same day of each following month)',
    permission: P.emiManage,
    params: IdParam,
    body: EmiScheduleBody,
    response: OrderEmiSchema,
    handler: (ctx) => svc.setEmiSchedule(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'put',
    path: '/:id/emi/installments',
    operationId: 'updateEmiInstallments',
    summary: 'Sales Admin / Manager: the cheque numbers and banks (or a moved date) of the instalments',
    permission: P.emiManage,
    params: IdParam,
    body: EmiInstallmentsBody,
    response: OrderEmiSchema,
    handler: (ctx) => svc.updateEmiInstallments(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/emi/installments/:installmentId/status',
    operationId: 'setEmiChequeStatus',
    summary: 'Sales Admin / Manager: a cheque realized (recorded as a payment), pending, or bounced',
    permission: P.emiManage,
    params: EmiInstallmentParams,
    body: EmiChequeStatusBody,
    response: OrderEmiSchema,
    handler: (ctx) => svc.setEmiChequeStatus(ctx, ctx.params.id, ctx.params.installmentId, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/cancel-order',
    operationId: 'cancelOrder',
    summary: 'Cancel an order: who cancelled it, why, and the refund',
    permission: P.ordersCancel,
    params: IdParam,
    body: CancelOrderBody,
    response: CancellationSchema,
    status: 201,
    handler: (ctx) => svc.cancelOrder(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/cancellation',
    operationId: 'getOrderCancellation',
    summary: "The order's cancellation (who, why, the refund cheque), or nothing",
    permission: [P.ordersViewAll, P.ordersViewOwn],
    params: IdParam,
    response: CancellationSchema.nullable(),
    handler: (ctx) => svc.getCancellation(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/cancellation/cheque-received',
    operationId: 'markRefundChequeReceived',
    summary: 'The head office refund cheque reached the dealership: number, bank and date',
    permission: P.ordersCancel,
    params: IdParam,
    body: ChequeReceivedBody,
    response: CancellationSchema,
    handler: (ctx) => svc.chequeReceived(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/cancellation/cheque-given',
    operationId: 'markRefundChequeGiven',
    summary: 'The refund cheque was given to the customer',
    permission: P.ordersCancel,
    params: IdParam,
    body: ChequeGivenBody,
    response: CancellationSchema,
    handler: (ctx) => svc.chequeGiven(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'patch',
    path: '/:id/payments/:paymentId',
    operationId: 'updateOrderPayment',
    summary: 'Sales Admin: correct a payment (a reason is required; not once the car is cleared)',
    permission: P.paymentsManage,
    params: IdParam.extend({ paymentId: z.coerce.number().int().positive() }),
    body: OrderPaymentUpdate,
    response: OrderPaymentsSchema,
    handler: (ctx) => svc.updateOrderPayment(ctx, ctx.params.id, ctx.params.paymentId, ctx.body),
  })
  .route({
    method: 'delete',
    path: '/:id/payments/:paymentId',
    operationId: 'removeOrderPayment',
    summary: 'Sales Admin: remove a payment entered by mistake (not once the car is cleared)',
    permission: P.paymentsManage,
    params: IdParam.extend({ paymentId: z.coerce.number().int().positive() }),
    response: OrderPaymentsSchema,
    handler: (ctx) => svc.removeOrderPayment(ctx, ctx.params.id, ctx.params.paymentId),
  })
  .route({
    method: 'get',
    path: '/:id/pdi',
    operationId: 'getOrderPdi',
    summary: "The PDI (pre-delivery inspection) of the order's car and its comments",
    permission: [P.ordersViewAll, P.ordersViewOwn],
    params: IdParam,
    response: PdiSchema,
    handler: (ctx) => svc.getPdi(ctx, ctx.params.id),
  })
  .route({
    method: 'get',
    path: '/:id/acceptance-note',
    operationId: 'getAcceptanceNote',
    summary: 'What the Vehicle Delivery Acceptance Note starts with: the order, its car and the customer',
    permission: [P.ordersViewAll, P.ordersViewOwn],
    params: IdParam,
    response: AcceptanceNoteSchema,
    handler: (ctx) => svc.acceptanceNote(ctx, ctx.params.id),
  })
  .route({
    method: 'put',
    path: '/:id/invoice',
    operationId: 'recordVehicleInvoice',
    summary: 'Sales Admin / Assistant Manager / Manager: record (or correct) the vehicle invoice received for the car of an order',
    permission: P.ordersInvoice,
    params: IdParam,
    body: VehicleInvoiceBody,
    response: OrderRead,
    handler: (ctx) => svc.recordVehicleInvoice(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'put',
    path: '/:id/invoice/delivered',
    operationId: 'setInvoiceDelivered',
    summary: 'The vehicle invoice was handed to the customer (date and time recorded), or undo it',
    permission: P.ordersInvoice,
    params: IdParam,
    body: InvoiceDeliveredBody,
    response: OrderRead,
    handler: (ctx) => svc.setInvoiceDelivered(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'delete',
    path: '/:id/invoice',
    operationId: 'clearVehicleInvoice',
    summary: 'Remove a wrongly recorded vehicle invoice',
    permission: P.ordersInvoice,
    params: IdParam,
    response: OrderRead,
    handler: (ctx) => svc.clearVehicleInvoice(ctx, ctx.params.id),
  })
  .route({
    method: 'put',
    path: '/:id/pdi',
    operationId: 'recordOrderPdi',
    summary: 'Delivery Team or Sales Admin: record or correct the PDI of the received (or delivered) car (done, issue found + description)',
    permission: [P.ordersAllocate, P.deliveriesComplete],
    params: IdParam,
    body: PdiBody,
    response: PdiSchema,
    handler: (ctx) => svc.recordPdi(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/pdi-comments',
    operationId: 'commentOnPdi',
    summary: 'Comment on the PDI (Manager, Assistant Manager, salesperson, Sales Admin, Delivery Team); everyone linked to the order is notified',
    permission: [P.ordersViewAll, P.ordersViewOwn],
    params: IdParam,
    body: PdiCommentBody,
    response: PdiSchema,
    status: 201,
    handler: (ctx) => svc.commentOnPdi(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/clearance-request',
    operationId: 'requestDeliveryClearance',
    summary: 'Delivery Team: ask the Sales Admin to clear the car for delivery (all payments clear)',
    permission: [P.deliveriesComplete, P.deliveriesSchedule],
    params: IdParam,
    body: ClearanceRequestBody,
    response: OrderRead,
    handler: (ctx) => svc.requestClearance(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/clearance-decision',
    operationId: 'decideDeliveryClearance',
    summary: 'Sales Admin: approve (everything clear) or reject the delivery clearance request',
    permission: P.ordersClear,
    params: IdParam,
    body: ClearanceDecisionBody,
    response: OrderRead,
    handler: (ctx) => svc.decideClearance(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'put',
    path: '/:id/vehicle',
    operationId: 'setOrderVehicle',
    summary: 'Enter the chassis / engine / registration number of the vehicle for this order',
    permission: [P.ordersUpdate, P.ordersAllocate],
    params: IdParam,
    body: OrderVehicleBody,
    response: OrderRead,
    handler: (ctx) => svc.setOrderVehicle(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/allocatable-vehicles',
    operationId: 'listAllocatableVehicles',
    summary: "Undelivered stock of the order's model at its dealership (bounded)",
    permission: [P.ordersAllocate, P.ordersUpdate],
    params: IdParam,
    response: z.array(AllocatableVehicleSchema),
    handler: (ctx) => svc.allocatableVehicles(ctx, ctx.params.id),
  })
  .route({
    method: 'put',
    path: '/:id/allocation',
    operationId: 'allocateVehicle',
    summary: 'Allocate a stock vehicle to a booked order (draft, submitted or approved); a car it replaces goes back to stock',
    permission: [P.ordersAllocate, P.ordersUpdate],
    params: IdParam,
    body: AllocationBody,
    response: OrderRead,
    handler: (ctx) => svc.allocateVehicle(ctx, ctx.params.id, ctx.body.vehicleId),
  })
  .route({
    method: 'delete',
    path: '/:id/allocation',
    operationId: 'releaseVehicle',
    summary: 'Release the allocated vehicle',
    permission: [P.ordersAllocate, P.ordersUpdate],
    params: IdParam,
    response: OrderRead,
    handler: (ctx) => svc.releaseVehicle(ctx, ctx.params.id),
  })
  .route({
    method: 'patch',
    path: '/:id/vehicle-status',
    operationId: 'advanceVehicleStatus',
    summary: 'Advance the allocated vehicle through logistics (in_transit / received / ready_for_delivery), or hold it',
    permission: [P.ordersAllocate, P.ordersDispatch],
    params: IdParam,
    body: AdvanceVehicleStatusBody,
    response: OrderRead,
    handler: (ctx) => svc.advanceVehicleStatus(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/deliveries',
    operationId: 'listOrderDeliveries',
    summary: "An order's deliveries (bounded)",
    permission: [P.ordersViewAll, P.ordersViewOwn],
    params: IdParam,
    response: z.array(DeliveryRead),
    handler: (ctx) => svc.orderDeliveries(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/deliver',
    operationId: 'deliverOrder',
    summary: 'Mark as delivered: hand over the ready car of an approved order in one step',
    permission: P.deliveriesComplete,
    params: IdParam,
    body: CompleteDeliveryBody,
    response: DeliveryRead,
    handler: (ctx) => svc.deliverOrder(ctx, ctx.params.id, ctx.body),
  });

// ---- Open stock (Delivery Team) ----
const stockActions = new ApiRouter('/sales/stock', 'StockVehicle').route({
  method: 'get',
  path: '/report',
  operationId: 'exportStockSheet',
  summary: 'Every undelivered car with its colour, engine and chassis number, status, customer and received date (for the stock sheets)',
  permission: [P.stockView, P.stockList],
  query: z.object({ dealershipId: z.coerce.number().int().positive().optional() }),
  response: ExportRowsSchema,
  handler: (ctx) => svc.exportStockSheet(ctx, ctx.query),
}).route({
  method: 'get',
  path: '/swaps',
  operationId: 'listVehicleSwaps',
  summary: 'The cars swapped to other dealerships: received and swapped dates, the dealership and the receiver',
  permission: [P.stockView, P.stockManage],
  response: VehicleSwapsSchema,
  handler: (ctx) => svc.listVehicleSwaps(ctx),
}).route({
  method: 'post',
  path: '/:id/swap',
  operationId: 'swapStockVehicle',
  summary: 'Swap a car in open stock to another dealership (records the receiver; the car leaves open stock)',
  permission: P.stockManage,
  params: IdParam,
  body: VehicleSwapBody,
  response: VehicleSwapResultSchema,
  handler: (ctx) => svc.swapStockVehicle(ctx, ctx.params.id, ctx.body),
}).route({
  method: 'post',
  path: '/',
  operationId: 'receiveStockVehicle',
  summary: 'Register an incoming vehicle as available stock at the dealership',
  permission: P.stockManage,
  body: StockVehicleCreate,
  response: StockVehicleSchema,
  status: 201,
  handler: (ctx) => svc.receiveStockVehicle(ctx, ctx.body),
}).route({
  method: 'put',
  path: '/:id/pdi',
  operationId: 'recordStockVehiclePdi',
  summary: 'Record or correct the PDI of a car in stock (done / pending / issue found)',
  permission: P.stockManage,
  params: IdParam,
  body: PdiBody,
  response: StockVehicleSchema,
  handler: (ctx) => svc.recordStockPdi(ctx, ctx.params.id, ctx.body),
}).route({
  method: 'post',
  path: '/:id/receive',
  operationId: 'receiveIncomingVehicle',
  summary: 'Mark a vehicle already in the system (booked or in transit) as received at the dealership, with its PDI',
  permission: P.stockManage,
  params: IdParam,
  body: PdiBody,
  response: StockVehicleSchema,
  handler: (ctx) => svc.receiveIncomingVehicle(ctx, ctx.params.id, ctx.body),
});

const deliveryActions = new ApiRouter('/sales/deliveries', 'Delivery')
  .route({
    method: 'get',
    path: '/:id/note',
    operationId: 'getDeliveryNote',
    summary: 'What the delivery note prints (customer, PBO, vehicle); signed at hand-over',
    permission: [P.deliveriesViewAll, P.deliveriesViewOwn],
    params: IdParam,
    response: DeliveryNoteSchema,
    handler: (ctx) => svc.deliveryNote(ctx, ctx.params.id),
  })
  .route({
  method: 'post',
  path: '/:id/complete',
  operationId: 'completeDelivery',
  summary: 'Hand over the vehicle: records owner, activates the vehicle and fires vehicle.activated',
  permission: P.deliveriesComplete,
  params: IdParam,
  body: CompleteDeliveryBody,
  response: DeliveryRead,
  handler: (ctx) => svc.completeDelivery(ctx, ctx.params.id, ctx.body),
});

// ---- Deliveries page: every booked order by stage (a salesperson: their own customers' cars) ----
const deliveryPipelineActions = new ApiRouter('/sales/delivery-pipeline', 'DeliveryPipeline').route({
  method: 'get',
  path: '/',
  operationId: 'getDeliveryPipeline',
  summary: 'Booked orders by stage (waiting for car, in transit, received, scheduled, delivered) with a count per stage',
  permission: [P.ordersViewAll, P.deliveriesViewAll, P.ordersViewOwn, P.deliveriesViewOwn, P.leadsViewOwn],
  query: DeliveryPipelineQuery,
  response: DeliveryPipelineSchema,
  handler: (ctx) => svc.deliveryPipeline(ctx, ctx.query),
});

// ---- Delivery report (the delivery portal and the sales managers) ----
const deliveryReportActions = new ApiRouter('/sales/delivery-report', 'DeliveryReport').route({
  method: 'get',
  path: '/',
  operationId: 'getDeliveryReport',
  summary: 'Cars delivered this month / this year / last 30 days / all time and in a chosen period, per dealership and together; per model and month',
  permission: P.deliveriesViewAll,
  query: DeliveryReportQuery,
  response: DeliveryReportSchema,
  handler: (ctx) => svc.deliveryReport(ctx, ctx.query),
});

// ---- Accessories vouchers (Jetour): the price list and the customer's voucher ----
const ACCESSORY_USERS = [P.accessoriesViewOwn, P.accessoriesViewAll, P.accessoriesCreate, P.accessoriesManage];
const accessoryActions = new ApiRouter('/sales/accessories', 'Accessory')
  .route({
    method: 'get',
    path: '/',
    operationId: 'listAccessories',
    summary: 'The accessories price list',
    permission: ACCESSORY_USERS,
    query: AccessoryListQuery,
    response: AccessoriesSchema,
    handler: (ctx) => svc.listAccessories(ctx, ctx.query),
  })
  .route({
    method: 'post',
    path: '/',
    operationId: 'createAccessory',
    summary: 'Add an item to the price list',
    permission: P.accessoriesManage,
    body: AccessoryCreate,
    response: AccessorySchema,
    status: 201,
    handler: (ctx) => svc.createAccessory(ctx, ctx.body),
  })
  .route({
    method: 'patch',
    path: '/:id',
    operationId: 'updateAccessory',
    summary: 'Change a price, a name, or take an item off the list',
    permission: P.accessoriesManage,
    params: IdParam,
    body: AccessoryUpdate,
    response: AccessorySchema,
    handler: (ctx) => svc.updateAccessory(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/stock',
    operationId: 'listAccessoryStock',
    summary: 'The stock received for an accessory (Managers, Store Manager)',
    permission: P.accessoriesManage,
    params: IdParam,
    response: AccessoryStockEntries,
    handler: (ctx) => svc.listAccessoryStock(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/stock',
    operationId: 'addAccessoryStock',
    summary: 'Add accessories received into stock, or correct it (Managers, Store Manager)',
    permission: P.accessoriesManage,
    params: IdParam,
    body: AccessoryStockCreate,
    response: AccessoryStockResult,
    status: 201,
    handler: (ctx) => svc.addAccessoryStock(ctx, ctx.params.id, ctx.body),
  });
const customerLookupActions = new ApiRouter('/sales/customer-lookup', 'CustomerLookup').route({
  method: 'get',
  path: '/',
  operationId: 'lookupCustomers',
  summary: 'Find a customer in the leads and sales orders (to fill a voucher)',
  permission: [...ACCESSORY_USERS, P.ppfCreate, P.ppfViewAll, P.ppfSlots],
  query: CustomerLookupQuery,
  response: CustomerLookupSchema,
  handler: (ctx) => svc.lookupCustomers(ctx, ctx.query),
});
const accessoryVoucherActions = new ApiRouter('/sales/accessory-vouchers', 'AccessoryVoucher')
  .route({
    method: 'get',
    path: '/',
    operationId: 'listAccessoryVouchers',
    summary: 'Accessories vouchers: your own, or all for the Managers',
    permission: ACCESSORY_USERS,
    query: AccessoryVoucherListQuery,
    response: AccessoryVouchersSchema,
    handler: (ctx) => svc.listAccessoryVouchers(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/:id',
    operationId: 'getAccessoryVoucher',
    summary: 'One accessories voucher',
    permission: ACCESSORY_USERS,
    params: IdParam,
    response: AccessoryVoucherSchema,
    handler: (ctx) => svc.getAccessoryVoucher(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/',
    operationId: 'createAccessoryVoucher',
    summary: 'Issue an accessories voucher',
    permission: P.accessoriesCreate,
    body: AccessoryVoucherCreate,
    response: AccessoryVoucherSchema,
    status: 201,
    handler: (ctx) => svc.createAccessoryVoucher(ctx, ctx.body),
  })
  .route({
    method: 'patch',
    path: '/:id',
    operationId: 'updateAccessoryVoucher',
    summary: 'Correct an accessories voucher',
    permission: [P.accessoriesCreate, P.accessoriesManage],
    params: IdParam,
    body: AccessoryVoucherUpdate,
    response: AccessoryVoucherSchema,
    handler: (ctx) => svc.updateAccessoryVoucher(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/convert',
    operationId: 'convertAccessoryEstimate',
    summary: 'Convert an accessories estimate to a voucher (the deal is confirmed)',
    permission: [P.accessoriesCreate, P.accessoriesManage],
    params: IdParam,
    body: AccessoryConvertBody,
    response: AccessoryVoucherSchema,
    handler: (ctx) => svc.convertAccessoryEstimate(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/payments',
    operationId: 'addAccessoryPayment',
    summary: 'Record a payment received on a voucher',
    permission: [P.accessoriesCreate, P.accessoriesManage],
    params: IdParam,
    body: AccessoryPaymentCreate,
    response: AccessoryVoucherSchema,
    status: 201,
    handler: (ctx) => svc.addAccessoryPayment(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'delete',
    path: '/:id/payments/:paymentId',
    operationId: 'removeAccessoryPayment',
    summary: 'Remove a payment recorded by mistake (Managers)',
    permission: P.accessoriesManage,
    params: AccessoryPaymentParams,
    response: AccessoryVoucherSchema,
    handler: (ctx) => svc.removeAccessoryPayment(ctx, ctx.params.id, ctx.params.paymentId),
  });

// ---- Leave applications (every member of the sales department; the AM / Manager decide) ----
const LEAVE_USERS = [P.leaveApply, P.leaveApprove];
const leaveActions = new ApiRouter('/sales/leave', 'LeaveApplication')
  .route({
    method: 'get',
    path: '/',
    operationId: 'listLeaveApplications',
    summary: "Leave applications: your own, and (Assistant Manager / Manager) the team's",
    permission: LEAVE_USERS,
    query: LeaveListQuery,
    response: LeavePageSchema,
    handler: (ctx) => svc.listLeave(ctx, ctx.query),
  })
  .route({
    method: 'post',
    path: '/',
    operationId: 'applyForLeave',
    summary: 'Apply for sick / emergency leave (the Assistant Manager / Manager are notified)',
    permission: P.leaveApply,
    body: LeaveApplicationCreate,
    response: LeaveApplicationSchema,
    status: 201,
    handler: (ctx) => svc.applyForLeave(ctx, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id',
    operationId: 'getLeaveApplication',
    summary: 'One leave application',
    permission: LEAVE_USERS,
    params: IdParam,
    response: LeaveApplicationSchema,
    handler: (ctx) => svc.getLeave(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/decision',
    operationId: 'decideLeaveApplication',
    summary: 'Assistant Manager / Manager: approve or reject (the employee is notified)',
    permission: P.leaveApprove,
    params: IdParam,
    body: LeaveDecisionBody,
    response: LeaveApplicationSchema,
    handler: (ctx) => svc.decideLeave(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/document',
    operationId: 'getLeaveDocument',
    summary: "What the printed leave form shows (the application and the dealership's leave format)",
    permission: LEAVE_USERS,
    params: IdParam,
    response: LeaveDocumentSchema,
    handler: (ctx) => svc.leaveDocument(ctx, ctx.params.id),
  });

const commissionActions = new ApiRouter('/sales/commission', 'Commission')
  .route({
    method: 'get',
    path: '/',
    operationId: 'listCommission',
    summary: 'The commission earned on cars (by the day the invoice was received), its rates, and what is received',
    permission: P.commissionView,
    query: CommissionListQuery,
    response: CommissionListSchema,
    handler: (ctx) => svc.listCommission(ctx, ctx.query),
  })
  .route({
    method: 'post',
    path: '/receive-month',
    operationId: 'receiveCommissionMonth',
    summary: 'System Admin: mark every pending commission earned in a month as received',
    permission: P.commissionManage,
    body: CommissionReceiveMonthBody,
    response: CommissionReceiveMonthResult,
    handler: (ctx) => svc.receiveCommissionMonth(ctx, ctx.body),
  })
  .route({
    method: 'put',
    path: '/rates',
    operationId: 'setCommissionRate',
    summary: 'System Admin: set the commission of a model',
    permission: P.commissionManage,
    body: CommissionRateBody,
    response: CommissionListSchema,
    handler: (ctx) => svc.setCommissionRate(ctx, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/receive',
    operationId: 'receiveCommission',
    summary: "System Admin: mark one car's commission as received",
    permission: P.commissionManage,
    params: IdParam,
    body: CommissionReceiveBody,
    response: z.object({ id: z.number() }),
    handler: async (ctx) => {
      const r = await svc.receiveCommission(ctx, ctx.params.id, ctx.body);
      return { id: r.id };
    },
  })
  .route({
    method: 'post',
    path: '/:id/undo',
    operationId: 'undoCommissionReceived',
    summary: 'System Admin: a commission marked received by mistake goes back to pending',
    permission: P.commissionManage,
    params: IdParam,
    response: z.object({ id: z.number() }),
    handler: async (ctx) => {
      const r = await svc.undoCommission(ctx, ctx.params.id);
      return { id: r.id };
    },
  });

const emiActions = new ApiRouter('/sales/emi', 'EMI')
  .route({
    method: 'get',
    path: '/plans',
    operationId: 'listEmiPlans',
    summary: 'The EMI (Easy Drive) plans of the dealership, per model',
    permission: [...LEAD_VIEWERS, P.ordersViewAll, P.emiManage],
    query: EmiPlanListQuery,
    response: EmiPlansSchema,
    handler: (ctx) => svc.listEmiPlans(ctx, ctx.query),
  })
  .route({
    method: 'post',
    path: '/plans',
    operationId: 'createEmiPlan',
    summary: 'Sales Admin / Manager: add an EMI plan',
    permission: P.emiManage,
    body: EmiPlanCreate,
    response: EmiPlanSchema,
    status: 201,
    handler: (ctx) => svc.createEmiPlan(ctx, ctx.body),
  })
  .route({
    method: 'patch',
    path: '/plans/:id',
    operationId: 'updateEmiPlan',
    summary: 'Sales Admin / Manager: change an EMI plan (orders already on it keep their terms)',
    permission: P.emiManage,
    params: IdParam,
    body: EmiPlanUpdate,
    response: EmiPlanSchema,
    handler: (ctx) => svc.updateEmiPlan(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/orders',
    operationId: 'listEmiOrders',
    summary: 'Every EMI order with its cheques, and the EMI report (orders per plan, received, outstanding, due this month)',
    permission: P.emiManage,
    query: EmiOrdersQuery,
    response: EmiOrdersSchema,
    handler: (ctx) => svc.listEmiOrders(ctx, ctx.query),
  });

const cancellationActions = new ApiRouter('/sales/cancellations', 'Cancellation').route({
  method: 'get',
  path: '/',
  operationId: 'listCancellations',
  summary: 'Cancelled orders (a salesperson: their own customers\') with the refund status',
  permission: [P.ordersViewAll, P.ordersViewOwn],
  query: CancellationListQuery,
  response: CancellationListSchema,
  handler: (ctx) => svc.listCancellations(ctx, ctx.query),
});

export const salesRouters = [
  emiActions,
  commissionActions,
  ppfCommissionRoutes,
  referrerRoutes,
  cancellationActions,
  leaveActions,
  dashboardActions,
  deliveryPipelineActions,
  deliveryReportActions,
  leadActions,
  teamActions,
  orderActions,
  deliveryActions,
  deliveryDocumentActions,
  stockActions,
  quotationActions,
  templateActions,
  variantActions,
  ppfActions,
  ppfSlotActions,
  accessoryActions,
  accessoryVoucherActions,
  customerLookupActions,
  buildEntityRouter(leadEntity, svc.leads).router,
  buildEntityRouter(salesOrderEntity, svc.orders).router,
  buildEntityRouter(deliveryEntity, svc.deliveries).router,
  buildEntityRouter(stockVehicleEntity, svc.stock).router,
  buildEntityRouter(quotationEntity, svc.quotations).router,
  buildEntityRouter(ppfFormEntity, svc.ppfForms).router,
  buildEntityRouter(vehicleVariantEntity, svc.variants).router,
];
