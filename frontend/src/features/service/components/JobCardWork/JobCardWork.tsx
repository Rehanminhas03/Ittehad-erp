import { withoutTax } from '@/features/parts/lib/tax';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { PartPicker } from '@/features/parts/components/PartPicker';
import { ReturnPartButton } from '@/features/parts/components/ReturnPartButton';
import { useListPendingPartReturnsQuery } from '@/features/parts/partsApi';
import { PeriodicServiceDialog } from '../PeriodicServiceDialog';
import { ServiceIncludes } from '../ServiceIncludes';
import { DealershipObservation } from './DealershipObservation';
import { VoiceOfCustomer } from './VoiceOfCustomer';
import { LineItemsTable, type LineDraft } from '@/shared/components';
import { Badge, Button, Checkbox, Section, Spinner } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { formatMoney, GOODS_TAX_PERCENT, goodsTax, withGoodsTax } from '@/shared/lib';
import { LINE_KINDS, P } from '../../permissions';
import {
  type JobCard,
  type JobCardLine,
  useAddJobCardLineMutation,
  useListJobCardLinesQuery,
  useListPartsNotIssuedQuery,
  useRemoveJobCardLineMutation,
  useSetJobCardLineDoneMutation,
  useUpdateJobCardLineMutation,
} from '../../serviceApi';

/** Labour jobs offered as buttons next to the periodic service. */
const QUICK_JOBS = ['Engine oil and oil filter replace', 'Inspection'];

const toBody = (d: LineDraft) => ({
  kind: d.kind as 'labour' | 'part' | 'lubricant' | 'accessory' | 'sublet',
  description: d.description,
  partNo: d.partNo || null,
  quantity: d.quantity,
  unitPrice: d.unitPrice.replace(/,/g, ''),
  discountPercent: d.discountPercent.replace('%', '').trim() || '0',
});

/** The work on a job card: advisors add/edit manual lines, technicians mark lines done. */
export function JobCardWork({ jobCard }: { jobCard: JobCard }) {
  const perm = usePermission();
  const toast = useToast();
  const { data: lines, isLoading } = useListJobCardLinesQuery({ id: jobCard.id });
  const [add] = useAddJobCardLineMutation();
  const [update] = useUpdateJobCardLineMutation();
  const [remove] = useRemoveJobCardLineMutation();
  const [setDone] = useSetJobCardLineDoneMutation();
  // The periodic service form: opened by the button, or straight after check-in (?service=<id>).
  const [params, setParams] = useSearchParams();
  const [periodic, setPeriodic] = useState(params.has('service'));
  // Parts sent back to the store and not yet accepted (part number to quantity).
  const { data: pendingReturns } = useListPendingPartReturnsQuery({ jobCardId: jobCard.id }, { skip: !perm.can('parts.requests.view') });
  const closed = ['completed', 'cancelled'].includes(jobCard.status);
  const canEdit = !closed && perm.canIn(P.jobCardsUpdate, jobCard.dealershipId, jobCard.branchId);
  const { data: notIssued } = useListPartsNotIssuedQuery({ id: jobCard.id }, { skip: closed });
  const canWork = jobCard.status === 'in_progress' && perm.canIn(P.jobCardsWork, jobCard.dealershipId, jobCard.branchId);
  const withToast = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      toast.error(e);
      throw e;
    }
  };

  return (
    <Section title="Work">
      {isLoading ? (
        <Spinner className="size-4 text-slate-400" />
      ) : (
        <LineItemsTable<JobCardLine>
          lines={lines ?? []}
          discountable
          partNoField={(kind) => (kind === 'part' || kind === 'lubricant' || kind === 'accessory' ? 'auto' : 'none')}
          descriptionHint={(kind) => (kind === 'sublet' ? 'Work done outside the workshop (describe it)' : kind === 'labour' ? 'Labour: what was done' : 'Chosen from the store above')}
          addHelper={(kind, fill) =>
            kind === 'part' || kind === 'lubricant' || kind === 'accessory' ? (
              <PartPicker placeholder={kind === 'lubricant' ? 'Search the lubricant (engine oil, oil filter ...) by number or name, then choose it…' : 'Search the part by number or name, then choose it…'} onPick={(p) => fill({ partNo: p.partNo, description: p.description, unitPrice: String(withoutTax(p.sellingPrice)) })} />
            ) : kind === 'labour' ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setPeriodic(true)}>
                  + Add a periodic service (5,000 km, 30,000 km ...)
                </Button>
                {/* Common jobs: they fill the line below; the advisor enters the price and adds it. */}
                {QUICK_JOBS.map((job) => (
                  <Button key={job} size="sm" variant="secondary" onClick={() => fill({ description: job, quantity: '1' })}>
                    + {job}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Work done outside the workshop: write what was done and enter its price below.</p>
            )
          }
          partRows={{
            kinds: LINE_KINDS.filter((k) => k.value === 'part' || k.value === 'lubricant' || k.value === 'accessory'),
            picker: (kind, onPick) => (
              <PartPicker
                key={kind}
                autoFocus
                placeholder={kind === 'lubricant' ? 'Search the lubricant by number or name…' : kind === 'accessory' ? 'Search the accessory by number or name…' : 'Search the part by number or name…'}
                onPick={(p) => onPick({ partNo: p.partNo, description: p.description, unitPrice: String(withoutTax(p.sellingPrice)) })}
              />
            ),
          }}
          kinds={LINE_KINDS}
          editable={canEdit}
          onAdd={(d) => withToast(add({ id: jobCard.id, jobCardLineCreate: toBody(d) }).unwrap())}
          onUpdate={(lineId, d) => withToast(update({ id: jobCard.id, lineId, jobCardLineUpdate: toBody(d) }).unwrap())}
          onRemove={(lineId) => withToast(remove({ id: jobCard.id, lineId }).unwrap())}
          lineLocked={(l) => (l.source === 'estimate' ? 'Approved by the customer' : l.source === 'parts' ? 'Issued by the store' : null)}
          lockedRemovable={(l) => l.source === 'estimate' && !!notIssued?.some((p) => p.lineId === l.id && p.issued === 0)}
          rowNote={(l) => (
            <>
              {l.source === 'estimate' && 'From approved estimate'}
              {l.source === 'schedule' && 'Scheduled service'}
              {!l.billable && <> · <Badge tone="green">Free of charge</Badge></>}
              {l.billable && (l.kind === 'part' || l.kind === 'lubricant' || l.kind === 'accessory') && <> · <Badge tone="amber">Charged to the customer</Badge> · <span className="tabular-nums">{formatMoney(l.amount ?? '0')} + {GOODS_TAX_PERCENT}% tax {formatMoney(String(goodsTax(Number(l.amount ?? 0))))} = <b>{formatMoney(String(withGoodsTax(Number(l.amount ?? 0))))}</b></span></>}
              {l.scheduleItemId && (
                <ServiceIncludes
                  scheduleItemId={l.scheduleItemId}
                  includes={l.includes}
                  editable={canEdit}
                  onSave={(items) => withToast(update({ id: jobCard.id, lineId: l.id, jobCardLineUpdate: { includes: items } }).unwrap())}
                />
              )}
              {l.source === 'parts' && l.partNo && !closed && perm.canIn('parts.requests.create', jobCard.dealershipId, jobCard.branchId) && (
                <div className="mt-1">
                  <ReturnPartButton jobCardId={jobCard.id} partNo={l.partNo} description={l.description} issuedQty={Number(l.quantity)} pendingQty={Number(pendingReturns?.[l.partNo] ?? 0)} />
                </div>
              )}
            </>
          )}
          extraHeader="Done"
          renderExtra={(l) =>
            canWork ? (
              <Checkbox
                label=""
                aria-label={`Mark ${l.description} done`}
                checked={l.status === 'done'}
                onChange={(e) => void withToast(setDone({ id: jobCard.id, lineId: l.id, body: { done: e.target.checked } }).unwrap()).catch(() => undefined)}
              />
            ) : l.status === 'done' ? (
              <Badge tone="green">Done</Badge>
            ) : (
              <Badge>Pending</Badge>
            )
          }
        />
      )}
      <VoiceOfCustomer jobCard={jobCard} />
      <DealershipObservation jobCard={jobCard} editable={jobCard.status !== 'cancelled' && perm.canIn(P.jobCardsUpdate, jobCard.dealershipId, jobCard.branchId)} />
      {periodic && (
        <PeriodicServiceDialog
          jobCard={jobCard}
          initialServiceId={Number(params.get('service')) || null}
          onClose={() => {
            setPeriodic(false);
            if (params.has('service')) {
              params.delete('service');
              setParams(params, { replace: true });
            }
          }}
        />
      )}
    </Section>
  );
}
