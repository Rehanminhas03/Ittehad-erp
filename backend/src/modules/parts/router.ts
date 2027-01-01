import { buildEntityRouter } from '../../entity/buildEntityRouter';
import { buildLineRouter } from '../../entity/lines';
import { ApiRouter } from '../../http/apiRouter';
import { PageQuery, pageSchema } from '../../lib/pagination';
import { IdParam, IdQuery, z } from '../../lib/zod';
import {
  adjustments,
  goodsReceiptEntity,
  goodsReceipts,
  partEntity,
  parts,
  partsRequestEntity,
  partsRequests,
  purchaseOrderEntity,
  purchaseOrders,
  stockAdjustmentEntity,
  stockItemEntity,
  stockItems,
  stockTransferEntity,
  suppliers,
  supplierEntity,
  transfers,
} from './entities';
import { PartsPerm as P } from './permissions';
import * as returns from './returns';
import {
  DirectIssueBody,
  DirectIssueResultSchema,
  DirectReceiveBody,
  AssignModelsBody,
  EarlierSalesQuery,
  EarlierSalesSchema,
  AssignModelsResultSchema,
  InventoryPageSchema,
  InventoryQuery,
  ManagePartCreate,
  ManagePartUpdate,
  OpenJobCardQuery,
  OpenJobCardSchema,
  DailySalesQuery,
  DailySalesRowSchema,
  StoreJobCardSchema,
  PartPrefixQuery,
  PartVehicleModelSchema,
  PartPrefixSchema,
  PartSchema,
  PriceChangeBody,
  SaleReportQuery,
  PurchaseReportQuery,
  InOutReportQuery,
  InOutReportSchema,
  PurchaseReportSchema,
  SaleReportRowSchema,
  PriceChangeResultSchema,
  PartRemovedSchema,
  GoodsReceiptLineSchema,
  GoodsReceiptSchema,
  IssueBody,
  MonthlyReportQuery,
  MonthlyReportSchema,
  PartImportBody,
  PartImportResultSchema,
  PartsRequestCreate,
  PartsReturnCreate,
  PartsRequestLineSchema,
  PartsRequestRemarkBody,
  PartsRequestSchema,
  ReceiveBody,
  StockMovementQuery,
  StockSettingsBody,
  StockSettingsResultSchema,
  StockMovementSchema,
  StockSheetQuery,
  StockSheetRowSchema,
} from './schemas';
import * as svc from './service';
import * as store from './store';
import { purchaseReport } from './purchaseReport';
import { inOutReport } from './inOutReport';

const RequestRead = PartsRequestSchema.extend({ availableActions: z.array(z.string()) });

const poActions = new ApiRouter('/parts/purchase-orders', 'PurchaseOrder').route({
  method: 'post',
  path: '/:id/receipts',
  operationId: 'receiveGoods',
  summary: 'Receive goods against an approved purchase order (creates the GRN, posts stock)',
  permission: P.receiptsCreate,
  params: IdParam,
  body: ReceiveBody,
  response: GoodsReceiptSchema,
  status: 201,
  handler: (ctx) => svc.receiveGoods(ctx, ctx.params.id, ctx.body),
});

const grnActions = new ApiRouter('/parts/goods-receipts', 'GoodsReceipt').route({
  method: 'get',
  path: '/:id/lines',
  operationId: 'listGoodsReceiptLines',
  summary: 'Lines of a goods receipt (bounded)',
  permission: P.receiptsView,
  params: IdParam,
  response: z.array(GoodsReceiptLineSchema),
  handler: (ctx) => svc.goodsReceiptLines(ctx, ctx.params.id),
});

const storeDesk = new ApiRouter('/parts/store', 'Store')
  .route({
    method: 'post',
    path: '/receive',
    operationId: 'receiveStock',
    summary: 'Receive parts from head office with their prices, without a purchase order (creates the GRN, posts stock)',
    permission: P.receiptsCreate,
    body: DirectReceiveBody,
    response: GoodsReceiptSchema,
    status: 201,
    handler: (ctx) => svc.receiveDirect(ctx, ctx.body),
  })
  .route({
    method: 'post',
    path: '/issue',
    operationId: 'issueStock',
    summary: 'Issue parts against a repair order / job card number (or take unused parts back)',
    permission: P.issuesCreate,
    body: DirectIssueBody,
    response: DirectIssueResultSchema,
    status: 201,
    handler: (ctx) => store.issueDirect(ctx, ctx.body),
  })
  .route({
    method: 'post',
    path: '/import-parts',
    operationId: 'importParts',
    summary: 'Paste a price list from Excel: adds new parts, updates known ones',
    permission: P.catalogManage,
    body: PartImportBody,
    response: PartImportResultSchema,
    handler: (ctx) => svc.importParts(ctx, ctx.body),
  })
  .route({
    method: 'post',
    path: '/parts',
    operationId: 'addPart',
    summary: 'Store manager: add a new part to the catalogue (of your own brand)',
    permission: P.catalogManage,
    body: ManagePartCreate,
    response: PartSchema,
    status: 201,
    handler: async (ctx) => (await store.createManagedPart(ctx, ctx.body)) as never,
  })
  .route({
    method: 'patch',
    path: '/parts/:id',
    operationId: 'changePart',
    summary: 'Store manager: change a part number, name, category or price',
    permission: P.catalogManage,
    params: IdParam,
    body: ManagePartUpdate,
    response: PartSchema,
    handler: async (ctx) => (await store.updateManagedPart(ctx, ctx.params.id, ctx.body)) as never,
  })
  .route({
    method: 'delete',
    path: '/parts/:id',
    operationId: 'removePart',
    summary: 'Store manager: delete an item (one that was never used is deleted; one with stock or history is taken off the catalogue, its history kept)',
    permission: P.catalogManage,
    params: IdParam,
    response: PartRemovedSchema,
    handler: (ctx) => store.removeManagedPart(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/price-change',
    operationId: 'changePrices',
    summary: 'Store manager: raise or lower the prices of a brand (or one category) by a percentage',
    permission: P.catalogManage,
    body: PriceChangeBody,
    response: PriceChangeResultSchema,
    handler: (ctx) => store.changePrices(ctx, ctx.body),
  })
  .route({
    method: 'get',
    path: '/vehicle-models',
    operationId: 'listPartVehicleModels',
    summary: 'The vehicle models of a brand (for the Vehicle filter of the price list and stock)',
    permission: P.catalogView,
    query: z.object({ brand: z.string().max(60).optional() }),
    response: z.array(PartVehicleModelSchema),
    handler: (ctx) => store.partVehicleModels(ctx, ctx.query.brand),
  })
  .route({
    method: 'get',
    path: '/part-prefixes',
    operationId: 'listPartPrefixes',
    summary: 'Store manager: parts grouped by the start of the part code, with their vehicle models',
    permission: P.catalogManage,
    query: PartPrefixQuery,
    response: z.array(PartPrefixSchema),
    handler: (ctx) => store.partPrefixes(ctx, ctx.query),
  })
  .route({
    method: 'post',
    path: '/assign-models',
    operationId: 'assignPartModels',
    summary: 'Store manager: set the vehicle models of all parts whose code starts with a prefix',
    permission: P.catalogManage,
    body: AssignModelsBody,
    response: AssignModelsResultSchema,
    handler: (ctx) => store.assignModels(ctx, ctx.body),
  })
  .route({
    method: 'get',
    path: '/open-job-cards',
    operationId: 'listOpenJobCards',
    summary: 'Open job cards of a dealership (to issue parts to), with the vehicle registration / chassis',
    permission: P.issuesCreate,
    query: OpenJobCardQuery,
    response: z.array(OpenJobCardSchema),
    handler: (ctx) => store.openJobCards(ctx, ctx.query.dealershipId),
  })
  .route({
    method: 'get',
    path: '/daily-sales',
    operationId: 'getDailySales',
    summary: 'Daily sales report: invoiced per day and service advisor as labour, parts, accessories and lubricants',
    permission: [P.stockView, 'service.job_cards.view', 'accounts.invoices.view', 'accounts.reports.view'],
    query: DailySalesQuery,
    response: z.array(DailySalesRowSchema),
    handler: (ctx) => store.dailySales(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/open-job-cards/:id',
    operationId: 'getStoreJobCard',
    summary: "An open job card as the store sees it: customer, car, the customer's voice, and the lines the workshop added",
    permission: P.issuesCreate,
    params: IdParam,
    response: StoreJobCardSchema,
    handler: (ctx) => store.storeJobCard(ctx, ctx.params.id),
  })
  .route({
    method: 'get',
    path: '/inventory',
    operationId: 'getInventory',
    summary: 'Every part with its stock now and what came in / went out this month',
    permission: P.stockView,
    query: PageQuery.extend(InventoryQuery.shape),
    response: InventoryPageSchema,
    handler: (ctx) => {
      const { page, pageSize, sort, q, ...filters } = ctx.query;
      return store.inventory(ctx, { page, pageSize, sort, q }, filters);
    },
  })
  .route({
    method: 'put',
    path: '/stock-settings',
    operationId: 'setStockSettings',
    summary: 'Store manager: set the bin location and the reorder level of a part in a store',
    permission: P.stockManage,
    body: StockSettingsBody,
    response: StockSettingsResultSchema,
    handler: (ctx) => store.setStockSettings(ctx, ctx.body),
  })
  .route({
    method: 'get',
    path: '/categories',
    operationId: 'listPartCategories',
    summary: 'Part categories (of a brand)',
    permission: P.catalogView,
    query: z.object({ brand: z.string().max(60).optional() }),
    response: z.array(z.string()),
    handler: (ctx) => store.partCategories(ctx, ctx.query.brand),
  })
  .route({
    method: 'get',
    path: '/monthly-report',
    operationId: 'getPartsMonthlyReport',
    summary: 'Parts in and out per month: at cost, at the price charged (revenue) and the margin',
    permission: P.stockView,
    query: MonthlyReportQuery,
    response: MonthlyReportSchema,
    handler: (ctx) => svc.monthlyReport(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/in-out-report',
    operationId: 'getPartsInOutReport',
    summary: 'Parts in and out of the store in a period: pieces and cost in, pieces and cost out, and the price charged for what went out',
    permission: P.stockView,
    query: InOutReportQuery,
    response: InOutReportSchema,
    handler: (ctx) => inOutReport(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/purchase-report',
    operationId: 'getPartsPurchaseReport',
    summary: 'Purchase report: parts ordered and received in a period with their cost (weighted average) and every receipt as the price history',
    permission: P.stockView,
    query: PurchaseReportQuery,
    response: PurchaseReportSchema,
    handler: (ctx) => purchaseReport(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/earlier-sales',
    operationId: 'getEarlierSales',
    summary: 'Sales recorded before the system (the store sale report sheet), by invoice number',
    permission: P.stockView,
    query: EarlierSalesQuery,
    response: EarlierSalesSchema,
    handler: (ctx) => store.earlierSales(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/sale-report',
    operationId: 'getPartsSaleReport',
    summary: 'Every part issued (or taken back) in a period: RO / job card, invoice, part, quantity, price, remarks, cost',
    permission: P.stockView,
    query: SaleReportQuery,
    response: z.array(SaleReportRowSchema),
    handler: (ctx) => store.saleReport(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/stock-sheet',
    operationId: 'getStockSheet',
    summary: 'What is in the store now: quantity, cost and value per part and branch',
    permission: P.stockView,
    query: StockSheetQuery,
    response: z.array(StockSheetRowSchema),
    handler: (ctx) => svc.stockSheet(ctx, ctx.query),
  });

const movements = new ApiRouter('/parts/movements', 'StockMovement').route({
  method: 'get',
  path: '/',
  operationId: 'listStockMovements',
  summary: 'Stock ledger (append-only) within your scope',
  permission: P.stockView,
  query: PageQuery.extend(StockMovementQuery.shape),
  response: pageSchema(StockMovementSchema, 'StockMovementPage'),
  handler: (ctx) => {
    const { page, pageSize, sort, q, ...filters } = ctx.query;
    return svc.listMovements(ctx, { page, pageSize, sort, q }, filters);
  },
});

const requestActions = new ApiRouter('/parts/requests', 'PartsRequest')
  .route({
    method: 'post',
    path: '/returns',
    operationId: 'createPartsReturn',
    summary: 'Send parts issued to a job card back to the store (the parts desk accepts them into stock)',
    permission: P.requestsCreate,
    body: PartsReturnCreate,
    response: RequestRead,
    status: 201,
    handler: (ctx) => returns.createPartsReturn(ctx, ctx.body),
  })
  .route({
    method: 'get',
    path: '/returns/pending',
    operationId: 'listPendingPartReturns',
    summary: 'Parts on a job card that are waiting to be returned (part number to quantity)',
    permission: P.requestsView,
    query: z.object({ jobCardId: IdQuery }),
    response: z.record(z.string(), z.string()),
    handler: (ctx) => returns.pendingReturnQuantities(ctx, ctx.query.jobCardId),
  })
  .route({
    method: 'post',
    path: '/',
    operationId: 'createPartsRequest',
    summary: 'Request parts for a job card from a store branch',
    permission: P.requestsCreate,
    body: PartsRequestCreate,
    response: RequestRead,
    status: 201,
    handler: (ctx) => svc.createPartsRequest(ctx, ctx.body, { refuseWaiting: true }),
  })
  .route({
    method: 'get',
    path: '/:id/lines',
    operationId: 'listPartsRequestLines',
    summary: 'Request lines with the store on-hand quantity (bounded)',
    permission: P.requestsView,
    params: IdParam,
    response: z.array(PartsRequestLineSchema),
    handler: (ctx) => svc.partsRequestLines(ctx, ctx.params.id),
  })
  .route({
    method: 'put',
    path: '/:id/remark',
    operationId: 'setPartsRequestLineRemark',
    summary: "The store's remark on a requested part it cannot give yet (e.g. not in stock, available in 3-4 days)",
    permission: P.issuesCreate,
    params: IdParam,
    body: PartsRequestRemarkBody,
    response: z.object({ lineId: z.number().int(), storeRemark: z.string().nullable() }),
    handler: (ctx) => svc.setRequestLineRemark(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/issue',
    operationId: 'issueParts',
    summary: 'Issue parts to the job card (stock out at average cost)',
    permission: P.issuesCreate,
    params: IdParam,
    body: IssueBody,
    response: z.array(PartsRequestLineSchema),
    handler: (ctx) => svc.issueParts(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/return',
    operationId: 'returnParts',
    summary: 'Return unused parts from the job card to stock',
    permission: P.issuesCreate,
    params: IdParam,
    body: IssueBody,
    response: z.array(PartsRequestLineSchema),
    handler: (ctx) => svc.returnParts(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'post',
    path: '/:id/accept',
    operationId: 'acceptIssuedParts',
    summary: 'The workshop accepts the parts the store has given for this request',
    permission: P.requestsCreate,
    params: IdParam,
    response: z.array(PartsRequestLineSchema),
    handler: (ctx) => svc.acceptIssued(ctx, ctx.params.id),
  });

export const partsRouters = [
  storeDesk,
  poActions,
  grnActions,
  movements,
  requestActions,
  buildEntityRouter(partEntity, parts).router,
  buildEntityRouter(supplierEntity, suppliers).router,
  buildLineRouter(svc.purchaseOrderLines.config, svc.purchaseOrderLines).router,
  buildEntityRouter(purchaseOrderEntity, purchaseOrders).router,
  buildEntityRouter(goodsReceiptEntity, goodsReceipts).router,
  buildEntityRouter(stockItemEntity, stockItems).router,
  buildEntityRouter(partsRequestEntity, partsRequests).router,
  buildLineRouter(svc.transferLines.config, svc.transferLines).router,
  buildEntityRouter(stockTransferEntity, transfers).router,
  buildLineRouter(svc.adjustmentLines.config, svc.adjustmentLines).router,
  buildEntityRouter(stockAdjustmentEntity, adjustments).router,
];
