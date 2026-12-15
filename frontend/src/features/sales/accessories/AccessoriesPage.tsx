import { useMemo, useRef, useState } from 'react';
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, Section, Select, Spinner } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { formatDate } from '@/shared/lib';
import { karachiToday } from '@/shared/components';
import { formatCnic, maskCnic } from '@/features/crm';
import type { BuiltPdf } from '../documents/pdf';
import { CustomerSearch, type FoundCustomer } from '../components/CustomerSearch';
import { DownloadIcon, PrintIcon, usePdf } from '../documents/DocumentPreview';
import { labelOf, PAYMENT_INSTRUMENTS } from '../permissions';
import {
  type Accessory,
  type AccessoryVoucher,
  useAddAccessoryPaymentMutation,
  useAddAccessoryStockMutation,
  useConvertAccessoryEstimateMutation,
  useCreateAccessoryMutation,
  useCreateAccessoryVoucherMutation,
  useListAccessoriesQuery,
  useListAccessoryStockQuery,
  useListAccessoryVouchersQuery,
  useRemoveAccessoryPaymentMutation,
  useUpdateAccessoryMutation,
  useUpdateAccessoryVoucherMutation,
} from '../salesApi';
import { buildAccessoryPriceListPdf, buildAccessoryVoucherPdf } from './voucherPdf';

/** The least advance a voucher is issued with (the server checks the same). */
const MIN_ADVANCE_PCT = 50;
const leastAdvance = (total: number) => Math.ceil((total * MIN_ADVANCE_PCT) / 100);
/** Tax added on the installation charges (the server computes the same). */
const INSTALL_TAX_PCT = 5;
const CODES = ['sales.accessories.view_own', 'sales.accessories.view_all', 'sales.accessories.create', 'sales.accessories.manage_prices'];
const money = (n: number) => Math.round(n).toLocaleString('en-US');
const amount = (s: string) => Number(s.replace(/[^\d.]/g, '')) || 0;

/** The discount that applies by itself: on the parts and on the installation (labour), by how many items are taken. */
const autoDiscount = (items: number) => (items >= 5 ? { parts: 7, labour: 10 } : items === 4 ? { parts: 5, labour: 8 } : { parts: 0, labour: 0 });

/** Look at the document as it prints, then print or download it. */
function PrintDialog({ title, build, onClose }: { title: string; build: () => Promise<BuiltPdf>; onClose: () => void }) {
  const pdf = usePdf(build);
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  return (
    <Dialog
      open
      onClose={onClose}
      size="full"
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="secondary"
            disabled={!pdf || loaded !== pdf.url}
            onClick={() => {
              try {
                frame.current!.contentWindow!.focus();
                frame.current!.contentWindow!.print();
              } catch {
                window.open(pdf!.url, '_blank', 'noopener');
              }
            }}
          >
            <PrintIcon />
            Print
          </Button>
          <Button
            disabled={!pdf}
            onClick={() => {
              const a = document.createElement('a');
              a.href = pdf!.url;
              a.download = pdf!.fileName;
              a.click();
            }}
          >
            <DownloadIcon className="size-4" />
            Download PDF
          </Button>
        </>
      }
    >
      {!pdf ? (
        <Spinner className="mx-auto my-10 size-5 text-slate-400" />
      ) : (
        <iframe ref={frame} title={title} src={`${pdf.url}#view=FitH&toolbar=0`} onLoad={() => setLoaded(pdf.url)} style={{ width: '100%', height: 'calc(100vh - 190px)', border: 0 }} />
      )}
    </Dialog>
  );
}

function VoucherPrint({ voucher, onClose }: { voucher: AccessoryVoucher; onClose: () => void }) {
  const build = useMemo(() => () => buildAccessoryVoucherPdf(voucher), [voucher]);
  return <PrintDialog title={`${voucher.voucherNo} — ${voucher.customerName}`} build={build} onClose={onClose} />;
}

function PriceListPrint({ items, onClose }: { items: Accessory[]; onClose: () => void }) {
  // The items on sale, as they were when the window was opened.
  const [listed] = useState(() => items.filter((i) => i.isActive));
  const build = useMemo(() => () => buildAccessoryPriceListPdf(listed), [listed]);
  return <PrintDialog title="Accessories price list" build={build} onClose={onClose} />;
}

function PaymentStatus({ voucher }: { voucher: AccessoryVoucher }) {
  if (voucher.balance <= 0) return <Badge tone="green">✓ Paid</Badge>;
  if (voucher.received > 0) return <Badge tone="amber">Part paid</Badge>;
  return <Badge tone="gray">Not paid</Badge>;
}

/** What the listed vouchers are worth, how much of it has been received, and what is still due. */
function Summary({ vouchers }: { vouchers: AccessoryVoucher[] }) {
  const sum = (f: (v: AccessoryVoucher) => number) => vouchers.reduce((n, v) => n + f(v), 0);
  const cards = [
    { label: 'Vouchers total', value: sum((v) => v.total), icon: '🧾' },
    { label: 'Payment received', value: sum((v) => v.received), icon: '💰' },
    { label: 'Still due', value: sum((v) => v.balance), icon: '⏳' },
  ];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 12 }}>
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span aria-hidden style={{ fontSize: 22 }}>
            {c.icon}
          </span>
          <span>
            <span className="block text-xs text-slate-500">{c.label}</span>
            <span className="block text-base font-semibold text-slate-900">PKR {money(c.value)}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** The money received on a voucher: record a payment, see each one; a Manager can remove a wrong entry. */
function PaymentsDialog({ voucher, onClose }: { voucher: AccessoryVoucher; onClose: () => void }) {
  const toast = useToast();
  const [add, { isLoading }] = useAddAccessoryPaymentMutation();
  const [remove, { isLoading: removing }] = useRemoveAccessoryPaymentMutation();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const [f, setF] = useState({ amount: '', method: 'cash', reference: '', receivedOn: today });
  const value = amount(f.amount);
  const save = async () => {
    try {
      await add({ id: voucher.id, accessoryPaymentCreate: { amount: value, method: f.method as 'cash', reference: f.reference.trim() || null, receivedOn: f.receivedOn } }).unwrap();
      toast.success(`PKR ${money(value)} received on ${voucher.voucherNo}`);
      setF((s) => ({ ...s, amount: '', reference: '' }));
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`Payments — ${voucher.voucherNo} · ${voucher.customerName}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center' }} className="text-sm">
        <span>
          Total <b>PKR {money(voucher.total)}</b>
        </span>
        <span className="text-emerald-700">
          Received <b>PKR {money(voucher.received)}</b>
        </span>
        <span>
          Still due <b>PKR {money(voucher.balance)}</b>
        </span>
        <PaymentStatus voucher={voucher} />
      </div>

      <ul className="mt-3 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
        {voucher.advance > 0 && (
          <li className="px-3 py-2 text-sm">
            <b>PKR {money(voucher.advance)}</b> · advance with the voucher · {formatDate(voucher.voucherDate)}
          </li>
        )}
        {voucher.payments.map((p) => (
          <li key={p.id} className="px-3 py-2 text-sm" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span>
              <b>PKR {money(p.amount)}</b> · {labelOf(PAYMENT_INSTRUMENTS, p.method)}
              {p.reference ? ` ${p.reference}` : ''} · {formatDate(p.receivedOn)}
              {p.receivedByName ? ` · recorded by ${p.receivedByName}` : ''}
            </span>
            {voucher.canRemovePayments && (
              <Button
                size="sm"
                variant="secondary"
                disabled={removing}
                onClick={async () => {
                  if (!window.confirm('Remove this payment?')) return;
                  try {
                    await remove({ id: voucher.id, paymentId: p.id }).unwrap();
                    toast.success('Payment removed');
                  } catch (e) {
                    toast.error(e);
                  }
                }}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
        {!voucher.advance && !voucher.payments.length && <li className="px-3 py-2 text-sm text-slate-500">Nothing received yet.</li>}
      </ul>

      {voucher.canEdit && voucher.balance > 0 && (
        <>
          <h3 className="mt-4 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Record a payment received</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
            <Field label="Amount (PKR)" htmlFor="ap-amount" required>
              <Input id="ap-amount" inputMode="numeric" value={f.amount} onChange={(e) => setF((s) => ({ ...s, amount: e.target.value }))} placeholder={money(voucher.balance)} />
            </Field>
            <Field label="Paid by" htmlFor="ap-method">
              <Select id="ap-method" value={f.method} onChange={(e) => setF((s) => ({ ...s, method: e.target.value }))}>
                {PAYMENT_INSTRUMENTS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Reference no." htmlFor="ap-ref">
              <Input id="ap-ref" value={f.reference} onChange={(e) => setF((s) => ({ ...s, reference: e.target.value }))} />
            </Field>
            <Field label="Received on" htmlFor="ap-date">
              <Input id="ap-date" type="date" max={today} value={f.receivedOn} onChange={(e) => setF((s) => ({ ...s, receivedOn: e.target.value }))} />
            </Field>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Button loading={isLoading} disabled={!value || value > voucher.balance || !f.receivedOn} onClick={() => void save()}>
              Payment received
            </Button>
            <Button variant="secondary" onClick={() => setF((s) => ({ ...s, amount: String(voucher.balance) }))}>
              Full balance
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}

type Kind = AccessoryVoucher['kind'];

/** An item's stock as the voucher form shows it. */
function StockNote({ stock }: { stock: number | undefined }) {
  if (stock === undefined) return null;
  return stock > 0 ? <span className="text-xs text-emerald-700">{stock} in stock</span> : <span className="text-xs font-medium text-red-700">Out of stock</span>;
}

function VoucherForm({ dealershipId, voucher, kind: newKind, onClose, onSaved }: { dealershipId: number; voucher: AccessoryVoucher | null; kind: Kind; onClose: () => void; onSaved: (v: AccessoryVoucher) => void }) {
  const kind: Kind = voucher?.kind ?? newKind;
  const estimate = kind === 'estimate';
  const toast = useToast();
  const { data, isLoading } = useListAccessoriesQuery({ dealershipId });
  const [create, { isLoading: creating }] = useCreateAccessoryVoucherMutation();
  const [update, { isLoading: updating }] = useUpdateAccessoryVoucherMutation();
  const [f, setF] = useState({
    customerName: voucher?.customerName ?? '',
    customerMobile: voucher?.customerMobile ?? '',
    pboNo: voucher?.pboNo ?? '',
    customerEmail: voucher?.customerEmail ?? '',
    customerCnic: voucher?.customerCnic ? formatCnic(voucher.customerCnic) : '',
    customerNtn: voucher?.customerNtn ?? '',
    chassisNo: voucher?.chassisNo ?? '',
    engineNo: voucher?.engineNo ?? '',
    referredBy: voucher?.referredBy ?? '',
    vehicle: voucher?.vehicle ?? 'Jetour T2',
    notes: voucher?.notes ?? '',
  });
  // The chosen items: accessory id -> its own discount (as typed).
  const [chosen, setChosen] = useState<Record<number, string>>(() => Object.fromEntries((voucher?.items ?? []).map((i) => [i.accessoryId, i.discount ? String(i.discount) : ''])));
  // Money actually received with the voucher: typed (or filled with the usual 25% by its button).
  const [advance, setAdvance] = useState(voucher?.advance ? String(voucher.advance) : '');
  // A discount in rupees off the prices, taken after the percentage.
  // Only a Manager gives (or changes) the discount in rupees.
  const perm = usePermission();
  const canGiveAmount = perm.dealershipsFor('sales.accessories.manage_prices').some((d) => d.id === dealershipId);
  const [showAmt, setShowAmt] = useState(!!voucher?.discountAmount);
  const [discAmt, setDiscAmt] = useState(voucher?.discountAmount ? String(voucher.discountAmount) : '');
  const [error, setError] = useState<string | null>(null);
  // The overall discount follows the number of items until another percentage is typed (a saved voucher keeps its own).
  const [typedPct, setTypedPct] = useState<{ parts: string; labour: string } | null>(() => {
    if (!voucher) return null;
    const auto = autoDiscount(voucher.items.length);
    return auto.parts === voucher.discountPricePct && auto.labour === voucher.discountInstallPct ? null : { parts: String(voucher.discountPricePct), labour: String(voucher.discountInstallPct) };
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  // A customer found in the leads / sales orders fills what we know; whatever we do not have stays as typed.
  const fillFrom = (c: FoundCustomer) =>
    setF((s) => ({
      ...s,
      customerName: c.name || s.customerName,
      customerMobile: c.mobile || s.customerMobile,
      customerEmail: c.email || s.customerEmail,
      customerCnic: c.cnic ? formatCnic(c.cnic) : s.customerCnic,
      customerNtn: c.ntn || s.customerNtn,
      pboNo: c.pboNo || s.pboNo,
      chassisNo: c.chassisNo || s.chassisNo,
      engineNo: c.engineNo || s.engineNo,
      referredBy: c.referredBy || s.referredBy,
      vehicle: c.modelName ? (/^jetour/i.test(c.modelName) ? c.modelName : `Jetour ${c.modelName}`) : s.vehicle,
    }));

  // The price list, with the items already on this voucher at the price they were issued at.
  const rows = useMemo(() => {
    const kept = new Map((voucher?.items ?? []).map((i) => [i.accessoryId, i]));
    const list = (data?.items ?? [])
      .filter((a) => a.isActive || kept.has(a.id))
      .map((a) => {
        const k = kept.get(a.id);
        return { id: a.id, partNo: k?.partNo ?? a.partNo, name: k?.name ?? a.name, price: k?.price ?? a.price, installation: k?.installation ?? a.installation, stock: a.stock as number | undefined, outOfStock: k?.outOfStock };
      });
    const listed = new Set(list.map((a) => a.id));
    return [
      ...list,
      ...[...kept.values()]
        .filter((i) => !listed.has(i.accessoryId))
        .map((i) => ({ id: i.accessoryId, partNo: i.partNo ?? null, name: i.name, price: i.price, installation: i.installation, stock: undefined as number | undefined, outOfStock: i.outOfStock })),
    ];
  }, [data, voucher]);

  const picked = rows.filter((r) => r.id in chosen);
  const priceTotal = picked.reduce((n, r) => n + r.price, 0);
  const installTotal = picked.reduce((n, r) => n + r.installation, 0);
  const itemDiscount = picked.reduce((n, r) => n + amount(chosen[r.id] ?? ''), 0);
  const auto = autoDiscount(picked.length);
  const pct = typedPct ?? { parts: String(auto.parts), labour: String(auto.labour) };
  const pctDiscount = Math.round(((priceTotal - itemDiscount) * amount(pct.parts)) / 100);
  const amountLeft = priceTotal - itemDiscount - pctDiscount;
  const priceDiscount = pctDiscount + Math.min(amount(discAmt), Math.max(0, amountLeft));
  const installDiscount = Math.round((installTotal * amount(pct.labour)) / 100);
  const installTax = Math.round(((installTotal - installDiscount) * INSTALL_TAX_PCT) / 100);
  const total = priceTotal - itemDiscount - priceDiscount + installTotal - installDiscount + installTax;
  const paid = estimate ? 0 : amount(advance);
  const later = (voucher?.payments ?? []).reduce((n, p) => n + p.amount, 0);

  const save = async () => {
    // CNIC or NTN (or both): at least one is required.
    const cnicDigits = f.customerCnic.replace(/\D/g, '');
    const ntnDigits = f.customerNtn.replace(/\D/g, '');
    const missing = !f.customerName.trim() ? 'Enter the customer name' : !f.customerMobile.trim() ? 'Enter the contact number' : !estimate && !cnicDigits && !ntnDigits ? 'Enter the CNIC or NTN (at least one is required)' : cnicDigits && cnicDigits.length !== 13 ? 'CNIC must be 13 digits' : ntnDigits && !/^\d{7,8}$/.test(ntnDigits) ? 'NTN must be 7 or 8 digits' : !f.customerEmail.trim() ? 'Enter the email, or NA if the customer has none' : !f.vehicle.trim() ? 'Enter the vehicle' : !picked.length ? 'Choose at least one accessory' : paid + later > total ? 'What is received is more than the total' : !estimate && (!voucher || paid !== voucher.advance) && paid + later < leastAdvance(total) ? `The advance must be at least ${MIN_ADVANCE_PCT}% of the total: PKR ${money(leastAdvance(total))}` : picked.some((r) => amount(chosen[r.id] ?? '') > r.price) ? 'An item discount is more than its price' : amount(discAmt) > amountLeft ? 'The discount on amount is more than the prices left after the other discounts' : amount(pct.parts) > 100 || amount(pct.labour) > 100 ? 'A discount cannot be more than 100%' : null;
    setError(missing);
    if (missing) return;
    const body = {
      customerName: f.customerName.trim(),
      customerMobile: f.customerMobile.trim(),
      pboNo: f.pboNo.trim() || null,
      customerEmail: f.customerEmail.trim(),
      customerCnic: cnicDigits ? f.customerCnic.trim() : null,
      customerNtn: ntnDigits || null,
      chassisNo: f.chassisNo.trim(),
      engineNo: f.engineNo.trim(),
      referredBy: f.referredBy.trim() || null,
      vehicle: f.vehicle.trim(),
      items: picked.map((r) => ({ accessoryId: r.id, discount: amount(chosen[r.id] ?? '') })),
      discountPricePct: amount(pct.parts),
      discountInstallPct: amount(pct.labour),
      discountAmount: amount(discAmt),
      advance: paid,
      notes: f.notes.trim() || null,
    };
    try {
      const saved = voucher ? await update({ id: voucher.id, accessoryVoucherUpdate: body }).unwrap() : await create({ accessoryVoucherCreate: { dealershipId, kind, ...body } }).unwrap();
      const short = saved.kind === 'voucher' ? saved.items.filter((i) => i.outOfStock).length : 0;
      toast.success(short ? `${saved.voucherNo} saved · ${short} item${short === 1 ? '' : 's'} out of stock (taken when stock is added)` : `${saved.voucherNo} saved`);
      onSaved(saved);
    } catch (e) {
      toast.error(e);
    }
  };

  const totalRow = (label: string, value: number, strong = false) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }} className={strong ? 'text-sm font-semibold text-slate-900' : 'text-sm text-slate-600'}>
      <span>{label}</span>
      <span>PKR {money(value)}</span>
    </div>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      size="full"
      title={voucher ? `Edit ${voucher.voucherNo}` : estimate ? 'New accessories estimate' : 'New accessories voucher'}
      footer={
        <>
          {error && <span className="mr-auto self-center text-sm text-red-700">{error}</span>}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={creating || updating} onClick={() => void save()}>
            Save and view
          </Button>
        </>
      }
    >
      {!voucher && (
        <div style={{ marginBottom: 14 }}>
          <CustomerSearch dealershipId={dealershipId} onPick={fillFrom} />
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <Field label="Customer name" htmlFor="av-name" required>
          <Input id="av-name" value={f.customerName} onChange={set('customerName')} />
        </Field>
        <Field label="Contact no." htmlFor="av-phone" required>
          <Input id="av-phone" inputMode="tel" value={f.customerMobile} onChange={set('customerMobile')} placeholder="0333-0000000" />
        </Field>
        <Field label="CNIC" htmlFor="av-cnic" hint={estimate ? 'Optional on an estimate; needed for the voucher' : 'CNIC or NTN is required'}>
          <Input id="av-cnic" inputMode="numeric" value={f.customerCnic} onChange={(e) => setF((s) => ({ ...s, customerCnic: maskCnic(e.target.value) }))} placeholder="35202-1234567-1" />
        </Field>
        <Field label="NTN" htmlFor="av-ntn" >
          <Input id="av-ntn" inputMode="numeric" maxLength={8} value={f.customerNtn} onChange={(e) => setF((s) => ({ ...s, customerNtn: e.target.value.replace(/\D/g, '').slice(0, 8) }))} placeholder="1234567" />
        </Field>
        <Field label="Email" htmlFor="av-email" required hint="Type NA if the customer has no email">
          <Input id="av-email" value={f.customerEmail} onChange={set('customerEmail')} placeholder="customer@example.com or NA" />
        </Field>
        <Field label="PBO no." htmlFor="av-pbo">
          <Input id="av-pbo" value={f.pboNo} onChange={set('pboNo')} />
        </Field>
        <Field label="Vehicle" htmlFor="av-vehicle" required>
          <Input id="av-vehicle" value={f.vehicle} onChange={set('vehicle')} />
        </Field>
        <Field label="Chassis no." htmlFor="av-chassis">
          <Input id="av-chassis" value={f.chassisNo} onChange={set('chassisNo')} />
        </Field>
        <Field label="Engine no." htmlFor="av-engine">
          <Input id="av-engine" value={f.engineNo} onChange={set('engineNo')} />
        </Field>
        <Field label="Referred by" htmlFor="av-referred">
          <Input id="av-referred" value={f.referredBy} onChange={set('referredBy')} />
        </Field>
      </div>

      <h3 className="mt-5 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Accessories (tick to add)</h3>
      {isLoading ? (
        <Spinner className="mx-auto my-6 size-5 text-slate-400" />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-1.5 pr-3 font-medium">Item</th>
                <th className="py-1.5 pr-3 font-medium">Part no.</th>
                <th className="py-1.5 pr-3 font-medium">Stock</th>
                <th className="py-1.5 pr-3 text-right font-medium">Price</th>
                <th className="py-1.5 pr-3 text-right font-medium">Installation Charges</th>
                <th className="py-1.5 font-medium">Discount on this item (PKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className={r.id in chosen ? 'bg-brand-50' : undefined}>
                  <td className="py-1.5 pr-3">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={r.id in chosen}
                        onChange={(e) =>
                          setChosen((s) => {
                            const next = { ...s };
                            if (e.target.checked) next[r.id] = '';
                            else delete next[r.id];
                            return next;
                          })
                        }
                      />
                      <span className="text-slate-900">{r.name}</span>
                    </label>
                  </td>
                  <td className="py-1.5 pr-3 font-mono text-xs text-slate-600">{r.partNo ?? '—'}</td>
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    {r.outOfStock ? <span className="text-xs font-medium text-red-700">Out of stock on this voucher</span> : r.outOfStock === false ? <span className="text-xs text-emerald-700">Taken from stock</span> : <StockNote stock={r.stock} />}
                  </td>
                  <td className="py-1.5 pr-3 text-right whitespace-nowrap">{money(r.price)}</td>
                  <td className="py-1.5 pr-3 text-right whitespace-nowrap">{r.installation ? money(r.installation) : '—'}</td>
                  <td className="py-1.5">
                    {r.id in chosen && (
                      <Input aria-label={`Discount on ${r.name}`} inputMode="numeric" value={chosen[r.id]} onChange={(e) => setChosen((s) => ({ ...s, [r.id]: e.target.value }))} placeholder="0" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20, marginTop: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignContent: 'start' }}>
          <Field label="Discount on parts / accessories (%)" htmlFor="av-pp" hint={typedPct ? 'Changed by hand' : 'Automatic: 4 items 5%, 5 or more 7%'}>
            <Input id="av-pp" inputMode="decimal" value={pct.parts} onChange={(e) => setTypedPct({ ...pct, parts: e.target.value })} />
          </Field>
          <Field label="Discount on labour / installation (%)" htmlFor="av-ip" hint={typedPct ? 'Changed by hand' : 'Automatic: 4 items 8%, 5 or more 10%'}>
            <Input id="av-ip" inputMode="decimal" value={pct.labour} onChange={(e) => setTypedPct({ ...pct, labour: e.target.value })} />
          </Field>
          {canGiveAmount && showAmt && (
            <Field label="Manager discount in rupees (PKR)" htmlFor="av-da" hint="A fixed discount off the prices, after the percentage">
              <Input id="av-da" inputMode="numeric" value={discAmt} onChange={(e) => setDiscAmt(e.target.value)} placeholder="0" />
            </Field>
          )}
          {canGiveAmount && !showAmt && (
            <div style={{ alignSelf: 'end' }}>
              <Button size="sm" variant="secondary" onClick={() => setShowAmt(true)}>
                Give a discount in rupees
              </Button>
            </div>
          )}
          {!estimate && (
            <Field label="Advance received (PKR)" htmlFor="av-adv" required hint={`At least ${MIN_ADVANCE_PCT}%${total ? ` (PKR ${money(leastAdvance(total))})` : ''}, up to the full amount. Only what the customer has actually paid.`}>
              <div style={{ display: 'flex', gap: 8 }}>
                <Input id="av-adv" inputMode="numeric" value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder={total ? money(leastAdvance(total)) : '0'} />
                <Button size="sm" variant="secondary" disabled={!total} onClick={() => setAdvance(String(leastAdvance(total)))}>
                  50%
                </Button>
                <Button size="sm" variant="secondary" disabled={!total} onClick={() => setAdvance(String(total))}>
                  100%
                </Button>
              </div>
            </Field>
          )}
          <Field label="Note" htmlFor="av-note">
            <Input id="av-note" value={f.notes} onChange={set('notes')} />
          </Field>
        </div>
        {typedPct && (
          <div style={{ gridColumn: '1 / -1' }}>
            <Button size="sm" variant="secondary" onClick={() => setTypedPct(null)}>
              Back to the automatic discount
            </Button>
          </div>
        )}
        <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200" style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
          {totalRow('Prices', priceTotal)}
          {totalRow('Installation Charges', installTotal)}
          {totalRow('Discounts', itemDiscount + priceDiscount + installDiscount)}
          {totalRow(`Tax on installation (${INSTALL_TAX_PCT}%)`, installTax)}
          {totalRow('Total after discount', total, true)}
          {!estimate && totalRow('Advance received', paid)}
          {!estimate && later > 0 && totalRow('Later payments', later)}
          {!estimate && totalRow('Balance', total - paid - later, true)}
        </div>
      </div>
    </Dialog>
  );
}

/** In stock, and how many were sold while out of stock (taken from the next stock added). */
function StockCell({ item }: { item: Accessory }) {
  return (
    <span>
      <span className={item.stock > 0 ? 'font-medium text-slate-900' : 'font-medium text-red-700'}>{item.stock > 0 ? item.stock : 'Out of stock'}</span>
      {item.waiting > 0 && <span className="block text-xs text-amber-700">{item.waiting} waiting on vouchers</span>}
    </span>
  );
}

type StockMode = 'add' | 'remove' | 'set';
const STOCK_MODES: { value: StockMode; label: string }[] = [
  { value: 'add', label: 'Add stock' },
  { value: 'remove', label: 'Remove stock' },
  { value: 'set', label: 'Set the count' },
];

/** Edit an item's stock: add what is received, remove pieces (damaged, returned, counted wrong) or set the exact count. */
function StockDialog({ item, onClose }: { item: Accessory; onClose: () => void }) {
  const toast = useToast();
  const today = karachiToday();
  const [f, setF] = useState({ quantity: '', receivedOn: today, note: '', mode: 'add' as StockMode });
  const [add, { isLoading }] = useAddAccessoryStockMutation();
  const { data: history } = useListAccessoryStockQuery({ id: item.id });
  const qty = Math.floor(amount(f.quantity));
  // The change sent: + received, - removed, or the difference to the count typed.
  const change = f.mode === 'add' ? qty : f.mode === 'remove' ? -qty : qty - item.stock;
  const typed = f.quantity !== '';
  const problem =
    f.mode === 'remove' && qty > item.stock ? `Only ${item.stock} in stock` : f.mode === 'set' && typed && change === 0 ? `The count is already ${item.stock}` : null;
  const save = async () => {
    try {
      const r = await add({ id: item.id, accessoryStockCreate: { quantity: change, receivedOn: f.receivedOn, note: f.note.trim() || (f.mode === 'set' ? `Count set to ${qty}` : null) } }).unwrap();
      toast.success(
        `${item.name}: ${r.item.stock} in stock${r.filled ? ` · ${r.filled} given to vouchers that were waiting` : ''}`,
      );
      setF((s) => ({ ...s, quantity: '', note: '' }));
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`Stock — ${item.name}${item.partNo ? ` (${item.partNo})` : ''}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <p className="text-sm text-slate-700">
        In stock now: <b>{item.stock}</b>
        {item.waiting > 0 && <span className="text-amber-700"> · {item.waiting} sold while out of stock: the stock you add goes to those vouchers first</span>}
      </p>
      <div className="mt-3" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {STOCK_MODES.map((m) => (
          <Button key={m.value} size="sm" variant={f.mode === m.value ? 'primary' : 'secondary'} onClick={() => setF((s) => ({ ...s, mode: m.value, quantity: '' }))}>
            {m.label}
          </Button>
        ))}
      </div>
      <div className="mt-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        <Field
          label={f.mode === 'add' ? 'Quantity received' : f.mode === 'remove' ? 'Quantity to remove' : 'Pieces in hand now'}
          htmlFor="as-qty"
          required
          error={problem ?? undefined}
          hint={f.mode === 'set' && typed && !problem ? `${change > 0 ? '+' : ''}${change} from ${item.stock}` : undefined}
        >
          <Input id="as-qty" inputMode="numeric" value={f.quantity} onChange={(e) => setF((s) => ({ ...s, quantity: e.target.value.replace(/\D/g, '') }))} placeholder="0" />
        </Field>
        <Field label={f.mode === 'add' ? 'Received on' : 'Date'} htmlFor="as-date">
          <Input id="as-date" type="date" max={today} value={f.receivedOn} onChange={(e) => setF((s) => ({ ...s, receivedOn: e.target.value }))} />
        </Field>
        <Field label="Note" htmlFor="as-note" hint={f.mode === 'add' ? 'Supplier or bill no.' : 'Reason: damaged, returned, counted wrong…'}>
          <Input id="as-note" value={f.note} onChange={(e) => setF((s) => ({ ...s, note: e.target.value }))} />
        </Field>
      </div>
      <div className="mt-3">
        <Button loading={isLoading} disabled={!typed || !change || !f.receivedOn || !!problem || (f.mode !== 'set' && !qty)} onClick={() => void save()}>
          {f.mode === 'add' ? 'Add to stock' : f.mode === 'remove' ? 'Remove from stock' : 'Save the count'}
        </Button>
      </div>
      <h3 className="mt-5 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Stock history</h3>
      {!history?.items.length ? (
        <p className="text-sm text-slate-500">No change recorded yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
          {history.items.map((h) => (
            <li key={h.id} className="px-3 py-2 text-sm">
              <b className={h.quantity < 0 ? 'text-red-700' : 'text-emerald-700'}>{h.quantity > 0 ? `+${h.quantity}` : h.quantity}</b> · {formatDate(h.receivedOn)}
              {h.note ? ` · ${h.note}` : ''}
              {h.byName ? <span className="text-slate-500"> · by {h.byName}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

function PriceRow({ item, dealershipId, onDone }: { item: Accessory | null; dealershipId: number; onDone?: () => void }) {
  const toast = useToast();
  const [create, { isLoading: creating }] = useCreateAccessoryMutation();
  const [update, { isLoading: updating }] = useUpdateAccessoryMutation();
  const start = {
    partNo: item?.partNo ?? '',
    name: item?.name ?? '',
    costPrice: item?.costPrice != null ? String(item.costPrice) : '',
    price: item ? String(item.price) : '',
    installation: item ? String(item.installation) : '',
  };
  const [f, setF] = useState(start);
  const [stocking, setStocking] = useState(false);
  const changed = (Object.keys(start) as (keyof typeof start)[]).some((k) => f[k] !== start[k]);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      onDone?.();
    } catch (e) {
      toast.error(e);
    }
  };
  const values = { partNo: f.partNo.trim() || null, name: f.name.trim(), costPrice: f.costPrice.trim() ? amount(f.costPrice) : null, price: amount(f.price), installation: amount(f.installation) };
  return (
    <tr className={item && !item.isActive ? 'bg-slate-50' : undefined}>
      <td className="py-1.5 pr-3" style={{ minWidth: 120 }}>
        <Input aria-label="Part number" value={f.partNo} onChange={(e) => setF((s) => ({ ...s, partNo: e.target.value }))} placeholder="Part no." />
      </td>
      <td className="py-1.5 pr-3" style={{ minWidth: 240 }}>
        <Input aria-label="Item name" value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder="New item name" />
      </td>
      <td className="py-1.5 pr-3" style={{ minWidth: 110 }}>
        <Input aria-label="Cost price" inputMode="numeric" value={f.costPrice} onChange={(e) => setF((s) => ({ ...s, costPrice: e.target.value }))} placeholder="Cost" />
      </td>
      <td className="py-1.5 pr-3" style={{ minWidth: 110 }}>
        <Input aria-label="Customer price" inputMode="numeric" value={f.price} onChange={(e) => setF((s) => ({ ...s, price: e.target.value }))} placeholder="Customer price" />
      </td>
      <td className="py-1.5 pr-3" style={{ minWidth: 120 }}>
        <Input aria-label="Installation charges" inputMode="numeric" value={f.installation} onChange={(e) => setF((s) => ({ ...s, installation: e.target.value }))} placeholder="0" />
      </td>
      <td className="py-1.5 pr-3 whitespace-nowrap">{item ? <StockCell item={item} /> : '—'}</td>
      <td className="py-1.5 whitespace-nowrap">
        {stocking && item && <StockDialog item={item} onClose={() => setStocking(false)} />}
        {item ? (
          <span style={{ display: 'inline-flex', gap: 8 }}>
            <Button size="sm" variant="secondary" onClick={() => setStocking(true)}>
              Edit stock
            </Button>
            <Button size="sm" disabled={!changed || !values.name} loading={updating && changed} onClick={() => void run(() => update({ id: item.id, accessoryUpdate: values }).unwrap(), 'Saved')}>
              Save
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                (!item.isActive || window.confirm(`Remove ${item.name} from the price list? It can no longer be put on a new voucher or estimate (those already issued keep it). You can put it back later.`)) &&
                void run(() => update({ id: item.id, accessoryUpdate: { isActive: !item.isActive } }).unwrap(), item.isActive ? 'Item removed from the price list' : 'Item back on the price list')
              }
            >
              {item.isActive ? 'Remove item' : 'Put back'}
            </Button>
          </span>
        ) : (
          <Button size="sm" disabled={!values.name || !f.price} loading={creating} onClick={() => void run(async () => { await create({ accessoryCreate: { dealershipId, ...values } }).unwrap(); setF(start); }, 'Item added')}>
            Add item
          </Button>
        )}
      </td>
    </tr>
  );
}

function PriceList({ dealershipId }: { dealershipId: number }) {
  const { data, isLoading, isError, refetch } = useListAccessoriesQuery({ dealershipId });
  const [printing, setPrinting] = useState(false);
  if (isLoading) return <Spinner className="mx-auto my-8 size-5 text-slate-400" />;
  if (isError || !data) return <ErrorState message="Could not load the price list." onRetry={() => void refetch()} />;
  const manage = data.canManagePrices;
  return (
    <Section compact title="Accessories price list">
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
        <Button size="sm" disabled={!data.items.some((i) => i.isActive)} onClick={() => setPrinting(true)}>
          <PrintIcon />
          Print list
        </Button>
      </div>
      {printing && <PriceListPrint items={data.items} onClose={() => setPrinting(false)} />}
      <div style={{ overflowX: 'auto' }}>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="py-1.5 pr-3 font-medium">Part no.</th>
              <th className="py-1.5 pr-3 font-medium">Item</th>
              {manage && <th className="py-1.5 pr-3 font-medium">Cost price (PKR)</th>}
              <th className="py-1.5 pr-3 font-medium">Customer price (PKR)</th>
              <th className="py-1.5 pr-3 font-medium">Installation Charges (PKR)</th>
              <th className="py-1.5 pr-3 font-medium">In stock</th>
              {manage && <th className="py-1.5" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.items.map((a) =>
              manage ? (
                // Keyed by what is saved, so the boxes follow a change.
                <PriceRow key={`${a.id}-${a.partNo}-${a.name}-${a.costPrice}-${a.price}-${a.installation}-${a.isActive}`} item={a} dealershipId={dealershipId} />
              ) : (
                <tr key={a.id}>
                  <td className="py-1.5 pr-3 font-mono text-xs text-slate-600">{a.partNo ?? '—'}</td>
                  <td className="py-1.5 pr-3 text-slate-900">{a.name}</td>
                  <td className="py-1.5 pr-3">{money(a.price)}</td>
                  <td className="py-1.5 pr-3">{a.installation ? money(a.installation) : '—'}</td>
                  <td className="py-1.5 pr-3">
                    <StockCell item={a} />
                  </td>
                </tr>
              ),
            )}
            {manage && <PriceRow item={null} dealershipId={dealershipId} />}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {manage
          ? 'A changed price applies to new vouchers; vouchers already issued keep their prices. The cost price is seen only by the Managers and the Store Manager. A voucher takes one of each item from stock.'
          : 'Only a Manager or the Store Manager changes these prices and the stock.'}
      </p>
    </Section>
  );
}

/** The deal is confirmed: the advance received now (at least half, up to all of it), then the estimate becomes a voucher. */
function ConvertDialog({ estimate, busy, onClose, onConvert }: { estimate: AccessoryVoucher; busy: boolean; onClose: () => void; onConvert: (advance: number) => void }) {
  const least = leastAdvance(estimate.total);
  const [advance, setAdvance] = useState(String(least));
  const paid = amount(advance);
  const problem = paid < least ? `At least ${MIN_ADVANCE_PCT}%: PKR ${money(least)}` : paid > estimate.total ? 'More than the total' : null;
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Convert ${estimate.voucherNo} to a voucher`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Back
          </Button>
          <Button loading={busy} disabled={!!problem} onClick={() => onConvert(paid)}>
            Convert to voucher
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-700">
        {estimate.customerName} · total <b>PKR {money(estimate.total)}</b>. The voucher gets a voucher number, today's date, and its items are taken from stock.
      </p>
      <div className="mt-3">
        <Field label="Advance received (PKR)" htmlFor="cv-adv" required error={problem ?? undefined} hint={`At least ${MIN_ADVANCE_PCT}% (PKR ${money(least)}), up to the full amount`}>
          <div style={{ display: 'flex', gap: 8 }}>
            <Input id="cv-adv" inputMode="numeric" value={advance} onChange={(e) => setAdvance(e.target.value)} />
            <Button size="sm" variant="secondary" onClick={() => setAdvance(String(least))}>
              50%
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setAdvance(String(estimate.total))}>
              100%
            </Button>
          </div>
        </Field>
      </div>
    </Dialog>
  );
}

const PERIODS = [
  { value: 'month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: '30', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Choose dates' },
] as const;
/** The first and last voucher date of a period, by Pakistan's calendar. */
function periodDates(period: string, custom: { from: string; to: string }): { from?: string; to?: string } {
  const today = karachiToday();
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const day = (year: number, month: number, date: number) => new Date(Date.UTC(year, month, date)).toISOString().slice(0, 10);
  if (period === 'month') return { from: day(y, m, 1), to: day(y, m + 1, 0) };
  if (period === 'last_month') return { from: day(y, m - 1, 1), to: day(y, m, 0) };
  if (period === '30') return { from: day(y, m, Number(today.slice(8, 10)) - 29), to: today };
  if (period === 'custom') return { from: custom.from || undefined, to: custom.to || undefined };
  return {};
}

/** Jetour accessories vouchers: issue, correct and print them; the Managers keep the price list. */
export default function AccessoriesPage() {
  const perm = usePermission();
  const jetour = CODES.flatMap((c) => perm.dealershipsFor(c)).find((d) => d.brand === 'Jetour');
  const [tab, setTab] = useState<'voucher' | 'estimate' | 'prices'>('voucher');
  const [q, setQ] = useState('');
  const [period, setPeriod] = useState('month');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [form, setForm] = useState<{ voucher: AccessoryVoucher | null; kind: Kind } | null>(null);
  const toast = useToast();
  const [convert, { isLoading: convertBusy }] = useConvertAccessoryEstimateMutation();
  const kind: Kind = tab === 'estimate' ? 'estimate' : 'voucher';
  const toVoucher = async (v: AccessoryVoucher) => {
    if (!v.customerCnic && !v.customerNtn) {
      toast.error(new Error("Add the customer's CNIC or NTN to the estimate first (Edit), then convert it"));
      setForm({ voucher: v, kind: 'estimate' });
      return;
    }
    setConverting(v);
  };
  const [converting, setConverting] = useState<AccessoryVoucher | null>(null);
  const doConvert = async (v: AccessoryVoucher, advance: number) => {
    try {
      const saved = await convert({ id: v.id, accessoryConvert: { advance } }).unwrap();
      setConverting(null);
      const short = saved.items.filter((i) => i.outOfStock).length;
      toast.success(`${saved.voucherNo} issued from ${v.voucherNo}${short ? ` · ${short} out of stock` : ''}`);
      setTab('voucher');
      setShown(saved);
    } catch (e) {
      toast.error(e);
    }
  };
  const [shown, setShown] = useState<AccessoryVoucher | null>(null);
  const [paying, setPaying] = useState<number | null>(null);
  const { data, isLoading, isError, refetch } = useListAccessoryVouchersQuery(
    // A search looks at every voucher, whatever the period.
    { dealershipId: jetour?.id ?? 0, kind, q: q.trim() || undefined, ...(q.trim() ? {} : periodDates(period, custom)) },
    { skip: !jetour || tab === 'prices' },
  );

  if (!jetour) return <EmptyState title="Accessories vouchers are for Jetour" description="Your login has no Jetour access for them." />;
  const canCreate = perm.dealershipsFor('sales.accessories.create').some((d) => d.id === jetour.id);

  return (
    <div className="space-y-3">
      <PageHeader
        title="Accessories vouchers"
        subtitle="Jetour accessories: an estimate when the customer only wants a price, a voucher when the deal is confirmed."
        actions={
          canCreate ? (
            <span style={{ display: 'inline-flex', gap: 8 }}>
              <Button variant="secondary" onClick={() => setForm({ voucher: null, kind: 'estimate' })}>
                New estimate
              </Button>
              <Button onClick={() => setForm({ voucher: null, kind: 'voucher' })}>New voucher</Button>
            </span>
          ) : undefined
        }
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Button size="sm" variant={tab === 'voucher' ? 'primary' : 'secondary'} onClick={() => setTab('voucher')}>
          Vouchers
        </Button>
        <Button size="sm" variant={tab === 'estimate' ? 'primary' : 'secondary'} onClick={() => setTab('estimate')}>
          Estimates
        </Button>
        <Button size="sm" variant={tab === 'prices' ? 'primary' : 'secondary'} onClick={() => setTab('prices')}>
          Price list
        </Button>
      </div>

      {tab === 'prices' ? (
        <PriceList dealershipId={jetour.id} />
      ) : (
        <Section compact>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 420, maxWidth: '100%' }}>
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'estimate' ? 'Search customer, phone, CNIC, chassis, PBO or estimate no.' : 'Search customer, phone, CNIC, chassis, PBO or voucher no.'} />
            </div>
            <Select value={period} onChange={(e) => setPeriod(e.target.value)} className="w-auto" aria-label="Period" disabled={!!q.trim()}>
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
            {period === 'custom' && !q.trim() && (
              <>
                <label className="flex items-center gap-1.5 text-sm text-slate-600">
                  From
                  <Input type="date" className="w-auto" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
                </label>
                <label className="flex items-center gap-1.5 text-sm text-slate-600">
                  To
                  <Input type="date" className="w-auto" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
                </label>
              </>
            )}
            {!!q.trim() && <span className="text-xs text-slate-500">Searching all time</span>}
          </div>
          {tab === 'voucher' && !!data?.items.length && <Summary vouchers={data.items} />}
          {isLoading ? (
            <Spinner className="mx-auto my-8 size-5 text-slate-400" />
          ) : isError ? (
            <ErrorState message="Could not load the vouchers." onRetry={() => void refetch()} />
          ) : !data?.items.length ? (
            <p className="py-6 text-center text-sm text-slate-500">
              {q.trim() ? `No ${kind} matches.` : period === 'all' ? `No accessories ${kind} yet.` : `No accessories ${kind} in this period.`}
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="mt-3 min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    {(tab === 'estimate'
                      ? ['Estimate no.', 'Date', 'Customer', 'Vehicle', 'Items', 'Total', 'Made by', 'Referred by', '']
                      : ['Voucher no.', 'Date', 'Customer', 'Vehicle', 'Items', 'Total', 'Received', 'Balance', 'Payment', 'Issued by', 'Referred by', '']
                    ).map((h) => (
                      <th key={h} className="py-1.5 pr-3 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((v) => (
                    <tr key={v.id}>
                      <td className="py-1.5 pr-3 font-mono text-xs whitespace-nowrap">
                        {v.voucherNo}
                        {v.estimateNo && <span className="block font-sans text-slate-500">from {v.estimateNo}</span>}
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(v.voucherDate)}</td>
                      <td className="py-1.5 pr-3">
                        <span className="font-medium text-slate-900">{v.customerName}</span>
                        <span className="block text-xs text-slate-500">{v.customerMobile}</span>
                      </td>
                      <td className="py-1.5 pr-3">{v.vehicle}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        {v.items.length}
                        {v.kind === 'voucher' && v.items.some((i) => i.outOfStock) && (
                          <span className="block text-xs font-medium text-red-700">{v.items.filter((i) => i.outOfStock).length} out of stock</span>
                        )}
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">{money(v.total)}</td>
                      {v.kind === 'voucher' && (
                        <>
                          <td className="py-1.5 pr-3 font-medium whitespace-nowrap text-emerald-700">{money(v.received)}</td>
                          <td className="py-1.5 pr-3 whitespace-nowrap">{money(v.balance)}</td>
                          <td className="py-1.5 pr-3 whitespace-nowrap">
                            <PaymentStatus voucher={v} />
                          </td>
                        </>
                      )}
                      <td className="py-1.5 pr-3">{v.ownerName ?? '—'}</td>
                      <td className="py-1.5 pr-3">{v.referredBy || '—'}</td>
                      <td className="py-1.5 whitespace-nowrap">
                        <span style={{ display: 'inline-flex', gap: 8 }}>
                          <Button size="sm" onClick={() => setShown(v)}>
                            <PrintIcon />
                            View
                          </Button>
                          {v.kind === 'estimate' && v.canEdit && (
                            <Button size="sm" onClick={() => void toVoucher(v)}>
                              Convert to voucher
                            </Button>
                          )}
                          {v.kind === 'voucher' && (v.canEdit || v.payments.length > 0) && (
                            <Button size="sm" variant="secondary" onClick={() => setPaying(v.id)}>
                              {v.canEdit && v.balance > 0 ? 'Payment received' : 'Payments'}
                            </Button>
                          )}
                          {v.canEdit && (
                            <Button size="sm" variant="secondary" onClick={() => setForm({ voucher: v, kind: v.kind })}>
                              Edit
                            </Button>
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      )}

      {form && (
        <VoucherForm
          dealershipId={jetour.id}
          voucher={form.voucher}
          kind={form.kind}
          onClose={() => setForm(null)}
          onSaved={(v) => {
            setForm(null);
            setTab(v.kind);
            setShown(v);
          }}
        />
      )}
      {shown && <VoucherPrint voucher={shown} onClose={() => setShown(null)} />}
      {converting && <ConvertDialog estimate={converting} busy={convertBusy} onClose={() => setConverting(null)} onConvert={(advance) => void doConvert(converting, advance)} />}
      {/* Read from the list, so the amounts follow each payment. */}
      {data?.items.some((v) => v.id === paying) && <PaymentsDialog voucher={data.items.find((v) => v.id === paying)!} onClose={() => setPaying(null)} />}
    </div>
  );
}
