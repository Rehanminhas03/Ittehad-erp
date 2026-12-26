import { useEffect, useState } from 'react';
import { Button, Field, Textarea } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { P } from '../../permissions';
import { type JobCard, useGetVisitQuery, useUpdateVisitMutation } from '../../serviceApi';

/**
 * The "Voice of Customer" written when the job card was made. It is kept on the visit, so what is changed here
 * is the same text the summary, the repair order, the store and the invoice show.
 */
export function VoiceOfCustomer({ jobCard }: { jobCard: JobCard }) {
  const toast = useToast();
  const perm = usePermission();
  const { data: visit } = useGetVisitQuery({ id: jobCard.visitId });
  const saved = visit?.complaints?.trim() ?? '';
  const [text, setText] = useState(saved);
  const [save, { isLoading }] = useUpdateVisitMutation();
  useEffect(() => setText(saved), [saved]);
  if (!visit) return null;

  // The visit takes no change once the car is handed back or the visit is cancelled.
  const editable = jobCard.status !== 'cancelled' && !['delivered', 'cancelled'].includes(visit.status) && perm.canIn(P.visitsUpdate, visit.dealershipId, visit.branchId);
  const submit = async () => {
    try {
      await save({ id: visit.id, visitUpdate: { complaints: text.trim() || null } }).unwrap();
      toast.success('Voice of Customer saved');
    } catch (e) {
      toast.error(e);
    }
  };

  if (!editable) {
    return (
      <div className="mt-4 text-sm">
        <p className="text-xs text-slate-500">Voice of Customer</p>
        <p className="whitespace-pre-line text-slate-800">{saved || '—'}</p>
      </div>
    );
  }
  return (
    <div className="mt-4">
      <Field label="Voice of Customer" htmlFor="jc-voice" hint="What the customer asked for. Printed on the repair order.">
        <Textarea id="jc-voice" rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {text.trim() !== saved && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" loading={isLoading} onClick={() => void submit()}>
            Save Voice of Customer
          </Button>
          <Button size="sm" variant="secondary" disabled={isLoading} onClick={() => setText(saved)}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
