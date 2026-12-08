import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge, Button, EmptyState, ErrorState, Input, PageHeader, Pagination, Section, Select, Spinner } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { formatDate, formatMoney } from '@/shared/lib';
import { type Col, ReportDialog, type Row } from '../exports/BookingsReport';
import { cancelledByLabel, REFUND_LABELS } from '../orders/components/OrderCancellation/OrderCancellation';
import { P } from '../permissions';
import { type Cancellation, useLazyListCancellationsQuery, useListCancellationsQuery } from '../salesApi';

const PAGE = 25;
const text = (v: unknown) => (v == null ? '' : String(v));
/** A reason typed all in capitals reads as a sentence on screen (it takes far less room). */
const readable = (s: string) => (s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s);

/** The cancelled orders report: who cancelled each order and why, with the refund. */
const COLUMNS: Col[] = [
  { header: 'Sr No.', value: (r) => Number(r.sr ?? 0), w: 6, num: true },
  { header: 'PBO NO', value: (r) => text(r.pboNo), w: 22, nowrap: true },
  { header: 'Order', value: (r) => text(r.orderNo), w: 22, nowrap: true },
  { header: 'Customer Name', value: (r) => text(r.customerName), w: 28 },
  { header: 'Model', value: (r) => [r.model, r.variant].filter(Boolean).join(' '), w: 24 },
  { header: 'Color', value: (r) => text(r.color), w: 14 },
  { header: 'Cancelled on', value: (r) => formatDate(text(r.docDate)), w: 13 },
  { header: 'Cancelled by', value: (r) => cancelledByLabel(text(r.cancelledBy)), w: 13 },
  { header: 'Recorded by', value: (r) => text(r.cancelledByName), w: 18 },
  { header: 'Reason', value: (r) => text(r.reason), w: 26 },
  { header: 'Remarks', value: (r) => text(r.remarks), w: 30 },
  { header: 'Salesperson', value: (r) => text(r.salespersonName), w: 18 },
  { header: 'Order amount', value: (r) => Number(r.totalAmount ?? 0), w: 15, num: true },
  { header: 'Received', value: (r) => Number(r.received ?? 0), w: 15, num: true },
  { header: 'Refund', value: (r) => Number(r.refundAmount ?? 0), w: 15, num: true },
  { header: 'Refund status', value: (r) => (r.recorded === false ? 'Not recorded' : (REFUND_LABELS[text(r.refundStatus)]?.label ?? '')), w: 24 },
  { header: 'Cheque no.', value: (r) => text(r.chequeNo), w: 16 },
  { header: 'Cheque received', value: (r) => (r.chequeReceivedOn ? formatDate(text(r.chequeReceivedOn)) : ''), w: 14 },
  { header: 'Given to customer', value: (r) => (r.givenOn ? formatDate(text(r.givenOn)) : ''), w: 14 },
];

/**
 * Cancelled orders: every order that was cancelled, newest first, with who cancelled it, why, and where the refund is (waiting for the
 * head office cheque, received, given to the customer). A salesperson sees their own customers' cancelled orders. The report prints it.
 */
export default function CancelledOrdersPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const perm = usePermission();
  const [text1, setText] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text1.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [text1]);
  const arg = { q: q || undefined, status: (status || undefined) as 'pending' | undefined, from: from || undefined, to: to || undefined };
  const { data, isFetching, isError, refetch } = useListCancellationsQuery({ ...arg, page, pageSize: PAGE }, { refetchOnMountOrArgChange: true });
  const [loadAll, { isFetching: loadingAll }] = useLazyListCancellationsQuery();
  const canReport = perm.can([P.ordersViewAll, P.ordersViewOwn]);

  const openReport = async () => {
    try {
      const all = await loadAll({ ...arg, page: 1, pageSize: 2000 }).unwrap();
      if (!all.items.length) return toast.error('No cancelled orders for these filters');
      setRows(all.items.map((c, i) => ({ ...c, sr: i + 1 })) as unknown as Row[]);
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <div>
      <PageHeader
        title="Cancelled orders"
        subtitle="Orders that were cancelled: who cancelled them, why, and the refund."
        actions={
          canReport && (
            <Button size="sm" variant="secondary" loading={loadingAll} onClick={() => void openReport()} title="The cancelled orders report: to view, print or download">
              Cancelled orders report
            </Button>
          )
        }
      />
      <Section compact>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 340, maxWidth: '100%' }}>
            <Input type="search" value={text1} onChange={(e) => setText(e.target.value)} placeholder="Search PBO, order no., customer or phone" aria-label="Search" />
          </div>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-auto" aria-label="Refund">
            <option value="">Refund: all</option>
            {Object.entries(REFUND_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            From
            <Input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-auto" />
          </label>
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            To
            <Input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-auto" />
          </label>
          {isFetching && <Spinner className="size-4 text-slate-400" />}
        </div>

        {isError ? (
          <ErrorState message="Could not load the cancelled orders." onRetry={() => void refetch()} />
        ) : !isFetching && !data?.items.length ? (
          <EmptyState title="No cancelled orders" description="An order is cancelled from its own page (Cancel order)." />
        ) : (
          <div style={{ overflowX: 'auto', marginTop: 8 }}>
            <table className="min-w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  {['PBO / Order', 'Customer', 'Car', 'Cancelled', 'By', 'Reason', 'Salesperson', 'Received', 'Refund', 'Refund status'].map((h) => (
                    <th key={h} className="py-1 pr-2 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.items ?? []).map((c: Cancellation) => {
                  const info = REFUND_LABELS[c.refundStatus] ?? REFUND_LABELS.none!;
                  return (
                    <tr key={c.orderId} className="cursor-pointer align-top leading-snug hover:bg-slate-50" onClick={() => navigate(`/sales/orders/${c.orderId}`)}>
                      <td className="py-1 pr-2">
                        <span className="block font-medium text-slate-900">{c.pboNo ?? '—'}</span>
                        <span className="font-mono text-xs text-slate-500">{c.orderNo}</span>
                      </td>
                      <td className="py-1 pr-2">
                        <span className="block font-medium text-slate-900">{c.customerName ?? '—'}</span>
                        <span className="text-xs text-slate-500">{c.customerMobile ?? ''}</span>
                      </td>
                      <td className="py-1 pr-2" style={{ minWidth: 140 }}>
                        <span className="line-clamp-2">{[c.model, c.variant].filter(Boolean).join(' ')}</span>
                      </td>
                      <td className="py-1 pr-2 whitespace-nowrap">
                        {c.docDate ? formatDate(c.docDate) : '—'}
                        <span className="block text-xs text-slate-500">{c.cancelledByName ? `recorded by ${c.cancelledByName}` : ''}</span>
                      </td>
                      <td className="py-1 pr-2 whitespace-nowrap">
                        {c.cancelledBy ? <Badge tone="gray">{cancelledByLabel(c.cancelledBy)}</Badge> : '—'}
                      </td>
                      <td className="py-1 pr-2" style={{ minWidth: 190, maxWidth: 260 }} title={c.reason ?? undefined}>
                        <span className="line-clamp-2">{c.reason ? readable(c.reason) : '—'}</span>
                      </td>
                      <td className="py-1 pr-2">{c.salespersonName ?? '—'}</td>
                      <td className="py-1 pr-2 whitespace-nowrap tabular-nums">{formatMoney(c.received)}</td>
                      <td className="py-1 pr-2 whitespace-nowrap font-medium tabular-nums">{c.recorded ? formatMoney(c.refundAmount) : '—'}</td>
                      <td className="py-1 pr-2 whitespace-nowrap">
                        <Badge tone={c.recorded ? info.tone : 'gray'}>{c.recorded ? info.label : 'Not recorded'}</Badge>
                        {c.chequeNo && <span className="block text-xs text-slate-500">Cheque {c.chequeNo}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > PAGE && (
          <div className="mt-3">
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </div>
        )}
      </Section>
      {rows && <ReportDialog title="Cancelled orders report" periodLabel={from || to ? `${from ? `from ${formatDate(from)} ` : ''}${to ? `to ${formatDate(to)}` : ''}`.trim() : 'all time'} rows={rows} cols={COLUMNS} format="a3" sheetName="Cancelled orders" summary={`${rows.length} cancelled orders.`} onClose={() => setRows(null)} />}
    </div>
  );
}
