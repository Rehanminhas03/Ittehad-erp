import { useState } from 'react';
import { PartPicker } from '@/features/parts/components/PartPicker';
import { Badge, Button, Input, Spinner } from '@/shared/components/ui';
import { useListServicePackageQuery } from '../../serviceApi';

type Kind = 'labour' | 'part' | 'check';
export interface IncludedItem {
  kind: Kind;
  description: string;
  partNo?: string | null;
  quantity: string;
}

/**
 * Under a periodic service line on the job card: a small tab that opens to show everything the service includes
 * (the parts replaced, the work, the checks), so the customer knows exactly what the 30,000 km service covers.
 * The advisor can change the list for this car (add, edit or remove), without changing the service itself.
 */
export function ServiceIncludes({
  scheduleItemId,
  includes,
  editable = false,
  onSave,
}: {
  scheduleItemId: number;
  /** This job card's own list, when it was changed from the service's. */
  includes?: IncludedItem[] | null;
  editable?: boolean;
  /** Saves this job card's list; null goes back to the service's own list. */
  onSave?: (items: IncludedItem[] | null) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const own = includes != null;
  const { data, isLoading } = useListServicePackageQuery({ id: scheduleItemId }, { skip: !open || own });
  const items: IncludedItem[] = own ? includes : (data ?? []).map((x) => ({ kind: x.kind, description: x.description, partNo: x.partNo, quantity: x.quantity }));
  const [draft, setDraft] = useState<IncludedItem[] | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (next: IncludedItem[] | null) => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(next);
      setDraft(null);
    } catch {
      // The toast is shown by the caller.
    } finally {
      setSaving(false);
    }
  };

  const group = (kind: Kind) => items.filter((x) => x.kind === kind);
  const section = (title: string, kind: Kind) =>
    group(kind).length === 0 ? null : (
      <div>
        <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{title}</p>
        <ul className="mt-0.5 space-y-0.5">
          {group(kind).map((x, i) => (
            <li key={i} className="flex gap-2 text-xs text-slate-700">
              <span aria-hidden>•</span>
              <span>
                {x.description}
                {kind === 'part' && (
                  <span className="text-slate-500">
                    {' '}
                    ({x.partNo}
                    {Number(x.quantity) !== 1 ? `, ${Number(x.quantity)}` : ''})
                  </span>
                )}
                {kind === 'labour' && Number(x.quantity) !== 1 && <span className="text-slate-500"> ({Number(x.quantity)} h)</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );

  const set = (i: number, patch: Partial<IncludedItem>) => setDraft((d) => d!.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const drop = (i: number) => setDraft((d) => d!.filter((_, j) => j !== i));
  const editRows = (kind: Kind, title: string, addLabel: string) => (
    <div>
      <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{title}</p>
      <ul className="mt-1 space-y-1">
        {draft!.map((x, i) =>
          x.kind !== kind ? null : (
            <li key={i} className="flex items-center gap-2">
              {kind === 'part' && <span className="w-36 shrink-0 truncate font-mono text-[11px] text-slate-600">{x.partNo}</span>}
              <Input value={x.description} onChange={(e) => set(i, { description: e.target.value })} className="flex-1 py-1 text-xs" aria-label={`${title}: description`} />
              {kind !== 'check' && (
                <Input
                  value={x.quantity}
                  onChange={(e) => set(i, { quantity: e.target.value })}
                  className="w-16 py-1 text-right text-xs"
                  inputMode="decimal"
                  aria-label={kind === 'part' ? 'Quantity' : 'Hours'}
                />
              )}
              <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => drop(i)}>
                Remove
              </button>
            </li>
          ),
        )}
      </ul>
      {kind === 'part' ? (
        <div className="mt-1">
          <PartPicker
            placeholder="Add a part: search by number or name…"
            onPick={(p) => setDraft((d) => (d!.some((x) => x.kind === 'part' && x.partNo === p.partNo) ? d : [...d!, { kind: 'part', description: p.description, partNo: p.partNo, quantity: '1' }]))}
          />
        </div>
      ) : (
        <button type="button" className="mt-1 text-xs font-medium text-brand-700 hover:underline" onClick={() => setDraft((d) => [...d!, { kind, description: '', partNo: null, quantity: '1' }])}>
          {addLabel}
        </button>
      )}
    </div>
  );

  const valid = draft?.every((x) => x.description.trim().length >= 2 && (x.kind === 'check' || Number(x.quantity) > 0));

  return (
    <div className="mt-1">
      <button type="button" className="text-xs font-medium text-brand-700 hover:underline" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? '▾ Hide what is included' : '▸ What is included in this service'}
      </button>
      {own && (
        <span className="ml-2">
          <Badge tone="amber">Changed for this car</Badge>
        </span>
      )}
      {open && (
        <div className="mt-1.5 space-y-2 rounded-lg bg-white/70 p-2.5 ring-1 ring-slate-200">
          {!own && isLoading ? (
            <Spinner className="size-4 text-slate-400" />
          ) : draft ? (
            <>
              {editRows('part', 'Parts replaced', '')}
              {editRows('labour', 'Work', '+ Add work')}
              {editRows('check', 'Checks', '+ Add check')}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  size="sm"
                  loading={saving}
                  disabled={!valid}
                  onClick={() =>
                    void save(draft.map((x) => ({ kind: x.kind, description: x.description.trim(), partNo: x.kind === 'part' ? x.partNo ?? null : null, quantity: x.kind === 'check' ? '1' : x.quantity.trim() || '1' })))
                  }
                >
                  Save for this job card
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <>
              {!items.length ? (
                <p className="text-xs text-slate-500">Nothing is listed for this service yet.</p>
              ) : (
                <>
                  {section('Parts replaced', 'part')}
                  {section('Work', 'labour')}
                  {section('Checks', 'check')}
                </>
              )}
              {editable && onSave && (
                <div className="flex flex-wrap gap-3 pt-1">
                  <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => setDraft(items.map((x) => ({ ...x, quantity: String(Number(x.quantity) || 1) })))}>
                    Edit / add
                  </button>
                  {own && (
                    <button type="button" className="text-xs text-slate-500 hover:underline" disabled={saving} onClick={() => void save(null)}>
                      Use the service&apos;s own list again
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
