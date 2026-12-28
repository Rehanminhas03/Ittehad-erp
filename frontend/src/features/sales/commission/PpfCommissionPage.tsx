import { useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, Checkbox, EmptyState, ErrorState, Field, Input, PageHeader, Section, Select, Spinner } from '@/shared/components/ui';
import { karachiToday } from '@/shared/components';
import { usePermission } from '@/shared/hooks';
import { formatDate, formatMoney } from '@/shared/lib';
import { labelOf, P, PAYMENT_INSTRUMENTS } from '../permissions';
import { useListPpfCommissionQuery } from '../salesApi';
import { PPF_COMMISSION_CLAUSE } from './clause';
import { CommissionHistoryButton } from './CommissionHistory';
import { monthName, shiftMonth } from './months';
import { PayCommissionDialog } from './PayCommissionDialog';
import { type CommissionVoucher as Voucher, commissionTotals, narrowPeople, ratesText } from './ppfCommissionView';

const STATUS = { pending: { label: 'Pending', tone: 'amber' }, unpaid: { label: 'Unpaid', tone: 'red' }, paid: { label: 'Paid', tone: 'green' } } as const;

/** What a pending commission still waits for. */
const waitingFor = (v: Voucher) => [Number(v.unpaid) > 0 ? `${formatMoney(v.unpaid)} to be paid` : null, v.deliveredOn ? null : 'car not delivered yet'].filter(Boolean).join(' · ');

function StatusCell({ v }: { v: Voucher }) {
  const s = STATUS[v.status];
  const how = v.paidSource === 'reconciliation' ? v.paidReference : [v.paidOn && formatDate(v.paidOn), labelOf(PAYMENT_INSTRUMENTS, v.paidMethod), v.paidReference, v.paidByName && `by ${v.paidByName}`].filter(Boolean).join(' · ');
  return (
    <>
      <Badge tone={s.tone}>{s.label}</Badge>
      {v.status === 'paid' && how && <span className="block min-w-36 text-xs text-slate-500">{how}</span>}
      {v.status === 'unpaid' && v.blocked && <span className="block min-w-44 text-xs text-amber-700">{v.blocked}</span>}
      {v.review && <span className="block min-w-44 text-xs text-red-700">To check: {v.review}</span>}
    </>
  );
}

interface VouchersProps {
  rows: Voucher[];
  pending?: boolean;
  named: boolean;
  /** Opens the voucher; Accounts see the number only. */
  linked: boolean;
  chosen?: number[];
  onChoose?: (id: number, on: boolean) => void;
  onPay?: (v: Voucher) => void;
}
function Vouchers({ rows, pending, named, linked, chosen = [], onChoose, onPay }: VouchersProps) {
  const heads = ['Voucher', 'Sold on', 'Customer', 'Dealership', pending ? 'Waiting for' : 'Delivered on', ...(pending ? [] : ['Status']), 'Discount', 'Extra', 'Add-ons', 'Sold for', 'Commission'];
  const firstNumber = heads.indexOf('Discount');
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            {onChoose && (
              <th className="w-px py-1 pr-3">
                <span className="sr-only">Choose</span>
              </th>
            )}
            {heads.map((h, i) => (
              <th key={h} className={`py-1 pr-3 font-medium ${i >= firstNumber ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
            {!pending && (
              <th className="py-1">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((v) => (
            <tr key={v.id} className="align-top">
              {onChoose && (
                <td className="py-1.5 pr-3">
                  {v.canPay && v.commissionId && <Checkbox label={<span className="sr-only">Choose {v.formNo}</span>} checked={chosen.includes(v.commissionId)} onChange={(e) => onChoose(v.commissionId!, e.target.checked)} />}
                </td>
              )}
              <td className="py-1.5 pr-3 whitespace-nowrap">
                {linked ? (
                  <Link to={`/sales/ppf-forms/${v.id}`} className="font-medium text-brand-700 hover:underline">
                    {v.formNo}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-900">{v.formNo}</span>
                )}
              </td>
              <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(v.soldOn)}</td>
              <td className="py-1.5 pr-3">{v.customer ?? '—'}</td>
              <td className="py-1.5 pr-3 text-slate-600">{v.dealershipName}</td>
              <td className={`py-1.5 pr-3 ${pending ? 'text-amber-700' : 'whitespace-nowrap'}`}>
                {pending ? waitingFor(v) : formatDate(v.deliveredOn)}
                {pending && v.review && <span className="block text-xs text-red-700">To check: {v.review}</span>}
              </td>
              {!pending && (
                <td className="py-1.5 pr-3">
                  <StatusCell v={v} />
                </td>
              )}
              <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(v.discount)}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{Number(v.extra) > 0 ? formatMoney(v.extra) : '—'}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{Number(v.addOns) > 0 ? formatMoney(v.addOns) : '—'}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(v.price)}</td>
              <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums ${pending ? 'text-slate-500' : ''}`}>{named ? formatMoney(v.commission) : '—'}</td>
              {!pending && (
                <td className="py-1.5 text-right whitespace-nowrap">
                  {onPay && v.canPay && (
                    <Button size="sm" variant="secondary" onClick={() => onPay(v)}>
                      Mark paid
                    </Button>
                  )}
                  {v.commissionId && <CommissionHistoryButton id={v.commissionId} formNo={v.formNo} />}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Commission on PPF sold: each salesperson, what they earned in the month chosen (the month the car was delivered to the
 * customer), whether it is paid, and what is still pending. The PPF team, Accounts and managers see everyone; a salesperson
 * sees their own. Accounts, the Sales Manager and the System Admin mark it paid; a payment is taken back in Administration.
 */
export default function PpfCommissionPage() {
  const perm = usePermission();
  const thisMonth = karachiToday().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [closed, setClosed] = useState<string[]>([]);
  const [picked, setFilter] = useState({ dealershipId: '', person: '', status: '' });
  const [chosen, setChosen] = useState<number[]>([]);
  const [paying, setPaying] = useState<{ name: string; vouchers: Voucher[] } | null>(null);
  const { data, isLoading, isFetching, isError, refetch } = useListPpfCommissionQuery({ month }, { refetchOnMountOrArgChange: true });
  const linked = perm.can([P.ppfViewAll, P.ppfViewOwn]);
  const go = (m: string) => {
    setMonth(m);
    setChosen([]);
  };

  const everyone = data?.people ?? [];
  const dealerships = [...new Map(everyone.flatMap((p) => [...p.vouchers, ...p.pending]).map((v) => [v.dealershipId, v.dealershipName]))].sort((a, b) => a[1].localeCompare(b[1]));
  // Someone or a dealership with nothing in this month is not in the lists: that filter is off.
  const filter = {
    ...picked,
    person: everyone.some((p) => p.key === picked.person) ? picked.person : '',
    dealershipId: dealerships.some(([id]) => String(id) === picked.dealershipId) ? picked.dealershipId : '',
  };
  const people = narrowPeople(everyone, filter);
  const totals = commissionTotals(people);
  const filtered = !!(filter.dealershipId || filter.person || filter.status);

  const card = (label: string, value: string | number, hint: string, tone: string) => (
    <div className="surface px-3 py-2">
      <p className="text-xs font-medium tracking-wide text-slate-500">{label}</p>
      <p className={`text-xl font-semibold tabular-nums ${tone}`}>{formatMoney(String(value))}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="PPF commission" subtitle={data ? ratesText(data.structure, data.rates) : undefined} />
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">{PPF_COMMISSION_CLAUSE}</p>
      <div className="flex flex-wrap items-end gap-4">
        <Button variant="secondary" onClick={() => go(shiftMonth(month, -1))}>
          ← {monthName(shiftMonth(month, -1))}
        </Button>
        <Field label="Month the car was delivered" htmlFor="pc-month">
          <Input id="pc-month" type="month" max={thisMonth} value={month} onChange={(e) => e.target.value && go(e.target.value)} />
        </Field>
        {month < thisMonth && (
          <Button variant="secondary" onClick={() => go(shiftMonth(month, 1))}>
            {monthName(shiftMonth(month, 1))} →
          </Button>
        )}
        {dealerships.length > 1 && (
          <Field label="Dealership" htmlFor="pc-dealership">
            <Select id="pc-dealership" value={filter.dealershipId} onChange={(e) => setFilter((f) => ({ ...f, dealershipId: e.target.value }))}>
              <option value="">All dealerships</option>
              {dealerships.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {data?.all && everyone.length > 1 && (
          <Field label="Salesperson" htmlFor="pc-person">
            <Select id="pc-person" value={filter.person} onChange={(e) => setFilter((f) => ({ ...f, person: e.target.value }))}>
              <option value="">All salespeople</option>
              {everyone
                .filter((p) => p.name)
                .map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </Field>
        )}
        <Field label="Status" htmlFor="pc-status">
          <Select id="pc-status" value={filter.status} onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))}>
            <option value="">All</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
          </Select>
        </Field>
      </div>
      {data && !isFetching && (
        <div className="flex flex-wrap gap-4">
          {card(`${data.all ? 'Commission' : 'Your commission'} for ${monthName(data.month)}`, totals.total, `${totals.count} PPF delivered`, 'text-slate-900')}
          {card('Paid', totals.paid, `of ${monthName(data.month)}`, 'text-emerald-700')}
          {card('Unpaid', totals.unpaid, `of ${monthName(data.month)}`, 'text-red-700')}
          {!filtered && card('Unpaid (all months)', data.owedTotal, `${data.owedCount} PPF delivered and not paid yet`, 'text-red-700')}
          {card('Pending (all months)', totals.pending, `${totals.pendingCount} PPF not delivered yet`, 'text-amber-700')}
        </div>
      )}
      {data && !isFetching && data.all && people.some((p) => p.name) && (
        <Section title={`Every salesperson, ${monthName(data.month)}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  {['Salesperson', 'PPF delivered', 'Sold for', 'Commission', 'Paid', 'Unpaid', 'PPF pending', 'Commission pending'].map((h, i) => (
                    <th key={h} className={`py-1 pr-3 font-medium ${i ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {people
                  .filter((p) => p.name)
                  .map((p) => (
                    <tr key={p.key}>
                      <td className="py-1.5 pr-3 font-medium text-slate-900">{p.name}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{p.vouchers.length}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(String(p.sales))}</td>
                      <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{formatMoney(String(p.total))}</td>
                      <td className="py-1.5 pr-3 text-right text-emerald-700 tabular-nums">{formatMoney(String(p.paid))}</td>
                      <td className="py-1.5 pr-3 text-right text-red-700 tabular-nums">{formatMoney(String(p.unpaid))}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{p.pending.length}</td>
                      <td className="py-1.5 pr-3 text-right text-amber-700 tabular-nums">{formatMoney(String(p.pendingTotal))}</td>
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
      ) : !people.length ? (
        <EmptyState title={filtered ? 'No commission matches these filters' : 'No PPF commission yet'} />
      ) : (
        people.map((p) => {
          const open = !closed.includes(p.key);
          const payable = p.vouchers.filter((v) => v.canPay && v.commissionId);
          const mine = payable.filter((v) => chosen.includes(v.commissionId!));
          const ids = payable.map((v) => v.commissionId!);
          const allChosen = payable.length > 0 && mine.length === payable.length;
          return (
            <Section key={p.key} title={p.name ?? 'No salesperson entered'}>
              <button type="button" className="mb-2 text-left text-sm text-slate-600 hover:underline" aria-expanded={open} onClick={() => setClosed((c) => (open ? [...c, p.key] : c.filter((x) => x !== p.key)))}>
                {p.name ? (
                  <>
                    <b className="text-slate-900">
                      {monthName(data.month)}: {formatMoney(String(p.total))}
                    </b>{' '}
                    ({p.vouchers.length} PPF) · <b className="text-emerald-700">Paid: {formatMoney(String(p.paid))}</b> · <b className="text-red-700">Unpaid: {formatMoney(String(p.unpaid))}</b> ·{' '}
                    <b className="text-amber-700">Pending: {formatMoney(String(p.pendingTotal))}</b> ({p.pending.length} PPF)
                  </>
                ) : (
                  <b className="text-amber-700">Enter the salesperson on the voucher to count it</b>
                )}{' '}
                · {open ? 'hide' : 'show'}
              </button>
              {open && (
                <div className="space-y-3">
                  {payable.length > 1 && (
                    <div className="flex flex-wrap items-center gap-4">
                      <Checkbox label={`Choose all ${payable.length} unpaid`} checked={allChosen} onChange={(e) => setChosen((c) => [...c.filter((id) => !ids.includes(id)), ...(e.target.checked ? ids : [])])} />
                      <Button size="sm" disabled={!mine.length} onClick={() => setPaying({ name: p.name!, vouchers: mine })}>
                        Mark {mine.length || 'chosen'} paid{mine.length ? ` (${formatMoney(String(mine.reduce((n, v) => n + Number(v.commission), 0)))})` : ''}
                      </Button>
                    </div>
                  )}
                  {p.vouchers.length > 0 && (
                    <Vouchers
                      rows={p.vouchers}
                      named={!!p.name}
                      linked={linked}
                      chosen={chosen}
                      onChoose={payable.length > 1 ? (id, on) => setChosen((c) => (on ? [...c, id] : c.filter((x) => x !== id))) : undefined}
                      onPay={(v) => setPaying({ name: p.name!, vouchers: [v] })}
                    />
                  )}
                  {p.pending.length > 0 && (
                    <div>
                      <p className="mb-1 text-xs font-semibold tracking-wide text-amber-700 uppercase">Pending</p>
                      <Vouchers rows={p.pending} pending named={!!p.name} linked={linked} />
                    </div>
                  )}
                </div>
              )}
            </Section>
          );
        })
      )}
      {paying && (
        <PayCommissionDialog
          name={paying.name}
          vouchers={paying.vouchers}
          onClose={() => setPaying(null)}
          onPaid={() => {
            setPaying(null);
            setChosen([]);
          }}
        />
      )}
    </div>
  );
}
