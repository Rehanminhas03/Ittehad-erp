import { useEffect, useState } from 'react';
import { PERIODIC_NOTE } from '@/features/sales/documents/workshopPdf';
import { Button, Field, Textarea } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { type JobCard, useUpdateJobCardMutation } from '../../serviceApi';

/** What the repair order prints as "Dealership observation" when the advisor has written nothing else. */
export const DEFAULT_DEALERSHIP_OBSERVATION = PERIODIC_NOTE;

/**
 * The "Dealership observation" of the job card, printed on the repair order. It starts as the standard
 * periodic-maintenance note; the advisor can change it or add to it. Left empty, the standard note is printed.
 */
export function DealershipObservation({ jobCard, editable }: { jobCard: JobCard; editable: boolean }) {
  const toast = useToast();
  const saved = jobCard.dealershipObservation?.trim() || DEFAULT_DEALERSHIP_OBSERVATION;
  const [text, setText] = useState(saved);
  const [save, { isLoading }] = useUpdateJobCardMutation();
  useEffect(() => setText(saved), [saved]);
  const changed = text.trim() !== saved;

  const submit = async () => {
    const value = text.trim();
    try {
      // The standard note is not stored: an empty value prints it.
      await save({ id: jobCard.id, jobCardUpdate: { dealershipObservation: value && value !== DEFAULT_DEALERSHIP_OBSERVATION ? value : null } }).unwrap();
      toast.success('Dealership observation saved');
    } catch (e) {
      toast.error(e);
    }
  };

  if (!editable) {
    return (
      <div className="mt-4 text-sm">
        <p className="text-xs text-slate-500">Dealership observation</p>
        <p className="whitespace-pre-line text-slate-800">{saved}</p>
      </div>
    );
  }
  return (
    <div className="mt-4">
      <Field label="Dealership observation" htmlFor="jc-observation" hint="Printed on the repair order. Left empty, the standard note is printed.">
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
  );
}
