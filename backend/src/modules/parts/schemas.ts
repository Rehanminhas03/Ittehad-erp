import { DiscountPercent, Id, Money, Timestamp, z } from '../../lib/zod';
import { ADJUSTMENT_STATES, MOVEMENT_TYPES, PO_STATES, REQUEST_STATES, TRANSFER_STATES, UOMS } from './models';
import { DEFAULT_PART_CATEGORY, PART_CATEGORIES } from './categories';

const optionalText = (max = 200) => z.string().trim().max(max).nullish();
const decimal = (v: string) => /^-?\d{1,9}(\.\d{1,2})?$/.test(v);
export const Quantity = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => decimal(v) && Number(v) > 0, 'Quantity must be greater than 0 (up to 2 decimals)')
  .openapi({ type: 'string', example: '2' });
/** Signed, non-zero (adjustments). */
export const SignedQuantity = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => decimal(v) && Number(v) !== 0, 'Quantity must be non-zero, e.g. 2 or -1 (up to 2 decimals)')
  .openapi({ type: 'string', example: '-1' });
const PartNo = z.string().trim().min(2).max(60);
/** Counter sale customer's CNIC (optional), typed with or without dashes; kept as its 13 digits. '' is none. */
const CounterCnic = z
  .string()
  .trim()
  .max(25)
  .refine((v) => v === '' || (/^[\d\s-]+$/.test(v) && v.replace(/\D/g, '').length === 13), 'CNIC must be 13 digits, e.g. 35202-1234567-1')
  .transform((v) => v.replace(/\D/g, '') || null)
  .nullish();
/** Counter sale customer's NTN (optional): 7 or 8 digits, or the 13-digit CNIC used as the NTN; dashes are allowed. */
const CounterNtn = z
  .string()
  .trim()
  .max(25)
  .refine((v) => v === '' || /^(\d{7,8}|\d{13})$/.test(v.replace(/[\s-]/g, '')), 'NTN must be 7 or 8 digits, or a 13-digit CNIC')
  .nullish();

// ---- Catalogue & suppliers ---------------------------------------------------------------
export const PartSchema = z.object({
  id: Id,
  partNo: z.string(),
  description: z.string(),
  brand: z.string().nullable(),
  category: z.string().nullable(),
  uom: z.enum(UOMS),
  sellingPrice: z.string(),
  /** The price received from the company (head office); null until known. */
  purchasePrice: z.string().nullable().optional(),
  /** The vehicle models the part fits (ids); empty: not assigned to a model. */
  modelIds: z.array(z.number().int()).default([]),
  isActive: z.boolean(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
const PartCategoryEnum = z.enum(PART_CATEGORIES, { error: "Choose the category: Lubricants, Mechanical, Body shop or Accessories" });
const partFields = {
  partNo: PartNo,
  description: z.string().trim().min(2).max(200),
  brand: optionalText(60),
  category: PartCategoryEnum.nullish(),
  uom: z.enum(UOMS).default('each'),
  sellingPrice: Money,
  isActive: z.boolean().optional(),
};
export const PartCreate = z.object(partFields).openapi('PartCreate');
export const PartUpdate = z.object({ ...partFields, uom: z.enum(UOMS) }).omit({ partNo: true }).partial().openapi('PartUpdate');

export const SupplierSchema = z.object({
  id: Id,
  dealershipId: Id,
  code: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  ntn: z.string().nullable(),
  address: z.string().nullable(),
  paymentTermsDays: z.number().int(),
  isActive: z.boolean(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
const supplierFields = {
  code: z.string().trim().toUpperCase().min(2).max(20).regex(/^[A-Z0-9_-]+$/, 'Letters, digits, - and _ only'),
  name: z.string().trim().min(2).max(120),
  phone: optionalText(30),
  email: z.email().nullish().or(z.literal('').transform(() => null)),
  ntn: optionalText(30),
  address: optionalText(300),
  paymentTermsDays: z.number().int().min(0).max(365).default(30),
  isActive: z.boolean().optional(),
};
export const SupplierCreate = z.object({ dealershipId: Id, ...supplierFields }).openapi('SupplierCreate');
export const SupplierUpdate = z
  .object({ ...supplierFields, paymentTermsDays: z.number().int().min(0).max(365) })
  .omit({ code: true })
  .partial()
  .openapi('SupplierUpdate');

// ---- Purchase orders -------------------------------------------------------------------------
export const PurchaseOrderSchema = z.object({
  id: Id,
  poNo: z.string(),
  dealershipId: Id,
  branchId: Id,
  branchName: z.string().nullable().optional(),
  legalEntityId: Id.nullable(),
  accountingEntityId: Id.nullable(),
  supplierId: Id,
  supplierName: z.string().nullable().optional(),
  /** The supplier's own PO number (e.g. United Motors' PO no.). */
  supplierPoNo: z.string().nullable(),
  orderDate: z.string(),
  expectedDate: z.string().nullable(),
  totalAmount: z.string(),
  notes: z.string().nullable(),
  status: z.enum(PO_STATES),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export const PurchaseOrderCreate = z
  .object({
    dealershipId: Id,
    branchId: Id,
    supplierId: Id,
    supplierPoNo: optionalText(60),
    orderDate: z.iso.date().optional(),
    expectedDate: z.iso.date().nullish(),
    notes: optionalText(2000),
  })
  .openapi('PurchaseOrderCreate');
export const PurchaseOrderUpdate = z
  .object({ supplierId: Id, supplierPoNo: optionalText(60), expectedDate: z.iso.date().nullish(), notes: optionalText(2000) })
  .partial()
  .openapi('PurchaseOrderUpdate');

export const PurchaseOrderLineSchema = z.object({
  id: Id,
  purchaseOrderId: Id,
  partId: Id,
  partNo: z.string(),
  description: z.string(),
  quantity: z.string(),
  unitPrice: z.string(),
  amount: z.string(),
  receivedQty: z.string(),
  /** Part, accessory or lubricant (taken from the part): the order and the invoice keep them apart. */
  itemType: z.enum(['part', 'accessory', 'lubricant']),
});
export const PurchaseOrderLineCreate = z
  .object({ partNo: PartNo, quantity: Quantity, unitPrice: Money, description: z.string().optional(), itemType: z.enum(['part', 'accessory', 'lubricant']).optional() })
  .openapi('PurchaseOrderLineCreate');
export const PurchaseOrderLineUpdate = z
  .object({ quantity: Quantity, unitPrice: Money, partNo: PartNo.optional(), description: z.string().optional() })
  .partial()
  .openapi('PurchaseOrderLineUpdate');

// ---- Goods receipts ------------------------------------------------------------------------
export const GoodsReceiptSchema = z.object({
  id: Id,
  grnNo: z.string(),
  dealershipId: Id,
  branchId: Id,
  purchaseOrderId: Id.nullable(),
  poNo: z.string().nullable().optional(),
  supplierId: Id,
  supplierName: z.string().nullable().optional(),
  supplierInvoiceNo: z.string().nullable(),
  receivedDate: z.string(),
  totalCost: z.string(),
  notes: z.string().nullable(),
  receivedById: Id,
  receivedByName: z.string().nullable().optional(),
  createdAt: Timestamp,
});
export const GoodsReceiptLineSchema = z
  .object({ id: Id, purchaseOrderLineId: Id.nullable(), partId: Id, partNo: z.string(), description: z.string(), quantity: z.string(), unitCost: z.string(), amount: z.string() })
  .openapi('GoodsReceiptLine');
export const ReceiveBody = z
  .object({
    receivedDate: z.iso.date().optional(),
    supplierInvoiceNo: optionalText(60),
    notes: optionalText(2000),
    lines: z.array(z.object({ lineId: Id, quantity: Quantity })).min(1).max(200),
  })
  .openapi('ReceiveGoodsRequest');

/** Stock received straight from head office (a challan / invoice), without a purchase order. */
export const DirectReceiveBody = z
  .object({
    dealershipId: Id,
    branchId: Id,
    supplierId: Id,
    receivedDate: z.iso.date().optional(),
    supplierInvoiceNo: optionalText(60),
    notes: optionalText(2000),
    /** The vehicle models these parts are for: added to each part received (parts already marked for other models keep them). */
    modelIds: z.array(Id).max(10).optional(),
    lines: z
      .array(
        z.object({
          partNo: PartNo,
          quantity: Quantity,
          unitCost: Money,
          /** A part that is not in the catalogue yet: it is added (for the dealership's brand, fitting the vehicles chosen) as it is received. */
          newPart: z.object({ description: z.string().trim().min(2).max(200), category: PartCategoryEnum.default(DEFAULT_PART_CATEGORY), sellingPrice: Money }).optional(),
        }),
      )
      .min(1)
      .max(200),
  })
  .openapi('DirectReceiveRequest');

/** Parts out of the store against a repair order (RO) / job card number, or back in when unused. */
export const DirectIssueBody = z
  .object({
    dealershipId: Id,
    branchId: Id,
    kind: z.enum(['issue', 'return']).default('issue'),
    /** An open job card of the workshop (its number and vehicle are taken from it), or a typed repair order number. */
    jobCardId: Id.optional(),
    referenceNo: z.string().trim().max(40).optional(),
    vehicleRef: optionalText(60),
    /** The customer invoice the parts are billed on. */
    invoiceNo: optionalText(40),
    /** Remarks, e.g. "3% discount on this RO", "Campaign". */
    notes: optionalText(500),
    /** Parts sold over the counter (no job card / repair order): an invoice is made for the customer and goes to Accounts. */
    counterSale: z.boolean().optional(),
    /** Counter sale customer: a mobile finds or adds the customer (then the name is needed); empty is a walk-in customer. */
    customerMobile: optionalText(30),
    customerName: optionalText(120),
    /** Counter sale customer's CNIC, NTN and address (kept on the customer; the invoice prints them). */
    customerCnic: CounterCnic,
    customerNtn: CounterNtn,
    customerAddress: optionalText(300),
    lines: z.array(z.object({ partNo: PartNo, quantity: Quantity, unitPrice: Money.refine((v) => Number(v) >= 0, 'The price cannot be negative').optional(), discountPercent: DiscountPercent.optional() })).min(1).max(100),
  })
  .openapi('DirectIssueRequest');
export const DirectIssueResultSchema = z
  .object({
    referenceNo: z.string(),
    kind: z.enum(['issue', 'return']),
    /** The invoice made for a counter sale. */
    invoiceId: z.number().int().nullable().optional(),
    invoiceNo: z.string().nullable().optional(),
    lines: z.array(z.object({ partNo: z.string(), description: z.string(), quantity: z.string(), unitCost: z.string(), unitPrice: z.string(), discountPercent: z.string(), netAmount: z.string(), balanceAfter: z.string() })),
  })
  .openapi('DirectIssueResult');

export const StockSheetQuery = z.object({
  dealershipId: z.coerce.number().int().positive().optional(),
  branchId: z.coerce.number().int().positive().optional(),
  includeZero: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});
export const StockSheetRowSchema = z
  .object({
    branchName: z.string(),
    partNo: z.string(),
    description: z.string(),
    category: z.string().nullable(),
    quantityOnHand: z.string(),
    averageCost: z.string(),
    stockValue: z.string(),
    sellingPrice: z.string(),
    saleValue: z.string(),
    binLocation: z.string().nullable(),
    reorderLevel: z.string(),
  })
  .openapi('StockSheetRow');

/** The store manager: a new part, or changes to a part's number, name, category and price. */
export const ManagePartCreate = z
  .object({
    brand: z.string().trim().min(2).max(60),
    partNo: PartNo,
    description: z.string().trim().min(2).max(200),
    category: PartCategoryEnum.default(DEFAULT_PART_CATEGORY),
    uom: z.enum(UOMS).default('each'),
    sellingPrice: Money,
    purchasePrice: Money.nullish(),
    modelIds: z.array(Id).max(10).optional(),
  })
  .openapi('ManagePartCreate');
export const ManagePartUpdate = z
  .object({
    partNo: PartNo,
    description: z.string().trim().min(2).max(200),
    category: PartCategoryEnum.default(DEFAULT_PART_CATEGORY),
    uom: z.enum(UOMS),
    sellingPrice: Money,
    purchasePrice: Money.nullable(),
    isActive: z.boolean(),
    modelIds: z.array(Id).max(10),
  })
  .partial()
  .openapi('ManagePartUpdate');
/** A vehicle model of a brand, for the "Vehicle" filter (the store staff need not see the master data). */
export const PartVehicleModelSchema = z.object({ id: Id, brand: z.string(), name: z.string() }).openapi('PartVehicleModel');

/** Parts by part-code prefix: how many, a sample, and the models they are assigned to. */
export const PartPrefixQuery = z.object({ brand: z.string().trim().min(2).max(60), length: z.coerce.number().int().min(2).max(8).default(3) });
export const PartPrefixSchema = z
  .object({ prefix: z.string(), parts: z.number().int(), assigned: z.number().int(), sample: z.string(), modelIds: z.array(z.number().int()) })
  .openapi('PartPrefix');
/** Set the vehicle models of every part of a brand whose code starts with the prefix. */
export const AssignModelsBody = z
  .object({
    brand: z.string().trim().min(2).max(60),
    prefix: z.string().trim().min(2).max(20),
    modelIds: z.array(Id).max(10),
    /** replace: exactly these models; add: also these. */
    mode: z.enum(['replace', 'add']).default('replace'),
  })
  .openapi('AssignModelsRequest');
export const AssignModelsResultSchema = z.object({ changed: z.number().int() }).openapi('AssignModelsResult');

/** Raise (+) or lower (−) every price of a brand (or one category) by a percentage. */
export const PriceChangeBody = z
  .object({
    brand: z.string().trim().min(2).max(60),
    category: PartCategoryEnum.nullish(),
    percent: z.coerce.number().min(-90).max(500).refine((v) => v !== 0, 'Enter a percentage other than 0'),
  })
  .openapi('PriceChangeRequest');
export const PriceChangeResultSchema = z.object({ changed: z.number().int() }).openapi('PriceChangeResult');
/** Deleting an item: gone for good when it was never used; otherwise taken off the catalogue (inactive), its history kept. */
export const PartRemovedSchema = z.object({ deleted: z.boolean(), deactivated: z.boolean() }).openapi('PartRemoved');

export const OpenJobCardSchema = z
  .object({
    id: Id,
    jobCardNo: z.string(),
    status: z.string(),
    registrationNo: z.string().nullable(),
    vin: z.string().nullable(),
    engineNo: z.string().nullable(),
    modelName: z.string().nullable(),
    customerName: z.string().nullable(),
    advisorName: z.string().nullable(),
    technicianName: z.string().nullable(),
    /** The total payable so far: billable lines with sales tax (parts 18%, services 5%). */
    totalAmount: z.string(),
    /** A free scheduled service: its labour is free, but parts and oil issued to it are charged to the customer. */
    freeService: z.boolean(),
    serviceLabel: z.string().nullable(),
  })
  .openapi('OpenJobCard');
/** An open job card as the store sees it: the customer, the car, the customer's voice and the work and parts asked for. */
export const StoreJobCardSchema = z
  .object({
    id: Id,
    jobCardNo: z.string(),
    status: z.string(),
    customerName: z.string().nullable(),
    vehicleLabel: z.string().nullable(),
    registrationNo: z.string().nullable(),
    vin: z.string().nullable(),
    odometerKm: z.number().int(),
    complaints: z.string().nullable(),
    advisorName: z.string().nullable(),
    freeService: z.boolean(),
    // What the printed repair order (RO) needs.
    createdAt: Timestamp,
    dealershipCode: z.string().nullable(),
    visitType: z.string(),
    customerMobile: z.string().nullable(),
    variant: z.string().nullable(),
    engineNo: z.string().nullable(),
    color: z.string().nullable(),
    lines: z.array(
      z.object({
        id: Id,
        kind: z.string(),
        description: z.string(),
        partNo: z.string().nullable(),
        quantity: z.string(),
        unitPrice: z.string(),
        amount: z.string(),
        billable: z.boolean(),
        status: z.string(),
      }),
    ),
  })
  .openapi('StoreJobCard');
/** Daily sales of the after-sales and the store: what was invoiced each day, per service advisor, split into labour, parts, accessories and lubricants. */
export const DailySalesQuery = z.object({
  dealershipId: z.coerce.number().int().positive(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export const DailySalesRowSchema = z
  .object({
    date: z.string(),
    invoiceId: z.number().int(),
    invoiceNo: z.string(),
    /** The repair order (job card) the invoice is for; empty on a counter sale. */
    roNo: z.string().nullable(),
    customerName: z.string().nullable(),
    advisorName: z.string().nullable(),
    labour: z.string(),
    parts: z.string(),
    accessories: z.string(),
    lubricants: z.string(),
    other: z.string(),
    tax: z.string(),
    total: z.string(),
    amountPaid: z.string(),
  })
  .openapi('DailySalesRow');
export const OpenJobCardQuery = z.object({ dealershipId: z.coerce.number().int().positive() });

/** Where a part sits in a store (bin / shelf) and the level at which it is low: set by the Store Manager. */
export const StockSettingsBody = z
  .object({
    partId: Id,
    branchId: Id,
    binLocation: optionalText(30),
    reorderLevel: z.union([z.string(), z.number()]).transform(String).refine((v) => decimal(v) && Number(v) >= 0, 'Reorder level must be 0 or more'),
  })
  .openapi('StockSettingsRequest');
export const StockSettingsResultSchema = z.object({ partId: Id, branchId: Id, binLocation: z.string().nullable(), reorderLevel: z.string() }).openapi('StockSettingsResult');

/** Every part with its stock now and what came in / went out this month. */
export const InventoryQuery = z.object({
  dealershipId: z.coerce.number().int().positive().optional(),
  branchId: z.coerce.number().int().positive().optional(),
  brand: z.string().max(60).optional(),
  category: z.string().max(60).optional(),
  modelId: z.coerce.number().int().positive().optional(),
  inStock: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
  lowStock: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});
export const InventoryRowSchema = z
  .object({
    partId: Id,
    partNo: z.string(),
    description: z.string(),
    brand: z.string().nullable(),
    category: z.string().nullable(),
    /** The vehicles the part is for (model ids). */
    modelIds: z.array(z.number().int()).default([]),
    sellingPrice: z.string(),
    onHand: z.string(),
    stockValue: z.string(),
    reorderLevel: z.string(),
    binLocation: z.string().nullable(),
    inThisMonth: z.string(),
    outThisMonth: z.string(),
  })
  .openapi('InventoryRow');
export const InventoryPageSchema = z
  .object({ items: z.array(InventoryRowSchema), total: z.number().int(), page: z.number().int(), pageSize: z.number().int(), stockValue: z.string(), partsInStock: z.number().int() })
  .openapi('InventoryPage');

/** The sale report: every part issued (and taken back) in a period, one line each, like the store's sale report sheet. */
export const SaleReportQuery = z.object({
  dealershipId: z.coerce.number().int().positive().optional(),
  branchId: z.coerce.number().int().positive().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export const SaleReportRowSchema = z
  .object({
    date: z.string(),
    roNo: z.string().nullable(),
    invoiceNo: z.string().nullable(),
    partNo: z.string(),
    partName: z.string(),
    quantity: z.string(),
    unitPrice: z.string(),
    discountPercent: z.string(),
    totalPrice: z.string(),
    remarks: z.string().nullable(),
    unitCost: z.string(),
    totalCost: z.string(),
    vehicle: z.string().nullable(),
    store: z.string(),
    issuedBy: z.string().nullable(),
  })
  .openapi('SaleReportRow');

/** Sales recorded before the system (the sale report sheet): by invoice number, searchable. */
export const EarlierSalesQuery = z.object({ dealershipId: z.coerce.number().int().positive().optional(), q: z.string().trim().max(60).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(500).default(50) });
export const EarlierSaleRowSchema = z
  .object({ lineNo: z.number().int(), roNo: z.string().nullable(), invoiceNo: z.string().nullable(), partNo: z.string(), partName: z.string(), quantity: z.string(), unitPrice: z.string(), totalPrice: z.string(), remarks: z.string().nullable() })
  .openapi('EarlierSaleRow');
export const EarlierSalesSchema = z
  .object({ items: z.array(EarlierSaleRowSchema), total: z.number().int(), page: z.number().int(), pageSize: z.number().int(), invoices: z.number().int(), totalAmount: z.string(), totalQuantity: z.string() })
  .openapi('EarlierSales');

/** The price list pasted from Excel: new parts are added, known ones get the new description / price. */
export const PartImportBody = z
  .object({
    brand: z.string().trim().min(2).max(60),
    rows: z
      .array(z.object({ partNo: PartNo, description: z.string().trim().min(2).max(200), sellingPrice: Money, category: PartCategoryEnum.default(DEFAULT_PART_CATEGORY) }))
      .min(1)
      .max(5000),
  })
  .openapi('PartImportRequest');
export const PartImportResultSchema = z.object({ added: z.number().int(), updated: z.number().int(), unchanged: z.number().int() }).openapi('PartImportResult');

/** Parts in and out per month, at cost and at the price list. */
export const MonthlyReportQuery = z.object({
  dealershipId: z.coerce.number().int().positive().optional(),
  branchId: z.coerce.number().int().positive().optional(),
  from: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});
const MonthlyFigures = {
  receivedCost: z.string(),
  issuedCost: z.string(),
  issuedSales: z.string(),
  returnedCost: z.string(),
  returnedSales: z.string(),
  adjustmentCost: z.string(),
  netCost: z.string(),
  netSales: z.string(),
  margin: z.string(),
};
export const MonthlyReportSchema = z
  .object({
    months: z.array(z.object({ month: z.string(), ...MonthlyFigures })),
    categories: z.array(z.object({ category: z.string(), receivedCost: z.string(), netCost: z.string(), netSales: z.string() })),
    totals: z.object(MonthlyFigures),
  })
  .openapi('PartsMonthlyReport');

// ---- Stock -------------------------------------------------------------------------------------
export const StockItemSchema = z.object({
  id: Id,
  dealershipId: Id,
  branchId: Id,
  branchName: z.string().nullable().optional(),
  partId: Id,
  partNo: z.string().nullable().optional(),
  partDescription: z.string().nullable().optional(),
  quantityOnHand: z.string(),
  averageCost: z.string(),
  binLocation: z.string().nullable(),
  reorderLevel: z.string(),
  updatedAt: Timestamp,
});
export const StockItemUpdate = z
  .object({ binLocation: optionalText(30), reorderLevel: z.union([z.string(), z.number()]).transform(String).refine((v) => decimal(v) && Number(v) >= 0, 'Reorder level must be 0 or more') })
  .partial()
  .openapi('StockItemUpdate');

export const StockMovementSchema = z
  .object({
    id: Id,
    occurredAt: Timestamp,
    branchId: Id,
    partId: Id,
    partNo: z.string(),
    type: z.enum(MOVEMENT_TYPES),
    quantity: z.string(),
    unitCost: z.string(),
    value: z.string(),
    balanceAfter: z.string(),
    averageCostAfter: z.string(),
    referenceType: z.string(),
    referenceId: Id,
    referenceNo: z.string().nullable(),
    notes: z.string().nullable(),
    actorName: z.string().nullable(),
  })
  .openapi('StockMovement');
export const StockMovementQuery = z.object({
  branchId: z.coerce.number().int().positive().optional(),
  partId: z.coerce.number().int().positive().optional(),
  type: z.enum(MOVEMENT_TYPES).optional(),
  referenceType: z.string().max(40).optional(),
  referenceId: z.coerce.number().int().positive().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

// ---- Parts requests -----------------------------------------------------------------------------
export const PartsRequestSchema = z.object({
  id: Id,
  requestNo: z.string(),
  dealershipId: Id,
  branchId: Id,
  branchName: z.string().nullable().optional(),
  jobCardId: Id,
  jobCardNo: z.string().nullable().optional(),
  requestedById: Id,
  requestedByName: z.string().nullable().optional(),
  notes: z.string().nullable(),
  /** 'request' (the workshop asks for parts) or 'return' (it sends parts back to the store). */
  kind: z.enum(['request', 'return']).optional(),
  status: z.enum(REQUEST_STATES),
  /** The store has given parts that the workshop has not yet accepted. */
  awaitingAcceptance: z.boolean().optional(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export const PartsRequestLineSchema = z
  .object({
    id: Id,
    partId: Id,
    partNo: z.string(),
    description: z.string(),
    quantity: z.string(),
    issuedQty: z.string(),
    returnedQty: z.string(),
    /** How much of what the store issued the workshop has accepted. */
    acceptedQty: z.string().optional(),
    reason: z.string().nullable().optional(),
    /** The store's remark on a part it cannot give yet (not in stock, available in 3-4 days ...). */
    storeRemark: z.string().nullable().optional(),
    discountPercent: z.string().optional(),
    onHand: z.string().nullable().optional(),
    /** The part's selling price. */
    unitPrice: z.string().optional(),
  })
  .openapi('PartsRequestLine');
export const PartsRequestRemarkBody = z.object({ lineId: Id, remark: z.string().trim().max(300).nullish() }).openapi('PartsRequestRemarkRequest');
/** The workshop sends parts issued to a job card back to the store (not used, replaced, wrong part ...). */
export const PartsReturnCreate = z
  .object({
    jobCardId: Id,
    notes: optionalText(2000),
    lines: z.array(z.object({ partNo: PartNo, quantity: Quantity, reason: z.string().trim().min(2).max(120) })).min(1).max(50),
  })
  .openapi('PartsReturnCreate');
export const PartsRequestCreate = z
  .object({
    jobCardId: Id,
    /** Store branch to issue from. */
    branchId: Id,
    notes: optionalText(2000),
    lines: z.array(z.object({ partNo: PartNo, quantity: Quantity, discountPercent: DiscountPercent.optional() })).min(1).max(50),
  })
  .openapi('PartsRequestCreate');
export const IssueBody = z
  .object({ lines: z.array(z.object({ lineId: Id, quantity: Quantity })).min(1).max(50) })
  .openapi('IssuePartsRequest');

// ---- Transfers & adjustments ---------------------------------------------------------------------
export const StockTransferSchema = z.object({
  id: Id,
  transferNo: z.string(),
  dealershipId: Id,
  branchId: Id,
  branchName: z.string().nullable().optional(),
  toBranchId: Id,
  toBranchName: z.string().nullable().optional(),
  notes: z.string().nullable(),
  dispatchedAt: Timestamp.nullable(),
  receivedAt: Timestamp.nullable(),
  status: z.enum(TRANSFER_STATES),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export const StockTransferCreate = z
  .object({ dealershipId: Id, branchId: Id, toBranchId: Id, notes: optionalText(2000) })
  .openapi('StockTransferCreate');
export const StockTransferUpdate = z.object({ notes: optionalText(2000) }).partial().openapi('StockTransferUpdate');

export const StockAdjustmentSchema = z.object({
  id: Id,
  adjustmentNo: z.string(),
  dealershipId: Id,
  branchId: Id,
  branchName: z.string().nullable().optional(),
  reason: z.enum(['count', 'damage', 'expiry', 'opening', 'other']),
  notes: z.string().nullable(),
  postedAt: Timestamp.nullable(),
  status: z.enum(ADJUSTMENT_STATES),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export const StockAdjustmentCreate = z
  .object({ dealershipId: Id, branchId: Id, reason: z.enum(['count', 'damage', 'expiry', 'opening', 'other']), notes: optionalText(2000) })
  .openapi('StockAdjustmentCreate');
export const StockAdjustmentUpdate = z
  .object({ reason: z.enum(['count', 'damage', 'expiry', 'opening', 'other']), notes: optionalText(2000) })
  .partial()
  .openapi('StockAdjustmentUpdate');

/** Transfer / adjustment lines share the document-line shape (unitPrice = cost where relevant). */
export const StockLineSchema = z.object({
  id: Id,
  partId: Id,
  partNo: z.string(),
  description: z.string(),
  quantity: z.string(),
  unitCost: z.string().nullable(),
});
export const TransferLineCreate = z.object({ partNo: PartNo, quantity: Quantity }).openapi('TransferLineCreate');
export const TransferLineUpdate = z.object({ quantity: Quantity }).partial().openapi('TransferLineUpdate');
export const AdjustmentLineCreate = z
  .object({ partNo: PartNo, quantity: SignedQuantity, unitCost: Money.nullish() })
  .openapi('AdjustmentLineCreate');
export const AdjustmentLineUpdate = z
  .object({ quantity: SignedQuantity, unitCost: Money.nullish() })
  .partial()
  .openapi('AdjustmentLineUpdate');

// ---- Purchase report: what was ordered and received, at what cost --------------------------------
export const PurchaseReportQuery = z.object({
  dealershipId: z.coerce.number().int().positive().optional(),
  branchId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  q: z.string().trim().max(80).optional(),
});
export const PurchaseReportSchema = z
  .object({
    /** One row per part: ordered and received in the period, and its cost (weighted average of everything received). */
    parts: z.array(
      z.object({
        partId: Id,
        partNo: z.string(),
        description: z.string(),
        orderedQty: z.string(),
        orderedValue: z.string(),
        receivedQty: z.string(),
        receivedCost: z.string(),
        /** Total cost / quantity received in the period. */
        averageCost: z.string(),
        minCost: z.string().nullable(),
        maxCost: z.string().nullable(),
        lastCost: z.string().nullable(),
        lastDate: z.string().nullable(),
        /** The same average over everything ever received (not only the period). */
        allTimeAverage: z.string().nullable(),
      }),
    ),
    /** Every receipt line of the period: the price history of each part. */
    lines: z.array(
      z.object({
        partId: Id,
        date: z.string(),
        /** The time the goods receipt was entered (recorded by the system). */
        time: z.string(),
        grnNo: z.string(),
        poNo: z.string().nullable(),
        supplier: z.string(),
        store: z.string(),
        quantity: z.string(),
        unitCost: z.string(),
        amount: z.string(),
      }),
    ),
    totals: z.object({ orderedValue: z.string(), receivedQty: z.string(), receivedCost: z.string(), partsCount: z.number().int() }),
  })
  .openapi('PartsPurchaseReport');

// ---- Parts in and out report -------------------------------------------------------------------
export const InOutReportQuery = z.object({
  dealershipId: z.coerce.number().int().positive().optional(),
  branchId: z.coerce.number().int().positive().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  q: z.string().trim().max(80).optional(),
});
export const InOutReportSchema = z
  .object({
    /** One row per part that moved in the period: pieces and cost in, pieces and cost out, and the price charged for what went out. */
    parts: z.array(
      z.object({
        partId: Id,
        partNo: z.string(),
        description: z.string(),
        inQty: z.string(),
        inCost: z.string(),
        outQty: z.string(),
        outCost: z.string(),
        outPrice: z.string(),
      }),
    ),
    /** Each movement with its own date and time; "in" ones list the parts in, "out" ones the parts out. */
    movements: z.array(
      z.object({
        partId: Id,
        partNo: z.string(),
        description: z.string(),
        date: z.string(),
        time: z.string(),
        type: z.string(),
        direction: z.enum(['in', 'out']),
        quantity: z.string(),
        cost: z.string(),
        price: z.string(),
      }),
    ),
    totals: z.object({ inQty: z.string(), inCost: z.string(), outQty: z.string(), outCost: z.string(), outPrice: z.string(), partsCount: z.number().int() }),
  })
  .openapi('PartsInOutReport');
