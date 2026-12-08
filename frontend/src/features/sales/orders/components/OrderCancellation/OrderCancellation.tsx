import { useState } from 'react';
import { BankInput } from '../../../components/BankInput/BankInput';
import { Badge, Button, Dialog, Field, Input, Section, Select, Textarea } from '@/shared/components/ui';
import { karachiToday } from '@/shared/components';
import { usePermission, useToast } from '@/shared/hooks';
import { formatDate, formatDateTime, formatMoney } from '@/shared/lib';
import { P } from '../../../permissions';
import { useOrderSalespersonOptions } from '../../../team/useSalespersonOptions';
import {
  type Cancellation,
  type SalesOrder,
  useCancelOrderMutation,
  useGetOrderCancellationQuery,
  useMarkRefundChequeGivenMutation,
  useMarkRefundChequeReceivedMutation,
} from '../../../salesApi';

export const CANCELLED_BY = [
  { value: 'customer', label: 'Customer' },
  { value: 'dealership', label: 'Dealership' },
  { value: 'head_office', label: 'Head office' },
] as const;
export const CANCEL_REASONS = [
  'Customer changed his mind',
  'Financing / loan not approved',
  'Delay in delivery of the car',
  'Price or discount not agreed',
  'Customer bought another car or brand',
  'Wrong variant or colour booked',
  'Booked by mistake',
  'Other',
] as const;
export const REFUND_LABELS: Record<string, { label: string; tone: 'gray' | 'amber' | 'blue' | 'green' }> = {
  none: { label: 'No refund due', tone: 'gray' },
  pending: { label: 'Waiting for the refund cheque', tone: 'amber' },
  cheque_received: { label: 'Cheque received, not given to the customer', tone: 'blue' },
  given: { label: 'Refund cheque given to the customer', tone: 'green' },
};
export const cancelledByLabel = (v: string | null) => CANCELLED_BY.find((c) => c.value === v)?.label ?? v ?? '';

const Row = ({ label, value }: { label: string; value: string | null | undefined }) => (
  <div style={{ display: 'flex', gap: 12, padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
    <dt style={{ width: 170, flex: 'none', color: '#64748b', fontSize: 13 }}>{label}</dt>
    <dd style={{ margin: 0, color: '#0f172a', fontWeight: 500 }}>{value || '—'}</dd>
  </div>
);

/**
 * Cancelling an order, and what follows. A live order has a Cancel order button (the Sales Admin or the Manager): a form with who
 * cancelled it, why, the salesperson and remarks, the order's details already filled in, and the refund. A cancelled order shows
 * all of that, and the refund: the head office's cheque is marked received (its number), then given to the customer.
 */
export function OrderCancellation({ order }: { order: SalesOrder }) {
  const perm = usePermission();
  const cancelled = order.status === 'cancelled';
  const canCancel = ['draft', 'submitted', 'approved'].includes(order.status) && perm.canIn(P.ordersCancel, order.dealershipId, order.branchId);
  const { data } = useGetOrderCancellationQuery({ id: order.id }, { skip: !cancelled });
  const [asking, setAsking] = useState(false);
  const canAct = perm.canIn(P.ordersCancel, order.dealershipId, order.branchId);
  if (cancelled) {
    if (data) return <Cancelled c={data} order={order} canAct={canAct} />;
    // Cancelled before cancellations were recorded: who and why can still be written.
    if (data !== null || !canAct) return null;
    return (
      <Section compact title="Order cancelled">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="max-w-xl text-slate-600">This order is cancelled, but who cancelled it and why were not recorded.</p>
          <Button variant="secondary" onClick={() => setAsking(true)}>
            Add cancellation details
          </Button>
        </div>
        {asking && <CancelDialog order={order} onClose={() => setAsking(false)} />}
      </Section>
    );
  }
  if (!canCancel) return null;
  return (
    <Section compact title="Cancel order">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="max-w-xl text-slate-600">If the customer, the dealership or the head office cancels this order, record it here: who cancelled it and why, and the refund. The car is freed and the lead goes back to the salesperson.</p>
        <Button variant="secondary" onClick={() => setAsking(true)}>
          Cancel order
        </Button>
      </div>
      {asking && <CancelDialog order={order} onClose={() => setAsking(false)} />}
    </Section>
  );
}

function CancelDialog({ order, onClose }: { order: SalesOrder; onClose: () => void }) {
  const recording = order.status === 'cancelled';
  const toast = useToast();
  const [cancel, { isLoading }] = useCancelOrderMutation();
  const people = useOrderSalespersonOptions();
  const received = Number(order.amountReceived ?? 0);
  const [v, setV] = useState({ cancelledBy: 'customer', reason: '', other: '', docDate: karachiToday(), salespersonId: String(order.salespersonId ?? ''), remarks: '', refund: String(received) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  const reason = v.reason === 'Other' ? v.other.trim() : v.reason;
  const refund = Number(v.refund || 0);
  const ready = !!reason && !!v.remarks.trim() && !!v.docDate && refund >= 0 && refund <= received;

  const submit = async () => {
    setErrors({});
    try {
      await cancel({
        id: order.id,
        cancelOrderRequest: {
          cancelledBy: v.cancelledBy as 'customer',
          reason,
          docDate: v.docDate,
          salespersonId: v.salespersonId ? Number(v.salespersonId) : null,
          remarks: v.remarks.trim(),
          refundAmount: refund.toFixed(2),
        },
      }).unwrap();
      toast.success(recording ? 'Cancellation details saved' : 'Order cancelled');
      onClose();
    } catch (e) {
      const issues = (e as { data?: { error?: { details?: { path: string; message: string }[] } } }).data?.error?.details;
      if (Array.isArray(issues)) setErrors(Object.fromEntries(issues.map((i) => [i.path, i.message])));
      toast.error(e);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={recording ? `Cancellation of order ${order.orderNo}` : `Cancel order ${order.orderNo}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {recording ? 'Close' : 'Keep the order'}
          </Button>
          <Button loading={isLoading} disabled={!ready} onClick={() => void submit()}>
            {recording ? 'Save details' : 'Cancel the order'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <p className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">The order (filled in)</p>
          <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 24 }}>
            <Row label="PBO no." value={order.pboNo} />
            <Row label="Order date" value={formatDate(order.createdAt)} />
            <Row label="Customer" value={order.customerName} />
            <Row label="Model" value={[order.modelName, order.variant].filter(Boolean).join(' ')} />
            <Row label="Color" value={order.color} />
            <Row label="Order amount" value={formatMoney(order.totalAmount)} />
            <Row label="Payments received" value={formatMoney(String(received))} />
            <Row label="Salesperson" value={order.salespersonName} />
          </dl>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Cancelled by" htmlFor="co-by" required>
            <Select id="co-by" value={v.cancelledBy} onChange={set('cancelledBy')}>
              {CANCELLED_BY.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reason" htmlFor="co-reason" required error={errors.reason}>
            <Select id="co-reason" value={v.reason} onChange={set('reason')}>
              <option value="">— Select —</option>
              {CANCEL_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </Field>
          {v.reason === 'Other' && (
            <Field label="Other reason" htmlFor="co-other" required className="sm:col-span-2">
              <Input id="co-other" value={v.other} onChange={set('other')} placeholder="Write the reason" />
            </Field>
          )}
          <Field label="Doc date" htmlFor="co-date" required error={errors.docDate}>
            <Input id="co-date" type="date" max={karachiToday()} value={v.docDate} onChange={set('docDate')} />
          </Field>
          <Field label="Salesperson (cancelling sale rep)" htmlFor="co-rep" required>
            <Select id="co-rep" value={v.salespersonId} onChange={set('salespersonId')}>
              {!people.some((p) => p.value === v.salespersonId) && v.salespersonId && <option value={v.salespersonId}>{order.salespersonName}</option>}
              {people.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Remarks" htmlFor="co-remarks" required error={errors.remarks} className="sm:col-span-2">
            <Textarea id="co-remarks" rows={3} value={v.remarks} onChange={set('remarks')} placeholder="What happened: the customer asked to cancel on…, the head office was told…" />
          </Field>
          <Field
            label="Refund amount (PKR)"
            htmlFor="co-refund"
            required
            error={errors.refundAmount}
            hint={received > 0 ? `Up to what was received: ${formatMoney(String(received))}. The head office sends the cheque; you record it when it arrives.` : 'Nothing was received, so there is nothing to refund.'}
          >
            <Input id="co-refund" inputMode="decimal" value={v.refund} onChange={set('refund')} disabled={received <= 0} />
          </Field>
        </div>
        {!recording && <p className="text-xs text-slate-500">The car (if one was allocated) goes back to open stock, and the lead goes back to the salesperson. This cannot be undone.</p>}
      </div>
    </Dialog>
  );
}

function Cancelled({ c, order, canAct }: { c: Cancellation; order: SalesOrder; canAct: boolean }) {
  const toast = useToast();
  const [received, { isLoading: receiving }] = useMarkRefundChequeReceivedMutation();
  const [given, { isLoading: giving }] = useMarkRefundChequeGivenMutation();
  const [step, setStep] = useState<'received' | 'given' | null>(null);
  const [f, setF] = useState({ chequeNo: '', bank: '', date: karachiToday(), givenTo: '', note: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const info = REFUND_LABELS[c.refundStatus] ?? REFUND_LABELS.none!;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      setStep(null);
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Section compact title="Order cancelled">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="red" dot>
          Cancelled
        </Badge>
        <span className="text-slate-600">
          by <b>{cancelledByLabel(c.cancelledBy)}</b> on {formatDate(c.docDate)} · recorded {formatDateTime(c.cancelledAt)}
          {c.cancelledByName ? ` by ${c.cancelledByName}` : ''}
        </span>
      </div>
      <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 28 }}>
        <Row label="Reason" value={c.reason} />
        <Row label="Salesperson" value={c.salespersonName} />
        <Row label="Remarks" value={c.remarks} />
        <Row label="Order amount" value={formatMoney(c.totalAmount)} />
        <Row label="Payments received" value={formatMoney(c.received)} />
        <Row label="Refund amount" value={formatMoney(c.refundAmount)} />
      </dl>

      <div className="mt-4 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-slate-900">Refund</p>
          <Badge tone={info.tone} dot>
            {info.label}
          </Badge>
        </div>
        {c.chequeNo && (
          <p className="text-sm text-slate-700">
            Cheque <b>{c.chequeNo}</b>
            {c.chequeBank ? ` · ${c.chequeBank}` : ''} · received {formatDate(c.chequeReceivedOn)}
            {c.chequeReceivedByName ? ` by ${c.chequeReceivedByName}` : ''}
          </p>
        )}
        {c.givenOn && (
          <p className="text-sm text-slate-700">
            Given to the customer on {formatDate(c.givenOn)}
            {c.givenTo ? ` (${c.givenTo})` : ''}
            {c.givenByName ? ` · recorded by ${c.givenByName}` : ''}
            {c.givenNote ? ` · ${c.givenNote}` : ''}
          </p>
        )}
        {canAct && c.refundStatus === 'pending' && step === null && (
          <Button size="sm" className="mt-2" onClick={() => setStep('received')}>
            Mark the cheque received
          </Button>
        )}
        {canAct && c.refundStatus === 'cheque_received' && step === null && (
          <Button size="sm" className="mt-2" onClick={() => setStep('given')}>
            Cheque given to the customer
          </Button>
        )}
        {step === 'received' && (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Cheque number" htmlFor="rc-no" required>
              <Input id="rc-no" value={f.chequeNo} onChange={set('chequeNo')} />
            </Field>
            <Field label="Bank" htmlFor="rc-bank">
              <BankInput id="rc-bank" value={f.bank} onChange={(bank) => setF((s) => ({ ...s, bank }))} />
            </Field>
            <Field label="Received on" htmlFor="rc-date" required>
              <Input id="rc-date" type="date" max={karachiToday()} value={f.date} onChange={set('date')} />
            </Field>
            <div className="flex items-end gap-2 sm:col-span-3">
              <Button
                size="sm"
                loading={receiving}
                disabled={!f.chequeNo.trim() || !f.date}
                onClick={() => void run(() => received({ id: order.id, chequeReceivedRequest: { chequeNo: f.chequeNo.trim(), chequeBank: f.bank.trim() || null, receivedOn: f.date } }).unwrap(), 'Cheque marked received')}
              >
                Mark received
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setStep(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
        {step === 'given' && (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Given on" htmlFor="gv-date" required>
              <Input id="gv-date" type="date" max={karachiToday()} value={f.date} onChange={set('date')} />
            </Field>
            <Field label="Given to" htmlFor="gv-to" hint="Who took the cheque">
              <Input id="gv-to" value={f.givenTo} onChange={set('givenTo')} placeholder={order.customerName ?? ''} />
            </Field>
            <Field label="Note" htmlFor="gv-note">
              <Input id="gv-note" value={f.note} onChange={set('note')} />
            </Field>
            <div className="flex items-end gap-2 sm:col-span-3">
              <Button
                size="sm"
                loading={giving}
                disabled={!f.date}
                onClick={() => void run(() => given({ id: order.id, chequeGivenRequest: { givenOn: f.date, givenTo: f.givenTo.trim() || null, note: f.note.trim() || null } }).unwrap(), 'Cheque marked as given to the customer')}
              >
                Mark as given
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setStep(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
