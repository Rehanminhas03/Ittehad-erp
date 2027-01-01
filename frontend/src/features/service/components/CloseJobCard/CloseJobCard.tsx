import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useLazyListInvoicesQuery } from '@/features/accounts/accountsApi';
import { Badge, Button, Dialog, Section } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { P } from '../../permissions';
import { type JobCard, useListPartsNotIssuedQuery, useTransitionJobCardMutation } from '../../serviceApi';

/**
 * The advisor's "everything is done": closes the job card without a manager's approval, marks the work still
 * pending as done and goes straight to the draft invoice made for it (the cashier issues it).
 */
export function CloseJobCard({ jobCard }: { jobCard: JobCard }) {
  const perm = usePermission();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [transition, { isLoading }] = useTransitionJobCardMutation();
  const [findInvoices] = useLazyListInvoicesQuery();
  const mayClose = ['open', 'in_progress'].includes(jobCard.status) && perm.canIn(P.jobCardsClose, jobCard.dealershipId, jobCard.branchId ?? undefined);
  // The store issues on its own screen: looked up again every half minute, and when the button is pressed.
  const { data: notIssued = [], refetch } = useListPartsNotIssuedQuery({ id: jobCard.id }, { skip: !mayClose, pollingInterval: 30_000, refetchOnMountOrArgChange: true });
  if (!mayClose) return null;

  const ask = async () => {
    try {
      const waiting = await refetch().unwrap();
      if (waiting.length) toast.error('The store has not issued all the parts yet: the job card cannot be closed');
      else setOpen(true);
    } catch (e) {
      toast.error(e);
    }
  };

  const close = async () => {
    try {
      await transition({ id: jobCard.id, body: { action: 'close' } }).unwrap();
      setOpen(false);
      const invoice = perm.can('accounts.invoices.view')
        ? (await findInvoices({ sourceType: 'job_card', sourceId: jobCard.id, pageSize: 5, sort: '-createdAt' }).unwrap()).items.find((i) => !['void', 'cancelled'].includes(i.status))
        : undefined;
      if (invoice) {
        toast.success(`Job card closed. Invoice ${invoice.invoiceNo} is ready`);
        navigate(`/accounts/invoices/${invoice.id}`);
      } else toast.success('Job card closed. Nothing is billable on it (free work), so there is no invoice');
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Section
      title="Finish the job"
      actions={
        <Button size="sm" onClick={() => void ask()}>
          Everything is done: close job card
        </Button>
      }
    >
      <p className="text-sm text-slate-600">When the work is done and the store has issued all the parts, close the job card yourself: no manager approval is needed. The invoice is drafted straight away from the billable lines.</p>
      {notIssued.length > 0 && (
        <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200" role="status">
          <p className="font-medium">The job card cannot be closed or invoiced yet: the store has not issued these parts.</p>
          <ul className="mt-2 space-y-1">
            {notIssued.map((p, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span>
                  {p.partNo && <span className="font-mono text-xs">{p.partNo}</span>} {p.description}
                </span>
                <Badge tone="amber">{p.requested || p.issued > 0 ? `Issued ${p.issued} of ${p.quantity}` : 'Not requested from the store'}</Badge>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs">If a part is not needed, remove it from the work lines, or delete its parts request below. If only some of it is needed, open the parts request and end it.</p>
        </div>
      )}
      {open && (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title="Close this job card?"
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Not yet
              </Button>
              <Button loading={isLoading} onClick={close}>
                Yes, everything is done
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-700">All the work lines are marked done, the job card is closed (it can no longer be changed) and the invoice is drafted. The car becomes ready to hand back to the customer.</p>
        </Dialog>
      )}
    </Section>
  );
}
