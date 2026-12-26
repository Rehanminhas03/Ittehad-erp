import { z } from 'zod';
import { StatusBadge } from '@/shared/components/ui';
import { dealershipFilter, type EntityViewConfig, idField, mono, muted, optionalDate, optionalText, statusFilter, strong } from '@/shared/entity';
import { formatDate, formatDateTime, formatMoney, withGoodsTax } from '@/shared/lib';
import { GoodsReceiptLines } from '../components/GoodsReceiptLines';
import { PurchaseOrderLines } from '../components/PurchaseOrderLines';
import { PurchaseOrderPrintButton, PurchaseOrderPrintIcon } from '../components/PurchaseOrderPrint';
import { GoodsReceiptPrintButton, GoodsReceiptPrintIcon } from '../components/GoodsReceiptPrint';
import { PurchaseReportButton } from '../components/PurchaseReportButton';
import { PurchaseOrderReceipts } from '../components/PurchaseOrderReceipts';
import { ReceiveGoods } from '../components/ReceiveGoods';
import { SupplierPoNo } from '../components/SupplierPoNo';
import {
  type GoodsReceipt,
  type PurchaseOrder,
  useCreatePurchaseOrderMutation,
  useGetGoodsReceiptHistoryQuery,
  useGetGoodsReceiptQuery,
  useGetPurchaseOrderHistoryQuery,
  useGetPurchaseOrderQuery,
  useListGoodsReceiptsQuery,
  useListPurchaseOrdersQuery,
  useUpdatePurchaseOrderMutation,
} from '../partsApi';
import { useSupplierOptions } from '../hooks';
import { P, PO_STATES } from '../permissions';

export const purchaseOrderView: EntityViewConfig<PurchaseOrder> = {
  singular: 'Purchase order',
  plural: 'Purchase orders',
  basePath: '/parts/purchase-orders',
  entityType: 'parts.purchase_order',
  permissions: { view: [P.purchaseOrdersView], create: P.purchaseOrdersCreate, update: [P.purchaseOrdersUpdate] },
  scope: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  list: {
    defaultSort: '-createdAt',
    searchPlaceholder: 'Search PO number',
    // The purchase report is here, not a separate menu item.
    headerActions: () => (
      <div className="[&>div]:mb-0">
        <PurchaseReportButton />
      </div>
    ),
    filters: [statusFilter(PO_STATES), dealershipFilter, { param: 'supplierId', label: 'Supplier', type: 'select', useOptions: useSupplierOptions }],
    columns: [
      { key: 'poNo', header: 'PO', sortKey: 'poNo', render: (p) => mono(p.poNo) },
      { key: 'supplierName', header: 'Supplier', render: (p) => strong(p.supplierName) },
      { key: 'branchName', header: 'Receive at', render: (p) => muted(p.branchName) },
      { key: 'createdAt', header: 'Ordered (date and time)', sortKey: 'createdAt', render: (p) => <span className="whitespace-nowrap">{formatDateTime(p.createdAt)}</span> },
      { key: 'totalAmount', header: 'Total (with 18% tax)', sortKey: 'totalAmount', className: 'text-right tabular-nums', render: (p) => formatMoney(withGoodsTax(Number(p.totalAmount))) },
      { key: 'status', header: 'Status', sortKey: 'status', render: (p) => <StatusBadge status={p.status} /> },
      { key: 'print', header: '', className: 'w-10 text-right', render: (p) => <PurchaseOrderPrintIcon po={p} /> },
    ],
  },
  detail: {
    title: (p) => p.poNo,
    subtitle: (p) => `${p.supplierName ?? ''} · ${p.branchName ?? ''}`,
    actions: (p) => <PurchaseOrderPrintButton po={p} />,
    fields: [
      { label: 'Supplier', value: (p) => p.supplierName },
      { label: 'Supplier PO no. (e.g. United Motors)', value: (p) => <SupplierPoNo po={p} /> },
      { label: 'Receive at', value: (p) => p.branchName },
      { label: 'Order date', value: (p) => formatDate(p.orderDate) },
      { label: 'Expected', value: (p) => formatDate(p.expectedDate) },
      { label: 'Total without tax', value: (p) => <span className="font-semibold">{formatMoney(p.totalAmount)}</span> },
      { label: 'Notes', value: (p) => p.notes },
    ],
    sections: (p) => (
      <>
        <PurchaseOrderLines po={p} />
        <ReceiveGoods po={p} />
        <PurchaseOrderReceipts po={p} />
      </>
    ),
  },
  form: {
    fields: [
      { name: 'dealershipId', label: 'Dealership', type: 'dealership', required: true, mode: 'create', scopePermission: P.purchaseOrdersCreate },
      { name: 'branchId', label: 'Receive at branch', type: 'branch', required: true, mode: 'create', dealershipField: 'dealershipId', scopePermission: P.purchaseOrdersCreate },
      { name: 'supplierId', label: 'Supplier', type: 'select', required: true, useOptions: useSupplierOptions },
      { name: 'supplierPoNo', label: 'Supplier PO no. (e.g. United Motors)', type: 'text' },
      { name: 'expectedDate', label: 'Expected delivery', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
    ],
    createSchema: z.object({
      dealershipId: idField('Dealership'),
      branchId: idField('Branch'),
      supplierId: idField('Supplier'),
      supplierPoNo: optionalText(60),
      expectedDate: optionalDate(),
      notes: optionalText(2000),
    }),
    updateSchema: z.object({ supplierId: idField('Supplier'), supplierPoNo: optionalText(60), expectedDate: optionalDate(), notes: optionalText(2000) }),
  },
  api: {
    useList: useListPurchaseOrdersQuery,
    useGet: useGetPurchaseOrderQuery,
    useHistory: useGetPurchaseOrderHistoryQuery,
    create: { useMutation: useCreatePurchaseOrderMutation, toArg: (v) => ({ purchaseOrderCreate: v }) },
    update: { useMutation: useUpdatePurchaseOrderMutation, toArg: (id, v) => ({ id, purchaseOrderUpdate: v }) },
  },
  // No approval workflow: the order is printed and approved on paper, then goods are received against it.
};

/** Goods receipts are posted from a purchase order and never change afterwards. */
export const goodsReceiptView: EntityViewConfig<GoodsReceipt> = {
  singular: 'Goods receipt',
  plural: 'Goods receipts',
  basePath: '/parts/goods-receipts',
  entityType: 'parts.goods_receipt',
  permissions: { view: [P.receiptsView] },
  scope: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  list: {
    defaultSort: '-createdAt',
    searchPlaceholder: 'Search GRN or supplier invoice number',
    filters: [dealershipFilter],
    columns: [
      { key: 'grnNo', header: 'GRN', sortKey: 'grnNo', render: (g) => mono(g.grnNo) },
      { key: 'poNo', header: 'PO', render: (g) => mono(g.poNo) },
      { key: 'supplierName', header: 'Supplier', render: (g) => strong(g.supplierName) },
      { key: 'supplierInvoiceNo', header: 'Supplier invoice', render: (g) => muted(g.supplierInvoiceNo) },
      { key: 'createdAt', header: 'Received (date and time)', sortKey: 'createdAt', render: (g) => formatDateTime(g.createdAt) },
      { key: 'totalCost', header: 'Value (with 18% tax)', sortKey: 'totalCost', className: 'text-right tabular-nums', render: (g) => formatMoney(withGoodsTax(Number(g.totalCost))) },
      { key: 'print', header: '', className: 'w-10 text-right', render: (g) => <GoodsReceiptPrintIcon grn={g} /> },
    ],
  },
  detail: {
    title: (g) => g.grnNo,
    subtitle: (g) => `${g.supplierName ?? ''} · ${g.poNo ?? 'No purchase order'}`,
    actions: (g) => <GoodsReceiptPrintButton grn={g} />,
    fields: [
      { label: 'Purchase order', value: (g) => g.poNo ?? 'None: received straight from head office' },
      { label: 'Supplier', value: (g) => g.supplierName },
      { label: 'Supplier invoice', value: (g) => g.supplierInvoiceNo },
      { label: 'Received', value: (g) => formatDate(g.receivedDate) },
      { label: 'Value without tax', value: (g) => formatMoney(g.totalCost) },
      { label: 'Received by', value: (g) => g.receivedByName },
      { label: 'Received at (date and time)', value: (g) => formatDateTime(g.createdAt) },
    ],
    sections: (g) => <GoodsReceiptLines grn={g} />,
  },
  api: { useList: useListGoodsReceiptsQuery, useGet: useGetGoodsReceiptQuery, useHistory: useGetGoodsReceiptHistoryQuery },
};
