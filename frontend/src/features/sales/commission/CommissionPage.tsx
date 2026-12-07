import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, Section, Spinner } from '@/shared/components/ui';
import { karachiToday } from '@/shared/components';
import { usePermission, useToast } from '@/shared/hooks';
import { formatDate, formatMoney } from '@/shared/lib';
import { P } from '../permissions';
import { type CommissionEntry, useListCommissionQuery, useReceiveCommissionMonthMutation, useReceiveCommissionMutation, useSetCommissionRateMutation, useUndoCommissionReceivedMutation } from '../salesApi';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const nextMonth = (ym: string) => (ym.slice(5, 7) === '12' ? `${Number(ym.slice(0, 4)) + 1}-01` : `${ym.slice(0, 4)}-${String(Number(ym.slice(5, 7)) + 1).padStart(2, '0')}`);
const sum = (list: CommissionEntry[], pick: (e: CommissionEntry) => string | null) => list.reduce((s, e) => s + Number(pick(e) ?? 0), 0);

type Group = { month: string; entries: CommissionEntry[]; cars: number; earned: number; received: number; pending: number; dueFrom: string };

/**
 * Commission (the System Admin; the CEO and Management look): a fixed amount per car by model, earned the day the car's invoice is
 * received at the dealership, and received from the maker about a month later. Month by month: what was earned, when it is due,
 * and what is received. The System Admin marks a car, or a whole month, as received, and sets the rate of each model.
 */
export default function CommissionPage() {
  const perm = usePermission();
  const toast = useToast();
  const { data, isLoading, isError, refetch } = useListCommissionQuery({}, { refetchOnMountOrArgChange: true });
  const [receive, { isLoading: receiving }] = useReceiveCommissionMutation();
  const [undo] = useUndoCommissionReceivedMutation();
  const [receiveMonth, { isLoading: receivingMonth }] = useReceiveCommissionMonthMutation();
  const [setRate, { isLoading: saving }] = useSetCommissionRateMutation();
  const [tab, setTab] = useState<'months' | 'rates'>('months');
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ kind: 'one'; entry: CommissionEntry } | { kind: 'month'; group: Group } | null>(null);
  const [form, setForm] = useState({ receivedOn: karachiToday(), reference: '' });
  const [rates, setRates] = useState<Record<number, string>>({});
  const canManage = !!data?.canManage && perm.can(P.commissionManage);
  const today = data?.today ?? karachiToday();
  const thisMonth = today.slice(0, 7);

  const groups = useMemo<Group[]>(() => {
    const by = new Map<string, CommissionEntry[]>();
    for (const e of data?.entries ?? []) by.set(e.earnedOn.slice(0, 7), [...(by.get(e.earnedOn.slice(0, 7)) ?? []), e]);
    return [...by.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, entries]) => ({
        month,
        entries: [...entries].sort((a, b) => b.earnedOn.localeCompare(a.earnedOn)),
        cars: entries.length,
        earned: sum(entries, (e) => e.amount),
        received: sum(entries.filter((e) => e.status === 'received'), (e) => e.receivedAmount ?? e.amount),
        pending: sum(entries.filter((e) => e.status === 'pending'), (e) => e.amount),
        dueFrom: nextMonth(month),
      }));
  }, [data]);

  if (isLoading) return <Spinner className="mx-auto my-12 size-5 text-slate-400" />;
  if (isError || !data) return <ErrorState message="Could not load the commission." onRetry={() => void refetch()} />;

  const all = data.entries;
  const pending = all.filter((e) => e.status === 'pending');
  const dueNow = pending.filter((e) => e.dueOn <= today);
  const dueThisMonth = pending.filter((e) => e.dueOn > today && e.dueOn.slice(0, 7) === thisMonth);
  const dueNext = pending.filter((e) => e.dueOn.slice(0, 7) === nextMonth(thisMonth));
  const receivedThisMonth = all.filter((e) => e.status === 'received' && (e.receivedOn ?? '').slice(0, 7) === thisMonth);
  const many = new Set(all.map((e) => e.dealershipId)).size > 1;

  const card = (label: string, value: number, hint: string, tone: string) => (
    <div className="surface px-3 py-2">
      <p className="text-xs font-medium tracking-wide text-slate-500">{label}</p>
      <p className="text-xl font-semibold tabular-nums" style={{ color: tone }}>
        {formatMoney(String(value))}
      </p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );

  const confirm = async () => {
    if (!asking) return;
    try {
      if (asking.kind === 'one') {
        await receive({ id: asking.entry.id, commissionReceiveRequest: { receivedOn: form.receivedOn, reference: form.reference.trim() || null } }).unwrap();
        toast.success('Commission marked as received');
      } else {
        const r = await receiveMonth({ commissionReceiveMonthRequest: { month: asking.group.month, receivedOn: form.receivedOn, reference: form.reference.trim() || null } }).unwrap();
        toast.success(`${r.cars} cars of ${monthName(asking.group.month)}: ${formatMoney(r.total)} marked as received`);
      }
      setAsking(null);
    } catch (e) {
      toast.error(e);
    }
  };
  const asked = asking?.kind === 'one' ? asking.entry : null;

  return (
    <div>
      <PageHeader title="Commission" subtitle="Earned when a car's invoice is received at the dealership, and received about a month later." />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {card('Not yet received', sum(pending, (e) => e.amount), `${pending.length} cars`, '#b45309')}
        {card('Due now', sum(dueNow, (e) => e.amount), `${dueNow.length} cars past their due date`, '#b91c1c')}
        {card('Due later this month', sum(dueThisMonth, (e) => e.amount), `${dueThisMonth.length} cars`, '#1d4ed8')}
        {card(`Due in ${monthName(nextMonth(thisMonth)).split(' ')[0]}`, sum(dueNext, (e) => e.amount), `${dueNext.length} cars`, '#1d4ed8')}
        {card('Received this month', sum(receivedThisMonth, (e) => e.receivedAmount ?? e.amount), `${receivedThisMonth.length} cars`, '#047857')}
      </div>

      <div className="mb-3 inline-flex gap-2">
        <Button size="sm" variant={tab === 'months' ? 'primary' : 'secondary'} onClick={() => setTab('months')}>
          By month
        </Button>
        <Button size="sm" variant={tab === 'rates' ? 'primary' : 'secondary'} onClick={() => setTab('rates')}>
          Rates
        </Button>
      </div>

      {tab === 'months' ? (
        <Section compact>
          {!groups.length ? (
            <EmptyState title="No commission yet" description="Commission is earned when the vehicle invoice of a car is received (Record invoice received on the order)." />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    {['Invoices received in', 'Cars', 'Commission earned', 'Due from', 'Received', 'Not yet received', 'Status', ''].map((h) => (
                      <th key={h} className="py-1.5 pr-4 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => {
                    const overdue = g.entries.some((e) => e.status === 'pending' && e.dueOn <= today);
                    const shown = open === g.month;
                    return (
                      <Fragment key={g.month}>
                        <tr className="cursor-pointer border-b border-slate-100 hover:bg-slate-50" onClick={() => setOpen(shown ? null : g.month)}>
                          <td className="py-2 pr-4 font-semibold whitespace-nowrap text-slate-900">
                            {shown ? '▾' : '▸'} {monthName(g.month)}
                            {g.month === thisMonth && <span className="ml-2 text-xs font-normal text-slate-500">this month</span>}
                          </td>
                          <td className="py-2 pr-4 tabular-nums">{g.cars}</td>
                          <td className="py-2 pr-4 font-medium whitespace-nowrap tabular-nums">{formatMoney(String(g.earned))}</td>
                          <td className="py-2 pr-4 whitespace-nowrap text-slate-600">{monthName(g.dueFrom)}</td>
                          <td className="py-2 pr-4 whitespace-nowrap text-emerald-700 tabular-nums">{formatMoney(String(g.received))}</td>
                          <td className="py-2 pr-4 whitespace-nowrap font-medium tabular-nums text-amber-700">{g.pending > 0 ? formatMoney(String(g.pending)) : '—'}</td>
                          <td className="py-2 pr-4 whitespace-nowrap">
                            {g.pending === 0 ? <Badge tone="green">Received</Badge> : overdue ? <Badge tone="red">Due</Badge> : <Badge tone="amber">Pending, due in {monthName(g.dueFrom).split(' ')[0]}</Badge>}
                          </td>
                          <td className="py-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            {canManage && g.pending > 0 && (
                              <Button size="sm" onClick={() => { setForm({ receivedOn: karachiToday(), reference: '' }); setAsking({ kind: 'month', group: g }); }}>
                                Mark month received
                              </Button>
                            )}
                          </td>
                        </tr>
                        {shown && (
                          <tr>
                            <td colSpan={8} className="bg-slate-50/70 px-3 py-2">
                              <table className="min-w-full text-[13px]">
                                <thead>
                                  <tr className="text-left text-xs text-slate-500">
                                    {['PBO / Order', 'Customer', 'Car', 'Invoice', 'Invoice received', ...(many ? ['Dealership'] : []), 'Commission', 'Due on', 'Status', ''].map((h) => (
                                      <th key={h} className="py-1 pr-3 font-medium whitespace-nowrap">
                                        {h}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {g.entries.map((e) => (
                                    <tr key={e.id}>
                                      <td className="py-1.5 pr-3">
                                        <Link to={`/sales/orders/${e.orderId}`} className="font-medium text-brand-700 hover:underline">
                                          {e.pboNo ?? e.orderNo}
                                        </Link>
                                        <span className="block font-mono text-xs text-slate-500">{e.orderNo}</span>
                                      </td>
                                      <td className="py-1.5 pr-3">{e.customerName ?? '—'}</td>
                                      <td className="py-1.5 pr-3">{[e.model, e.variant].filter(Boolean).join(' ')}</td>
                                      <td className="py-1.5 pr-3 font-mono text-xs">{e.invoiceNo ?? '—'}</td>
                                      <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(e.earnedOn)}</td>
                                      {many && <td className="py-1.5 pr-3">{e.dealershipName}</td>}
                                      <td className="py-1.5 pr-3 font-medium whitespace-nowrap tabular-nums">{formatMoney(e.amount)}</td>
                                      <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(e.dueOn)}</td>
                                      <td className="py-1.5 pr-3 whitespace-nowrap">
                                        {e.status === 'received' ? (
                                          <>
                                            <Badge tone="green">Received</Badge>
                                            <span className="ml-1 text-xs text-slate-500">
                                              {formatDate(e.receivedOn)}
                                              {e.reference ? ` · ${e.reference}` : ''}
                                            </span>
                                          </>
                                        ) : e.dueOn <= today ? (
                                          <Badge tone="red">Due</Badge>
                                        ) : (
                                          <Badge tone="amber">Pending</Badge>
                                        )}
                                      </td>
                                      <td className="py-1.5 whitespace-nowrap">
                                        {canManage &&
                                          (e.status === 'pending' ? (
                                            <Button size="sm" variant="secondary" onClick={() => { setForm({ receivedOn: karachiToday(), reference: '' }); setAsking({ kind: 'one', entry: e }); }}>
                                              Mark received
                                            </Button>
                                          ) : (
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              onClick={async () => {
                                                if (!window.confirm('This commission was marked received by mistake? It goes back to pending.')) return;
                                                try {
                                                  await undo({ id: e.id }).unwrap();
                                                  toast.success('Back to pending');
                                                } catch (err) {
                                                  toast.error(err);
                                                }
                                              }}
                                            >
                                              Undo
                                            </Button>
                                          ))}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      ) : (
        <Section compact title="Commission per car, by model">
          <p className="mb-3 text-sm text-slate-600">
            These are placeholders until the real amounts are set. A change applies to cars whose invoice is received from now on; the cars already counted keep the amount they were earned at.
          </p>
          <ul className="divide-y divide-slate-100">
            {data.rates.map((r) => {
              const v = rates[r.modelId] ?? String(Number(r.amount));
              const changed = Number(v) !== Number(r.amount);
              return (
                <li key={r.modelId} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span className="font-medium text-slate-900">{r.model}</span>
                  <span className="flex items-center gap-2">
                    <Input inputMode="decimal" value={v} disabled={!canManage} onChange={(e) => setRates((s) => ({ ...s, [r.modelId]: e.target.value }))} className="w-40 text-right" aria-label={`Commission for ${r.model}`} />
                    {canManage && (
                      <Button
                        size="sm"
                        loading={saving}
                        disabled={!changed || !(Number(v) >= 0)}
                        onClick={async () => {
                          try {
                            await setRate({ commissionRateRequest: { modelId: r.modelId, amount: Number(v).toFixed(2) } }).unwrap();
                            toast.success(`${r.model}: ${formatMoney(Number(v).toFixed(2))} per car`);
                            setRates((s) => {
                              const next = { ...s };
                              delete next[r.modelId];
                              return next;
                            });
                          } catch (e) {
                            toast.error(e);
                          }
                        }}
                      >
                        Save
                      </Button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {asking && (
        <Dialog
          open
          onClose={() => setAsking(null)}
          size={asking.kind === 'month' ? 'lg' : undefined}
          title={asking.kind === 'one' ? 'Commission received' : `Commission of ${monthName(asking.group.month)} received`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setAsking(null)}>
                Cancel
              </Button>
              <Button loading={receiving || receivingMonth} disabled={!form.receivedOn} onClick={() => void confirm()}>
                Mark received
              </Button>
            </>
          }
        >
          {asking.kind === 'month' ? (
            <div className="mb-4">
              <p className="mb-2 text-sm text-slate-700">
                The invoices received in <b>{monthName(asking.group.month)}</b>, and their commission. Marking the month received marks all of these.
              </p>
              <div style={{ maxHeight: 320, overflowY: 'auto' }} className="rounded-lg ring-1 ring-slate-200">
                <table className="min-w-full text-[13px]">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr className="text-left text-xs text-slate-500">
                      {['PBO / Order', 'Customer', 'Car', 'Invoice', 'Invoice received', 'Commission'].map((h) => (
                        <th key={h} className="px-2 py-1.5 font-medium whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {asking.group.entries
                      .filter((e) => e.status === 'pending')
                      .map((e) => (
                        <tr key={e.id}>
                          <td className="px-2 py-1">
                            <span className="font-medium text-slate-900">{e.pboNo ?? e.orderNo}</span>
                            <span className="block font-mono text-xs text-slate-500">{e.orderNo}</span>
                          </td>
                          <td className="px-2 py-1">{e.customerName ?? '—'}</td>
                          <td className="px-2 py-1">{[e.model, e.variant].filter(Boolean).join(' ')}</td>
                          <td className="px-2 py-1 font-mono text-xs">{e.invoiceNo ?? '—'}</td>
                          <td className="px-2 py-1 whitespace-nowrap">{formatDate(e.earnedOn)}</td>
                          <td className="px-2 py-1 font-medium whitespace-nowrap tabular-nums">{formatMoney(e.amount)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-900">
                {asking.group.entries.filter((e) => e.status === 'pending').length} invoices · {formatMoney(String(asking.group.pending))}
              </p>
            </div>
          ) : (
            <p className="mb-3 text-sm text-slate-700">{asked ? `${asked.model} · ${asked.customerName ?? ''} (${asked.pboNo ?? asked.orderNo}): ${formatMoney(asked.amount)}` : ''}</p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Received on" htmlFor="cm-date" required>
              <Input id="cm-date" type="date" max={karachiToday()} value={form.receivedOn} onChange={(e) => setForm((s) => ({ ...s, receivedOn: e.target.value }))} />
            </Field>
            <Field label="Reference" htmlFor="cm-ref" hint="Cheque or transfer number (optional)">
              <Input id="cm-ref" value={form.reference} onChange={(e) => setForm((s) => ({ ...s, reference: e.target.value }))} />
            </Field>
          </div>
        </Dialog>
      )}
    </div>
  );
}
