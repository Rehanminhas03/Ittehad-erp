import { useState } from 'react';
import { Link } from 'react-router';
import { useListInvoicesQuery } from '@/features/accounts/accountsApi';
import { CustomerPaid } from '@/features/accounts/components/CustomerPaid';
import { InvoicePrintButton } from '@/features/accounts/components/InvoicePrint';
import { Badge, Button, Dialog, Field, Input } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { GatePassButton } from '../GatePass';
import { P } from '../../permissions';
import { type JobCard, useTransitionJobCardMutation } from '../../serviceApi';

/**
 * The buttons at the top of a job card, for the advisor: the customer has paid (right here, or on the invoice), print the
 * invoice, the gate pass, edit a finished job card (it is reopened) and cancel it.
 */
export function JobCardActions({ jobCard }: { jobCard: JobCard }) {
  const perm = usePermission();
  const toast = useToast();
  const [transition, { isLoading }] = useTransitionJobCardMutation();
  const [dialog, setDialog] = useState<'reopen' | 'cancel' | null>(null);
  const [comment, setComment] = useState('');
  const canSeeInvoices = perm.can('accounts.invoices.view');
  const { data: invoices } = useListInvoicesQuery({ sourceType: 'job_card', sourceId: jobCard.id, pageSize: 10, sort: '-createdAt' }, { skip: !canSeeInvoices });
  const live = invoices?.items.find((i) => !['void', 'cancelled'].includes(i.status));
  const canChange = perm.canIn(P.jobCardsUpdate, jobCard.dealershipId, jobCard.branchId ?? undefined);
  const completed = jobCard.status === 'completed';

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
        {live && live.onCredit && live.status !== 'paid' && <Badge tone="amber">Payment on credit</Badge>}
        {completed && live && <CustomerPaid invoice={live} />}
        {live && <InvoicePrintButton invoice={live} label="Print invoice" />}
        {live && (
          <Link to={`/accounts/invoices/${live.id}`}>
            <Button size="sm" variant="secondary">
              Invoice
            </Button>
          </Link>
        )}
        <GatePassButton jobCardId={jobCard.id} />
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
