import { useEffect, useState } from 'react';
import { Button, ConfirmDialog, Dialog, Field, Input, PageHeader, Pagination, Select, Spinner } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { formatMoney } from '@/shared/lib';
import { usePartModelOptions } from '../../hooks/usePartModelOptions';
import { useStoreBrand } from '../../hooks/useStoreBrand';
import { type Part, useAddPartMutation, useAssignPartModelsMutation, useChangePartMutation, useChangePricesMutation, useListPartCategoriesQuery, useListPartPrefixesQuery, useListPartsQuery, useRemovePartMutation } from '../../partsApi';
import { withTax, withoutTax } from '../../lib/tax';
import { P } from '../../permissions';

const PAGE = 25;
const clean = (s: string) => s.replace(/,/g, '').trim();
/** A typed amount, or null when it is not a number. */
const amount = (s: string) => (clean(s) === '' || Number.isNaN(Number(clean(s))) ? null : Number(clean(s)));
const two = (n: number) => n.toFixed(2).replace(/\.00$/, '');

/**
 * The store manager's desk: add a part, change a part number / name / category / price, or raise or lower
 * every price of the brand (or a category) by a percentage. Every change is recorded with who made it.
 */
export default function ManagePartsPage() {
  const toast = useToast();
  const { brands, brand, setBrand } = useStoreBrand(P.catalogManage);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Part | 'new' | null>(null);
  const [bulk, setBulk] = useState(false);
  const [fits, setFits] = useState(false);
  const [modelId, setModelId] = useState('');
  // Deleted items (taken off the catalogue) are hidden unless asked for.
  const [showRemoved, setShowRemoved] = useState(false);
  const [removing, setRemoving] = useState<Part | null>(null);
  const [remove, { isLoading: removingBusy }] = useRemovePartMutation();
  const models = usePartModelOptions(brand);
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [text]);
  const { data: categories } = useListPartCategoriesQuery({ brand: brand || undefined });
  const { data, isFetching } = useListPartsQuery({ brand: brand || undefined, category: category || undefined, modelId: modelId ? Number(modelId) : undefined, q: q || undefined, isActive: showRemoved ? undefined : 'true', sort: 'partNo', page, pageSize: PAGE });
  const doRemove = async () => {
    if (!removing) return;
    try {
      const r = await remove({ id: removing.id }).unwrap();
      toast.success(r.deleted ? `${removing.partNo} deleted` : `${removing.partNo} removed from the items (its stock and history are kept)`);
      setRemoving(null);
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <div>
      <PageHeader
        title="Items and prices"
        subtitle="Add new items, change an item number or a price. Each change is saved with who made it."
        actions={
          <div className="flex gap-2">
            <Button onClick={() => setEditing('new')}>Add item</Button>
            <Button variant="secondary" onClick={() => setFits(true)}>
              Set the vehicle of parts
            </Button>
            <Button variant="secondary" onClick={() => setBulk(true)}>
              Raise / lower all prices
            </Button>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Search" htmlFor="mp-q" className="min-w-56 flex-1">
          <Input id="mp-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Part number or name" />
        </Field>
        {brands.length > 1 && (
          <Field label="Brand" htmlFor="mp-brand">
            <Select id="mp-brand" value={brand} onChange={(e) => { setBrand(e.target.value); setCategory(''); setPage(1); }}>
              {brands.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Vehicle" htmlFor="mp-model">
          <Select id="mp-model" value={modelId} onChange={(e) => { setModelId(e.target.value); setPage(1); }}>
            <option value="">All vehicles</option>
            {models.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Category" htmlFor="mp-cat">
          <Select id="mp-cat" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {(categories ?? []).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-600">
          <input type="checkbox" checked={showRemoved} onChange={(e) => { setShowRemoved(e.target.checked); setPage(1); }} /> Show deleted items
        </label>
      </div>
      <div className="surface relative overflow-x-auto p-2 sm:p-3">
        {isFetching && <Spinner className="absolute top-3 right-3 size-4 text-slate-400" />}
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs font-medium tracking-wide text-slate-500">
              <th className="py-1.5 pr-3 font-medium">Part code</th>
              <th className="py-1.5 pr-3 font-medium">Part name</th>
              <th className="py-1.5 pr-3 font-medium">Model</th>
              <th className="py-1.5 pr-3 text-right font-medium">MRP without sales tax</th>
              <th className="py-1.5 pr-3 text-right font-medium">Sales tax @ 18%</th>
              <th className="py-1.5 pr-3 text-right font-medium">Final MRP with sales tax</th>
              <th className="py-1.5 pr-3 text-right font-medium">Net to dealer price</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500">
                  No part matches.
                </td>
              </tr>
            )}
            {data?.items.map((p) => (
              <tr key={p.id} className={p.isActive ? '' : 'opacity-50'}>
                <td className="py-1.5 pr-3 font-mono text-xs">{p.partNo}</td>
                <td className="py-1.5 pr-3">{p.description}</td>
                <td className="py-1.5 pr-3 text-xs text-slate-600">{(p.modelIds ?? []).length ? (p.modelIds ?? []).map((id) => models.find((m) => m.value === String(id))?.label.replace(`${brand} `, '') ?? id).join(', ') : 'Not set'}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(String(withoutTax(p.sellingPrice)))}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums text-slate-500">{formatMoney(String(Math.round((Number(p.sellingPrice) - withoutTax(p.sellingPrice)) * 100) / 100))}</td>
                <td className="py-1.5 pr-3 text-right font-medium tabular-nums">{formatMoney(p.sellingPrice)}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{p.purchasePrice == null ? <span className="text-slate-400">not set</span> : formatMoney(p.purchasePrice)}</td>
                <td className="py-1.5 text-right whitespace-nowrap">
                  <button type="button" className="text-xs text-brand-700 hover:underline" onClick={() => setEditing(p)}>
                    Edit
                  </button>
                  {p.isActive && (
                    <button type="button" className="ml-3 text-xs text-red-600 hover:underline" onClick={() => setRemoving(p)}>
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.total > PAGE && <Pagination page={page} pageSize={PAGE} total={data.total} onPage={setPage} />}
      </div>
      {editing && <PartDialog part={editing === 'new' ? null : editing} brand={brand} categories={categories ?? []} models={models} onClose={() => setEditing(null)} toast={toast} />}
      {fits && <FitsDialog brand={brand} models={models} onClose={() => setFits(false)} toast={toast} />}
      <ConfirmDialog
        open={!!removing}
        danger
        title={removing ? `Delete ${removing.partNo}?` : ''}
        message={removing ? <>Delete <b>{removing.partNo}</b> ({removing.description}) from the items. An item that was never received, ordered or issued is deleted for good. One with stock or history is removed from the items, the price list, quotations and job cards, and its history is kept (tick “Show deleted items” to see it again).</> : ''}
        confirmLabel="Delete"
        loading={removingBusy}
        onConfirm={() => void doRemove()}
        onClose={() => setRemoving(null)}
      />
      {bulk && <PriceDialog brand={brand} categories={categories ?? []} onClose={() => setBulk(false)} toast={toast} />}
    </div>
  );
}

type Toast = ReturnType<typeof useToast>;

type ModelOption = { value: string; label: string };

function PartDialog({ part, brand, categories, models, onClose, toast }: { part: Part | null; brand: string; categories: string[]; models: ModelOption[]; onClose: () => void; toast: Toast }) {
  const [modelIds, setModelIds] = useState<number[]>(part?.modelIds ?? []);
  const [partNo, setPartNo] = useState(part?.partNo ?? '');
  const [description, setDescription] = useState(part?.description ?? '');
  const [category, setCategory] = useState(part?.category ?? 'Mechanical');
  // The catalogue keeps the customer price with sales tax; either one can be typed, the other is worked out.
  const [price, setPrice] = useState(part ? String(Number(part.sellingPrice)) : '');
  const [priceEx, setPriceEx] = useState(part ? two(withoutTax(part.sellingPrice)) : '');
  const typeWith = (v: string) => {
    setPrice(v);
    const n = amount(v);
    setPriceEx(n == null ? '' : two(withoutTax(n)));
  };
  const typeWithout = (v: string) => {
    setPriceEx(v);
    const n = amount(v);
    setPrice(n == null ? '' : two(withTax(n)));
  };
  const taxOf = amount(price) == null ? null : Math.round((amount(price)! - withoutTax(amount(price)!)) * 100) / 100;
  const [received, setReceived] = useState(part?.purchasePrice != null ? String(Number(part.purchasePrice)) : '');
  const [active, setActive] = useState(part?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [add, { isLoading: adding }] = useAddPartMutation();
  const [change, { isLoading: changing }] = useChangePartMutation();

  const save = async () => {
    if (partNo.trim().length < 2 || description.trim().length < 2) return setError('Enter the part number and the description');
    if (amount(price) == null) return setError('Enter the customer price (with or without tax)');
    if (!modelIds.length) return setError('Choose the vehicle this part is for');
    setError(null);
    try {
      if (part) {
        await change({ id: part.id, managePartUpdate: { partNo: partNo.trim(), description: description.trim(), category: category as 'Mechanical', sellingPrice: clean(price), purchasePrice: clean(received) || undefined, isActive: active, modelIds } }).unwrap();
        toast.success(`${partNo.trim().toUpperCase()} saved`);
      } else {
        await add({ managePartCreate: { brand, partNo: partNo.trim(), description: description.trim(), category: category as 'Mechanical', sellingPrice: clean(price), purchasePrice: clean(received) || undefined, modelIds } }).unwrap();
        toast.success(`${partNo.trim().toUpperCase()} added to the catalogue`);
      }
      onClose();
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={part ? `Edit ${part.partNo}` : `Add a ${brand} item`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={adding || changing} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Part number" htmlFor="pd-no" hint={part ? 'Changing it renames the part everywhere; stock and history stay with it' : 'Saved in capitals without spaces'}>
          <Input id="pd-no" value={partNo} onChange={(e) => setPartNo(e.target.value)} />
        </Field>
        <Field label="Description" htmlFor="pd-desc">
          <Input id="pd-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Category" htmlFor="pd-cat" required>
          <Select id="pd-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Net to dealer price (PKR)" htmlFor="pd-received" hint="What the dealer pays for the part (the price it is received at). Updated automatically when parts are received with a price">
          <Input id="pd-received" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="MRP without sales tax (PKR)" htmlFor="pd-price-ex" hint="Type either price: the other is worked out">
            <Input id="pd-price-ex" inputMode="decimal" value={priceEx} onChange={(e) => typeWithout(e.target.value)} />
          </Field>
          <Field label="Final MRP with sales tax (PKR)" htmlFor="pd-price" hint={taxOf == null ? 'Including 18% sales tax, as on the price list' : `Sales tax @ 18%: ${formatMoney(String(taxOf))}`}>
            <Input id="pd-price" inputMode="decimal" value={price} onChange={(e) => typeWith(e.target.value)} />
          </Field>
        </div>
        <Field label="Vehicle" htmlFor="pd-models" required hint="Tick the vehicle name (every vehicle this part is for)">
          <div id="pd-models" className="flex flex-wrap gap-x-4 gap-y-1">
            {models.map((m) => (
              <label key={m.value} className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={modelIds.includes(Number(m.value))}
                  onChange={(e) => setModelIds((ids) => (e.target.checked ? [...ids, Number(m.value)] : ids.filter((i) => i !== Number(m.value))))}
                />
                {m.label.replace(`${brand} `, '')}
              </label>
            ))}
          </div>
        </Field>
        {part && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active (uncheck to stop using this part)
          </label>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Dialog>
  );
}

function PriceDialog({ brand, categories, onClose, toast }: { brand: string; categories: string[]; onClose: () => void; toast: Toast }) {
  const [percent, setPercent] = useState('');
  const [category, setCategory] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [change, { isLoading }] = useChangePricesMutation();
  const n = Number(percent);
  const apply = async () => {
    if (!percent.trim() || Number.isNaN(n) || n === 0) return setError('Enter a percentage, e.g. 5 to raise or -5 to lower');
    setError(null);
    try {
      const r = await change({ priceChangeRequest: { brand, category: (category || null) as 'Mechanical' | null, percent: n } }).unwrap();
      toast.success(`${r.changed} prices changed by ${n > 0 ? '+' : ''}${n}%`);
      onClose();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Raise or lower prices"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={apply}>
            Change prices
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Changes the price of {category ? `every ${brand} part in "${category}"` : `every ${brand} part`} by a percentage. Use a minus to lower. Individual prices can be corrected afterwards.
        </p>
        <Field label="Category" htmlFor="pc-cat">
          <Select id="pc-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Change (%)" htmlFor="pc-pct" hint="5 = raise by 5%, -5 = lower by 5%">
          <Input id="pc-pct" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Dialog>
  );
}

/**
 * Set the vehicle of many parts at once: the brand's parts grouped by the start of the part code (F16…, F18…),
 * each group with a sample part name and the vehicles it is assigned to. Tick the vehicles for a group and save.
 */
function FitsDialog({ brand, models, onClose, toast }: { brand: string; models: ModelOption[]; onClose: () => void; toast: Toast }) {
  const [length, setLength] = useState('3');
  const { data, isFetching } = useListPartPrefixesQuery({ brand, length: Number(length) });
  const [pick, setPick] = useState<Record<string, number[]>>({});
  const [assign, { isLoading }] = useAssignPartModelsMutation();
  const chosen = (prefix: string, current: number[]) => pick[prefix] ?? current;

  const save = async (prefix: string, ids: number[]) => {
    try {
      const r = await assign({ assignModelsRequest: { brand, prefix, modelIds: ids, mode: 'replace' } }).unwrap();
      toast.success(`${r.changed} parts starting with ${prefix} are now set to ${ids.length ? ids.map((i) => models.find((m) => m.value === String(i))?.label.replace(`${brand} `, '') ?? i).join(', ') : 'no vehicle'}`);
      setPick((p) => {
        const { [prefix]: _gone, ...rest } = p;
        return rest;
      });
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Dialog open size="xl" onClose={onClose} title="Set the vehicle of parts by part code" footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          Parts of the same vehicle usually start the same way. For each group, tick the vehicles it fits and press Save: every part in the group is set at once. Then the price list can be filtered by vehicle.
        </p>
        <Field label="Group by the first … characters of the part code" htmlFor="fd-len">
          <Select id="fd-len" value={length} onChange={(e) => setLength(e.target.value)} className="w-32">
            {[2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
        </Field>
        <div className="max-h-[55vh] overflow-auto rounded-lg ring-1 ring-slate-200">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-slate-50">
              <tr className="text-left text-xs font-medium tracking-wide text-slate-500">
                <th className="px-3 py-1.5 font-medium">Starts with</th>
                <th className="px-3 py-1.5 font-medium">Parts</th>
                <th className="px-3 py-1.5 font-medium">Example</th>
                <th className="px-3 py-1.5 font-medium">Vehicle</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isFetching && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center">
                    <Spinner className="mx-auto size-4 text-slate-400" />
                  </td>
                </tr>
              )}
              {(data ?? []).map((g) => {
                const ids = chosen(g.prefix, g.modelIds);
                const changed = pick[g.prefix] !== undefined;
                return (
                  <tr key={g.prefix}>
                    <td className="px-3 py-1.5 font-mono text-xs">{g.prefix}</td>
                    <td className="px-3 py-1.5 tabular-nums">
                      {g.parts}
                      {g.assigned > 0 && g.assigned < g.parts && <span className="ml-1 text-xs text-amber-700">({g.assigned} set)</span>}
                    </td>
                    <td className="px-3 py-1.5 text-slate-600">{g.sample}</td>
                    <td className="px-3 py-1.5">
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {models.map((m) => (
                          <label key={m.value} className="flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={ids.includes(Number(m.value))}
                              onChange={(e) => setPick((p) => ({ ...p, [g.prefix]: e.target.checked ? [...ids, Number(m.value)] : ids.filter((i) => i !== Number(m.value)) }))}
                            />
                            {m.label.replace(`${brand} `, '')}
                          </label>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <Button size="sm" disabled={!changed} loading={isLoading} onClick={() => save(g.prefix, ids)}>
                        Save
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Dialog>
  );
}
