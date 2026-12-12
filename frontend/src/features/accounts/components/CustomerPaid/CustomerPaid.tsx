import { useState } from 'react';
import { Button, Dialog, Field, Input, Select, Textarea } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { formatMoney } from '@/shared/lib';
import { type Invoice, type PaymentCreate, useCreatePaymentMutation, useSetInvoiceCreditMutation, useTransitionInvoiceMutation } from '../../accountsApi';
import { P, PAYMENT_METHODS } from '../../permissions';

type Props =
  | { invoice: Invoice; prepare?: never; dealershipId?: never; amount?: never; label?: string }
  | {
      invoice?: never;
      /** No invoice yet (an open job card): closes the work first and returns the invoice made from it (null: nothing to pay). */
      prepare: () => Promise<Invoice | null>;
      dealershipId: number;
      /** The amount expected, shown before the invoice exists. */
      amount?: string;
      label?: string;
    };

/**
 * "Customer has paid": on a draft or issued invoice, issues it if it is still a draft and records the payment in full
 * (cash, card, transfer or cheque), or gives it on credit with a note. The invoice is then Paid (or On credit) and can be
 * printed for the customer to sign. With `prepare`, it is used before the invoice exists: the job card is closed first.
 */
export function CustomerPaid(props: Props) {
  const { invoice, prepare } = props;
  const perm = usePermission();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PaymentCreate['method']>('cash');
  // Paid now, or given on credit (issued now, paid later).
  const [how, setHow] = useState<'paid' | 'credit'>('paid');
  const [setCredit, { isLoading: crediting }] = useSetInvoiceCreditMutation();
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [transition, { isLoading: issuing }] = useTransitionInvoiceMutation();
  const [pay, { isLoading: paying }] = useCreatePaymentMutation();
  const dueOf = (i: Invoice) => (Number(i.totalAmount) - Number(i.amountPaid)).toFixed(2);
  const dealershipId = invoice?.dealershipId ?? props.dealershipId!;
  const canSettle = perm.canIn(P.paymentsCreate, dealershipId) && perm.canIn(P.invoicesIssue, dealershipId);
  const due = invoice ? dueOf(invoice) : (props.amount ?? null);
  if (invoice) {
    const draft = invoice.status === 'draft';
    const payable = (draft || ['issued', 'partially_paid'].includes(invoice.status)) && Number(due) > 0;
    if (!payable || !perm.canIn(P.paymentsCreate, invoice.dealershipId) || (draft && !perm.canIn(P.invoicesIssue, invoice.dealershipId))) return null;
  } else if (!canSettle) return null;

  const close = () => {
    setOpen(false);
    setNote('');
    setReference('');
  };

  const confirm = async () => {
    try {
      let inv = invoice ?? null;
      if (!inv && prepare) {
        setPreparing(true);
        try {
          inv = await prepare();
        } finally {
          setPreparing(false);
        }
        if (!inv || Number(dueOf(inv)) <= 0) {
          toast.success('The job card is closed. Nothing is charged, so there is nothing to pay');
          close();
          return;
        }
      }
      if (!inv) return;
      const amount = dueOf(inv);
      if (inv.status === 'draft') await transition({ id: inv.id, body: { action: 'issue' } }).unwrap();
      if (how === 'credit') {
        await setCredit({ id: inv.id, invoiceCreditRequest: { onCredit: true, note: note.trim() || null } }).unwrap();
        toast.success('Given on credit: the invoice is issued and shows as on credit until it is paid');
        close();
        return;
      }
      const p = await pay({
        paymentCreate: {
          dealershipId: inv.dealershipId,
          branchId: inv.branchId,
          direction: 'receipt',
          customerId: inv.customerId,
          method,
          reference: reference.trim() || null,
          amount,
          allocations: [{ invoiceId: inv.id, amount }],
        },
      }).unwrap();
      toast.success(`Paid: receipt ${p.paymentNo}. You can print the invoice for the customer to sign`);
      close();
    } catch (e) {
      toast.error(e);
    }
  };

  const label = props.label ?? (invoice?.onCredit ? 'Customer has paid (on credit)' : 'Customer has paid');
  const shown = due ? formatMoney(due) : 'the amount';
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && (
        <Dialog
          open
          onClose={close}
          title="Customer has paid"
          footer={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button loading={preparing || issuing || paying || crediting} onClick={confirm}>
                {how === 'credit' ? `Give on credit (${shown} to be paid later)` : `Record payment of ${shown}`}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="How is it settled?">
              {([
                ['paid', 'Paid', 'The customer pays the full amount now'],
                ['credit', 'On credit', 'Invoice issued, to be paid later'],
              ] as const).map(([value, text, sub]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={how === value}
                  onClick={() => setHow(value)}
                  className={how === value ? 'rounded-xl border-2 border-brand-600 bg-brand-50 px-3 py-2.5 text-left' : 'rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 text-left hover:border-slate-300'}
                >
                  <span className="block text-sm font-semibold text-slate-900">{text}</span>
                  <span className="block text-xs text-slate-500">{sub}</span>
                </button>
              ))}
            </div>
            {prepare && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">The job card is closed first: any work still pending is marked done and the invoice is made from it.</p>}
            <p className="text-sm text-slate-700">
              {how === 'credit'
                ? 'The invoice is issued and marked On credit. It stays unpaid until the payment is recorded later.'
                : invoice && invoice.status !== 'draft'
                  ? 'The remaining amount is received. The invoice is then marked Paid.'
                  : 'The invoice is issued and the full amount is received. The invoice is then marked Paid.'}
            </p>
            {how === 'paid' ? (
              <>
                <Field label="How did the customer pay?" htmlFor="cp-method">
                  <Select id="cp-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentCreate['method'])}>
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Reference (cheque / transaction no.), if any" htmlFor="cp-ref">
                  <Input id="cp-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
                </Field>
              </>
            ) : (
              <Field label="Notes (optional)" htmlFor="cp-note" hint="For example who will pay, by when, or who approved the credit. Kept on the invoice">
                <Textarea id="cp-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
