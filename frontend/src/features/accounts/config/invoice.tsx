import { Link } from 'react-router';
import { z } from 'zod';
import { Badge, StatusBadge } from '@/shared/components/ui';
import { dealershipFilter, type EntityViewConfig, mono, muted, optionalText, statusFilter, strong } from '@/shared/entity';
import { formatDate, formatDateTime, formatMoney } from '@/shared/lib';
import {
  type Invoice,
  useGetInvoiceHistoryQuery,
  useGetInvoiceQuery,
  useGetInvoiceWorkflowQuery,
  useListInvoicesQuery,
  useTransitionInvoiceMutation,
  useUpdateInvoiceMutation,
} from '../accountsApi';
import { GatePassButton } from '@/features/service/components/GatePass';
import { visitTypeLabel } from '@/features/service/permissions';
import { CustomerPaid } from '../components/CustomerPaid';
import { InvoiceLines } from '../components/InvoiceLines';
import { InvoicePrintButton } from '../components/InvoicePrint';
import { InvoicePayments } from '../components/InvoicePayments';
import { PostingSection } from '../components/PostingSection';
import { INVOICE_STATES, P, sourceLink } from '../permissions';

const KINDS = [
  { value: 'vehicle_sale', label: 'Vehicle sale' },
  { value: 'service', label: 'Service' },
  { value: 'parts_sale', label: 'Parts counter sale' },
];
const kindLabel = (k: string) => KINDS.find((x) => x.value === k)?.label ?? k;
const outstanding = (i: Invoice) => Number(i.totalAmount) - Number(i.amountPaid);
/** "2 min ago", "1 hour ago", "3 days ago": how long ago the repair order was closed. */
const ago = (at: string | null | undefined) => {
  if (!at) return null;
  const min = Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  const m = Math.floor(d / 30);
  if (m < 12) return `${m} month${m === 1 ? '' : 's'} ago`;
  const y = Math.floor(d / 365);
  return `${y} year${y === 1 ? '' : 's'} ago`;
};
const overdue = (i: Invoice) => ['issued', 'partially_paid'].includes(i.status) && i.dueDate < new Date().toISOString().slice(0, 10);

/**
 * One invoicing engine for vehicle sales and service. Drafted from an approved sales order or a
 * completed job card; issuing posts it to the ledger; voiding posts the reversal.
 */
export const invoiceView: EntityViewConfig<Invoice> = {
  singular: 'Invoice',
  plural: 'Invoices',
  basePath: '/accounts/invoices',
  entityType: 'accounts.invoice',
  permissions: { view: [P.invoicesView], update: [P.invoicesCreate] },
  scope: { dealershipKey: 'dealershipId' },
  canEdit: (i, perm) => i.status === 'draft' && perm.canIn(P.invoicesCreate, i.dealershipId),
  list: {
    defaultSort: '-createdAt',
    searchPlaceholder: 'Search invoice or order / job card number',
    filters: [
      statusFilter(INVOICE_STATES),
      { param: 'kind', label: 'Kind', type: 'select', options: KINDS },
      dealershipFilter,
      // Set by the store's "Counter sale invoices" link: only the invoices made by counter sales (shown as a removable chip).
      { param: 'sourceType', label: 'Source', type: 'hidden', chip: (v) => (v === 'counter_sale' ? 'Counter sales only' : v === 'job_card' ? 'Job card invoices only' : v) },
    ],
    columns: [
      { key: 'invoiceNo', header: 'Invoice', sortKey: 'invoiceNo', render: (i) => mono(i.invoiceNo) },
      { key: 'customerName', header: 'Customer', render: (i) => strong(i.customerName) },
      { key: 'status', header: 'Status', sortKey: 'status', render: (i) => (
          <span className="flex flex-wrap items-center gap-1">
            <StatusBadge status={i.status} />
            {i.onCredit && i.status !== 'paid' && <Badge tone="amber">On credit</Badge>}
          </span>
        ),
      },
      { key: 'roType', header: 'RO type', render: (i) => (i.roType ? <Badge>{visitTypeLabel(i.roType)}</Badge> : muted(kindLabel(i.kind))) },
      { key: 'registrationNo', header: 'Registration no', render: (i) => (i.registrationNo ? <span className="whitespace-nowrap">{i.registrationNo}</span> : muted('—')) },
      { key: 'roStartedAt', header: 'Start date', render: (i) => (i.roStartedAt ? <span className="whitespace-nowrap">{formatDate(i.roStartedAt)}</span> : muted('—')) },
      { key: 'totalAmount', header: 'Total', sortKey: 'totalAmount', className: 'text-right tabular-nums', render: (i) => formatMoney(i.totalAmount) },
      { key: 'balance', header: 'Balance', className: 'text-right tabular-nums', render: (i) => (outstanding(i) > 0 && !['void', 'cancelled'].includes(i.status) ? formatMoney(outstanding(i)) : muted('—')) },
      { key: 'sourceNo', header: 'Job card / order', render: (i) => muted(i.sourceNo) },
      {
        key: 'roClosedAt',
        header: 'RO closed',
        render: (i) =>
          i.roClosedAt ? (
            <span className="whitespace-nowrap text-xs text-slate-500" title={formatDateTime(i.roClosedAt)}>
              {ago(i.roClosedAt)}
            </span>
          ) : (
            muted('—')
          ),
      },
      { key: 'invoiceDate', header: 'Date', sortKey: 'invoiceDate', render: (i) => formatDate(i.invoiceDate) },
      {
        key: 'dueDate',
        header: 'Due',
        sortKey: 'dueDate',
        render: (i) => <span className={overdue(i) ? 'font-medium text-red-600' : undefined}>{formatDate(i.dueDate)}</span>,
      },
      { key: 'createdAt', header: 'Entered (date and time)', sortKey: 'createdAt', render: (i) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(i.createdAt)}</span> },
      { key: 'print', header: '', className: 'w-10 text-right', render: (i) => <InvoicePrintButton invoice={i} /> },
    ],
  },
  detail: {
    title: (i) => i.invoiceNo,
    subtitle: (i) => `${i.customerName ?? ''} · ${kindLabel(i.kind)}`,
    actions: (i) => (
      <>
        <CustomerPaid invoice={i} />
        {i.sourceType === 'job_card' && i.status === 'paid' && <GatePassButton jobCardId={i.sourceId} />}
        <InvoicePrintButton invoice={i} label={i.status === 'paid' ? 'Print paid invoice' : 'View and print invoice'} />
      </>
    ),
    fields: [
      { label: 'Customer', value: (i) => <Link to={`/crm/customers/${i.customerId}`} className="text-brand-700 hover:underline">{i.customerName}</Link> },
      {
        label: 'For',
        value: (i) => {
          const to = sourceLink(i.sourceType, i.sourceId);
          return to ? <Link to={to} className="font-mono text-xs text-brand-700 hover:underline">{i.sourceNo}</Link> : i.sourceNo;
        },
      },
      { label: 'Invoice date', value: (i) => formatDate(i.invoiceDate) },
      { label: 'Due', value: (i) => <span className={overdue(i) ? 'font-medium text-red-600' : undefined}>{formatDate(i.dueDate)}</span> },
      { label: 'Total', value: (i) => <span className="font-semibold">{formatMoney(i.totalAmount)}</span> },
      { label: 'Paid', value: (i) => formatMoney(i.amountPaid) },
      { label: 'On credit', value: (i) => (i.onCredit && i.status !== 'paid' ? <Badge tone="amber">On credit: to be paid later</Badge> : null) },
      { label: 'Notes', value: (i) => i.notes },
    ],
    sections: (i) => (
      <>
        <InvoiceLines invoice={i} />
        <InvoicePayments key={i.amountPaid} invoice={i} />
        <PostingSection entryId={i.journalEntryId} />
      </>
    ),
  },
  form: {
    fields: [
      { name: 'dueDate', label: 'Due date', type: 'date', required: true },
      { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
    ],
    createSchema: z.object({}),
    updateSchema: z.object({ dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date'), notes: optionalText(2000) }),
  },
  api: {
    useList: useListInvoicesQuery,
    useGet: useGetInvoiceQuery,
    useHistory: useGetInvoiceHistoryQuery,
    update: { useMutation: useUpdateInvoiceMutation, toArg: (id, v) => ({ id, invoiceUpdate: v }) },
  },
  workflow: {
    useDefinition: useGetInvoiceWorkflowQuery,
    transition: { useMutation: useTransitionInvoiceMutation, toArg: (id, action, comment) => ({ id, body: { action, comment } }) },
  },
};
