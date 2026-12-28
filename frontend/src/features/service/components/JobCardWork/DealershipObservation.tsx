import { useEffect, useState } from 'react';
import { PERIODIC_NOTE } from '@/features/sales/documents/workshopPdf';
import { Button, Field, Textarea } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { type JobCard, useUpdateJobCardMutation } from '../../serviceApi';

/** The standard periodic-maintenance note: on every job card and repair order, and nobody can change it. */
function PeriodicMaintenance() {
  return (
    <div className="mt-4 text-sm">
      <p className="mb-1 font-medium text-slate-700">Periodic maintenance</p>
      <p className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700 ring-1 ring-slate-200 ring-inset">{PERIODIC_NOTE}</p>
      <p className="mt-1 text-xs text-slate-500">Always printed on the repair order. It cannot be changed.</p>
    </div>
  );
}

/**
 * The "Dealership observation" of the job card, printed on the repair order: empty until the advisor writes it.
 * The standard periodic-maintenance note is shown above it, locked.
 */
export function DealershipObservation({ jobCard, editable }: { jobCard: JobCard; editable: boolean }) {
  const toast = useToast();
  const saved = jobCard.dealershipObservation?.trim() ?? '';
  const [text, setText] = useState(saved);
  const [save, { isLoading }] = useUpdateJobCardMutation();
  useEffect(() => setText(saved), [saved]);
  const changed = text.trim() !== saved;

  const submit = async () => {
    try {
      await save({ id: jobCard.id, jobCardUpdate: { dealershipObservation: text.trim() || null } }).unwrap();
      toast.success('Dealership observation saved');
    } catch (e) {
      toast.error(e);
    }
  };

  if (!editable) {
    return (
      <>
        <PeriodicMaintenance />
        <div className="mt-4 text-sm">
          <p className="text-xs text-slate-500">Dealership observation</p>
          <p className="whitespace-pre-line text-slate-800">{saved || '—'}</p>
        </div>
      </>
    );
  }
  return (
    <>
      <PeriodicMaintenance />
      <div className="mt-4">
        <Field label="Dealership observation" htmlFor="jc-observation" hint="What the workshop found. Printed on the repair order.">
          <Textarea id="jc-observation" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        {changed && (
          <div className="mt-2 flex gap-2">
            <Button size="sm" loading={isLoading} onClick={() => void submit()}>
              Save observation
            </Button>
            <Button size="sm" variant="secondary" disabled={isLoading} onClick={() => setText(saved)}>
              Cancel
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
