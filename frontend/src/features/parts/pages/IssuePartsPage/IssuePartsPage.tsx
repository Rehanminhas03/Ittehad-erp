import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { maskCnic } from '@/features/crm';
import { Button, Field, Input, PageHeader, Section, Select } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { amountNumber, formatMoney } from '@/shared/lib';
import { CounterInvoice } from '../../components/CounterInvoice';
import { StoreJobCard } from '../../components/StoreJobCard';
import { JobCardRequestsList } from '../JobCardRequestsPage';
import { PartPicker } from '../../components/PartPicker';
import { StoreTargetFields, useStoreTarget } from '../../components/StoreTarget';
import { usePrefillPart } from '../../hooks/usePrefillPart';
import { type CounterCustomerErrors, counterCustomerErrors, issueLineError } from '../../lib/issueValidation';
import { type DirectIssueResult, useIssueStockMutation, useListOpenJobCardsQuery } from '../../partsApi';
import { P } from '../../permissions';

const pct = (v: string) => Math.min(100, Math.max(0, Number(v.replace('%', '')) || 0));
/** Price x quantity less the discount in percent. */
const net = (l: { quantity: string; unitPrice: string; discountPercent: string }) => amountNumber(l.quantity) * amountNumber(l.unitPrice) * (1 - pct(l.discountPercent) / 100);

interface Line {
  partNo: string;
  description: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
}

/**
 * Parts out of the store against a repair order (RO) / job card number: pick each part and the quantity.
 * The price charged starts from the price list. Unused parts can be taken back into stock.
 */
export default function IssuePartsPage() {
  const toast = useToast();
  const t = useStoreTarget(P.issuesCreate);
  const [kind, setKind] = useState<'issue' | 'return'>('issue');
  // An open job card of the workshop (its vehicle comes with it), or 'other': a typed repair order number.
  // ?for=counter (the dashboard's Counter sale button) starts on a counter sale; ?jobCard=<id> (the dashboard's list of open
  // job cards) starts on that job card.
  const [params] = useSearchParams();
  const [jobCardId, setJobCardId] = useState(params.get('for') === 'counter' ? 'counter' : /^\d+$/.test(params.get('jobCard') ?? '') ? params.get('jobCard')! : '');
  const [referenceNo, setReferenceNo] = useState('');
  const [vehicleRef, setVehicleRef] = useState('');
  const [notes, setNotes] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  // Counter sale only: who is buying (a mobile finds or adds the customer; empty is a walk-in customer).
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerCnic, setCustomerCnic] = useState('');
  const [customerNtn, setCustomerNtn] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [errors, setErrors] = useState<CounterCustomerErrors>({});
  const clearError = (k: keyof CounterCustomerErrors) => setErrors((e) => ({ ...e, [k]: undefined }));
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<DirectIssueResult | null>(null);
  const [issue, { isLoading }] = useIssueStockMutation();
  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + net(l), 0);
  const gross = lines.reduce((s, l) => s + amountNumber(l.quantity) * amountNumber(l.unitPrice), 0);
  // One discount for every part on the list (a line can still be changed).
  const [allPct, setAllPct] = useState('');
  const out = kind === 'issue';
  const { data: cards } = useListOpenJobCardsQuery({ dealershipId: t.dealershipId ?? 0 }, { skip: !t.dealershipId });
  const card = cards?.find((c) => String(c.id) === jobCardId);
  usePrefillPart((p) => setLines((ls) => (ls.some((l) => l.partNo === p.partNo) ? ls : [...ls, { partNo: p.partNo, description: p.description, quantity: '1', unitPrice: String(Number(p.sellingPrice)), discountPercent: allPct }])));

  const submit = async () => {
    setErrors({});
    if (!t.dealershipId || !t.branchId) return setError('Choose the store');
    const counter = jobCardId === 'counter';
    if (!card && !counter && referenceNo.trim().length < 2) return setError(jobCardId === 'other' ? 'Enter the repair order number' : 'Choose the open job card, or counter sale');
    if (counter && out) {
      const found = counterCustomerErrors({ mobile: customerMobile, name: customerName, cnic: customerCnic, ntn: customerNtn });
      const first = Object.values(found)[0];
      if (first) {
        setErrors(found);
        return setError(first);
      }
    }
    if (!lines.length) return setError('Add at least one part');
    const bad = lines.map(issueLineError).find(Boolean);
    if (bad) return setError(bad);
    setError(null);
    try {
      const r = await issue({
        directIssueRequest: {
          dealershipId: t.dealershipId,
          branchId: t.branchId,
          kind,
          jobCardId: card?.id,
          referenceNo: card ? undefined : counter ? 'Counter Sale' : referenceNo.trim(),
          invoiceNo: invoiceNo.trim() || undefined,
          vehicleRef: card ? undefined : vehicleRef.trim() || null,
          notes: notes.trim() || null,
          ...(counter && out ? { counterSale: true, customerMobile: customerMobile.trim() || null, customerName: customerName.trim() || null, customerCnic: customerCnic.trim() || null, customerNtn: customerNtn.trim() || null, customerAddress: customerAddress.trim() || null } : {}),
          lines: lines.map((l) => ({ partNo: l.partNo, quantity: l.quantity.replace(/[,\s]/g, ''), unitPrice: l.unitPrice.trim() || undefined, discountPercent: l.discountPercent.replace('%', '').trim() || undefined })),
        },
      }).unwrap();
      setDone(r);
      setLines([]);
      setReferenceNo('');
      setJobCardId('');
      setVehicleRef('');
      setNotes('');
      setInvoiceNo('');
      setCustomerMobile('');
      setCustomerName('');
      setCustomerCnic('');
      setCustomerNtn('');
      setCustomerAddress('');
      toast.success(out ? (r.invoiceNo ? `Parts sold: invoice ${r.invoiceNo} sent to Accounts` : `Parts issued to ${r.referenceNo}`) : `Parts from ${r.referenceNo} are back in stock`);
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <div>
      <PageHeader title={out ? 'Issue parts' : 'Take parts back'} subtitle="Parts that leave the store for a repair order (RO) / job card. Stock goes down straight away." />
      <div className="space-y-4">
        <Section className="mb-0 p-3 sm:p-4">
          <div className="mb-3 inline-flex rounded-xl bg-slate-100 p-1 text-sm">
            {(['issue', 'return'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`rounded-lg px-3 py-1 font-medium ${kind === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                {k === 'issue' ? 'Issue to RO / job card' : 'Unused parts back to stock'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            <StoreTargetFields t={t} />
            <Field label="Open job card" htmlFor="ip-card" required className="sm:col-span-2">
              <Select id="ip-card" value={jobCardId} onChange={(e) => setJobCardId(e.target.value)}>
                <option value="">Choose the open job card…</option>
                {(cards ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {[c.jobCardNo, c.registrationNo ?? c.vin, c.modelName, c.customerName].filter(Boolean).join(' · ')}
                  </option>
                ))}
                <option value="counter">Counter sale (no repair order)</option>
                <option value="other">Other: type a repair order (RO) number</option>
              </Select>
            </Field>
            {card?.freeService && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 sm:col-span-2 lg:col-span-4">
                This is a <span className="font-semibold">free service</span>{card.serviceLabel ? ` (${card.serviceLabel})` : ''}: the labour is free, but the parts and oil you issue here are charged to the customer.
              </p>
            )}
            {card && <StoreJobCard jobCardId={card.id} />}
            {/* Every part the advisor or the store manager asked for on this job card, to issue from here. */}
            {card && (
              <div className="space-y-2 sm:col-span-2 lg:col-span-4">
                <JobCardRequestsList jobCardId={card.id} />
              </div>
            )}
            {jobCardId === 'other' && (
              <>
                <Field label="Repair order (RO) no." htmlFor="ip-ref" required>
                  <Input id="ip-ref" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="e.g. RO-1045" />
                </Field>
                <Field label="Vehicle (registration / chassis)" htmlFor="ip-veh">
                  <Input id="ip-veh" value={vehicleRef} onChange={(e) => setVehicleRef(e.target.value)} />
                </Field>
              </>
            )}
            {jobCardId === 'counter' && out && (
              <>
                <p className="rounded-lg bg-sky-50 px-3 py-1.5 text-xs text-sky-900 sm:col-span-2 lg:col-span-4">
                  A counter sale makes an <span className="font-semibold">invoice</span> for the customer, sent to Accounts where they pay. Parts issued against a repair order / job card do not: those are billed on the job card.
                </p>
                <Field label="Customer mobile" htmlFor="ip-cmobile" error={errors.mobile}>
                  <Input id="ip-cmobile" inputMode="tel" maxLength={30} invalid={!!errors.mobile} value={customerMobile} onChange={(e) => { setCustomerMobile(e.target.value); clearError('mobile'); }} placeholder="Optional, e.g. 0300 1234567" />
                </Field>
                <Field label="Customer name" htmlFor="ip-cname" required={!!customerMobile.trim()} error={errors.name}>
                  <Input id="ip-cname" maxLength={120} invalid={!!errors.name} value={customerName} onChange={(e) => { setCustomerName(e.target.value); clearError('name'); }} placeholder="Needed with a mobile" />
                </Field>
                <Field label="CNIC" htmlFor="ip-ccnic" error={errors.cnic}>
                  <Input id="ip-ccnic" inputMode="numeric" invalid={!!errors.cnic} value={customerCnic} onChange={(e) => { setCustomerCnic(maskCnic(e.target.value)); clearError('cnic'); }} placeholder="Optional, 13 digits, e.g. 35202-1234567-1" />
                </Field>
                <Field label="NTN" htmlFor="ip-cntn" error={errors.ntn}>
                  <Input id="ip-cntn" maxLength={25} invalid={!!errors.ntn} value={customerNtn} onChange={(e) => { setCustomerNtn(e.target.value); clearError('ntn'); }} placeholder="Optional, e.g. 1234567-8" />
                </Field>
                <Field label="Address" htmlFor="ip-caddress" className="sm:col-span-2">
                  <Input id="ip-caddress" maxLength={300} value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} />
                </Field>
              </>
            )}
            {jobCardId !== 'counter' && (
              <Field label="Invoice no." htmlFor="ip-inv">
                <Input id="ip-inv" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
              </Field>
            )}
            <Field label="Remarks" htmlFor="ip-notes" className="sm:col-span-2">
              <Input id="ip-notes" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Campaign, 3% discount on this RO" />
            </Field>
          </div>
        </Section>

        <Section title="Parts" className="mb-0 p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Field label="Discount on all parts (%)" htmlFor="ip-all">
              <Input id="ip-all" className="w-28" inputMode="decimal" placeholder="e.g. 5" value={allPct} onChange={(e) => setAllPct(e.target.value)} />
            </Field>
            <Button variant="secondary" disabled={!lines.length} onClick={() => setLines((ls) => ls.map((l) => ({ ...l, discountPercent: allPct })))}>
              Apply to all
            </Button>
          </div>
          <PartPicker
            onPick={(p) =>
              setLines((ls) => (ls.some((l) => l.partNo === p.partNo) ? ls : [...ls, { partNo: p.partNo, description: p.description, quantity: '1', unitPrice: String(Number(p.sellingPrice)), discountPercent: allPct }]))
            }
          />
          {lines.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-medium tracking-wide text-slate-500">
                    <th className="py-1.5 pr-2 font-medium">Part</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Quantity</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Price charged (PKR)</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Discount %</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Amount</th>
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((l, i) => (
                    <tr key={l.partNo}>
                      <td className="py-1.5 pr-2">
                        <span className="font-mono text-xs">{l.partNo}</span> <span className="text-slate-600">{l.description}</span>
                      </td>
                      <td className="py-1.5 pr-2 text-right">
                        <Input value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} className="ml-auto w-20 py-1 text-right text-xs" inputMode="decimal" aria-label={`Quantity of ${l.partNo}`} />
                      </td>
                      <td className="py-1.5 pr-2 text-right">
                        <Input value={l.unitPrice} onChange={(e) => set(i, { unitPrice: e.target.value })} className="ml-auto w-32 py-1 text-right text-xs" inputMode="decimal" aria-label={`Price of ${l.partNo}`} />
                      </td>
                      <td className="py-1.5 pr-2 text-right">
                        <Input value={l.discountPercent} onChange={(e) => set(i, { discountPercent: e.target.value })} className="ml-auto w-20 py-1 text-right text-xs" inputMode="decimal" placeholder="%" aria-label={`Discount of ${l.partNo} in percent`} />
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{formatMoney(String(Math.round(net(l) * 100) / 100))}</td>
                      <td className="py-1.5 text-right">
                        <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="py-1.5 pr-2 text-right text-sm font-medium">
                      {gross - total > 0.005 ? `Total (discount given ${formatMoney(String(Math.round((gross - total) * 100) / 100))})` : 'Total'}
                    </td>
                    <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{formatMoney(String(Math.round(total * 100) / 100))}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
          <div className="mt-4 flex justify-end">
            <Button loading={isLoading} disabled={!lines.length} onClick={submit}>
              {out ? 'Issue from stock' : 'Return to stock'}
            </Button>
          </div>
        </Section>

        {done && (
          <Section title={`${done.kind === 'issue' ? 'Issued to' : 'Returned from'} ${done.referenceNo}`}>
            <ul className="divide-y divide-slate-100 text-sm">
              {done.lines.map((l) => (
                <li key={l.partNo} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-mono text-xs">{l.partNo}</span> <span className="text-slate-600">{l.description}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {Number(l.quantity)} × {formatMoney(l.unitPrice)}{Number(l.discountPercent) > 0 ? ` − ${Number(l.discountPercent)}% = ${formatMoney(l.netAmount)}` : ''} · {Number(l.balanceAfter)} left in store
                  </span>
                </li>
              ))}
            </ul>
            {done.invoiceId && <CounterInvoice invoiceId={done.invoiceId} invoiceNo={done.invoiceNo} />}
          </Section>
        )}
      </div>
    </div>
  );
}
