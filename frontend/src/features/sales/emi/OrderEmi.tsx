import { useEffect, useState } from 'react';
import { BankInput } from '../components/BankInput/BankInput';
import { Badge, Button, Field, Input, Section, Select, Spinner } from '@/shared/components/ui';
import { karachiToday } from '@/shared/components';
import { usePermission, useToast } from '@/shared/hooks';
import { formatDate } from '@/shared/lib';
import { P } from '../permissions';
import {
  type EmiPaymentRow,
  type OrderEmi as OrderEmiData,
  type SalesOrder,
  useClearEmiPayOrderMutation,
  useGetOrderEmiQuery,
  useListEmiPlansQuery,
  useRecordEmiPayOrderMutation,
  useSetEmiChequeStatusMutation,
  useSetEmiScheduleMutation,
  useSetOrderEmiMutation,
  useUpdateEmiInstallmentsMutation,
} from '../salesApi';
import { EMI_STEPS, EmiPlanSummary, emiPlanLabel, rs } from './EmiPlanSummary';

export const CHEQUE_STATUS: Record<string, { label: string; tone: 'gray' | 'green' | 'red' | 'amber' }> = {
  pending: { label: 'Pending', tone: 'amber' },
  realized: { label: 'Realized', tone: 'green' },
  bounced: { label: 'Bounced', tone: 'red' },
};

/**
 * EMI (Easy Drive) on the sales order: the plan, the down payment (recorded under Payments), the two TPL pay orders,
 * and the instalment cheques with their dates, numbers and status. The Sales Admin and the Sales Manager run it;
 * everyone who sees the order sees it. An order not on EMI (of a model with plans) can be put on EMI here.
 */
export function OrderEmi({ order }: { order: SalesOrder }) {
  const perm = usePermission();
  const canManage = perm.canIn(P.emiManage, order.dealershipId, order.branchId);
  if (order.emiMonths) return <EmiDetails order={order} />;
  if (!canManage || order.status === 'cancelled' || order.status === 'delivered') return null;
  return <PutOnEmi order={order} />;
}

function PutOnEmi({ order, current }: { order: SalesOrder; current?: number }) {
  const toast = useToast();
  const { data } = useListEmiPlansQuery({ dealershipId: order.dealershipId, modelId: order.modelId, activeOnly: 'true' });
  const [setEmi, { isLoading }] = useSetOrderEmiMutation();
  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState('');
  const plans = (data?.items ?? []).filter((p) => p.modelId === order.modelId && p.id !== current);
  if (!plans.length) return null;
  const plan = plans.find((p) => String(p.id) === planId);
  const form = (
    <div className="space-y-3">
      <Field label={current ? 'Move to plan' : 'EMI plan'} htmlFor={`emi-plan-${order.id}`}>
        <Select id={`emi-plan-${order.id}`} value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">Select the plan…</option>
          {plans.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {emiPlanLabel(p)}
            </option>
          ))}
        </Select>
      </Field>
      {plan && <EmiPlanSummary terms={plan} />}
      {plan && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The order total becomes {rs(plan.carTotal - Number(order.discount ?? 0))} (down payment + {plan.months} instalments). Payments already recorded stay: change their type to
          &ldquo;Down payment&rdquo; under Payments if needed.
        </p>
      )}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={!plan}
          loading={isLoading}
          onClick={async () => {
            if (!plan) return;
            try {
              await setEmi({ id: order.id, setOrderEmiRequest: { planId: plan.id } }).unwrap();
              toast.success(current ? 'The EMI plan is changed' : 'The order is on EMI');
              setOpen(false);
              setPlanId('');
            } catch (e) {
              toast.error(e);
            }
          }}
        >
          {current ? 'Change the plan' : 'Put on EMI'}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
  if (current) {
    return open ? (
      <div className="mt-3 rounded-xl border border-slate-200 p-3">{form}</div>
    ) : (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Change the plan
      </Button>
    );
  }
  return (
    <Section
      compact
      title="EMI (Easy Drive)"
      actions={
        !open && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            Put on EMI
          </Button>
        )
      }
    >
      {open ? form : <p className="text-sm text-slate-600">This model has EMI plans. If the customer pays in instalments, put the order on EMI.</p>}
    </Section>
  );
}

function EmiDetails({ order }: { order: SalesOrder }) {
  const { data, isLoading } = useGetOrderEmiQuery({ id: order.id });
  const [showPlan, setShowPlan] = useState(false);
  if (isLoading || !data) {
    return (
      <Section compact title="EMI (Easy Drive)">
        <Spinner className="size-4 text-slate-400" />
      </Section>
    );
  }
  const t = data.terms;
  const realized = data.installments.filter((c) => c.status === 'realized').length;
  const canChangePlan = data.canManage && realized === 0 && order.status !== 'delivered' && order.status !== 'cancelled';
  return (
    <Section
      compact
      title={`EMI (Easy Drive) · ${t.modelName} · ${t.months} months`}
      actions={
        <Button size="sm" variant="ghost" onClick={() => setShowPlan((x) => !x)}>
          {showPlan ? 'Hide the plan' : 'Show the plan'}
        </Button>
      }
    >
      {data.ready ? (
        <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Ready for delivery: the down payment, both TPL pay orders and every cheque number are in. The cheques are realized month by month below.
        </p>
      ) : (
        <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Before the car can be handed over:</p>
          <ul className="ml-5 list-disc">
            {data.missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {showPlan && (
        <div className="mb-3">
          <EmiPlanSummary terms={t} />
          {canChangePlan && <PutOnEmi order={order} current={t.planId} />}
        </div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Stat label="Down payment received" value={`${rs(data.downPaymentReceived)} of ${rs(t.downPaymentTotal)}`} good={data.downPaymentReceived >= t.downPaymentTotal} />
        <Stat label="Cheques realized" value={`${realized} of ${t.months}`} good={realized === t.months} />
        <Stat label="Instalments received" value={`${rs(data.realizedAmount)} of ${rs(t.deferredAmount)}`} good={data.realizedAmount >= t.deferredAmount} />
        <Stat label="Monthly instalment" value={rs(t.monthlyInstallment)} />
      </div>
      <p className="mb-3 text-xs text-slate-500">
        {EMI_STEPS.down.step} · down payment to {EMI_STEPS.down.payee}: record it under Payments as &ldquo;Down payment (EMI)&rdquo;.
      </p>
      <div className="mb-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {data.payOrders.map((p) => (
          <PayOrder key={p.id} order={order} row={p} canManage={data.canManage && order.status !== 'cancelled'} />
        ))}
      </div>
      <Cheques order={order} data={data} canManage={data.canManage && order.status !== 'cancelled'} />
    </Section>
  );
}

function Stat({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className={good ? 'rounded-xl bg-emerald-50 p-3' : 'rounded-xl bg-slate-50 p-3'}>
      <p className={good ? 'text-xs text-emerald-700' : 'text-xs text-slate-500'}>{label}</p>
      <p className={good ? 'font-semibold text-emerald-800' : 'font-semibold text-slate-900'}>{value}</p>
    </div>
  );
}

function PayOrder({ order, row, canManage }: { order: SalesOrder; row: EmiPaymentRow; canManage: boolean }) {
  const toast = useToast();
  const step = EMI_STEPS[row.kind as 'tpl_insurance' | 'tpl_guarantee'];
  const [record, { isLoading }] = useRecordEmiPayOrderMutation();
  const [clear, { isLoading: clearing }] = useClearEmiPayOrderMutation();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ amount: String(row.amount), reference: row.reference ?? '', bank: row.bank ?? '', receivedOn: row.receivedOn ?? karachiToday() });
  const [error, setError] = useState('');
  const done = !!row.reference;
  return (
    <div className={done ? 'rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-sm' : 'rounded-xl border border-slate-200 p-3 text-sm'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-900">
            {step.step} · {step.title}
          </p>
          <p className="text-xs text-slate-500">Pay order to {step.payee}</p>
        </div>
        <Badge tone={done ? 'green' : 'amber'}>{done ? 'Received' : 'Waiting'}</Badge>
      </div>
      <p className="mt-2 text-slate-700">
        <span className="font-semibold">{rs(row.amount)}</span>
        {done && <span className="text-slate-600">{` · ${[row.reference, row.bank].filter(Boolean).join(' · ')} · ${formatDate(row.receivedOn)}`}</span>}
      </p>
      {canManage && !open && (
        <div className="mt-2 flex gap-2">
          <Button
            size="sm"
            variant={done ? 'ghost' : 'secondary'}
            onClick={() => {
              setV({ amount: String(row.amount), reference: row.reference ?? '', bank: row.bank ?? '', receivedOn: row.receivedOn ?? karachiToday() });
              setOpen(true);
            }}
          >
            {done ? 'Correct' : 'Record pay order'}
          </Button>
          {done && (
            <Button
              size="sm"
              variant="ghost"
              loading={clearing}
              onClick={async () => {
                if (!window.confirm('Remove this pay order? Use this only for one entered by mistake.')) return;
                try {
                  await clear({ id: order.id, kind: row.kind as 'tpl_insurance' }).unwrap();
                  toast.success('Pay order removed');
                } catch (e) {
                  toast.error(e);
                }
              }}
            >
              Remove
            </Button>
          )}
        </div>
      )}
      {open && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field label="Amount (PKR)" htmlFor={`po-amt-${row.id}`} required>
            <Input id={`po-amt-${row.id}`} inputMode="decimal" value={v.amount} onChange={(e) => setV((s) => ({ ...s, amount: e.target.value }))} />
          </Field>
          <Field label="Pay order no." htmlFor={`po-ref-${row.id}`} required error={error}>
            <Input id={`po-ref-${row.id}`} value={v.reference} onChange={(e) => setV((s) => ({ ...s, reference: e.target.value }))} invalid={!!error} />
          </Field>
          <Field label="Bank" htmlFor={`po-bank-${row.id}`}>
            <BankInput id={`po-bank-${row.id}`} value={v.bank} onChange={(bank) => setV((s) => ({ ...s, bank }))} />
          </Field>
          <Field label="Date" htmlFor={`po-date-${row.id}`} required>
            <Input id={`po-date-${row.id}`} type="date" max={karachiToday()} value={v.receivedOn} onChange={(e) => setV((s) => ({ ...s, receivedOn: e.target.value }))} />
          </Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button
              size="sm"
              loading={isLoading}
              onClick={async () => {
                if (!v.reference.trim()) return setError('Enter the pay order number');
                setError('');
                try {
                  await record({
                    id: order.id,
                    emiPayOrderRequest: { kind: row.kind as 'tpl_insurance', amount: Number(v.amount.replace(/[,\s]/g, '')), reference: v.reference.trim(), bank: v.bank.trim() || null, receivedOn: v.receivedOn },
                  }).unwrap();
                  toast.success('Pay order recorded');
                  setOpen(false);
                } catch (e) {
                  toast.error(e);
                }
              }}
            >
              Save
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The next cheque number after `no` (keeps leading zeros: 000123 → 000124). */
const nextNo = (no: string, k: number) => {
  const m = no.match(/^(.*?)(\d+)$/);
  if (!m) return no;
  const n = String(Number(m[2]) + k).padStart(m[2]!.length, '0');
  return `${m[1]}${n}`;
};

function Cheques({ order, data, canManage }: { order: SalesOrder; data: OrderEmiData; canManage: boolean }) {
  const toast = useToast();
  const [schedule, { isLoading: scheduling }] = useSetEmiScheduleMutation();
  const [save, { isLoading: saving }] = useUpdateEmiInstallmentsMutation();
  const [setStatus] = useSetEmiChequeStatusMutation();
  const [busy, setBusy] = useState<number | null>(null);
  const rows = data.installments;
  const [first, setFirst] = useState(rows[0]?.dueOn ?? '');
  const [realizedOn, setRealizedOn] = useState(karachiToday());
  const [edits, setEdits] = useState<Record<number, { reference: string; bank: string }>>({});
  useEffect(() => {
    setEdits(Object.fromEntries(rows.map((r) => [r.id, { reference: r.reference ?? '', bank: r.bank ?? '' }])));
    if (rows[0]?.dueOn) setFirst(rows[0].dueOn);
  }, [rows]);
  const dirty = rows.some((r) => (edits[r.id]?.reference ?? '') !== (r.reference ?? '') || (edits[r.id]?.bank ?? '') !== (r.bank ?? ''));
  const [bankAll, setBankAll] = useState('');
  // The bank chosen for every cheque fills each cheque whose bank is empty (or still the bank chosen before).
  const pickBank = (bank: string) => {
    const before = bankAll.trim();
    setBankAll(bank);
    setEdits((e) => Object.fromEntries(rows.map((r) => {
      const cur = e[r.id] ?? { reference: r.reference ?? '', bank: r.bank ?? '' };
      return [r.id, !cur.bank.trim() || cur.bank.trim() === before ? { ...cur, bank: bank.trim() } : cur];
    })));
  };
  // The first cheque date sets every date as soon as it is picked: the same day of each following month.
  const [firstTyped, setFirstTyped] = useState(false);
  useEffect(() => {
    if (!firstTyped || !/^(20\d\d)-\d\d-\d\d$/.test(first) || first === rows[0]?.dueOn) return;
    const t = setTimeout(async () => {
      setFirstTyped(false);
      try {
        await schedule({ id: order.id, emiScheduleRequest: { firstDueOn: first } }).unwrap();
        toast.success(`Cheque dates set: the ${Number(first.slice(8))}${['th', 'st', 'nd', 'rd'][Number(first.slice(8)) % 10 > 3 || [11, 12, 13].includes(Number(first.slice(8))) ? 0 : Number(first.slice(8)) % 10]} of each month`);
      } catch (e) {
        toast.error(e);
      }
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the date is picked
  }, [first, firstTyped]);

  const change = async (r: EmiPaymentRow, status: 'pending' | 'realized' | 'bounced') => {
    if (status === 'realized' && !r.reference) return toast.error('Enter and save the cheque number first');
    if (status !== 'realized' && r.status === 'realized' && !window.confirm(`Cheque ${r.seq} was realized: mark it ${status}? Its payment comes off the order.`)) return;
    setBusy(r.id);
    try {
      await setStatus({ id: order.id, installmentId: r.id, emiChequeStatusRequest: { status, realizedOn: status === 'realized' ? realizedOn : null } }).unwrap();
      toast.success(`Cheque ${r.seq}: ${CHEQUE_STATUS[status]!.label.toLowerCase()}`);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900">Instalment cheques</h3>
        {canManage && (
          <div className="flex flex-wrap items-end gap-2">
            <Field label="First cheque date" htmlFor={`emi-first-${order.id}`}>
              <Input
                id={`emi-first-${order.id}`}
                type="date"
                value={first}
                onChange={(e) => {
                  setFirst(e.target.value);
                  setFirstTyped(true);
                }}
              />
            </Field>
            <span className="pb-2 text-xs text-slate-500">{scheduling ? <Spinner className="size-4 text-slate-400" /> : rows.some((r) => r.dueOn) ? 'The others follow, one month apart' : 'Pick it: every cheque gets its date'}</span>
            <Field label="Realized on" htmlFor={`emi-real-${order.id}`} hint="Used by “Realized”">
              <Input id={`emi-real-${order.id}`} type="date" max={karachiToday()} value={realizedOn} onChange={(e) => setRealizedOn(e.target.value)} />
            </Field>
          </div>
        )}
      </div>
      {canManage && (
        <div className="mb-2 flex flex-wrap items-end gap-2 text-sm">
          <Button
            size="sm"
            variant="ghost"
            disabled={!edits[rows[0]?.id ?? -1]?.reference}
            onClick={() => {
              const start = edits[rows[0]!.id]!.reference.trim();
              setEdits((e) => Object.fromEntries(rows.map((r, i) => [r.id, { ...e[r.id]!, reference: e[r.id]?.reference.trim() ? e[r.id]!.reference : nextNo(start, i) }])));
            }}
            title="Type the first cheque's number, then fill the empty ones in sequence"
          >
            Fill numbers in sequence
          </Button>
          <span className="pb-2 text-xs font-medium text-slate-600">Bank for every cheque</span>
          <div className="w-56">
            <BankInput id={`emi-bank-all-${order.id}`} value={bankAll} onChange={pickBank} />
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="py-1.5 pr-2">No.</th>
              <th className="py-1.5 pr-2">Date</th>
              <th className="py-1.5 pr-2 text-right">Amount</th>
              <th className="py-1.5 pr-2">Cheque no.</th>
              <th className="py-1.5 pr-2">Bank</th>
              <th className="py-1.5 pr-2">Status</th>
              {canManage && <th className="py-1.5" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => {
              const s = CHEQUE_STATUS[r.status]!;
              const overdue = r.status !== 'realized' && !!r.dueOn && r.dueOn < karachiToday();
              return (
                <tr key={r.id} className={overdue ? 'bg-red-50/40' : undefined}>
                  <td className="py-1.5 pr-2 tabular-nums text-slate-500">{r.seq}</td>
                  <td className="py-1.5 pr-2 whitespace-nowrap">{r.dueOn ? formatDate(r.dueOn) : <span className="text-slate-400">—</span>}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{rs(r.amount)}</td>
                  <td className="py-1.5 pr-2">
                    {canManage ? (
                      <Input
                        aria-label={`Cheque ${r.seq} number`}
                        className="h-8 w-32"
                        value={edits[r.id]?.reference ?? ''}
                        onChange={(e) => setEdits((x) => ({ ...x, [r.id]: { ...x[r.id]!, reference: e.target.value } }))}
                      />
                    ) : (
                      (r.reference ?? <span className="text-slate-400">—</span>)
                    )}
                  </td>
                  <td className="py-1.5 pr-2">
                    {canManage ? (
                      <Input aria-label={`Cheque ${r.seq} bank`} className="h-8 w-40" value={edits[r.id]?.bank ?? ''} onChange={(e) => setEdits((x) => ({ ...x, [r.id]: { ...x[r.id]!, bank: e.target.value } }))} />
                    ) : (
                      (r.bank ?? '')
                    )}
                  </td>
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    <Badge tone={s.tone}>{s.label}</Badge>
                    {r.status === 'realized' && r.receivedOn && <span className="ml-1 text-xs text-slate-500">{formatDate(r.receivedOn)}</span>}
                    {overdue && <span className="ml-1 text-xs font-medium text-red-700">Overdue</span>}
                  </td>
                  {canManage && (
                    <td className="py-1.5 whitespace-nowrap text-right">
                      {r.status !== 'realized' && (
                        <Button size="sm" variant="ghost" loading={busy === r.id} onClick={() => change(r, 'realized')}>
                          Realized
                        </Button>
                      )}
                      {r.status !== 'bounced' && (
                        <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => change(r, 'bounced')}>
                          Bounced
                        </Button>
                      )}
                      {r.status !== 'pending' && (
                        <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => change(r, 'pending')}>
                          Pending
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canManage && (
        <div className="mt-3 flex items-center gap-2">
          <Button
            size="sm"
            disabled={!dirty}
            loading={saving}
            onClick={async () => {
              try {
                await save({
                  id: order.id,
                  emiInstallmentsRequest: { items: rows.map((r) => ({ id: r.id, reference: edits[r.id]?.reference.trim() || null, bank: edits[r.id]?.bank.trim() || null })) },
                }).unwrap();
                toast.success('Cheque numbers saved');
              } catch (e) {
                toast.error(e);
              }
            }}
          >
            Save cheque numbers and banks
          </Button>
          {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
        </div>
      )}
    </div>
  );
}
