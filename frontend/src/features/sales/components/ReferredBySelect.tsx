import { useMemo } from 'react';
import { useListReferrersQuery } from '../salesApi';
import { SelectOrType } from './SelectOrType';

/**
 * "Referred by": a list of the names used so far (Sir Shaban and Sir Tahir Hassan first), or a new name typed in. A name typed
 * once is saved with the lead or order and is on the list for the next one.
 */
export function ReferredBySelect({ id, value, onChange, invalid }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const { data } = useListReferrersQuery();
  const options = useMemo(() => (data?.names ?? ['Sir Shaban', 'Sir Tahir Hassan']).map((n) => ({ value: n, label: n })), [data]);
  return <SelectOrType id={id} value={value} onChange={onChange} options={options} invalid={invalid} placeholder="No one" otherLabel="Another name (type it)" typePlaceholder="Who referred the customer" maxLength={120} />;
}
