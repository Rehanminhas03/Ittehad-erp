import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Badge, Button, EmptyState, ErrorState, Field, Input, PageHeader, Section, Select, Spinner } from '@/shared/components/ui';
import { karachiToday } from '@/shared/components';
import { usePermission, useToast } from '@/shared/hooks';
import { formatDate } from '@/shared/lib';
import { downloadCsv, type Column } from '../exports/exporters';
import { LeadModelSelect } from '../leads/components/LeadModelSelect';
import { P } from '../permissions';
import { type EmiOrders, type EmiPlan, useCreateEmiPlanMutation, useListEmiOrdersQuery, useListEmiPlansQuery, useUpdateEmiPlanMutation } from '../salesApi';
import { EmiPlanSummary, rs } from './EmiPlanSummary';
import { CHEQUE_STATUS } from './OrderEmi';

type Tab = 'orders' | 'plans';
type Show = 'all' | 'overdue' | 'bounced' | 'not_ready' | 'complete';
type Item = EmiOrders['items'][number];

/**
 * EMI orders (Sales Admin, Sales Manager): every order on an Easy Drive plan with its cheques (realized, pending,
 * bounced), what is due this month and what is overdue, an Excel export, and the plan list per model.
 */
export default function EmiPage() {
  const perm = usePermission();
  const dealerships = perm.dealershipsFor(P.emiManage);
  const [picked, setDealershipId] = useState<number | null>(null);
  // Follows the dealership picked in the left menu (the list narrows to it); otherwise the one chosen here, or the first.
  const dealershipId = (dealerships.find((d) => d.id === picked) ?? dealerships[0])?.id ?? null;
  const [tab, setTab] = useState<Tab>('orders');
  if (!dealershipId) return <EmptyState title="No dealership" description="You do not handle EMI orders at any dealership." />;
  return (
    <div>
      <PageHeader title="EMI orders" subtitle="Easy Drive orders: the down payment, the TPL pay orders and the monthly cheques." />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(
          [
            ['orders', 'EMI orders'],
            ['plans', 'Plans'],
          ] as const
        ).map(([key, label]) => (
          <Button key={key} size="sm" variant={tab === key ? 'primary' : 'secondary'} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
        {dealerships.length > 1 && (
          <Select aria-label="Dealership" className="w-60" value={String(dealershipId)} onChange={(e) => setDealershipId(Number(e.target.value))}>
            {dealerships.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      {tab === 'orders' ? <Orders dealershipId={dealershipId} /> : <Plans dealershipId={dealershipId} />}
    </div>
  );
}

function Card({ label, value, sub, tone = 'slate' }: { label: string; value: string | number; sub?: string; tone?: 'slate' | 'green' | 'amber' | 'red' }) {
  const bg = { slate: 'bg-slate-50', green: 'bg-emerald-50', amber: 'bg-amber-50', red: 'bg-red-50' }[tone];
  return (
    <div className={`rounded-xl p-3 ${bg}`}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-lg font-semibold text-slate-900 tabular-nums">{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

const ORDER_COLUMNS: Column[] = [
  { header: 'Order no.', value: (r) => r.orderNo as string },
  { header: 'PBO no.', value: (r) => r.pboNo as string },
  { header: 'Booked on', value: (r) => r.bookedOn as string },
  { header: 'Customer', value: (r) => r.customerName as string },
  { header: 'Phone', value: (r) => r.customerMobile as string },
  { header: 'Salesperson', value: (r) => r.salespersonName as string },
  { header: 'Model', value: (r) => r.modelName as string },
  { header: 'Variant', value: (r) => r.variant as string },
  { header: 'Plan (months)', value: (r) => r.months as number },
  { header: 'Monthly instalment', value: (r) => r.monthlyInstallment as number },
  { header: 'Down payment', value: (r) => r.downPaymentTotal as number },
  { header: 'Car total', value: (r) => r.carTotal as number },
  { header: 'Received', value: (r) => r.received as number },
  { header: 'Balance', value: (r) => r.balance as number },
  { header: 'Cheques realized', value: (r) => r.chequesRealized as number },
  { header: 'Cheques pending', value: (r) => r.chequesPending as number },
  { header: 'Cheques bounced', value: (r) => r.chequesBounced as number },
  { header: 'Overdue', value: (r) => r.overdue as number },
  { header: 'Next cheque date', value: (r) => (r.nextDueOn as string | null) ?? '' },
  { header: 'Next cheque amount', value: (r) => (r.nextDueAmount as number | null) ?? '' },
  { header: 'Ready for delivery', value: (r) => (r.ready ? 'Yes' : 'No') },
  { header: 'Order status', value: (r) => r.status as string },
];
const CHEQUE_COLUMNS: Column[] = [
  { header: 'Order no.', value: (r) => r.orderNo as string },
  { header: 'Customer', value: (r) => r.customerName as string },
  { header: 'Model', value: (r) => r.modelName as string },
  { header: 'Plan (months)', value: (r) => r.months as number },
  { header: 'Cheque', value: (r) => `${r.seq as number} of ${r.months as number}` },
  { header: 'Date', value: (r) => (r.dueOn as string | null) ?? '' },
  { header: 'Amount', value: (r) => r.amount as number },
  { header: 'Cheque no.', value: (r) => (r.reference as string | null) ?? '' },
  { header: 'Status', value: (r) => CHEQUE_STATUS[r.status as string]?.label ?? (r.status as string) },
];

function Orders({ dealershipId }: { dealershipId: number }) {
  const { data, isLoading, isError, refetch, isFetching } = useListEmiOrdersQuery({ dealershipId }, { refetchOnMountOrArgChange: true });
  const [text, setText] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [plan, setPlan] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const navigate = useNavigate();
  const today = karachiToday();
  const rows = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (data?.items ?? []).filter((o) => {
      if (q && ![o.orderNo, o.pboNo, o.customerName, o.customerMobile, o.modelName].some((x) => x?.toLowerCase().includes(q))) return false;
      if (plan && `${o.modelName}|${o.months}` !== plan) return false;
      if (show === 'overdue') return o.overdue > 0;
      if (show === 'bounced') return o.chequesBounced > 0;
      if (show === 'not_ready') return !o.ready && o.status !== 'delivered';
      if (show === 'complete') return o.chequesRealized === o.months;
      return true;
    });
  }, [data, text, show, plan]);

  if (isError) return <ErrorState message="Could not load the EMI orders." onRetry={() => void refetch()} />;
  if (isLoading || !data) return <Spinner className="size-5 text-slate-400" />;
  const s = data.summary;
  const month = new Date(`${today}T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  return (
    <>
      <Section compact title="Report">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Card label="EMI orders" value={s.orders} />
          <Card label="Car total (all EMI orders)" value={rs(s.carTotal)} />
          <Card label="Received" value={rs(s.received)} tone="green" />
          <Card label="Outstanding" value={rs(s.outstanding)} tone="amber" />
          <Card label={`Cheques in ${month}`} value={`${s.realizedThisMonth} of ${s.dueThisMonth} realized`} sub={rs(s.dueThisMonthAmount)} />
          <Card label="Overdue · bounced" value={`${s.overdue} · ${s.bounced}`} tone={s.overdue || s.bounced ? 'red' : 'slate'} />
        </div>
        {s.byPlan.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <span className="text-slate-500">By plan:</span>
            {s.byPlan.map((p) => (
              <Badge key={`${p.modelName}|${p.months}`} tone="blue">
                {p.modelName} · {p.months} months: {p.orders}
              </Badge>
            ))}
          </div>
        )}
      </Section>
      <Section compact>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="w-72 max-w-full">
            <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search order, PBO, customer or phone" aria-label="Search EMI orders" />
          </div>
          <Select aria-label="Plan" className="w-52" value={plan} onChange={(e) => setPlan(e.target.value)}>
            <option value="">Every plan</option>
            {s.byPlan.map((p) => (
              <option key={`${p.modelName}|${p.months}`} value={`${p.modelName}|${p.months}`}>
                {p.modelName} · {p.months} months
              </option>
            ))}
          </Select>
          {(
            [
              ['all', 'All'],
              ['overdue', 'Overdue cheques'],
              ['bounced', 'Bounced'],
              ['not_ready', 'Not ready for delivery'],
              ['complete', 'All cheques realized'],
            ] as const
          ).map(([key, label]) => (
            <Button key={key} size="sm" variant={show === key ? 'primary' : 'secondary'} onClick={() => setShow(key)}>
              {label}
            </Button>
          ))}
          <span className="ml-auto flex gap-2">
            <Button size="sm" variant="secondary" disabled={!rows.length} onClick={() => downloadCsv(`EMI orders ${today}`, ORDER_COLUMNS, rows)}>
              Excel: orders
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!rows.length}
              onClick={() =>
                downloadCsv(
                  `EMI cheques ${today}`,
                  CHEQUE_COLUMNS,
                  rows.flatMap((o) => o.installments.map((c) => ({ ...c, orderNo: o.orderNo, customerName: o.customerName, modelName: o.modelName, months: o.months }))),
                )
              }
            >
              Excel: cheques
            </Button>
          </span>
          {isFetching && <Spinner className="size-4 text-slate-400" />}
        </div>
        {!rows.length ? (
          <EmptyState title="No EMI order" description={data.items.length ? 'Nothing matches the filters.' : 'Orders put on an EMI plan show here.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3 text-right">Received / balance</th>
                  <th className="py-2 pr-3">Cheques</th>
                  <th className="py-2 pr-3">Next cheque</th>
                  <th className="py-2 pr-3">Delivery</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((o) => (
                  <Fragment key={o.orderId}>
                    <tr className="cursor-pointer align-top hover:bg-slate-50" onClick={() => navigate(`/sales/orders/${o.orderId}`)}>
                      <td className="py-2 pr-3">
                        <Link to={`/sales/orders/${o.orderId}`} className="font-medium text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>
                          {o.orderNo}
                        </Link>
                        <p className="text-xs text-slate-500">{[o.pboNo, formatDate(o.bookedOn)].filter(Boolean).join(' · ')}</p>
                      </td>
                      <td className="py-2 pr-3">
                        <p className="font-medium text-slate-900">{o.customerName}</p>
                        <p className="text-xs text-slate-500">{[o.customerMobile, o.salespersonName].filter(Boolean).join(' · ')}</p>
                      </td>
                      <td className="py-2 pr-3">
                        <p>{o.variant && o.variant.toLowerCase().startsWith(o.modelName.toLowerCase()) ? o.variant : [o.modelName, o.variant].filter(Boolean).join(' · ')}</p>
                        <p className="text-xs text-slate-500">
                          {o.months} months · {rs(o.monthlyInstallment)} / month
                        </p>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        <p className="text-emerald-700">{rs(o.received)}</p>
                        <p className={o.balance > 0 ? 'text-xs text-amber-700' : 'text-xs text-emerald-700'}>{o.balance > 0 ? `${rs(o.balance)} due` : 'Fully paid'}</p>
                      </td>
                      <td className="py-2 pr-3">
                        <div className="flex flex-wrap gap-1">
                          <Badge tone="green">{o.chequesRealized} realized</Badge>
                          {o.chequesPending > 0 && <Badge tone="amber">{o.chequesPending} pending</Badge>}
                          {o.chequesBounced > 0 && <Badge tone="red">{o.chequesBounced} bounced</Badge>}
                        </div>
                        {o.overdue > 0 && <p className="mt-0.5 text-xs font-medium text-red-700">{o.overdue} overdue</p>}
                        {o.chequesWithoutNo > 0 && <p className="mt-0.5 text-xs text-slate-500">{o.chequesWithoutNo} without a cheque no.</p>}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {o.nextDueOn ? (
                          <>
                            <p className={o.nextDueOn < today ? 'font-medium text-red-700' : ''}>{formatDate(o.nextDueOn)}</p>
                            <p className="text-xs text-slate-500">{rs(o.nextDueAmount)}</p>
                          </>
                        ) : o.chequesRealized === o.months ? (
                          <span className="text-emerald-700">All realized</span>
                        ) : (
                          <span className="text-slate-400">Dates not set</span>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {o.status === 'delivered' ? <Badge tone="green">Delivered</Badge> : o.ready ? <Badge tone="green">Ready</Badge> : <Badge tone="amber">Not ready</Badge>}
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenId(openId === o.orderId ? null : o.orderId);
                          }}
                        >
                          {openId === o.orderId ? 'Hide cheques' : 'Cheques'}
                        </Button>
                      </td>
                    </tr>
                    {openId === o.orderId && (
                      <tr>
                        <td colSpan={8} className="bg-slate-50/60 px-2 py-3">
                          <ChequeGrid item={o} today={today} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}

/** Every cheque of an order at a glance; they are marked realized / bounced on the order. */
function ChequeGrid({ item, today }: { item: Item; today: string }) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {item.installments.map((c) => {
          const overdue = c.status !== 'realized' && !!c.dueOn && c.dueOn < today;
          const s = CHEQUE_STATUS[c.status]!;
          return (
            <div key={c.id} className={overdue ? 'rounded-lg border border-red-200 bg-white p-2 text-xs' : 'rounded-lg border border-slate-200 bg-white p-2 text-xs'}>
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-slate-700">No. {c.seq}</span>
                <Badge tone={s.tone}>{s.label}</Badge>
              </div>
              <p className="mt-1 text-slate-600">{c.dueOn ? formatDate(c.dueOn) : 'No date'}</p>
              <p className="tabular-nums text-slate-900">{rs(c.amount)}</p>
              <p className="text-slate-500">{c.reference ? `Cheque ${c.reference}` : 'No cheque no.'}</p>
              {overdue && <p className="font-medium text-red-700">Overdue</p>}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Mark cheques realized, pending or bounced on the{' '}
        <Link to={`/sales/orders/${item.orderId}`} className="text-brand-700 hover:underline">
          order
        </Link>{' '}
        (EMI section).
      </p>
    </div>
  );
}

// ---- Plans ---------------------------------------------------------------------------------
const FIELDS = [
  ['exDealershipPrice', 'Ex-dealership price'],
  ['downPaymentPct', 'Down payment %'],
  ['advanceAmount', 'Advance (down payment)'],
  ['wht', 'WHT'],
  ['freight', 'Freight'],
  ['adminCharges', 'Admin charges'],
  ['monthlyInstallment', 'Monthly instalment'],
  ['deferredAmount', 'Deferred amount'],
  ['vehicleInsurance', 'Vehicle insurance'],
  ['trackerCharges', 'Tracker charges'],
  ['insuranceGuarantee', 'Insurance guarantee'],
  ['cashMargin', 'Cash margin'],
] as const;
type FieldKey = (typeof FIELDS)[number][0];
type Form = Record<FieldKey | 'months' | 'modelId', string>;
const toForm = (p?: EmiPlan): Form => ({
  modelId: p ? String(p.modelId) : '',
  months: p ? String(p.months) : '',
  ...(Object.fromEntries(FIELDS.map(([k]) => [k, p ? String(p[k]) : ''])) as Record<FieldKey, string>),
});
const n = (v: string) => Number(v.replace(/[,\s]/g, '') || 0);

function Plans({ dealershipId }: { dealershipId: number }) {
  const { data, isLoading, isError, refetch } = useListEmiPlansQuery({ dealershipId });
  const [editing, setEditing] = useState<EmiPlan | 'new' | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  if (isError) return <ErrorState message="Could not load the plans." onRetry={() => void refetch()} />;
  if (isLoading || !data) return <Spinner className="size-5 text-slate-400" />;
  return (
    <Section
      compact
      title="EMI plans"
      actions={
        !editing && (
          <Button size="sm" onClick={() => setEditing('new')}>
            + Add plan
          </Button>
        )
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        The plans offered at conversion (only active plans). A change applies to orders put on the plan afterwards; orders already on EMI keep their terms.
      </p>
      {editing && <PlanForm dealershipId={dealershipId} plan={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      {!data.items.length ? (
        <EmptyState title="No plan" description="Add the Easy Drive plans of each model." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 pr-3">Model</th>
                <th className="py-2 pr-3">Months</th>
                <th className="py-2 pr-3 text-right">Down payment</th>
                <th className="py-2 pr-3 text-right">Monthly</th>
                <th className="py-2 pr-3 text-right">Car total</th>
                <th className="py-2 pr-3 text-right">TPL (Step 3 · Step 4)</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((p) => (
                <Fragment key={p.id}>
                  <tr>
                    <td className="py-2 pr-3 font-medium text-slate-900">{p.modelName}</td>
                    <td className="py-2 pr-3">{p.months}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {rs(p.downPaymentTotal)} <span className="text-xs text-slate-500">({Number(p.downPaymentPct)}%)</span>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{rs(p.monthlyInstallment)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{rs(p.carTotal)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {rs(p.tplInsuranceTotal)} · {rs(p.tplGuaranteeTotal)}
                    </td>
                    <td className="py-2 pr-3">{p.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => setViewing(viewing === p.id ? null : p.id)}>
                        {viewing === p.id ? 'Hide' : 'Details'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(p)}>
                        Edit
                      </Button>
                    </td>
                  </tr>
                  {viewing === p.id && (
                    <tr>
                      <td colSpan={8} className="bg-slate-50/60 px-2 py-3">
                        <EmiPlanSummary terms={p} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function PlanForm({ dealershipId, plan, onDone }: { dealershipId: number; plan?: EmiPlan; onDone: () => void }) {
  const toast = useToast();
  const [create, { isLoading: creating }] = useCreateEmiPlanMutation();
  const [update, { isLoading: updating }] = useUpdateEmiPlanMutation();
  const [f, setF] = useState<Form>(toForm(plan));
  const [active, setActive] = useState(plan?.isActive ?? true);
  const [error, setError] = useState('');
  const down = n(f.advanceAmount) + n(f.wht) + n(f.freight) + n(f.adminCharges);
  const save = async () => {
    if (!plan && !f.modelId) return setError('Choose the model');
    if (!(n(f.months) > 0) || !(n(f.monthlyInstallment) > 0) || !(n(f.deferredAmount) > 0)) return setError('Enter the months, the monthly instalment and the deferred amount');
    setError('');
    const figures = { months: n(f.months), ...(Object.fromEntries(FIELDS.map(([k]) => [k, n(f[k])])) as Record<FieldKey, number>) };
    try {
      if (plan) await update({ id: plan.id, emiPlanUpdate: { ...figures, isActive: active } }).unwrap();
      else await create({ emiPlanCreate: { dealershipId, modelId: Number(f.modelId), ...figures, isActive: active } }).unwrap();
      toast.success(plan ? 'Plan saved' : 'Plan added');
      onDone();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <div className="mb-4 rounded-xl border border-slate-200 p-4">
      <p className="mb-3 text-sm font-semibold text-slate-900">{plan ? `${plan.modelName} · ${plan.months} months` : 'New plan'}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {!plan && (
          <Field label="Model" htmlFor="emi-model" required>
            <LeadModelSelect id="emi-model" value={f.modelId} onChange={(modelId) => setF((s) => ({ ...s, modelId }))} dealershipId={dealershipId} />
          </Field>
        )}
        <Field label="Months" htmlFor="emi-months" required>
          <Input id="emi-months" inputMode="numeric" value={f.months} onChange={(e) => setF((s) => ({ ...s, months: e.target.value }))} placeholder="12, 18 or 24" />
        </Field>
        {FIELDS.map(([k, label]) => (
          <Field key={k} label={label} htmlFor={`emi-${k}`}>
            <Input id={`emi-${k}`} inputMode="decimal" value={f[k]} onChange={(e) => setF((s) => ({ ...s, [k]: e.target.value }))} />
          </Field>
        ))}
        <Field label="Status" htmlFor="emi-active">
          <Select id="emi-active" value={active ? '1' : '0'} onChange={(e) => setActive(e.target.value === '1')}>
            <option value="1">Active (offered at conversion)</option>
            <option value="0">Inactive</option>
          </Select>
        </Field>
      </div>
      <p className="mt-3 text-sm text-slate-600">
        Down payment {rs(down)} · car total {rs(down + n(f.deferredAmount))} · Step 3 {rs(n(f.vehicleInsurance) + n(f.trackerCharges))} · Step 4 {rs(n(f.insuranceGuarantee) + n(f.cashMargin))}
      </p>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <div className="mt-3 flex gap-2">
        <Button size="sm" loading={creating || updating} onClick={save}>
          Save
        </Button>
        <Button size="sm" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
