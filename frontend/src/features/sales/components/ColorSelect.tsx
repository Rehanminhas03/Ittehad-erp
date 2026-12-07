import { useVehicleModelOptions } from '@/features/crm';
import { Input, Select } from '@/shared/components/ui';
import { useLeadModelOptions } from '../leads/useLeadModelOptions';
import { jetourColours } from './jetourColours';
import { SelectOrType } from './SelectOrType';

interface ColorSelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  /** The chosen model; its name decides which colours are offered. */
  modelId?: number | string | null;
  /** The model or variant name, when the form has it ("T2 i-DM PHEV"). */
  modelName?: string | null;
  dealershipId?: number | null;
  /** Where the user's dealerships come from (as for the model dropdown of the same form). */
  access?: string[];
  /** Also let a colour that is not on the list be typed. */
  allowOther?: boolean;
}

/**
 * A car's colour. Jetour models offer only the colours that model comes in; other brands type it.
 * A colour already saved that is not on the list stays selectable, so nothing is lost when a record is edited.
 */
export function ColorSelect({ id, value, onChange, invalid, modelId, modelName, dealershipId, access, allowOther }: ColorSelectProps) {
  const own = useLeadModelOptions(dealershipId, access);
  const all = useVehicleModelOptions();
  const picked = modelId ? [...own, ...all].find((m) => m.value === String(modelId))?.label : undefined;
  const name = picked ?? modelName ?? '';
  const colours = jetourColours(name);
  if (!colours) return <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} invalid={invalid} placeholder={name ? undefined : 'Choose the model for the colour list'} />;
  const same = colours.find((c) => c.toLowerCase() === value.trim().toLowerCase());
  if (allowOther) return <SelectOrType id={id} value={same ?? value} onChange={onChange} options={colours.map((c) => ({ value: c, label: c }))} invalid={invalid} placeholder="Select colour…" maxLength={40} />;
  return (
    <Select id={id} value={same ?? value} onChange={(e) => onChange(e.target.value)} invalid={invalid}>
      <option value="">Select colour…</option>
      {value && !same && <option value={value}>{value} (not on the list)</option>}
      {colours.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </Select>
  );
}
