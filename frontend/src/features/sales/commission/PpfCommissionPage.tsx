import { useState } from 'react';
import { Link } from 'react-router';
import { Button, EmptyState, ErrorState, Field, Input, PageHeader, Section, Spinner } from '@/shared/components/ui';
import { karachiToday } from '@/shared/components';
import { formatDate, formatMoney } from '@/shared/lib';
import { type PpfCommission, useListPpfCommissionQuery } from '../salesApi';
import { monthName, shiftMonth } from './months';
import { PPF_COMMISSION_CLAUSE } from './clause';

type Voucher = PpfCommission['people'][number]['vouchers'][number];

/** What a pending commission still waits for. */
const waitingFor = (v: Voucher) => [Number(v.unpaid) > 0 ? `${formatMoney(v.unpaid)} to be paid` : null, v.deliveredOn ? null : 'car not delivered yet'].filter(Boolean).join(' · ');

function Vouchers({ rows, pending, named }: { rows: Voucher[]; pending?: boolean; named: boolean }) {
  const heads = ['Voucher', 'Sold on', 'Customer', 'Dealership', pending ? 'Waiting for' : 'Earned on', 'Discount', 'Extra', 'Add-ons', 'Sold for', 'Commission'];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            {heads.map((h, i) => (
              <th key={h} className={`py-1 pr-3 font-medium ${i > 4 ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((v) => (
            <tr key={v.id}>
              <td className="py-1.5 pr-3">
                <Link to={`/sales/ppf-forms/${v.id}`} className="font-medium text-brand-700 hover:underline">
                  {v.formNo}
                </Link>
              </td>
              <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(v.soldOn)}</td>
              <td className="py-1.5 pr-3">{v.customer ?? '—'}</td>
              <td className="py-1.5 pr-3 text-slate-600">{v.dealershipName}</td>
              <td className={`py-1.5 pr-3 ${pending ? 'text-amber-700' : 'whitespace-nowrap'}`}>{pending ? waitingFor(v) : formatDate(v.earnedOn)}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(v.discount)}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{Number(v.extra) > 0 ? formatMoney(v.extra) : '—'}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{Number(v.addOns) > 0 ? formatMoney(v.addOns) : '—'}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(v.price)}</td>
              <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums ${pending ? 'text-slate-500' : ''}`}>{named ? formatMoney(v.commission) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Commission on PPF sold: each salesperson, what they earned in the month chosen (voucher paid in full and the car
 * delivered) and what is still pending. The PPF team and the System Admin see everyone; a salesperson sees their own.
 */
export default function PpfCommissionPage() {
  const thisMonth = karachiToday().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [closed, setClosed] = useState<string[]>([]);
  const { data, isLoading, isFetching, isError, refetch } = useListPpfCommissionQuery({ month }, { refetchOnMountOrArgChange: true });

  const card = (label: string, value: string, hint: string, tone: string) => (
    <div className="surface px-3 py-2">
      <p className="text-xs font-medium tracking-wide text-slate-500">{label}</p>
      <p className={`text-xl font-semibold tabular-nums ${tone}`}>{formatMoney(value)}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="PPF commission" subtitle="10,000 above the price · 8,000 at the full price · 6,000 with a discount up to 30,000 · 4,000 with a bigger discount" />
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">{PPF_COMMISSION_CLAUSE}</p>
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
          <>
            {card(`${data.all ? 'Commission to give' : 'Your commission'} for ${monthName(data.month)}`, data.total, `${data.count} PPF paid and delivered`, 'text-emerald-700')}
            {card('Pending (all months)', data.pendingTotal, `${data.pendingCount} PPF not yet paid in full or delivered`, 'text-amber-700')}
          </>
        )}
      </div>
      {data && !isFetching && data.all && data.people.some((p) => p.name) && (
        <Section title={`Every salesperson, ${monthName(data.month)}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 pr-3 font-medium">Salesperson</th>
                  <th className="py-1 pr-3 text-right font-medium">PPF earned</th>
                  <th className="py-1 pr-3 text-right font-medium">Sold for</th>
                  <th className="py-1 pr-3 text-right font-medium">Commission earned</th>
                  <th className="py-1 pr-3 text-right font-medium">PPF pending</th>
                  <th className="py-1 text-right font-medium">Commission pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.people
                  .filter((p) => p.name)
                  .map((p) => (
                    <tr key={p.name}>
                      <td className="py-1.5 pr-3 font-medium text-slate-900">{p.name}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{p.vouchers.length}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(p.sales)}</td>
                      <td className="py-1.5 pr-3 text-right font-semibold text-emerald-700 tabular-nums">{formatMoney(p.commission)}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{p.pending.length}</td>
                      <td className="py-1.5 text-right text-amber-700 tabular-nums">{formatMoney(p.pendingCommission)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
      {isLoading || isFetching ? (
        <Spinner className="mx-auto my-12 size-5 text-slate-400" />
      ) : isError || !data ? (
        <ErrorState message="Could not load the commission." onRetry={() => void refetch()} />
      ) : !data.people.length ? (
        <EmptyState title="No PPF commission yet" />
      ) : (
        data.people.map((p) => {
          const key = p.name ?? '';
          const open = !closed.includes(key);
          return (
            <Section key={key} title={p.name ?? 'No salesperson entered'}>
              <button type="button" className="mb-2 text-sm text-slate-600 hover:underline" aria-expanded={open} onClick={() => setClosed((c) => (open ? [...c, key] : c.filter((x) => x !== key)))}>
                {p.name ? (
                  <>
                    <b className="text-emerald-700">
                      Earned in {monthName(data.month)}: {formatMoney(p.commission)}
                    </b>{' '}
                    ({p.vouchers.length} PPF) · <b className="text-amber-700">Pending: {formatMoney(p.pendingCommission)}</b> ({p.pending.length} PPF)
                  </>
                ) : (
                  <b className="text-amber-700">Enter the salesperson on the voucher to count it</b>
                )}{' '}
                · {open ? 'hide' : 'show'}
              </button>
              {open && (
                <div className="space-y-3">
                  {p.vouchers.length > 0 && <Vouchers rows={p.vouchers} named={!!p.name} />}
                  {p.pending.length > 0 && (
                    <div>
                      <p className="mb-1 text-xs font-semibold tracking-wide text-amber-700 uppercase">Pending</p>
                      <Vouchers rows={p.pending} pending named={!!p.name} />
                    </div>
                  )}
                </div>
              )}
            </Section>
          );
        })
      )}
    </div>
  );
}
