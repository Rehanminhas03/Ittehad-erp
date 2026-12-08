import { Button, Input } from '@/shared/components/ui';

export type PpfAddOn = { name: string; amount: string };

/** The amount boxes add commas as you type. */
export const addOnsTotal = (rows: PpfAddOn[]) => rows.reduce((sum, r) => sum + (Number(r.amount.replace(/,/g, '')) || 0), 0);

/** The rows to save: an untouched row is left out. */
export const filledAddOns = (rows: PpfAddOn[]) => rows.filter((r) => r.name.trim() || r.amount.trim()).map((r) => ({ name: r.name.trim(), amount: r.amount.trim() }));

/** Add-ons sold with a PPF: a name and a price each, added to the total. */
export function PpfAddOnsInput({ id, value, onChange }: { id: string; value: PpfAddOn[]; onChange: (rows: PpfAddOn[]) => void }) {
  const set = (i: number, patch: Partial<PpfAddOn>) => onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div id={id} className="space-y-2">
      {value.map((r, i) => (
        <div key={i} className="flex gap-2">
          <div className="flex-1">
            <Input aria-label={`Add-on ${i + 1} name`} value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={80} placeholder="Add-on, e.g. glass coating" />
          </div>
          <div className="w-36">
            <Input aria-label={`Add-on ${i + 1} price (PKR)`} inputMode="decimal" value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} placeholder="Price (PKR)" />
          </div>
          <Button type="button" variant="secondary" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            Remove
          </Button>
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={() => onChange([...value, { name: '', amount: '' }])} disabled={value.length >= 10}>
        Add an add-on
      </Button>
    </div>
  );
}
