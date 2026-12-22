import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BankInput } from '../../../components/BankInput/BankInput';
import { Badge, Button, Field, Input, Section, Select, Spinner } from '@/shared/components/ui';
import { karachiToday } from '@/shared/components';
import { usePermission, useToast } from '@/shared/hooks';
import { formatDate, formatMoney } from '@/shared/lib';
import { labelOf, ORDER_PAYMENT_KINDS, P, PAYMENT_INSTRUMENTS } from '../../../permissions';
import { type SalesOrder, useAddOrderPaymentMutation, useClearOrderBalanceMutation, useUpdateOrderPaymentMutation, useListOrderPaymentsQuery, useRemoveOrderPaymentMutation } from '../../../salesApi';

/** A CPR is recorded with its own instrument (not in the general list of instruments). */
const instrumentLabel = (v: string) => (v === 'cpr' ? 'CPR' : labelOf(PAYMENT_INSTRUMENTS, v));

/**
 * Payments against the order: the booking amount, part payments and the final payment (Sales Admin).
 * Everyone who sees the order sees the total, what has been received and the balance still due.
 */
export function OrderPayments({ order }: { order: SalesOrder }) {
  const perm = usePermission();
  const toast = useToast();
  const { data, isLoading } = useListOrderPaymentsQuery({ id: order.id });
  const [add, { isLoading: adding }] = useAddOrderPaymentMutation();
  const [remove, { isLoading: removing }] = useRemoveOrderPaymentMutation();
  const [clearBalance, { isLoading: clearing }] = useClearOrderBalanceMutation();
  const [update, { isLoading: updating }] = useUpdateOrderPaymentMutation();
  // The payment being corrected (its form is the same as a new payment's, with a reason).
  const [editingId, setEditingId] = useState<number | null>(null);
  // EMI orders: the Sales Manager records payments too. EMI instalments come from the cheques (EMI section).
  const emi = !!order.emiMonths;
  const canRecord = order.status !== 'cancelled' && (perm.canIn(P.paymentsManage, order.dealershipId, order.branchId) || (emi && perm.canIn(P.emiManage, order.dealershipId, order.branchId)));
  const kinds = ORDER_PAYMENT_KINDS.filter((k) => k.value !== 'installment' && (emi || k.value !== 'down_payment'));
  const [open, setOpen] = useState(false);
  // From the Payments list ("Add payment"): the form is open and in view.
  const [params, setParams] = useSearchParams();
  const top = useRef<HTMLDivElement>(null);
  const wanted = params.get('addPayment') === '1';
  useEffect(() => {
    if (!wanted || !canRecord) return;
    setOpen(true);
    setTimeout(() => top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    const next = new URLSearchParams(params);
    next.delete('addPayment');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the order opens
  }, [wanted, canRecord]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const blank = { kind: emi ? 'down_payment' : 'partial', amount: '', instrument: 'pay_order', reference: '', bank: '', receivedOn: karachiToday(), paidOn: '', note: '', reason: '' };
  const [v, setV] = useState(blank);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  // CPR: the instrument is the CPR itself; leaving CPR goes back to a pay order.
  const cpr = v.kind === 'cpr';
  const setKind = (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, kind: e.target.value, instrument: e.target.value === 'cpr' ? 'cpr' : s.instrument === 'cpr' ? 'pay_order' : s.instrument }));
  const balance = Number(data?.balance ?? 0);

  return (
    <div ref={top} style={{ scrollMarginTop: 80 }}>
    <Section compact
      title="Payments"
      actions={
        canRecord &&
        !open &&
        balance > 0 && (
          <Button size="sm" onClick={() => setOpen(true)}>
            + Record payment
          </Button>
        )
      }
    >
      {isLoading || !data ? (
        <Spinner className="size-4 text-slate-400" />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-slate-500">Order total</p>
              <p className="text-lg font-semibold text-slate-900">{formatMoney(data.total)}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-emerald-700">Received</p>
              <p className="text-lg font-semibold text-emerald-800">{formatMoney(data.received)}</p>
            </div>
            <div className={balance > 0 ? 'rounded-xl bg-amber-50 p-3' : 'rounded-xl bg-emerald-50 p-3'}>
              <p className={balance > 0 ? 'text-amber-700' : 'text-emerald-700'}>{balance > 0 ? 'Balance due' : 'Fully paid'}</p>
              <p className={balance > 0 ? 'text-lg font-semibold text-amber-800' : 'text-lg font-semibold text-emerald-800'}>{formatMoney(data.balance)}</p>
            </div>
          </div>
          {canRecord && balance >= 1 && balance <= 5 && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span>Only {formatMoney(data.balance)} is left.</span>
              <Button
                size="sm"
                loading={clearing}
                onClick={async () => {
                  if (!window.confirm(`Clear the last ${formatMoney(data.balance)}? The order total comes down by that amount and the order is fully paid.`)) return;
                  try {
                    await clearBalance({ id: order.id }).unwrap();
                    toast.success('Balance cleared: all payments are clear');
                  } catch (e) {
                    toast.error(e);
                  }
                }}
              >
                All payments cleared
              </Button>
            </div>
          )}
          {data.items.length === 0 ? (
            <p className="text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.items.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone={p.kind === 'final' || p.kind === 'installment' ? 'green' : p.kind === 'booking' || p.kind === 'down_payment' ? 'blue' : p.kind === 'cpr' ? 'amber' : 'gray'}>{labelOf(ORDER_PAYMENT_KINDS, p.kind)}</Badge>
                    <span className="font-semibold text-slate-900">{formatMoney(p.amount)}</span>
                    <span className="text-slate-600">
                      {p.kind === 'cpr'
                        ? [p.reference ? `CPR no. ${p.reference}` : 'CPR', p.bank, p.paidOn ? `paid ${formatDate(p.paidOn)}` : null].filter(Boolean).join(' · ')
                        : [instrumentLabel(p.instrument), p.reference, p.bank].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    {p.kind === 'cpr' ? `CPR received ${formatDate(p.receivedOn)}` : formatDate(p.receivedOn)}
                    {p.createdByName ? ` · by ${p.createdByName}` : ''}
                    {canRecord && p.kind !== 'installment' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingId(p.id);
                          setErrors({});
                          setV({ kind: p.kind, amount: String(Number(p.amount)), instrument: p.instrument, reference: p.reference ?? '', bank: p.bank ?? '', receivedOn: p.receivedOn, paidOn: p.paidOn ?? '', note: p.note ?? '', reason: '' });
                          setOpen(true);
                          setTimeout(() => top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
                        }}
                      >
                        Edit
                      </Button>
                    )}
                    {canRecord && p.kind !== 'installment' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={removing}
                        onClick={async () => {
                          if (!window.confirm('Remove this payment? Use this only for a payment entered by mistake.')) return;
                          try {
                            await remove({ id: order.id, paymentId: p.id }).unwrap();
                            toast.success('Payment removed');
                          } catch (e) {
                            toast.error(e);
                          }
                        }}
                      >
                        Remove
                      </Button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {open && (
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-3">
          {editingId !== null && <p className="text-sm font-semibold text-slate-900 sm:col-span-3">Correct this payment</p>}
          <Field label="Payment" htmlFor="op-kind" required>
            <Select id="op-kind" value={v.kind} onChange={setKind}>
              {kinds.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount (PKR)" htmlFor="op-amount" required error={errors.amount} hint={balance > 0 ? `Balance due: ${formatMoney(String(balance))}` : undefined}>
            <Input id="op-amount" inputMode="decimal" value={v.amount} onChange={set('amount')} invalid={!!errors.amount} placeholder="e.g. 2500000" />
          </Field>
          <Field label={cpr ? 'CPR received on' : 'Received on'} htmlFor="op-date" required error={errors.receivedOn}>
            <Input id="op-date" type="date" max={karachiToday()} value={v.receivedOn} onChange={set('receivedOn')} />
          </Field>
          {cpr ? (
            <Field label="Payment date" htmlFor="op-paid" required error={errors.paidOn} hint="The day the tax was paid at the bank">
              <Input id="op-paid" type="date" max={karachiToday()} value={v.paidOn} onChange={set('paidOn')} invalid={!!errors.paidOn} />
            </Field>
          ) : (
            <Field label="Instrument" htmlFor="op-instrument" required>
              <Select id="op-instrument" value={v.instrument} onChange={set('instrument')}>
                {PAYMENT_INSTRUMENTS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label={cpr ? 'CPR number' : 'Instrument no. / reference'} htmlFor="op-ref" required={v.instrument !== 'cash'} error={errors.reference}>
            <Input id="op-ref" value={v.reference} onChange={set('reference')} invalid={!!errors.reference} />
          </Field>
          <Field label="Bank" htmlFor="op-bank" required={v.instrument !== 'cash'} error={errors.bank}>
            <BankInput id="op-bank" value={v.bank} onChange={(bank) => setV((s) => ({ ...s, bank }))} />
          </Field>
          <Field label="Note" htmlFor="op-note" className="sm:col-span-2">
            <Input id="op-note" value={v.note} onChange={set('note')} placeholder="e.g. Full payment before delivery" />
          </Field>
          {editingId !== null && (
            <Field label="Reason for the change" htmlFor="op-reason" required error={errors.reason} className="sm:col-span-3">
              <Input id="op-reason" value={v.reason} onChange={set('reason')} invalid={!!errors.reason} placeholder="e.g. Wrong cheque number entered" />
            </Field>
          )}
          <div className="flex items-end gap-2">
            <Button
              disabled={!v.amount.trim() || (v.instrument !== 'cash' && (!v.reference.trim() || !v.bank.trim())) || (cpr && !v.paidOn) || (editingId !== null && v.reason.trim().length < 3)}
              loading={adding || updating}
              onClick={async () => {
                setErrors({});
                const body = {
                  kind: v.kind as 'partial',
                  amount: v.amount.trim(),
                  instrument: v.instrument as 'pay_order',
                  reference: v.reference.trim() || null,
                  bank: v.bank.trim() || null,
                  receivedOn: v.receivedOn,
                  paidOn: cpr ? v.paidOn || null : null,
                  note: v.note.trim() || null,
                };
                try {
                  if (editingId !== null) {
                    await update({ id: order.id, paymentId: editingId, orderPaymentUpdate: { ...body, reason: v.reason.trim() } }).unwrap();
                    toast.success('Payment corrected: the change is kept in the history');
                  } else {
                    await add({ id: order.id, orderPaymentCreate: body }).unwrap();
                    toast.success('Payment recorded');
                  }
                  setV(blank);
                  setEditingId(null);
                  setOpen(false);
                } catch (e) {
                  const issues = (e as { data?: { error?: { details?: { path: string; message: string }[] } } }).data?.error?.details;
                  if (Array.isArray(issues)) setErrors(Object.fromEntries(issues.map((i) => [i.path, i.message])));
                  toast.error(e);
                }
              }}
            >
              {editingId !== null ? 'Save changes' : 'Save payment'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
                setEditingId(null);
                setV(blank);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Section>
    </div>
  );
}
