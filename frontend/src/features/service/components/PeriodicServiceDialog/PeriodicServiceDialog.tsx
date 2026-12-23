import { withoutTax } from '@/features/parts/lib/tax';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useGetVehicleQuery } from '@/features/crm/crmApi';
import { PartPicker } from '@/features/parts/components/PartPicker';
import { partsApi } from '@/features/parts/partsApi';
import { Button, Dialog, Field, Input, Select, Spinner, Textarea } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { formatMoney } from '@/shared/lib';
import {
  type JobCard,
  useAddServiceToJobCardMutation,
  useGetVisitQuery,
  useListJobCardLinesQuery,
  useListScheduleItemsQuery,
  useListServicePackageQuery,
} from '../../serviceApi';
import { serviceOptionLabel } from '../../lib/serviceLabels';

const TAX_PERCENT = 5;
const GOODS_TAX = 18;
const money = (n: number) => formatMoney(String(Math.round(n * 100) / 100));
const clean = (s: string) => s.replace(/,/g, '').trim();

interface PartRow {
  partNo: string;
  description: string;
  quantity: string;
  price: number;
  discount: string;
  /** Ticked: the customer wants it (only ticked parts are requested from the store). */
  on: boolean;
}

/**
 * A periodic maintenance service (5,000 km, 30,000 km ...) on the job card, in three parts: the service charges
 * the advisor enters (sales tax of 5% is added), the parts to replace (prices from the price list, a discount
 * where one is agreed) and the checks and work the service covers. The advisor checks everything is right, then
 * sends the request to the parts department.
 */
export function PeriodicServiceDialog({ jobCard, initialServiceId, onClose }: { jobCard: JobCard; initialServiceId?: number | null; onClose: () => void }) {
  const toast = useToast();
  const dispatch = useDispatch();
  const { data: vehicle } = useGetVehicleQuery({ id: jobCard.vehicleId });
  const { data: visit } = useGetVisitQuery({ id: jobCard.visitId });
  const { data: lines } = useListJobCardLinesQuery({ id: jobCard.id });
  const { data: services } = useListScheduleItemsQuery({ modelId: vehicle?.modelId ?? 0, isActive: 'true', pageSize: 50, sort: 'sequence' }, { skip: !vehicle?.modelId });
  const [serviceId, setServiceId] = useState(initialServiceId ? String(initialServiceId) : '');
  const { data: pkg, isFetching } = useListServicePackageQuery({ id: Number(serviceId) }, { skip: !serviceId });
  const [add, { isLoading }] = useAddServiceToJobCardMutation();
  const [charge, setCharge] = useState('');
  const [rows, setRows] = useState<PartRow[]>([]);
  // The work and checks the customer does not want at this service (by description).
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  // The parts of the chosen service, with the price-list prices, to be checked before they are sent.
  useEffect(() => {
    setRows((pkg ?? []).filter((x) => x.kind === 'part' && x.partNo).map((x) => ({ partNo: x.partNo!, description: x.description, quantity: String(Number(x.quantity)), price: withoutTax(x.sellingPrice ?? 0), discount: '', on: true })));
    setUnticked(new Set());
  }, [pkg]);

  // No "Choose the service" entry in the list: the first service is chosen until another is picked.
  useEffect(() => {
    const first = services?.items[0];
    if (!serviceId && first) setServiceId(String(first.id));
  }, [serviceId, services]);

  const chosen = services?.items.find((s) => String(s.id) === serviceId);
  // A scheduled-service visit already has the service's labour line from the schedule.
  const onCard = !!serviceId && !!lines?.some((l) => String(l.scheduleItemId ?? '') === serviceId);
  const chargeNum = Number(clean(charge)) || 0;
  // No sales tax on a free service of the schedule (the 1st at 1,000 km, the 2nd at 5,000 km).
  const taxFree = !!chosen?.isFree;
  const tax = taxFree ? 0 : Math.round(chargeNum * TAX_PERCENT) / 100;
  const free = !!visit?.freeService;
  // Parts are priced without tax: the 18% is added to each line.
  const lineNet = (r: PartRow) => Number(r.quantity || 0) * r.price * (1 - (Number(r.discount.replace('%', '')) || 0) / 100);
  const lineTax = (r: PartRow) => Math.round(lineNet(r) * GOODS_TAX) / 100;
  const lineTotal = (r: PartRow) => lineNet(r) + lineTax(r);
  const chosenRows = rows.filter((r) => r.on);
  const partsTotal = chosenRows.reduce((n, r) => n + lineTotal(r), 0);
  const group = (kind: 'labour' | 'check') => (pkg ?? []).filter((x) => x.kind === kind);
  const tasks = [...group('labour'), ...group('check')].map((x) => x.description);

  const submit = async (sendToStore: boolean) => {
    if (!serviceId) return setError('Choose the service');
    if (!onCard && (clean(charge) === '' || !(chargeNum >= 0))) return setError('Enter the service charges (before tax)');
    for (const r of chosenRows) {
      if (!(Number(r.quantity) > 0)) return setError(`${r.partNo}: enter the quantity`);
      const d = Number(r.discount.replace('%', '') || 0);
      if (Number.isNaN(d) || d < 0 || d > 100) return setError(`${r.partNo}: the discount must be 0 to 100`);
    }
    setError(null);
    try {
      const r = await add({
        id: jobCard.id,
        addServiceToJobCard: {
          scheduleItemId: Number(serviceId),
          serviceCharge: onCard ? undefined : clean(charge),
          checks: tasks.filter((t) => !unticked.has(t)),
          notes: notes.trim() || undefined,
          parts: chosenRows.map((x) => ({ partNo: x.partNo, quantity: x.quantity.trim(), discountPercent: x.discount.replace('%', '').trim() || undefined })),
          sendToStore,
        },
      }).unwrap();
      dispatch(partsApi.util.invalidateTags(['PartsRequest']));
      toast.success(r.partsRequestNo ? `Service added; parts request ${r.partsRequestNo} sent to the parts department` : 'Service added to the job card');
      onClose();
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="Periodic maintenance service"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {/* No parts to send: adding the service to the job card is the main action. */}
          <Button variant={chosenRows.length ? 'secondary' : 'primary'} loading={isLoading} disabled={!serviceId} onClick={() => void submit(false)}>
            {chosenRows.length ? 'Add to job card only' : 'Add service to job card'}
          </Button>
          {chosenRows.length > 0 && (
            <Button loading={isLoading} disabled={!serviceId} onClick={() => void submit(true)}>
              Add and send request to parts
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Which service" htmlFor="ps-service">
          <Select id="ps-service" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            {(services?.items ?? []).map((s, i) => (
              <option key={s.id} value={s.id}>
                {serviceOptionLabel(s, i)}
              </option>
            ))}
          </Select>
        </Field>
        {serviceId && isFetching && <Spinner className="size-4 text-slate-400" />}
        {serviceId && !isFetching && (
          <>
            {/* 1. Service charges: entered by the advisor, tax added */}
            <section className="rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
              <h3 className="text-sm font-semibold text-sky-900">1. Service charges</h3>
              {onCard ? (
                <p className="mt-1 text-sm text-sky-900">The service charges of {chosen?.name} are already on this job card (see Work).</p>
              ) : (
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field label={taxFree ? 'Service charges (PKR)' : 'Service charges, before tax (PKR)'} htmlFor="ps-charge">
                    <Input id="ps-charge" inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value)} placeholder="Enter the amount" />
                  </Field>
                  <div className="text-sm">
                    <p className="text-xs text-slate-500">{taxFree ? 'Sales tax' : `Sales tax ${TAX_PERCENT}%`}</p>
                    <p className="mt-2 font-medium tabular-nums">{taxFree ? 'None (free service)' : money(tax)}</p>
                  </div>
                  <div className="text-sm">
                    <p className="text-xs text-slate-500">{taxFree ? 'Total' : 'Total with tax'}</p>
                    <p className="mt-2 font-semibold tabular-nums">{money(chargeNum + tax)}</p>
                  </div>
                </div>
              )}
              {free && !onCard && <p className="mt-2 text-xs text-emerald-800">This visit is a free service: the service charges are shown on the job card but are free for the customer.</p>}
            </section>

            {/* 2. Parts to replace: price list prices, discounts */}
            <section className="rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
              <h3 className="text-sm font-semibold text-emerald-900">2. Parts to replace (untick what the customer does not want, then send to the parts department)</h3>
              {rows.length === 0 ? (
                <p className="mt-1 text-sm text-emerald-900">No parts are listed for this service. Add the parts below if any are needed.</p>
              ) : (
                <table className="mt-2 min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="w-6 py-1 pr-2" />
                      <th className="py-1 pr-2 font-medium">Part</th>
                      <th className="py-1 pr-2 text-right font-medium">Qty</th>
                      <th className="py-1 pr-2 text-right font-medium">Price (without tax)</th>
                      <th className="py-1 pr-2 text-right font-medium">Disc. %</th>
                      <th className="py-1 pr-2 text-right font-medium">Tax {GOODS_TAX}%</th>
                      <th className="py-1 pr-2 text-right font-medium">Price with tax</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.partNo} className={`align-middle ${r.on ? '' : 'opacity-50'}`}>
                        <td className="py-1 pr-2">
                          <input type="checkbox" checked={r.on} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} aria-label={`Include ${r.description}`} className="size-4 accent-emerald-600" />
                        </td>
                        <td className="py-1 pr-2">
                          <span className="block font-mono text-xs text-slate-900">{r.partNo}</span>
                          <span className="block truncate text-xs text-slate-600">{r.description}</span>
                        </td>
                        <td className="py-1 pr-2">
                          <Input value={r.quantity} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} className="w-16 py-1 text-right text-xs" inputMode="decimal" aria-label={`Quantity of ${r.partNo}`} />
                        </td>
                        <td className="py-1 pr-2 text-right tabular-nums">{money(r.price)}</td>
                        <td className="py-1 pr-2">
                          <Input value={r.discount} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, discount: e.target.value } : x)))} className="w-16 py-1 text-right text-xs" inputMode="decimal" placeholder="%" aria-label={`Discount on ${r.partNo}`} />
                        </td>
                        <td className="py-1 pr-2 text-right tabular-nums">{money(lineTax(r))}</td>
                        <td className="py-1 pr-2 text-right font-medium tabular-nums">{money(lineTotal(r))}</td>
                        <td className="py-1 text-right">
                          <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={6} className="pt-1 pr-2 text-right text-xs text-slate-500">
                        Parts total with {GOODS_TAX}% sales tax
                      </td>
                      <td className="pt-1 pr-2 text-right font-semibold tabular-nums">{money(partsTotal)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              )}
              <div className="mt-2">
                <PartPicker
                  placeholder="Add another part: search by number or name…"
                  onPick={(p) => setRows((cur) => (cur.some((r) => r.partNo === p.partNo) ? cur : [...cur, { partNo: p.partNo, description: p.description, quantity: '1', price: withoutTax(p.sellingPrice), discount: '', on: true }]))}
                />
              </div>
            </section>

            {/* 3. Work and checks the service covers */}
            <section className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
              <h3 className="text-sm font-semibold text-amber-900">3. Work and checks included in this service (untick what is not needed)</h3>
              {group('labour').length + group('check').length === 0 ? (
                <p className="mt-1 text-sm text-amber-900">Nothing else is listed for this service yet.</p>
              ) : (
                <ul className="mt-1 grid grid-cols-1 gap-x-6 gap-y-0.5 text-sm text-slate-800 sm:grid-cols-2">
                  {tasks.map((t) => (
                    <li key={t}>
                      <label className="flex cursor-pointer items-start gap-2">
                        <input
                          type="checkbox"
                          checked={!unticked.has(t)}
                          onChange={(e) =>
                            setUnticked((cur) => {
                              const next = new Set(cur);
                              if (e.target.checked) next.delete(t);
                              else next.add(t);
                              return next;
                            })
                          }
                          className="mt-0.5 size-4 accent-amber-600"
                        />
                        <span className={unticked.has(t) ? 'text-slate-400 line-through' : ''}>{t}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 4. The advisor's own notes: they go on the job card */}
            <Field label="4. Notes (shown on the job card)" htmlFor="ps-notes">
              <Textarea id="ps-notes" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything the workshop should know: the customer's complaints, extra work asked for ..." />
            </Field>
          </>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Dialog>
  );
}
