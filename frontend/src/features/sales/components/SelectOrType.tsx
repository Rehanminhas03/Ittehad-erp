import { useState } from 'react';
import { Input, Select } from '@/shared/components/ui';

const OTHER = '__other__';

interface SelectOrTypeProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  invalid?: boolean;
  /** The empty first choice (none: the list has a value from the start). */
  placeholder?: string;
  otherLabel?: string;
  typePlaceholder?: string;
  maxLength?: number;
}

/** A dropdown that also takes what is not on it: "type it" opens a box, and a saved typed value shows in it. */
export function SelectOrType({ id, value, onChange, options, invalid, placeholder, otherLabel = 'Other (type it)', typePlaceholder = 'Type it', maxLength = 80 }: SelectOrTypeProps) {
  const [typing, setTyping] = useState(false);
  const listed = options.some((o) => o.value === value);
  const other = value ? !listed : typing;
  return (
    <div className="space-y-2">
      <Select
        id={id}
        value={other ? OTHER : value}
        invalid={invalid && !other}
        onChange={(e) => {
          const next = e.target.value;
          setTyping(next === OTHER);
          onChange(next === OTHER ? '' : next);
        }}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        <option value={OTHER}>{otherLabel}</option>
      </Select>
      {other && <Input aria-label={typePlaceholder} value={value} maxLength={maxLength} placeholder={typePlaceholder} invalid={invalid} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}
