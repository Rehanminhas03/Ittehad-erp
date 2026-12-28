import { useState } from 'react';
import { Badge, Button, Dialog, ErrorState, Spinner } from '@/shared/components/ui';
import { formatDate, formatDateTime, formatMoney } from '@/shared/lib';
import { labelOf, PAYMENT_INSTRUMENTS } from '../permissions';
import { useGetPpfCommissionHistoryQuery } from '../salesApi';

const PAID_AS = { individual: 'Marked paid', bulk: 'Marked paid with others', reconciliation: 'Settled when commissions were first recorded', reversal: 'Taken back to unpaid' };

function HistoryDialog({ id, formNo, onClose }: { id: number; formNo: string; onClose: () => void }) {
  const { data, isError, refetch } = useGetPpfCommissionHistoryQuery({ id }, { refetchOnMountOrArgChange: true });
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`Commission history — ${formNo}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {isError ? (
        <ErrorState message="Could not load the history." onRetry={() => void refetch()} />
      ) : !data ? (
        <Spinner className="mx-auto my-6 size-5 text-slate-400" />
      ) : !data.entries.length ? (
        <p className="text-sm text-slate-500">Nothing paid yet.</p>
      ) : (
        <ol className="divide-y divide-slate-100 text-sm">
          {data.entries.map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-3 py-2">
              <span>
                <Badge tone={e.action === 'paid' ? 'green' : 'red'}>{e.action === 'paid' ? 'Paid' : 'Reversed'}</Badge> {PAID_AS[e.source]}
                <span className="block text-xs text-slate-500">{[e.paidOn && `Paid on ${formatDate(e.paidOn)}`, labelOf(PAYMENT_INSTRUMENTS, e.method), e.reference].filter(Boolean).join(' · ')}</span>
                {e.reason && <span className="block text-xs text-slate-700">Reason: {e.reason}</span>}
              </span>
              <span className="text-right">
                <b className="tabular-nums">{formatMoney(e.amount)}</b>
                <span className="block text-xs text-slate-500">
                  {e.byName ?? 'System'} · {formatDateTime(e.at)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}

/** Every payment and reversal of one commission. */
export function CommissionHistoryButton({ id, formNo }: { id: number; formNo: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" aria-label={`Commission history of ${formNo}`} onClick={() => setOpen(true)}>
        History
      </Button>
      {open && <HistoryDialog id={id} formNo={formNo} onClose={() => setOpen(false)} />}
    </>
  );
}
