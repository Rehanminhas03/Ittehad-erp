import { ColorSelect } from '../components/ColorSelect';
import { ReferredBySelect } from '../components/ReferredBySelect';
import { type FilerStatus, FilerStatusInput, filerLabel } from '../leads/components/FilerStatusInput';
import { z } from 'zod';
import { Link } from 'react-router';
import { SourceInvoice } from '@/features/accounts';
import { VEHICLE_STATUSES } from '@/features/crm';
import { Badge, StatusBadge } from '@/shared/components/ui';
import { isModuleEnabled } from '@/shared/config';
import {
  dealershipFilter,
  type EntityViewConfig,
  type FormField,
  idField,
  mono,
  money,
  muted,
  optionalText,
  statusFilter,
  strong,
} from '@/shared/entity';
import { formatDate, formatDateTime, formatMoney } from '@/shared/lib';
import { OnLeaseInput } from './components/OnLeaseInput';
import { ExpectedDeliveryInput, formatExpectedDelivery, type ExpectedDeliveryValue } from './components/ExpectedDelivery';
import { OrderModelSelect, OrderVariantSelect } from './components/OrderCar';
import { OrderCancellation } from './components/OrderCancellation/OrderCancellation';
import { OrderClearance } from './components/OrderClearance';
import { OrderDelivery } from './components/OrderDelivery';
import { InvoiceBadge, OrderInvoice } from './components/OrderInvoice';
import { OrderPayments } from './components/OrderPayments';
import { ExportButtons } from '../exports/ExportButtons';
import { useOrderSalespersonOptions } from '../team/useSalespersonOptions';
import { PaymentTypeBadge } from '../leads/components/PaymentTypeBadge';
import { OrderEmi } from '../emi/OrderEmi';
import { OrderLogistics, OrderTopActions } from './components/OrderLogistics';
import { OrderDeliveryDocs } from './components/OrderDeliveryDocs';
import { OrderPdi } from './components/OrderPdi';
import { OrderStatusSummary } from './components/OrderStatusSummary';
import { OrderVehicle } from './components/OrderVehicle';
import { CLEARANCE_LABELS, labelOf, ORDER_STATES, ORDER_TYPES, P, PAYMENT_INSTRUMENTS } from '../permissions';
import {
  type SalesOrder,
  useGetSalesOrderHistoryQuery,
  useGetSalesOrderQuery,
  useGetSalesOrderWorkflowQuery,
  useListSalesOrdersQuery,
  useTransitionSalesOrderMutation,
  useUpdateSalesOrderMutation,
} from '../salesApi';

/** Raised and not yet delivered: the lead shows "Processing" for these orders. */
/** An order is booked the moment the Sales Admin raises it: "Ordered" when the customer paid in full, "Booked" for a partial payment. */
const orderStatusLabel = (o: { status: string; paymentType?: string | null }) => (o.status === 'approved' ? (o.paymentType === 'full' ? 'Ordered' : 'Booked') : undefined);

const ProcessingBadge = ({ status }: { status: string }) => (['draft', 'submitted', 'approved'].includes(status) ? <Badge tone="amber">Processing</Badge> : null);

const commercial = {
  pboNo: optionalText(40),
  modelId: idField('Model'),
  variant: optionalText(80),
  color: optionalText(40),
  // Emptied when the car is changed to one without a listed price: never saved as 0.
  unitPrice: money('Price').refine((v) => Number(v) > 0, 'Enter the price'),
  discount: money('Discount'),
  bookingAmount: money('Booking amount'),
  /** A month or a date (sent as expectedDeliveryDate + expectedDeliveryByMonth). */
  expectedDelivery: z.object({ date: z.string(), byMonth: z.boolean() }).optional(),
  financingRef: optionalText(80),
  paymentReference: optionalText(80),
  /** The customer's filer status (kept on the customer; only the Sales Admin's edit counts). */
  filerStatus: z.enum(['', 'active', 'inactive']).optional(),
  notes: optionalText(2000),
  orderType: z.enum(['pbo', 'cbo']),
  /** The lease holder's name (Sales Admin): entered, the car is on lease (sent as onLease + leaseHolder). */
  lease: z.string().trim().max(160).optional(),
  salespersonId: idField('Salesperson'),
  referredBy: optionalText(120),
  customerName: optionalText(160),
  customerMobile: optionalText(20),
  customerCnic: optionalText(20),
  customerNtn: optionalText(20),
  customerAddress: optionalText(300),
  customerEmail: optionalText(160),
  customerOccupation: optionalText(120),
  companyName: optionalText(160),
  contactDesignation: optionalText(80),
  purchaseOrderNo: optionalText(60),
  /** The booking date (Sales Admin): the day the order counts as booked. */
  bookedOn: z.string().optional(),
  /** The day the car was received (the Admin or a Manager corrects it). */
  carReceivedOn: z.string().optional(),
};

/** A delivered or cancelled order keeps its price and car: only the customer's details are left to correct. */
const CUSTOMER_FIELDS = ['lease', 'customerName', 'customerMobile', 'customerCnic', 'customerNtn', 'customerEmail', 'customerAddress', 'customerOccupation', 'companyName', 'contactDesignation', 'purchaseOrderNo', 'filerStatus', 'bookedOn', 'carReceivedOn'];
const lockWhenClosed = (fields: FormField[]): FormField[] =>
  fields.map((f) =>
    CUSTOMER_FIELDS.includes(f.name)
      ? f
      : { ...f, visible: (perm, row) => !['delivered', 'cancelled'].includes((row as SalesOrder | undefined)?.status ?? '') && (f.visible ? f.visible(perm, row) : true) },
  );

export const orderView: EntityViewConfig<SalesOrder> = {
  singular: 'Sales order',
  plural: 'Sales orders',
  basePath: '/sales/orders',
  entityType: 'sales.order',
  // Orders are raised by the Admin from a converted lead (see leads/components/LeadOrder), not created here.
  permissions: { view: [P.ordersViewAll, P.ordersViewOwn], update: [P.ordersUpdate, P.ordersUpdateOwn] },
  scope: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'salespersonId',
  list: {
    defaultSort: '-createdAt',
    // Invoices received: the invoice received most recently first.
    sortFor: (p) => (p.get('invoice') === 'received' ? '-invoiceReceivedOn' : undefined),
    searchPlaceholder: 'Search PBO / order no., customer name, phone, CNIC or chassis',
    // Booked between two days; the last 30 days unless another range (or custom dates) is picked.
    dateRange: { label: 'Booked', fromParam: 'bookedFrom', toParam: 'bookedTo', defaultPreset: '30d' },
    // Export the orders of the period on screen (every detail, with each payment), and the split by
    // status (Processing: raised, not yet delivered) for the same period.
    header: ({ query, periodLabel }) => <OrderStatusSummary query={query} periodLabel={periodLabel} />,
    // The exports sit in the page header, to the left of "New order".
    headerActions: ({ query, periodLabel }) => (
      <div className="[&>div]:mb-0">
        <ExportButtons kind="orders" query={query} periodLabel={periodLabel} />
      </div>
    ),
    filters: [statusFilter(ORDER_STATES), { param: 'live', label: 'Processing (not delivered)', type: 'boolean' }, { param: 'hasVehicle', label: 'Vehicle allocated', type: 'boolean' }, { param: 'vehicleStage', label: 'Car', type: 'select', options: [...VEHICLE_STATUSES] }, { param: 'orderType', label: 'Type', type: 'select', options: ORDER_TYPES }, { param: 'invoice', label: 'Vehicle invoice', type: 'select', options: [{ value: 'received', label: 'Received' }, { value: 'pending', label: 'Not received yet' }] }, dealershipFilter, { param: 'clearanceStatus', label: 'Delivery clearance', type: 'hidden', chip: (v) => CLEARANCE_LABELS[v]?.label ?? v }],
    columns: [
      { key: 'orderNo', header: 'Order', sortKey: 'orderNo', render: (o) => mono(o.orderNo) },
      { key: 'pboNo', header: 'PBO', render: (o) => mono(o.pboNo) },
      { key: 'customerName', header: 'Customer', render: (o) => strong(o.customerName) },
      { key: 'customerMobile', header: 'Contact', render: (o) => <span className="whitespace-nowrap">{o.customerMobile ?? '—'}</span> },
      { key: 'modelName', header: 'Model', render: (o) => [o.modelName, o.variant].filter(Boolean).join(' ') },
      { key: 'color', header: 'Color', render: (o) => muted(o.color) },
      // Entered by the Admin or the Delivery Team once the car is known.
      {
        key: 'vehicleIds',
        header: 'Engine / Chassis',
        render: (o) =>
          o.vehicleEngineNo || o.vehicleVin ? (
            <span className="block font-mono text-xs leading-tight whitespace-nowrap">
              <span className="block">{o.vehicleEngineNo ?? '—'}</span>
              <span className="block text-slate-500">{o.vehicleVin ?? '—'}</span>
            </span>
          ) : (
            muted('—')
          ),
      },
      { key: 'createdAt', header: 'Booking date', sortKey: 'createdAt', render: (o) => <span className="whitespace-nowrap">{formatDate(o.createdAt)}</span> },
      { key: 'totalAmount', header: 'Total', sortKey: 'totalAmount', className: 'text-right tabular-nums', render: (o) => formatMoney(o.totalAmount) },
      { key: 'balanceDue', header: 'Balance due', className: 'text-right tabular-nums', render: (o) => (o.status === 'delivered' || o.status === 'cancelled' ? muted(o.status === 'delivered' ? 'Delivered' : '—') : Number(o.balanceDue ?? 0) > 0 ? <span className="font-medium text-amber-700">{formatMoney(o.balanceDue ?? '0')}</span> : <span className="text-emerald-700">Paid</span>) },
      { key: 'salespersonName', header: 'Salesperson', render: (o) => muted(o.salespersonName) },
      { key: 'referredBy', header: 'Reference', render: (o) => muted(o.referredBy) },
      { key: 'invoiceNo', header: 'Vehicle invoice', render: (o) => <InvoiceBadge no={o.invoiceNo} hasCar={!!o.vehicleId && ['approved', 'delivered'].includes(o.status)} /> },
      {
        key: 'status',
        header: 'Status',
        sortKey: 'status',
        render: (o) => (
          <span className="inline-flex flex-wrap gap-1">
            <StatusBadge status={o.status} label={orderStatusLabel(o)} />
            <ProcessingBadge status={o.status} />
            <PaymentTypeBadge type={o.paymentType} />
            {o.clearanceStatus && o.clearanceStatus !== 'none' && <Badge tone={CLEARANCE_LABELS[o.clearanceStatus]!.tone}>{CLEARANCE_LABELS[o.clearanceStatus]!.label}</Badge>}
          </span>
        ),
      },
      { key: 'expectedDeliveryDate', header: 'Expected delivery', sortKey: 'expectedDeliveryDate', render: (o) => formatExpectedDelivery(o.expectedDeliveryDate, o.expectedDeliveryByMonth) },
    ],
  },
  detail: {
    title: (o) => o.orderNo,
    subtitle: (o) => `${o.customerName ?? ''} · ${o.modelName ?? ''}`,
    // Mark received / Mark as delivered at the top too: on a phone the Logistics section is far down.
    actions: (o) => <OrderTopActions order={o} />,
    fields: [
      { label: 'Status', value: (o) => <span className="inline-flex flex-wrap gap-1"><StatusBadge status={o.status} label={orderStatusLabel(o)} /><ProcessingBadge status={o.status} /></span> },
      { label: 'PBO number', value: (o) => o.pboNo },
      { label: 'Order type', value: (o) => labelOf(ORDER_TYPES, o.orderType) },
      { label: 'Lease holder', value: (o) => (o.onLease ? <Badge tone="amber">On lease{o.leaseHolder ? ` · ${o.leaseHolder}` : ''}</Badge> : null) },
      { label: 'Phone', value: (o) => o.customerMobile },
      { label: 'Email', value: (o) => o.customerEmail },
      { label: 'Address', value: (o) => o.customerAddress },
      { label: 'Occupation', value: (o) => o.customerOccupation },
      { label: 'Contact person', value: (o) => (o.customerType === 'corporate' ? o.contactName : null) },
      { label: 'Referred by', value: (o) => o.referredBy },
      { label: 'Payment instrument', value: (o) => (o.paymentInstrument ? labelOf(PAYMENT_INSTRUMENTS, o.paymentInstrument) : null) },
      { label: 'Instrument number', value: (o) => o.paymentInstrumentRef },
      { label: 'Bank', value: (o) => o.paymentInstrumentBank },
      { label: 'Customer', value: (o) => o.customerName },
      { label: 'Customer CNIC', value: (o) => o.customerCnic },
      { label: 'NTN', value: (o) => o.customerNtn },
      { label: 'Filer status', value: (o) => filerLabel(o.customerFilerStatus) ?? <span className="text-amber-700">Not entered yet: the Sales Admin enters it</span> },
      { label: 'Company (corporate)', value: (o) => (o.customerType === 'corporate' ? [o.companyName, o.contactDesignation && `contact: ${o.contactDesignation}`, o.purchaseOrderNo ? `PO ${o.purchaseOrderNo}` : 'no purchase order'].filter(Boolean).join(' · ') : null) },
      { label: 'Salesperson', value: (o) => o.salespersonName },
      { label: 'Model', value: (o) => [o.modelName, o.variant, o.color].filter(Boolean).join(' · ') },
      { label: 'Price', value: (o) => formatMoney(o.unitPrice) },
      { label: 'Discount', value: (o) => formatMoney(o.discount) },
      { label: 'Total', value: (o) => <span className="font-semibold">{formatMoney(o.totalAmount)}</span> },
      { label: 'Booking amount', value: (o) => formatMoney(o.bookingAmount) },
      { label: 'Payment', value: (o) => <PaymentTypeBadge type={o.paymentType} /> },
      { label: 'Received / balance', value: (o) => `${formatMoney(o.amountReceived ?? '0')} received · ${Number(o.balanceDue ?? 0) > 0 ? `${formatMoney(o.balanceDue ?? '0')} due` : 'fully paid'}` },
      { label: 'Expected delivery', value: (o) => formatExpectedDelivery(o.expectedDeliveryDate, o.expectedDeliveryByMonth) },
      { label: 'Payment reference', value: (o) => o.paymentReference },
      { label: 'Financing reference', value: (o) => o.financingRef },
      { label: 'Lead', value: (o) => (o.leadId ? <Link to={`/sales/leads/${o.leadId}`} className="text-brand-700 hover:underline">Open lead</Link> : null) },
      { label: 'Lead no.', value: (o) => o.leadNo },
      { label: 'Notes', value: (o) => o.notes },
      { label: 'Notes at conversion', value: (o) => o.conversionNotes },
      { label: 'Created', value: (o) => formatDateTime(o.createdAt) },
    ],
    sections: (o) => (
      <>
        <OrderCancellation order={o} />
        <OrderPayments order={o} />
        <OrderEmi order={o} />
        <OrderVehicle order={o} />
        <OrderDeliveryDocs order={o} />
        <OrderLogistics order={o} />
        <OrderPdi orderId={o.id} dealershipId={o.dealershipId} branchId={o.branchId} hasCar={!!o.vehicleId} />
        <OrderClearance order={o} />
        <OrderDelivery order={o} />
        <OrderInvoice order={o} />
        {isModuleEnabled('accounts') && (
          <SourceInvoice sourceType="sales_order" sourceId={o.id} dealershipId={o.dealershipId} ready={['approved', 'delivered'].includes(o.status)} />
        )}
      </>
    ),
  },
  form: {
    fields: lockWhenClosed([
      {
        name: 'bookedOn',
        label: 'Booking date',
        type: 'date',
        hint: 'The day the order counts as booked in every list and report (Sales Admin)',
        visible: (perm, row) => !!row && perm.canIn(P.ordersCreate, (row as SalesOrder).dealershipId, (row as SalesOrder).branchId ?? null),
      },
      {
        name: 'carReceivedOn',
        label: 'Car received on',
        type: 'date',
        hint: 'The day the car arrived: correct it if it was marked received on the wrong day (Sales Admin, Manager)',
        visible: (perm, row) => {
          const o = row as SalesOrder | undefined;
          return !!o && ['received', 'ready_for_delivery', 'delivered'].includes(o.vehicleStatus ?? '') && perm.canIn(P.ordersUpdate, o.dealershipId, o.branchId ?? null);
        },
      },
      { name: 'pboNo', label: 'PBO number', type: 'text', hint: 'From the head-office system' },
      { name: 'orderType', label: 'Order type', type: 'select', required: true, options: ORDER_TYPES },
      {
        name: 'lease',
        label: 'Lease Holder Name',
        type: 'custom',
        hint: 'Sales Admin: entered, the car is on lease (it may be the customer). Leave empty if the car is not on lease',
        visible: (perm, row) => !!row && perm.canIn(P.ordersCreate, (row as SalesOrder).dealershipId, (row as SalesOrder).branchId ?? null),
        render: ({ id, value, onChange, invalid, values }) => <OnLeaseInput id={id} value={String(value ?? '')} onChange={onChange} invalid={invalid} customerName={String(values.customerName ?? '')} />,
      },
      { name: 'customerName', label: 'Customer name', type: 'text', hint: "Changes the customer's record" },
      { name: 'customerMobile', label: 'Phone', type: 'text' },
      { name: 'customerCnic', label: 'Customer CNIC', type: 'text' },
      { name: 'customerNtn', label: 'NTN', type: 'text' },
      { name: 'customerEmail', label: 'Email', type: 'text' },
      { name: 'customerAddress', label: 'Address', type: 'text', span: 2, hint: 'Printed on the delivery documents' },
      { name: 'customerOccupation', label: 'Occupation', type: 'text' },
      { name: 'companyName', label: 'Company name', type: 'text', visible: (_perm, row) => !!(row as SalesOrder | undefined)?.leadId },
      { name: 'contactDesignation', label: "Contact's designation", type: 'text', visible: (_perm, row) => !!(row as SalesOrder | undefined)?.leadId },
      { name: 'purchaseOrderNo', label: 'Purchase order no.', type: 'text', visible: (_perm, row) => !!(row as SalesOrder | undefined)?.leadId },
      { name: 'salespersonId', label: 'Salesperson', type: 'select', required: true, useOptions: useOrderSalespersonOptions },
      { name: 'referredBy', label: 'Referred by', type: 'custom', render: ({ id, value, onChange }) => <ReferredBySelect id={id} value={String(value ?? '')} onChange={onChange} /> },
      { name: 'modelId', label: 'Model', type: 'custom', required: true, hint: "Changing the model fills in the new car's variant and price", render: (p) => <OrderModelSelect {...p} /> },
      { name: 'variant', label: 'Variant', type: 'custom', render: (p) => <OrderVariantSelect {...p} /> },
      {
        name: 'color',
        label: 'Colour',
        type: 'custom',
        render: ({ id, value, onChange, invalid, values }) => (
          <ColorSelect id={id} value={String(value ?? '')} onChange={onChange} invalid={invalid} modelId={Number(values.modelId) || null} modelName={String(values.variant || values.modelName || '')} dealershipId={Number(values.dealershipId) || null} />
        ),
      },
      {
        name: 'expectedDelivery',
        label: 'Expected delivery',
        type: 'custom',
        hint: 'The month (usual) or the exact date the customer can expect the car',
        render: ({ id, value, onChange, invalid }) => (
          <ExpectedDeliveryInput id={id} value={(value as ExpectedDeliveryValue | undefined) ?? { date: '', byMonth: true }} onChange={onChange} invalid={invalid} />
        ),
      },
      { name: 'unitPrice', label: 'Price (PKR)', type: 'money', required: true },
      { name: 'discount', label: 'Discount (PKR)', type: 'money', hint: 'Limited by the group discount policy' },
      { name: 'bookingAmount', label: 'Booking amount (PKR)', type: 'money' },
      { name: 'paymentReference', label: 'Payment reference', type: 'text', hint: 'Pay order / cheque / transfer number' },
      {
        name: 'filerStatus',
        label: 'Filer status',
        type: 'custom',
        hint: 'Entered or changed by the Admin or the Manager',
        visible: (perm) => perm.can([P.ordersUpdate]),
        render: ({ id, value, onChange, invalid }) => <FilerStatusInput id={id} value={((value as FilerStatus | undefined) ?? '') as FilerStatus} onChange={onChange} invalid={invalid} />,
      },
      { name: 'financingRef', label: 'Financing reference', type: 'text', hint: 'Bank / leasing company reference, if financed', span: 2 },
      { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
    ]),
    defaults: { discount: '0', bookingAmount: '0', expectedDelivery: { date: '', byMonth: true } },
    toFormValues: (o) => ({ ...o, ...(o.vehicleReceivedOn ? { carReceivedOn: o.vehicleReceivedOn } : {}), bookedOn: new Date(o.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }), filerStatus: o.customerFilerStatus ?? '', lease: o.onLease ? (o.leaseHolder ?? '') : '', expectedDelivery: { date: o.expectedDeliveryDate ?? '', byMonth: o.expectedDeliveryByMonth } }),
    createSchema: z.object(commercial),
    // A delivered order's form carries only the customer's details.
    updateSchema: z.object(commercial).partial(),
  },
  api: {
    useList: useListSalesOrdersQuery,
    useGet: useGetSalesOrderQuery,
    useHistory: useGetSalesOrderHistoryQuery,
    update: {
      useMutation: useUpdateSalesOrderMutation,
      toArg: (id, v) => {
        const { expectedDelivery, lease, ...rest } = v as Record<string, unknown> & { expectedDelivery?: ExpectedDeliveryValue; lease?: string };
        return {
          id,
          salesOrderUpdate: {
            ...rest,
            filerStatus: (rest.filerStatus as 'active' | 'inactive' | '' | undefined) || undefined,
            // Only the Sales Admin has the field: the lease is sent only from their form.
            ...(lease !== undefined ? { onLease: !!lease.trim(), leaseHolder: lease.trim() || null } : {}),
            ...(expectedDelivery ? { expectedDeliveryDate: expectedDelivery.date || null, expectedDeliveryByMonth: !!expectedDelivery.date && expectedDelivery.byMonth } : {}),
          },
        };
      },
    },
  },
  workflow: {
    useDefinition: useGetSalesOrderWorkflowQuery,
    transition: { useMutation: useTransitionSalesOrderMutation, toArg: (id, action, comment) => ({ id, body: { action, comment } }) },
    // After Delivered: the manufacturer's invoice received, and handed to the customer.
    extraSteps: (o) => [
      { key: 'invoice_received', label: o.invoiceNo ? `Invoice received${o.invoiceReceivedOn ? ` · ${formatDate(o.invoiceReceivedOn)}` : ''}` : 'Invoice received', done: !!o.invoiceNo },
      { key: 'invoice_given', label: o.invoiceDeliveredAt ? `Invoice given to customer · ${formatDate(o.invoiceDeliveredAt)}` : 'Invoice given to customer', done: !!o.invoiceDeliveredAt },
    ],
  },
};
