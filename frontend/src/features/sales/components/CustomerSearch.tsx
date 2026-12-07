import { useEffect, useState } from 'react';
import { Input } from '@/shared/components/ui';
import { useLookupCustomersQuery } from '../salesApi.generated';
import type { LookupCustomersApiResponse } from '../salesApi.generated';

export type FoundCustomer = LookupCustomersApiResponse['items'][number];

/**
 * Finds a customer in our leads and sales orders (name, phone, CNIC, PBO, chassis…) so a voucher starts filled in.
 * Whatever it picks can still be changed by hand in the form.
 */
export function CustomerSearch({ dealershipId, onPick }: { dealershipId: number; onPick: (c: FoundCustomer) => void }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const { data, isFetching } = useLookupCustomersQuery({ dealershipId, q }, { skip: q.length < 2 || !dealershipId });
  const items = q.length >= 2 ? (data?.items ?? []) : [];
  return (
    <div style={{ position: 'relative' }}>
      <label htmlFor="customer-search" className="mb-1 block text-sm font-medium text-slate-700">
        Search the customer
      </label>
      <Input
        id="customer-search"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Name, phone number, CNIC, PBO or chassis, from the leads and sales orders"
        autoComplete="off"
      />
      <p className="mt-1 text-xs text-slate-500">Pick a customer to fill the form from our records. You can still change anything.</p>
      {open && q.length >= 2 && (
        <div className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-auto rounded-xl bg-white shadow-lg ring-1 ring-slate-200" role="listbox">
          {isFetching && !items.length ? (
            <div className="px-3 py-2 text-sm text-slate-500">Searching…</div>
          ) : !items.length ? (
            <div className="px-3 py-2 text-sm text-slate-500">No customer found. Type the details below.</div>
          ) : (
            items.map((c) => (
              <button
                key={c.key}
                type="button"
                role="option"
                className="block w-full border-b border-slate-100 px-3 py-2 text-left hover:bg-slate-50"
                onClick={() => {
                  onPick(c);
                  setText('');
                  setQ('');
                  setOpen(false);
                }}
              >
                <div className="text-sm font-medium text-slate-900">
                  {c.name} <span className="font-normal text-slate-500">· {c.mobile}</span>
                </div>
                <div className="text-xs text-slate-500">
                  {c.source === 'order' ? 'Sales order' : 'Lead'} {c.ref ?? ''}
                  {c.modelName ? ` · ${c.modelName}${c.variant ? ' ' + c.variant : ''}` : ''}
                  {c.chassisNo ? ` · ${c.chassisNo}` : c.pboNo ? ` · ${c.pboNo}` : ''}
                  {c.salespersonName ? ` · ${c.salespersonName}` : ''}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
