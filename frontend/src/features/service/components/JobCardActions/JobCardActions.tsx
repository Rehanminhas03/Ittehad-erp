import { useState } from 'react';
import { Link } from 'react-router';
import { type Invoice, useLazyListInvoicesQuery, useListInvoicesQuery } from '@/features/accounts/accountsApi';
import { CustomerPaid } from '@/features/accounts/components/CustomerPaid';
import { InvoicePrintButton } from '@/features/accounts/components/InvoicePrint';
import { Badge, Button, Dialog, Field, Input } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { EditCustomerDetails } from '../EditCustomerDetails';
import { GatePassButton } from '../GatePass';
import { P } from '../../permissions';
import { type JobCard, useTransitionJobCardMutation } from '../../serviceApi';

const isLive = (i: Invoice) => !['void', 'cancelled'].includes(i.status);
/** The note written when the invoice was given on credit (the invoice's notes keep it as "On credit: ..."). */
const creditNote = (notes: string | null | undefined) => (notes ?? '').split('\n').reverse().find((l) => l.startsWith('On credit: '))?.slice(11) ?? null;

/**
 * The buttons at the top of a job card, for the advisor: the customer has paid or takes it on credit (right here, even
 * while the job card is still open: it is closed first; or on the invoice), print the invoice, the gate pass, edit the
 * customer's details, edit a finished job card (it is reopened) and cancel it.
 */
export function JobCardActions({ jobCard }: { jobCard: JobCard }) {
  const perm = usePermission();
  const toast = useToast();
  const [transition, { isLoading }] = useTransitionJobCardMutation();
  const [dialog, setDialog] = useState<'reopen' | 'cancel' | null>(null);
  const [comment, setComment] = useState('');
  const canSeeInvoices = perm.can('accounts.invoices.view');
  const { data: invoices } = useListInvoicesQuery({ sourceType: 'job_card', sourceId: jobCard.id, pageSize: 10, sort: '-createdAt' }, { skip: !canSeeInvoices });
  const [findInvoices] = useLazyListInvoicesQuery();
  const live = invoices?.items.find(isLive);
  const canChange = perm.canIn(P.jobCardsUpdate, jobCard.dealershipId, jobCard.branchId ?? undefined);
  const completed = jobCard.status === 'completed';
  // Still open: "Paid / On credit" closes the job card (as "Everything is done") and settles the invoice made from it.
  const canCloseAndSettle = ['open', 'in_progress'].includes(jobCard.status) && canSeeInvoices && perm.canIn(P.jobCardsClose, jobCard.dealershipId, jobCard.branchId ?? undefined);
  const closeForPayment = async (): Promise<Invoice | null> => {
    await transition({ id: jobCard.id, body: { action: 'close', comment: 'Closed when the customer paid' } }).unwrap();
    const found = await findInvoices({ sourceType: 'job_card', sourceId: jobCard.id, pageSize: 10, sort: '-createdAt' }).unwrap();
    const inv = found.items.find(isLive) ?? null;
    if (!inv && Number(jobCard.totalAmount ?? 0) > 0) throw new Error('The job card is closed, but its invoice could not be made: ask Accounts to make it, then record the payment');
    return inv;
  };
  const note = live?.onCredit ? creditNote(live.notes) : null;

  const run = async (action: 'reopen' | 'cancel') => {
    try {
      await transition({ id: jobCard.id, body: { action, comment: comment.trim() || undefined } }).unwrap();
      toast.success(action === 'reopen' ? 'The job card is open again: change the work, then close it to draft the invoice afresh' : 'Job card cancelled');
      setDialog(null);
      setComment('');
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {live && live.status === 'paid' && <span className="text-sm font-medium text-emerald-700">Paid</span>}
        {live && live.onCredit && live.status !== 'paid' && (
          <span className="flex items-center gap-1.5">
            <Badge tone="amber">Payment on credit</Badge>
            {note && <span className="max-w-64 truncate text-xs text-slate-600" title={note}>{note}</span>}
          </span>
        )}
        {completed && live && <CustomerPaid invoice={live} />}
        {canCloseAndSettle && <CustomerPaid prepare={closeForPayment} dealershipId={jobCard.dealershipId} amount={Number(jobCard.totalAmount ?? 0) > 0 ? jobCard.totalAmount : undefined} label="Paid / On credit" />}
        {live && <InvoicePrintButton invoice={live} label="Print invoice" />}
        {live && (
          <Link to={`/accounts/invoices/${live.id}`}>
            <Button size="sm" variant="secondary">
              Invoice
            </Button>
          </Link>
        )}
        <GatePassButton jobCardId={jobCard.id} />
        <EditCustomerDetails jobCard={jobCard} />
        {completed && canChange && (
          <Button size="sm" variant="secondary" onClick={() => setDialog('reopen')}>
            Edit job card
          </Button>
        )}
        {jobCard.status !== 'cancelled' && canChange && (
          <Button size="sm" variant="secondary" onClick={() => setDialog('cancel')}>
            Cancel job card
          </Button>
        )}
      </div>
      {dialog && (
        <Dialog
          open
          onClose={() => setDialog(null)}
          title={dialog === 'reopen' ? 'Edit this job card?' : 'Cancel this job card?'}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDialog(null)}>
                Back
              </Button>
              <Button loading={isLoading} disabled={dialog === 'cancel' && !comment.trim()} onClick={() => void run(dialog)}>
                {dialog === 'reopen' ? 'Open it again' : 'Cancel the job card'}
              </Button>
            </>
          }
        >
          <div className="space-y-3 text-sm text-slate-700">
            {dialog === 'reopen' ? (
              <p>The job card goes back to "in progress" so its work and parts can be changed. Its draft invoice is cancelled; close the job card again to draft a new one. An invoice that is already issued or paid must be cancelled in Accounts first.</p>
            ) : (
              <p>The job card and its visit are cancelled, and any draft invoice and parts request the store has not started on are cancelled with it. Parts already issued must be sent back to the store first.</p>
            )}
            <Field label={dialog === 'cancel' ? 'Why is it cancelled?' : 'Note (optional)'} htmlFor="jc-comment" required={dialog === 'cancel'}>
              <Input id="jc-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} />
            </Field>
          </div>
        </Dialog>
      )}
    </>
  );
}
