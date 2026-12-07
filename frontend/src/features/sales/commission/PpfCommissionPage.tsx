import { useState } from 'react';
import { Link } from 'react-router';
import { Button, EmptyState, ErrorState, Field, Input, PageHeader, Section, Spinner } from '@/shared/components/ui';
import { karachiToday } from '@/shared/components';
import { formatDate, formatMoney } from '@/shared/lib';
import { useListPpfCommissionQuery } from '../salesApi';
import { monthName, shiftMonth } from './months';

/**
 * Commission on PPF sold, month by month: each salesperson, the vouchers they sold and what each one earns. The PPF team
 * and the System Admin see everyone; a salesperson sees their own.
 */
export default function PpfCommissionPage() {
  const thisMonth = karachiToday().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [closed, setClosed] = useState<string[]>([]);
  const { data, isLoading, isFetching, isError, refetch } = useListPpfCommissionQuery({ month }, { refetchOnMountOrArgChange: true });

  return (
    <div className="space-y-4">
      <PageHeader title="PPF commission" subtitle="8,000 at the full price · 6,000 with a discount up to 30,000 · 4,000 with a bigger discount" />
      <div className="flex flex-wrap items-end gap-4">
        <Button variant="secondary" onClick={() => setMonth(shiftMonth(month, -1))}>
          ← {monthName(shiftMonth(month, -1))}
        </Button>
        <Field label="Month" htmlFor="pc-month">
          <Input id="pc-month" type="month" max={thisMonth} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </Field>
        {month < thisMonth && (
          <Button variant="secondary" onClick={() => setMonth(shiftMonth(month, 1))}>
            {monthName(shiftMonth(month, 1))} →
          </Button>
        )}
        {data && !isFetching && (
          <div className="surface px-3 py-2">
            <p className="text-xs font-medium tracking-wide text-slate-500">{data.all ? 'Commission to give' : 'Your commission'} for {monthName(data.month)}</p>
            <p className="text-xl font-semibold tabular-nums text-emerald-700">{formatMoney(data.total)}</p>
            <p className="text-xs text-slate-500">
              {data.count} PPF sold {month === thisMonth ? 'so far (the month is still running)' : '(1st to the last day of the month)'}
            </p>
          </div>
        )}
      </div>
      {isLoading || isFetching ? (
        <Spinner className="mx-auto my-12 size-5 text-slate-400" />
      ) : isError || !data ? (
        <ErrorState message="Could not load the commission." onRetry={() => void refetch()} />
      ) : !data.people.length ? (
        <EmptyState title="No PPF sold in this month" />
      ) : (
        data.people.map((p) => {
          const key = p.name ?? '';
          const open = !closed.includes(key);
          return (
            <Section key={key} title={p.name ?? 'No salesperson entered'}>
              <button type="button" className="mb-2 text-sm text-slate-600 hover:underline" aria-expanded={open} onClick={() => setClosed((c) => (open ? [...c, key] : c.filter((x) => x !== key)))}>
                {p.vouchers.length} PPF · sold for {formatMoney(p.sales)} ·{' '}
                {p.name ? <b className="text-emerald-700">commission {formatMoney(p.commission)}</b> : <b className="text-amber-700">enter the salesperson on the voucher to count it</b>} · {open ? 'hide' : 'show'}
              </button>
              {open && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-500">
                        {['Voucher', 'Sold on', 'Customer', 'Dealership', 'Price before discount', 'Discount', 'Sold for', 'Un-paid', 'Commission'].map((h, i) => (
                          <th key={h} className={`py-1 pr-3 font-medium ${i > 3 ? 'text-right' : ''}`}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {p.vouchers.map((v) => (
                        <tr key={v.id}>
                          <td className="py-1.5 pr-3">
                            <Link to={`/sales/ppf-forms/${v.id}`} className="font-medium text-brand-700 hover:underline">
                              {v.formNo}
                            </Link>
                          </td>
                          <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(v.soldOn)}</td>
                          <td className="py-1.5 pr-3">{v.customer ?? '—'}</td>
                          <td className="py-1.5 pr-3 text-slate-600">{v.dealershipName}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(v.amount)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(v.discount)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(v.price)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600">{formatMoney(v.unpaid)}</td>
                          <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{p.name ? formatMoney(v.commission) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          );
        })
      )}
    </div>
  );
}
