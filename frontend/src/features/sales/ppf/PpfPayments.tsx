import { useState } from 'react';
import { Badge, Button, Dialog, Field, Input, Select, Spinner } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { formatDate } from '@/shared/lib';
import { labelOf, PAYMENT_INSTRUMENTS } from '../permissions';
import { useAddPpfPaymentMutation, useGetPpfPaymentsQuery, useRemovePpfPaymentMutation } from '../salesApi';

const money = (v: number) => v.toLocaleString('en-GB', { maximumFractionDigits: 2 });

/** The money received on a PPF voucher: each payment with who recorded it, and a form to add the next one. */
function PpfPaymentsDialog({ formId, onClose }: { formId: number; onClose: () => void }) {
  const toast = useToast();
  const { data, isError } = useGetPpfPaymentsQuery({ id: formId }, { refetchOnMountOrArgChange: true });
  const [add, { isLoading }] = useAddPpfPaymentMutation();
  const [remove, { isLoading: removing }] = useRemovePpfPaymentMutation();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const [f, setF] = useState({ amount: '', method: 'cash', reference: '', receivedOn: today });
  const value = Number(f.amount.replace(/,/g, '')) || 0;
  const save = async () => {
    try {
      await add({ id: formId, ppfPaymentCreate: { amount: value, method: f.method as 'cash', reference: f.reference.trim() || null, receivedOn: f.receivedOn } }).unwrap();
      toast.success(`PKR ${money(value)} received`);
      setF((s) => ({ ...s, amount: '', reference: '' }));
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={data ? `Payments — ${data.formNo}${data.customerName ? ` · ${data.customerName}` : ''}` : 'Payments'}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {isError ? (
        <p className="text-sm text-red-700">The payments could not be loaded.</p>
      ) : !data ? (
        <Spinner className="mx-auto my-8 size-5 text-slate-400" />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-5 text-sm">
            <span>
              Price <b>PKR {money(data.total)}</b>
            </span>
            <span className="text-emerald-700">
              Received <b>PKR {money(data.received)}</b>
            </span>
            <span>
              Still due <b>PKR {money(data.balance)}</b>
            </span>
            {data.balance <= 0 ? <Badge tone="green">✓ Paid</Badge> : data.received > 0 ? <Badge tone="amber">Part paid</Badge> : <Badge tone="gray">Not paid</Badge>}
          </div>

          <ul className="mt-3 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
            {data.advance > 0 && (
              <li className="px-3 py-2 text-sm">
                <b>PKR {money(data.advance)}</b> · first payment, with the voucher · {formatDate(data.advanceOn)}
                {data.advanceByName ? ` · added by ${data.advanceByName}` : ''}
              </li>
            )}
            {data.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  <b>PKR {money(p.amount)}</b> · {labelOf(PAYMENT_INSTRUMENTS, p.method)}
                  {p.reference ? ` ${p.reference}` : ''} · {formatDate(p.receivedOn)}
                  {p.receivedByName ? ` · added by ${p.receivedByName}` : ''}
                </span>
                {data.canRemove && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={removing}
                    onClick={async () => {
                      if (!window.confirm('Remove this payment?')) return;
                      try {
                        await remove({ id: formId, paymentId: p.id }).unwrap();
                        toast.success('Payment removed');
                      } catch (e) {
                        toast.error(e);
                      }
                    }}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
            {!data.advance && !data.payments.length && <li className="px-3 py-2 text-sm text-slate-500">Nothing received yet.</li>}
          </ul>

          {data.canAdd && data.balance > 0 && (
            <>
              <h3 className="mt-4 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Add a payment</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Amount (PKR)" htmlFor="pp-amount" required>
                  <Input id="pp-amount" inputMode="numeric" value={f.amount} onChange={(e) => setF((s) => ({ ...s, amount: e.target.value }))} placeholder={money(data.balance)} />
                </Field>
                <Field label="Paid by" htmlFor="pp-method">
                  <Select id="pp-method" value={f.method} onChange={(e) => setF((s) => ({ ...s, method: e.target.value }))}>
                    {PAYMENT_INSTRUMENTS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Cheque / reference no." htmlFor="pp-ref">
                  <Input id="pp-ref" value={f.reference} maxLength={80} onChange={(e) => setF((s) => ({ ...s, reference: e.target.value }))} />
                </Field>
                <Field label="Received on" htmlFor="pp-date">
                  <Input id="pp-date" type="date" max={today} value={f.receivedOn} onChange={(e) => setF((s) => ({ ...s, receivedOn: e.target.value }))} />
                </Field>
              </div>
              <div className="mt-3 flex gap-2">
                <Button loading={isLoading} disabled={!value || value > data.balance || !f.receivedOn} onClick={() => void save()}>
                  Add payment
                </Button>
                <Button variant="secondary" onClick={() => setF((s) => ({ ...s, amount: String(data.balance) }))}>
                  Full balance
                </Button>
              </div>
              {value > data.balance && <p className="mt-2 text-sm text-red-700">Only PKR {money(data.balance)} is still due.</p>}
            </>
          )}
        </>
      )}
    </Dialog>
  );
}

/** Opens a voucher's payments. In a list row the click stays on the button (it does not open the row). */
export function PpfPaymentButton({ formId, due, size = 'sm', showDue = false }: { formId: number; /** Still due, when the caller knows it. */ due?: number; size?: 'sm'; showDue?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {showDue && due !== undefined && (due > 0 ? <span className="text-sm font-medium text-amber-700">Due PKR {money(due)}</span> : <Badge tone="green">✓ Paid</Badge>)}
      <Button size={size} variant="secondary" onClick={() => setOpen(true)}>
        {due !== undefined && due <= 0 ? 'Payments' : 'Add payment'}
      </Button>
      {open && <PpfPaymentsDialog formId={formId} onClose={() => setOpen(false)} />}
    </span>
  );
}
