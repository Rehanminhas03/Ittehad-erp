import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Badge, Button, EmptyState, ErrorState, Input, PageHeader, Pagination, Section, Spinner } from '@/shared/components/ui';
import { formatDate, formatMoney } from '@/shared/lib';
import { useListSalesOrdersQuery } from '../salesApi';

type Show = 'all' | 'due' | 'paid';
const PAGE = 25;

/**
 * Payments (the Sales Admin): find an order by PBO, order number, customer or phone, see what is paid and what is due,
 * and press Add payment to land on that order's payment form.
 */
export default function PaymentsPage() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [show, setShow] = useState<Show>('all');
  // Search a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [text]);
  const { data, isFetching, isError, refetch } = useListSalesOrdersQuery({ q: q || undefined, page, pageSize: PAGE, sort: '-createdAt' }, { refetchOnMountOrArgChange: true });
  const rows = (data?.items ?? []).filter((o) => (show === 'due' ? Number(o.balanceDue ?? 0) > 0 : show === 'paid' ? Number(o.balanceDue ?? 0) <= 0 : true));

  return (
    <div>
      <PageHeader title="Payments" subtitle="Find the order by PBO, order number, customer name or phone, then add the payment on it." />
      <Section compact>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 380, maxWidth: '100%' }}>
            <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search PBO, order no., customer or phone" aria-label="Search orders" />
          </div>
          <span style={{ display: 'inline-flex', gap: 6 }}>
            {(
              [
                ['all', 'All'],
                ['due', 'Balance due'],
                ['paid', 'Fully paid'],
              ] as const
            ).map(([key, label]) => (
              <Button key={key} size="sm" variant={show === key ? 'primary' : 'secondary'} onClick={() => setShow(key)}>
                {label}
              </Button>
            ))}
          </span>
          {isFetching && <Spinner className="size-4 text-slate-400" />}
        </div>

        {isError ? (
          <ErrorState message="Could not load the orders." onRetry={() => void refetch()} />
        ) : !isFetching && !rows.length ? (
          <EmptyState title="No order found" description={q ? 'Try the PBO number, or part of the customer name.' : 'Nothing to show here.'} />
        ) : (
          <div style={{ overflowX: 'auto', marginTop: 8 }}>
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  {['PBO / Order', 'Customer', 'Lead', 'Car', 'Total', 'Received', 'Balance', 'Status', ''].map((h) => (
                    <th key={h} className="py-1.5 pr-3 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((o) => {
                  const due = Number(o.balanceDue ?? 0);
                  const cancelled = o.status === 'cancelled';
                  return (
                    <tr key={o.id} className={cancelled ? 'bg-slate-50 text-slate-400' : 'cursor-pointer hover:bg-slate-50'} onClick={() => navigate(`/sales/orders/${o.id}`)}>
                      <td className="py-1.5 pr-3">
                        <span className="block font-medium text-slate-900">{o.pboNo ?? '—'}</span>
                        <span className="font-mono text-xs text-slate-500">{o.orderNo}</span>
                      </td>
                      <td className="py-1.5 pr-3">
                        <span className="block font-medium text-slate-900">{o.customerName ?? '—'}</span>
                        <span className="text-xs text-slate-500">{o.customerMobile ?? ''}</span>
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {o.leadId ? (
                          <Link to={`/sales/leads/${o.leadId}`} className="text-brand-700 hover:underline">
                            {o.leadNo ?? 'Open lead'}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-1.5 pr-3">{[o.modelName, o.variant].filter(Boolean).join(' ')}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">{formatMoney(o.totalAmount)}</td>
                      <td className="py-1.5 pr-3 font-medium whitespace-nowrap text-emerald-700">{formatMoney(o.amountReceived ?? '0')}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">{due > 0 ? <span className="font-medium text-amber-700">{formatMoney(String(due))}</span> : '—'}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        {cancelled ? <Badge tone="gray">Cancelled</Badge> : due > 0 ? <Badge tone="amber">Balance due</Badge> : <Badge tone="green">✓ Fully paid</Badge>}
                        <span className="ml-2 text-xs text-slate-500">{formatDate(o.createdAt)}</span>
                      </td>
                      <td className="py-1.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {!cancelled && due > 0 && (
                          <Button size="sm" onClick={() => navigate(`/sales/orders/${o.id}?addPayment=1`)}>
                            Add payment
                          </Button>
                        )}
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
    </div>
  );
}
