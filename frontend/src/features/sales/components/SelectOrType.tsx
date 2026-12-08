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
  /** What is typed is turned into capitals. */
  upper?: boolean;
  /** Set: typing a name already on the list is refused (told here, to block saving). */
  onDuplicate?: (duplicate: boolean) => void;
}

/** A dropdown that also takes what is not on it: "type it" opens a box, and a saved typed value shows in it. */
export function SelectOrType({ id, value, onChange, options, invalid, placeholder, otherLabel = 'Other (type it)', typePlaceholder = 'Type it', maxLength = 80, upper, onDuplicate }: SelectOrTypeProps) {
  const [typing, setTyping] = useState(false);
  const listed = options.some((o) => o.value === value);
  const other = typing || (!!value && !listed);
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  const isListed = (s: string) => options.some((o) => norm(o.value) === norm(s));
  const duplicate = !!onDuplicate && typing && isListed(value);
  return (
    <div className="space-y-2">
      <Select
        id={id}
        value={other ? OTHER : value}
        invalid={invalid && !other}
        onChange={(e) => {
          const next = e.target.value;
          setTyping(next === OTHER);
          onDuplicate?.(false);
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
      {other && (
        <Input
          aria-label={typePlaceholder}
          value={value}
          maxLength={maxLength}
          placeholder={typePlaceholder}
          invalid={invalid || duplicate}
          onChange={(e) => {
            const next = upper ? e.target.value.toUpperCase() : e.target.value;
            onDuplicate?.(isListed(next));
            onChange(next);
          }}
        />
      )}
      {duplicate && <p className="text-xs text-red-600">This name is already in the list. Select it from the list.</p>}
    </div>
  );
}
