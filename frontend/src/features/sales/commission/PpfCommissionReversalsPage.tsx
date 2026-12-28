import { useState } from 'react';
import { karachiToday } from '@/shared/components';
import { Button, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, Section, Spinner, Textarea } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { formatDate, formatMoney } from '@/shared/lib';
import { labelOf, PAYMENT_INSTRUMENTS } from '../permissions';
import { useListPpfCommissionQuery, useReversePpfCommissionMutation } from '../salesApi';
import { CommissionHistoryButton } from './CommissionHistory';
import { monthName } from './months';
import type { CommissionVoucher } from './ppfCommissionView';

type Paid = CommissionVoucher & { person: string };

function ReverseDialog({ v, onClose }: { v: Paid; onClose: () => void }) {
  const toast = useToast();
  const [reverse, { isLoading }] = useReversePpfCommissionMutation();
  const [reason, setReason] = useState('');
  const save = async () => {
    try {
      await reverse({ id: v.commissionId!, ppfCommissionReverseRequest: { reason: reason.trim() } }).unwrap();
      toast.success(`${v.formNo} is unpaid again`);
      onClose();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Take back the payment — ${v.formNo}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={isLoading} disabled={reason.trim().length < 3} onClick={() => void save()}>
            Mark as unpaid
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-slate-600">
        <p>
          The {formatMoney(v.commission)} commission of <b>{v.person}</b> goes back to unpaid. The payment and this reversal both stay in its history, with your name.
        </p>
        <Field label="Reason" htmlFor="reverse-reason" hint="Required, e.g. paid to the wrong person">
          <Textarea id="reverse-reason" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}

/** Administration: the System Admin takes a paid PPF commission back to unpaid. */
export default function PpfCommissionReversalsPage() {
  const thisMonth = karachiToday().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [search, setSearch] = useState('');
  const [asking, setAsking] = useState<Paid | null>(null);
  const { data, isLoading, isFetching, isError, refetch } = useListPpfCommissionQuery({ month }, { refetchOnMountOrArgChange: true });
  const q = search.trim().toLowerCase();
  const paid: Paid[] = (data?.people ?? [])
    .flatMap((p) => p.vouchers.filter((v) => v.status === 'paid').map((v) => ({ ...v, person: p.name ?? '—' })))
    .filter((v) => !q || [v.formNo, v.person, v.customer, v.dealershipName].some((s) => s?.toLowerCase().includes(q)));
  return (
    <div className="space-y-4">
      <PageHeader title="Reverse PPF commission payments" subtitle="Only the System Admin takes a paid commission back to unpaid; both entries stay in the history" />
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Month the car was delivered" htmlFor="rev-month">
          <Input id="rev-month" type="month" max={thisMonth} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </Field>
        <Field label="Search" htmlFor="rev-search">
          <Input id="rev-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Voucher, salesperson, customer…" />
        </Field>
      </div>
      {isLoading || isFetching ? (
        <Spinner className="mx-auto my-12 size-5 text-slate-400" />
      ) : isError || !data ? (
        <ErrorState message="Could not load the commission." onRetry={() => void refetch()} />
      ) : !paid.length ? (
        <EmptyState title={q ? 'No paid commission matches the search' : `No paid commission in ${monthName(month)}`} />
      ) : (
        <Section title={`Paid commission, ${monthName(month)}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  {['Voucher', 'Salesperson', 'Customer', 'Dealership', 'Delivered on', 'Paid'].map((h) => (
                    <th key={h} className="py-1 pr-3 font-medium">
                      {h}
                    </th>
                  ))}
                  <th className="py-1 pr-3 text-right font-medium">Commission</th>
                  <th className="py-1">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paid.map((v) => (
                  <tr key={v.id} className="align-top">
                    <td className="py-1.5 pr-3 font-medium whitespace-nowrap text-slate-900">{v.formNo}</td>
                    <td className="py-1.5 pr-3">{v.person}</td>
                    <td className="py-1.5 pr-3">{v.customer ?? '—'}</td>
                    <td className="py-1.5 pr-3 text-slate-600">{v.dealershipName}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(v.deliveredOn)}</td>
                    <td className="py-1.5 pr-3 text-slate-600">{[v.paidOn && formatDate(v.paidOn), labelOf(PAYMENT_INSTRUMENTS, v.paidMethod), v.paidReference, v.paidByName && `by ${v.paidByName}`].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{formatMoney(v.commission)}</td>
                    <td className="py-1.5 text-right whitespace-nowrap">
                      <CommissionHistoryButton id={v.commissionId!} formNo={v.formNo} />
                      <Button size="sm" variant="danger" onClick={() => setAsking(v)}>
                        Reverse
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
      {asking && <ReverseDialog v={asking} onClose={() => setAsking(null)} />}
    </div>
  );
}
