import { Input } from '@/shared/components/ui';

/**
 * "Lease Holder Name" on the sales order form (Sales Admin): an open text field. A name entered puts the car on
 * lease; left empty, the car is not on lease. The holder is often the customer: one click fills in their name.
 */
export function OnLeaseInput({ id, value, onChange, invalid, customerName }: { id: string; value: string; onChange: (v: string) => void; invalid: boolean; customerName?: string }) {
  const name = customerName?.trim();
  return (
    <div className="space-y-1">
      <Input id={id} value={value} maxLength={160} invalid={invalid} placeholder="Customer, bank or leasing company holding the lease" onChange={(e) => onChange(e.target.value)} />
      {name && value.trim() !== name && (
        <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => onChange(name)}>
          Use the customer's name ({name})
        </button>
      )}
    </div>
  );
}
