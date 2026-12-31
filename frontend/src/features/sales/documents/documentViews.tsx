import { PpfPriceBreakdown } from './PpfPriceBreakdown';
import { ColorSelect } from '../components/ColorSelect';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { Button, Input, Select } from '@/shared/components/ui';
import { useLeadModelOptions } from '../leads/useLeadModelOptions';
import { usePermission } from '@/shared/hooks';
import { useVehicleModelOptions } from '@/features/crm';
import { PpfCarPanel } from '../ppf/PpfCarPanel';
import { PpfPaymentButton } from '../ppf/PpfPayments';
import { PpfDeleteVoucher } from '../ppf/PpfDeleteVoucher';
import { type CustomFieldProps, dealershipFilter, type EntityViewConfig, type FilterDef, idField, mono, money, muted, optionalDate, optionalText, requiredText, strong } from '@/shared/entity';
import { formatDate, formatDateTime, formatMoney } from '@/shared/lib';
import { P } from '../permissions';
import {
  type PpfForm,
  type Quotation,
  useGetDocumentTemplateQuery,
  useGetPpfFormHistoryQuery,
  useGetPpfFormQuery,
  useGetQuotationHistoryQuery,
  useGetQuotationQuery,
  useListPpfCommissionQuery,
  useListPpfFormsQuery,
  useListQuotationsQuery,
  useListDocumentOwnersQuery,
  useListPpfExecutivesQuery,
  useListVariantCodesQuery,
  useUpdatePpfFormMutation,
  useUpdateQuotationMutation,
} from '../salesApi';
import { type DocKind, DocumentPreview, DownloadIcon, EyeIcon, PrintIcon } from './DocumentPreview';
import { EditDocumentLink } from './EditDocumentLink';
import { PPF_COVERAGES, PPF_FINISHES, PPF_PACKAGES, ppfLabel, ppfPackageText } from './labels';
import { isCnicOrNtn } from './labels';
import { filledAddOns, type PpfAddOn, PpfAddOnsInput } from './PpfAddOnsInput';
import { leftOutOf, PPF_FILMS, ppfListPrice, ppfTier, ppfTypeOfModel } from './ppfPrices';
import { SelectOrType } from '../components/SelectOrType';
import { PpfSlotPicker } from '../ppf/PpfSlotPicker';

/** Jetour staff: their quotations print a delivery period sentence instead of a number of days. */
const isJetourStaff = (perm: ReturnType<typeof usePermission>) =>
  [P.quotationsViewAll, P.quotationsViewOwn].flatMap((c) => perm.dealershipsFor(c)).some((d) => d.brand === 'Jetour');

/** CSM staff: their quotations list the battery / torque lines and print the advance and a delivery-time sentence. */
const isCsmStaff = (perm: ReturnType<typeof usePermission>) =>
  [P.quotationsViewAll, P.quotationsViewOwn].flatMap((c) => perm.dealershipsFor(c)).some((d) => d.brand === 'Capital Smart Motors');

/** Salesperson filter for team views (the dealership's sales staff). */
/** The Salesperson filter: whoever owns vouchers / quotations of the chosen dealership, or of every dealership when it is "all". */
const ownerOptions = (kind: 'ppf' | 'quotation') =>
  function useOwnerOptions(filters: Record<string, string>) {
    const dealershipId = Number(filters.dealershipId) || undefined;
    const { data } = useListDocumentOwnersQuery({ kind, dealershipId });
    return (data ?? []).map((m) => ({ value: String(m.id), label: m.fullName }));
  };
/** The dealership's active variant codes (Hyundai), for the quotation edit form. */
function useVariantCodeOptions() {
  const perm = usePermission();
  const dealershipId = perm.dealershipsFor(P.variantsView)[0]?.id;
  const { data } = useListVariantCodesQuery({ dealershipId, isActive: 'true', pageSize: 100, sort: 'code' }, { skip: !dealershipId });
  return (data?.items ?? []).map((c) => ({ value: c.code, label: `${c.code} — ${c.description}` }));
}
/** PPF vouchers: the Sales executive filter (logins and the names the PPF team typed), of the chosen dealership or of all. */
function usePpfExecutiveOptions(filters: Record<string, string>) {
  const dealershipId = Number(filters.dealershipId) || undefined;
  const { data } = useListPpfExecutivesQuery({ dealershipId });
  return (data ?? []).map((name) => ({ value: name, label: name }));
}
const ppfExecutiveFilter: FilterDef = { param: 'executive', label: 'Sales executive', type: 'select', useFilteredOptions: usePpfExecutiveOptions };
const salespersonFilter = (kind: 'ppf' | 'quotation'): FilterDef => ({ param: 'ownerId', label: 'Salesperson', type: 'select', useFilteredOptions: ownerOptions(kind) });
const teamOnly = (codes: string[]) => (perm: { can: (c: string[]) => boolean }) => perm.can(codes);

/** "Created by Ali · changed by Sara" — who issued the document and who last corrected it. */
const trail = (d: Quotation | PpfForm) => (
  <span className="text-slate-600">
    {d.createdByName ?? '—'}
    {d.updatedById && d.updatedById !== d.createdById && d.updatedAt !== d.createdAt ? <span className="text-slate-500"> · changed by {d.updatedByName}</span> : null}
  </span>
);
const whoFields = <T extends Quotation | PpfForm>() => [
  { label: 'Created', value: (d: T) => `${formatDateTime(d.createdAt)} by ${d.createdByName ?? '—'}` },
  { label: 'Last changed', value: (d: T) => (d.updatedAt !== d.createdAt ? `${formatDateTime(d.updatedAt)} by ${d.updatedByName ?? '—'}` : 'Not changed since it was created') },
  {
    label: 'Lead',
    value: (d: T) =>
      d.leadId ? (
        <Link to={`/sales/leads/${d.leadId}`} className="text-brand-700 hover:underline">
          {d.customerName ?? 'Open lead'}
        </Link>
      ) : (
        <span className="text-slate-600">No lead · {[d.customerName, d.customerMobile].filter(Boolean).join(' · ')}</span>
      ),
  },
];

/** View (check before it goes out), then download or print — on the document's own page. */
function DocumentActions({ kind, id }: { kind: DocKind; id: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-6 flex flex-wrap justify-end gap-2">
      <Button onClick={() => setOpen(true)}>
        <EyeIcon className="size-4" />
        View
        <span className="text-white/60">·</span>
        <DownloadIcon className="size-4" />
        <PrintIcon className="size-4" />
      </Button>
      {open && <DocumentPreview kind={kind} id={id} open onClose={() => setOpen(false)} />}
    </div>
  );
}

/** A list-row icon that opens the preview (download / print from there). */
function PreviewIcon({ kind, id, label }: { kind: DocKind; id: number; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="inline-flex">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
        aria-label={`View, download or print ${label}`}
        title="View · Download · Print"
      >
        <DownloadIcon className="size-5" />
      </button>
      {open && <DocumentPreview kind={kind} id={id} open onClose={() => setOpen(false)} />}
    </span>
  );
}

/** Empty -> null (e.g. no booking amount). */
const optionalMoney = (label: string) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v ?? '').trim().replace(/,/g, ''))
    .refine((v) => v === '' || /^\d{1,12}(\.\d*)?$/.test(v), label + ' must be a number, e.g. 9,500,000')
    .transform((v) => (v === '' ? null : v));

const dateRange = { label: 'Issued', fromParam: 'createdFrom', toParam: 'createdTo' };

export const quotationView: EntityViewConfig<Quotation> = {
  singular: 'Quotation',
  plural: 'Vehicle quotations',
  basePath: '/sales/quotations',
  entityType: 'sales.quotation',
  // Issued from a lead (Quotations & PPF on the lead); corrected here.
  // Issued from a lead, or here without one ("Create quotation": the customer is written on it).
  permissions: { view: [P.quotationsViewAll, P.quotationsViewOwn], create: P.quotationsCreate, update: [P.quotationsUpdate, P.quotationsUpdateOwn] },
  scope: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'ownerId',
  list: {
    createPath: '/sales/quotations/new',
    createLabel: 'Create quotation',
    defaultSort: '-createdAt',
    dateRange,
    searchPlaceholder: 'Search quotation no., customer name, phone or PBO',
    filters: [salespersonFilter('quotation'), dealershipFilter],
    columns: [
      { key: 'quotationNo', header: 'Quotation', sortKey: 'quotationNo', render: (q) => mono(q.quotationNo) },
      { key: 'customerName', header: 'Customer', render: (q) => strong(q.customerName) },
      { key: 'modelName', header: 'Vehicle', render: (q) => [q.modelName, q.variant, q.color].filter(Boolean).join(' · ') },
      { key: 'totalAmount', header: 'Total', sortKey: 'totalAmount', className: 'text-right tabular-nums', render: (q) => formatMoney(q.totalAmount) },
      { key: 'ownerName', header: 'Salesperson', render: (q) => muted(q.ownerName), visible: teamOnly([P.quotationsViewAll]) },
      { key: 'referredBy', header: 'Referred by', render: (q) => muted(q.referredBy) },
      { key: 'createdByName', header: 'Created / changed by', render: trail },
      { key: 'createdAt', header: 'Issued (date and time)', sortKey: 'createdAt', render: (q) => formatDateTime(q.createdAt) },
      { key: 'validUntil', header: 'Valid until', sortKey: 'validUntil', render: (q) => formatDate(q.validUntil) },
      { key: 'pdf', header: 'PDF', className: 'w-px text-right', render: (q) => <PreviewIcon kind="quotation" id={q.id} label={q.quotationNo} /> },
      // Correct a quotation straight from the list (its salesperson, or the Assistant Manager).
      { key: 'edit', header: 'Edit', className: 'w-px text-right', render: (q) => <EditDocumentLink kind="quotation" doc={q} text /> },
    ],
  },
  detail: {
    title: (q) => q.quotationNo,
    subtitle: (q) => `${q.customerName ?? ''} · ${q.modelName ?? ''}`,
    fields: [
      { label: 'Customer', value: (q) => q.customerName },
      { label: 'To', value: (q) => q.billTo },
      { label: 'Salesperson', value: (q) => q.ownerName },
      { label: 'Referred by', value: (q) => q.referredBy },
      { label: 'Vehicle', value: (q) => [q.modelName, q.variant, q.color].filter(Boolean).join(' · ') },
      { label: 'Variant code', value: (q) => q.variantCode },
      { label: 'Quantity', value: (q) => q.quantity },
      { label: 'Price', value: (q) => formatMoney(q.unitPrice) },
      { label: 'Discount', value: (q) => formatMoney(q.discount) },
      { label: 'Freight & transit insurance', value: (q) => (q.freightInsurance == null ? 'Not quoted' : formatMoney(q.freightInsurance)) },
      { label: 'NEV levy', value: (q) => (q.nevLevy == null ? 'Not quoted' : formatMoney(q.nevLevy)) },
      { label: 'CVT (1%)', value: (q) => (q.cvt == null ? 'Not quoted' : formatMoney(q.cvt)) },
      { label: 'Withholding tax', value: (q) => (q.withholdingTax == null ? 'Not quoted' : `${formatMoney(q.withholdingTax)}${q.taxStatus === 'non_filer' ? ' (non-filer)' : ' (filer)'}`) },
      { label: 'Withholding tax (non-filer)', value: (q) => (q.withholdingTaxNonFiler ? formatMoney(q.withholdingTaxNonFiler) : null) },
      { label: 'Total', value: (q) => <span className="font-semibold">{formatMoney(q.totalAmount)}</span> },
      { label: 'Booking amount', value: (q) => formatMoney(q.bookingAmount) },
      { label: 'Quotation date', value: (q) => formatDate(q.issuedOn) },
      { label: 'Valid until', value: (q) => formatDate(q.validUntil) },
      { label: 'Tentative delivery', value: (q) => q.deliveryPeriod ?? (q.deliveryDays != null ? `${q.deliveryDays} days` : null) },
      { label: 'Payment mode', value: (q) => q.paymentMode },
      { label: 'Notes', value: (q) => q.notes },
      ...whoFields<Quotation>(),
    ],
    sections: (q) => <DocumentActions kind="quotation" id={q.id} />,
  },
  form: {
    fields: [
      { name: 'customerName', label: 'Customer name', type: 'text', required: true, visible: (_p, row) => !!row && !(row as Quotation).leadId },
      { name: 'customerMobile', label: 'Customer phone', type: 'tel', hint: '11-digit mobile or a landline with its area code; optional', visible: (_p, row) => !!row && !(row as Quotation).leadId },
      { name: 'customerEmail', label: 'Customer email', type: 'email', span: 2, visible: (_p, row) => !!row && !(row as Quotation).leadId },
      { name: 'modelId', label: 'Model', type: 'select', required: true, useOptions: useVehicleModelOptions, hint: 'If you change the model, pick a variant code of that model (or type the variant under "Other")' },
      { name: 'billTo', label: 'To', type: 'text', span: 2, hint: "Empty: the customer's name" },
      { name: 'variantCode', label: 'Variant code', type: 'select', span: 2, useOptions: useVariantCodeOptions, hint: 'Hyundai: picking a code sets the printed description' },
      { name: 'unitPrice', label: 'Price (PKR)', type: 'money', required: true },
      { name: 'discount', label: 'Discount (PKR)', type: 'money', hint: 'Limited by the group discount policy' },
      { name: 'freightInsurance', label: 'Freight & transit insurance (PKR)', type: 'money', hint: 'Empty: not printed. 0: printed as 0' },
      { name: 'nevLevy', label: 'NEV levy (PKR)', type: 'money', hint: 'Hybrid / electric cars. Empty: not printed', visible: (perm) => !isJetourStaff(perm) && !isCsmStaff(perm) },
      { name: 'cvt', label: 'CVT 1% (PKR)', type: 'money', hint: 'Capital value tax. Empty: not printed', visible: (perm) => !isJetourStaff(perm) },
      { name: 'quantity', label: 'Quantity', type: 'number', required: true },
      { name: 'taxStatus', label: 'Withholding / advance tax', type: 'select', options: [{ value: 'filer', label: 'Filer' }, { value: 'non_filer', label: 'Non-filer' }], visible: isJetourStaff },
      { name: 'taxPaidByCustomer', label: 'Print "Will be paid by customer" after the withholding tax', type: 'boolean', mode: 'edit', visible: isJetourStaff },
      { name: 'withholdingTax', label: 'Withholding tax (PKR)', type: 'money', hint: 'Empty: not printed. 0: printed as 0 (filer or non-filer, as chosen above for Jetour)' },
      { name: 'withholdingTaxNonFiler', label: 'Withholding tax — non-filer (PKR)', type: 'money', visible: (perm) => !isJetourStaff(perm) && !isCsmStaff(perm) },
      { name: 'variant', label: 'Variant', type: 'text' },
      { name: 'referredBy', label: 'Referred by', type: 'text', hint: 'Optional: who asked for this quotation, e.g. the General Manager. Printed on it and shown in the list' },
      {
        name: 'color',
        label: 'Colour (exterior)',
        type: 'custom',
        render: ({ id, value, onChange, invalid, values }) => (
          <ColorSelect id={id} value={String(value ?? '')} onChange={onChange} invalid={invalid} modelId={Number(values.modelId) || null} modelName={String(values.variant || values.modelName || '')} dealershipId={Number(values.dealershipId) || null} />
        ),
      },
      { name: 'interiorColor', label: 'Interior colour', type: 'text', hint: 'Optional', visible: isJetourStaff },
      { name: 'employeeName', label: 'Employee name', type: 'text', hint: 'Optional: only when the customer wants it on the quotation', visible: isJetourStaff },
      { name: 'employeeNo', label: 'Employee ID', type: 'text', hint: 'Optional', visible: isJetourStaff },
      { name: 'bookingAmount', label: 'Booking / advance payment (PKR)', type: 'money' },
      { name: 'issuedOn', label: 'Quotation date', type: 'date', required: true, hint: 'The date printed on the quotation: change it to send the quotation again' },
      { name: 'validDays', label: 'Valid for (days)', type: 'number', required: true, hint: 'e.g. 7, 10, 15: the valid-until date is worked out from the quotation date' },
      { name: 'deliveryDays', label: 'Tentative delivery (days)', type: 'number', visible: (perm) => !isJetourStaff(perm) && !isCsmStaff(perm) },
      { name: 'deliveryPeriod', label: 'Tentative delivery period', type: 'text', hint: 'e.g. ONE MONTH AFTER FULL PAYMENT. (CSM: 60 to 90 days)', visible: (perm) => isJetourStaff(perm) || isCsmStaff(perm) },
      { name: 'paymentMode', label: 'Payment mode', type: 'text', visible: (perm) => !isCsmStaff(perm) },
      { name: 'specs', label: 'Specifications (one per line)', type: 'textarea', span: 2, hint: 'Printed under the vehicle, e.g. Battery Capacity: 66 kWh', visible: isCsmStaff },
      { name: 'notes', label: 'Notes on the quotation', type: 'textarea', span: 2 },
    ],
    createSchema: z.object({}),
    toFormValues: (q) => ({ ...q, validDays: Math.max(1, daysBetween(q.issuedOn ?? q.createdAt.slice(0, 10), q.validUntil)) }),
    updateSchema: z.object({
      // Shown only for a quotation without a lead.
      customerName: z.string().trim().transform((v) => v || undefined).optional(),
      customerMobile: z.string().trim().transform((v) => v || undefined).optional(),
      customerEmail: optionalText(200),
      modelId: idField('Model'),
      billTo: optionalText(200),
      variantCode: optionalText(40),
      unitPrice: money('Price'),
      discount: money('Discount'),
      freightInsurance: optionalMoney('Freight & insurance'),
      nevLevy: optionalMoney('NEV levy'),
      cvt: optionalMoney('CVT'),
      quantity: z.coerce.number().int().min(1, 'At least 1').max(50),
      withholdingTax: optionalMoney('Withholding tax'),
      taxStatus: z.enum(['filer', 'non_filer']).optional(),
      withholdingTaxNonFiler: optionalMoney('Withholding tax (non-filer)'),
      deliveryDays: z.union([z.literal('').transform(() => null), z.coerce.number().int().min(0).max(365)]).nullish(),
      deliveryPeriod: optionalText(120),
      paymentMode: optionalText(80),
      specs: optionalText(600),
      variant: optionalText(160),
      color: optionalText(40),
      interiorColor: optionalText(40),
      referredBy: optionalText(120),
      taxPaidByCustomer: z.boolean().optional(),
      employeeName: optionalText(120),
      employeeNo: optionalText(40),
      bookingAmount: optionalMoney('Booking amount'),
      issuedOn: z.string().min(1, 'Choose a date'),
      validDays: z.coerce.number().int().min(1, 'At least 1 day').max(365),
      notes: optionalText(1000),
    }),
  },
  api: {
    useList: useListQuotationsQuery,
    useGet: useGetQuotationQuery,
    useHistory: useGetQuotationHistoryQuery,
    update: {
      useMutation: useUpdateQuotationMutation,
      // The form asks for the number of days; the valid-until date follows from the quotation date.
      toArg: (id, v) => {
        const { validDays, ...rest } = v as { validDays: number; issuedOn: string } & Record<string, unknown>;
        return { id, quotationUpdate: { ...rest, validUntil: plusDays(rest.issuedOn, validDays) } as never };
      },
    },
  },
};

/** Calendar-day arithmetic on yyyy-mm-dd strings (no time zones involved). */
const plusDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The dealership's own voucher fields (PPF format), for correcting a voucher. */
function ExtraFieldsInput({ id, value, onChange }: CustomFieldProps) {
  const perm = usePermission();
  const dealershipId = [P.ppfUpdate, P.ppfUpdateOwn].flatMap((c) => perm.dealershipsFor(c))[0]?.id;
  const { data: format } = useGetDocumentTemplateQuery({ kind: 'ppf', dealershipId: dealershipId ?? 0 }, { skip: !dealershipId });
  const values = (value as Record<string, string> | null) ?? {};
  // Fields in the format, plus any older ones that still have a value on this voucher.
  const names = [...new Set([...(format?.customFields ?? []), ...Object.keys(values)])];
  if (!names.length) return <p className="text-sm text-slate-500">This dealership's PPF voucher has no extra fields.</p>;
  return (
    <div id={id} className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
      {names.map((name, i) => (
        <label key={name} className="text-sm font-medium text-slate-700">
          {name}
          <Input className="mt-1.5" id={`${id}-${i}`} value={values[name] ?? ''} onChange={(e) => onChange({ ...values, [name]: e.target.value })} />
        </label>
      ))}
    </div>
  );
}

/** The voucher's car model, from the dealership's own list; left empty for a car that is not on it. */
function PpfModel({ id, value, onChange, invalid }: CustomFieldProps) {
  const models = useLeadModelOptions(undefined, [P.ppfUpdate, P.ppfUpdateOwn]);
  return (
    <Select id={id} value={value == null ? '' : String(value)} invalid={invalid} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">Not on the list</option>
      {models.map((m) => (
        <option key={m.value} value={m.value}>
          {m.label}
        </option>
      ))}
    </Select>
  );
}

/** The price on the edit form: for a listed package it is always the list price. */
function PpfPrice({ id, value, onChange, invalid, values }: CustomFieldProps) {
  const models = useLeadModelOptions(undefined, [P.ppfUpdate, P.ppfUpdateOwn]);
  const car = values.modelId ? models.find((m) => String(m.value) === String(values.modelId))?.label : String(values.variant ?? '');
  const list = ppfListPrice(ppfTypeOfModel(car), String(values.coverage ?? ''), String(values.protectionPackage ?? ''), String(values.filmBrand ?? ''), leftOutOf(String(values.coverageDetails ?? '')));
  // A saved price that is not the list price is replaced by it.
  useEffect(() => {
    if (list !== null && Number(String(value ?? '').replace(/,/g, '')) !== list) onChange(String(list));
  }, [list, value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Input id={id} inputMode="decimal" readOnly={list !== null} className={list !== null ? 'bg-slate-100' : undefined} invalid={invalid} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      {list !== null && <p className="mt-1 text-xs text-slate-500">Fixed by the price list (PKR {list.toLocaleString('en-GB')}). Use Discount or Extra above price</p>}
    </>
  );
}

/** A voucher choice on the edit form: from its list, or typed. */
function PpfChoice({ id, value, onChange, invalid, options }: CustomFieldProps & { options: readonly { value: string; label: string }[] }) {
  return <SelectOrType id={id} value={String(value ?? '')} onChange={onChange} options={options} invalid={invalid} placeholder="Choose…" />;
}
const COMMISSION_STATUS = { pending: { label: 'Pending', tone: 'text-amber-700' }, unpaid: { label: 'Unpaid', tone: 'text-red-700' }, paid: { label: 'Paid', tone: 'text-emerald-700' } } as const;
/** Who sold or referred the car: the names already used (as on the new voucher), or a new one typed in. */
function PpfNameChoice({ id, value, onChange, invalid, placeholder, typePlaceholder }: CustomFieldProps & { placeholder: string; typePlaceholder: string }) {
  const { data } = useListPpfCommissionQuery({}, { refetchOnMountOrArgChange: true });
  const options = (data?.names ?? []).map((n) => ({ value: n, label: n }));
  return <SelectOrType id={id} value={String(value ?? '')} onChange={onChange} options={options} invalid={invalid} upper placeholder={placeholder} typePlaceholder={typePlaceholder} maxLength={120} />;
}
/** The PPF team moves the car to another bay day; once the car is in the bay (received or done) its day stays. */
type BayDay = { date: string; was: string; status: string | null; dealershipId: number };
function PpfBayDayChoice({ value, onChange, setValues }: CustomFieldProps) {
  const v = value as BayDay;
  if (v.status === 'received' || v.status === 'done') {
    return <p className="text-sm text-slate-600">The car is already in the PPF bay{v.was ? ` (since ${formatDate(v.was)})` : ''}: its bay day cannot be changed.</p>;
  }
  return (
    <PpfSlotPicker
      dealershipId={v.dealershipId}
      value={v.date}
      own={v.was || undefined}
      onChange={(date, estimateDate) => {
        onChange({ ...v, date });
        // The estimated delivery date moves with the day at once (4 working days after it).
        if (date && estimateDate) setValues({ installationDate: estimateDate });
      }}
    />
  );
}
const filmsOf = (pkg: string) => (pkg === 'nenotek_prime' || pkg === 'proskin_platinum' ? PPF_FILMS[pkg] : Object.values(PPF_FILMS).flat()).map((f) => ({ value: f.name, label: f.name }));

/** Where the car is in the PPF bay: waiting for the day, received by the PPF team, or done. */
export const bayStatusBadge = (s: string | null | undefined) =>
  s === 'done' ? (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Done</span>
  ) : s === 'received' ? (
    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">Received</span>
  ) : s === 'booked' ? (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">Booked</span>
  ) : (
    '—'
  );

export const ppfView: EntityViewConfig<PpfForm> = {
  singular: 'PPF voucher',
  plural: 'PPF vouchers',
  basePath: '/sales/ppf-forms',
  entityType: 'sales.ppf_form',
  // Issued from a lead, or here without one ("Create PPF voucher": the customer and the vehicle are written on it).
  permissions: { view: [P.ppfViewAll, P.ppfViewOwn], create: P.ppfCreate, update: [P.ppfUpdate, P.ppfUpdateOwn] },
  scope: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'ownerId',
  list: {
    createPath: '/sales/ppf-forms/new',
    createLabel: 'Create PPF voucher',
    // In the order the cars come to the PPF bay (latest bay day first).
    defaultSort: '-startDate',
    dateRange,
    searchPlaceholder: 'Search voucher no., customer name, phone, PBO or chassis',
    filters: [ppfExecutiveFilter, dealershipFilter],
    columns: [
      { key: 'formNo', header: 'Voucher', sortKey: 'formNo', render: (f) => mono(f.formNo) },
      { key: 'bayStatus', header: 'PPF status', render: (f) => bayStatusBadge(f.bayStatus) },
      { key: 'customerName', header: 'Customer', render: (f) => strong(f.customerName) },
      { key: 'vehicle', header: 'Car', render: (f) => [f.modelName, f.variant, f.color].filter(Boolean).join(' · ') || '—' },
      { key: 'filmBrand', header: 'Film brand', render: (f) => ppfPackageText(f.protectionPackage, null, f.filmBrand) ?? '—' },
      { key: 'tier', header: 'Package', render: (f) => strong(ppfTier(f.protectionPackage, f.filmBrand, f.coverageDetails) ?? '—') },
      { key: 'chassisNo', header: 'Chassis no.', render: (f) => mono(f.chassisNo ?? '—') },
      { key: 'engineNo', header: 'Engine no.', render: (f) => mono(f.engineNo ?? '—') },
      { key: 'pboNo', header: 'PBO', render: (f) => mono(f.pboNo ?? '—') },
      { key: 'totalAmount', header: 'Price', sortKey: 'totalAmount', className: 'text-right tabular-nums', render: (f) => <PpfPriceBreakdown f={f} /> },
      { key: 'advancePaid', header: 'Paid', className: 'text-right tabular-nums', render: (f) => muted(formatMoney(f.receivedAmount ?? f.advancePaid)) },
      { key: 'ownerName', header: 'Sales executive', render: (f) => muted(f.salesExecutiveName) },
      { key: 'payment', header: 'Payment', render: (f) => <PpfPaymentButton formId={f.id} due={Number(f.balanceAmount ?? 0)} showDue /> },
      { key: 'startDate', header: 'Car comes on', sortKey: 'startDate', render: (f) => formatDate(f.startDate) },
      { key: 'installationDate', header: 'Estimated delivery date', sortKey: 'installationDate', render: (f) => formatDate(f.installationDate) },
      { key: 'referredBy', header: 'Referred by', render: (f) => muted(f.referredBy) },
      { key: 'commissionAmount', header: 'Commission', className: 'text-right tabular-nums', render: (f) =>
        f.commissionAmount ? (
          <span>
            {formatMoney(f.commissionAmount)}
            <span className={`block text-xs ${COMMISSION_STATUS[f.commissionStatus ?? 'pending'].tone}`}>{COMMISSION_STATUS[f.commissionStatus ?? 'pending'].label}</span>
          </span>
        ) : (
          '—'
        ),
      },
      { key: 'createdByName', header: 'Created / changed by', render: trail },
      { key: 'createdAt', header: 'Sold on (date and time)', sortKey: 'createdAt', render: (f) => formatDateTime(f.createdAt) },
      { key: 'pdf', header: 'PDF', className: 'w-px text-right', render: (f) => <PreviewIcon kind="ppf" id={f.id} label={f.formNo} /> },
      { key: 'edit', header: 'Edit', className: 'w-px text-right', render: (f) => <EditDocumentLink kind="ppf" doc={f} text /> },
    ],
  },
  detail: {
    title: (f) => f.formNo,
    subtitle: (f) => `${f.customerName ?? ''} · Paint Protection Film`,
    fields: [
      { label: 'Customer', value: (f) => f.customerName },
      { label: 'Email', value: (f) => f.customerEmail },
      { label: 'CNIC / NTN', value: (f) => f.customerCnic },
      { label: 'Referred by', value: (f) => f.referredBy },
      { label: 'Address', value: (f) => f.customerAddress },
      { label: 'Sales executive', value: (f) => f.salesExecutiveName },
      {
        label: 'Sales commission',
        value: (f) =>
          f.commissionAmount
            ? `${formatMoney(f.commissionAmount)} to ${f.salesExecutiveName}: ${f.commissionEarnedOn ? `earned on ${formatDate(f.commissionEarnedOn)}, ${f.commissionStatus === 'paid' ? 'paid' : 'not paid yet'}` : 'pending until the car is delivered to the customer'}`
            : null,
      },
      { label: 'Car', value: (f) => [f.modelName, f.variant, f.color].filter(Boolean).join(' · ') || null },
      { label: 'PBO / CBO no.', value: (f) => f.pboNo },
      { label: 'Chassis', value: (f) => f.chassisNo },
      { label: 'Engine', value: (f) => f.engineNo },
      { label: 'Coverage', value: (f) => ppfLabel(PPF_COVERAGES, f.coverage) },
      { label: 'Film brand', value: (f) => ppfPackageText(f.protectionPackage, f.coverageDetails, f.filmBrand) },
      { label: 'Finish', value: (f) => ppfLabel(PPF_FINISHES, f.finish) },
      { label: 'Protection package', value: (f) => ppfTier(f.protectionPackage, f.filmBrand, f.coverageDetails) },
      { label: 'Amount', value: (f) => formatMoney(f.amount) },
      { label: 'Discount', value: (f) => formatMoney(f.discount) },
      { label: 'Add-ons', value: (f) => (f.addOns.length ? f.addOns.map((a) => `${a.name} ${formatMoney(a.amount)}`).join(', ') : null) },
      { label: 'Extra above price', value: (f) => (Number(f.extraAmount) > 0 ? formatMoney(f.extraAmount) : null) },
      { label: 'Total', value: (f) => <span className="font-semibold"><PpfPriceBreakdown f={f} /></span> },
      { label: 'Paid', value: (f) => formatMoney(f.receivedAmount ?? f.advancePaid) },
      { label: 'Un-paid', value: (f) => <span className="font-semibold">{formatMoney(f.balanceAmount ?? '0')}</span> },
      { label: 'Payments', value: (f) => <PpfPaymentButton formId={f.id} due={Number(f.balanceAmount ?? 0)} /> },
      { label: 'PPF status', value: (f) => bayStatusBadge(f.bayStatus) },
      { label: 'Car comes on (PPF bay day)', value: (f) => formatDate(f.startDate) },
      { label: 'Received by the PPF team', value: (f) => formatDate(f.receivedOn) },
      { label: 'PPF done on', value: (f) => formatDate(f.finishedOn) },
      { label: 'Estimated delivery date', value: (f) => formatDate(f.installationDate) },
      {
        label: 'Other fields',
        value: (f) => {
          const entries = Object.entries(f.extraFields ?? {});
          return entries.length ? entries.map(([k, v]) => `${k}: ${v}`).join(' · ') : null;
        },
      },
      { label: 'Notes', value: (f) => f.notes },
      ...whoFields<PpfForm>(),
    ],
    sections: (f) => (
      <>
        <DocumentActions kind="ppf" id={f.id} />
        <div className="flex justify-end">
          <PpfDeleteVoucher form={f} />
        </div>
        <PpfCarPanel formId={f.id} />
      </>
    ),
  },
  form: {
    fields: [
      // Required once the lead has a sales order (the server checks); may be blank before.
      { name: 'pboNo', label: 'PBO / CBO no.', type: 'text', hint: 'Required once the sales order is raised' },
      { name: 'modelId', label: 'Model', type: 'custom', render: (p) => <PpfModel {...p} /> },
      { name: 'variant', label: 'Variant', type: 'text' },
      { name: 'color', label: 'Colour', type: 'text' },
      { name: 'chassisNo', label: 'Chassis', type: 'text', required: true },
      { name: 'engineNo', label: 'Engine', type: 'text', required: true },
      { name: 'extraFields', label: 'Other voucher fields', type: 'custom', span: 2, render: (p) => <ExtraFieldsInput {...p} /> },
      { name: 'customerName', label: 'Customer name', type: 'text', required: true },
      { name: 'customerEmail', label: 'Email', type: 'email', required: true },
      { name: 'customerCnic', label: 'CNIC / NTN', type: 'text', required: true, hint: 'CNIC: 13 digits. NTN: 7 or 8 digits' },
      { name: 'salespersonName', label: 'Sales executive (referred by)', type: 'custom', render: (p) => <PpfNameChoice {...p} placeholder="Choose the salesperson…" typePlaceholder="Salesperson's name" />, hint: 'On a voucher made by the PPF team this prints as the Sales Executive', visible: (perm) => perm.can(P.ppfSlots) },
      { name: 'referredBy', label: 'Referred by', type: 'custom', render: (p) => <PpfNameChoice {...p} placeholder="No one" typePlaceholder="Who referred the customer" />, visible: (perm) => !perm.can(P.ppfSlots) || perm.can(P.leadsViewAll) },
      { name: 'referredAsExecutive', label: 'Show the "referred by" name as the Sales Executive', type: 'boolean', visible: (perm) => !perm.can(P.ppfSlots) || perm.can(P.leadsViewAll) },
      { name: 'handoverOn', label: 'Customer hands over the car on', type: 'date' },
      { name: 'handoverNote', label: 'Hand-over details', type: 'textarea', span: 2 },
      { name: 'customerAddress', label: 'Address', type: 'text', required: true, span: 2 },
      { name: 'coverage', label: 'Coverage', type: 'custom', required: true, render: (p) => <PpfChoice {...p} options={PPF_COVERAGES} /> },
      { name: 'finish', label: 'Finish', type: 'custom', required: true, render: (p) => <PpfChoice {...p} options={PPF_FINISHES} /> },
      { name: 'protectionPackage', label: 'Film brand', type: 'custom', required: true, render: (p) => <PpfChoice {...p} options={PPF_PACKAGES} /> },
      { name: 'coverageDetails', label: 'Film brand note', type: 'text', hint: 'Printed with the film brand, e.g. without heat rejection film (Nano Cool), Trim Treat, Rain Coat' },
      { name: 'filmBrand', label: 'Film', type: 'custom', render: (p) => <PpfChoice {...p} options={filmsOf(String(p.values.protectionPackage ?? ''))} /> },
      { name: 'amount', label: 'Price before discount (PKR)', type: 'custom', required: true, render: (p) => <PpfPrice {...p} /> },
      { name: 'discount', label: 'Discount (PKR)', type: 'money' },
      { name: 'extraAmount', label: 'Extra above price (PKR)', type: 'money', hint: 'Sold higher than the price. Not together with a discount' },
      { name: 'addOns', label: 'Add-ons', type: 'custom', span: 2, render: (p) => <PpfAddOnsInput id={p.id} value={(p.value as PpfAddOn[] | undefined) ?? []} onChange={p.onChange} /> },
      { name: 'advancePaid', label: 'Paid with the voucher (PKR)', type: 'money', hint: 'The first payment. Add later payments with the Add payment button' },
      { name: 'slotDate', label: 'PPF bay day', type: 'custom', span: 2, hint: 'Pick another free day to move the car: its booking moves with it and the estimated delivery date follows', visible: (perm) => perm.can(P.ppfSlots), render: (p) => <PpfBayDayChoice {...p} /> },
      { name: 'installationDate', label: 'Estimated delivery date', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
    ],
    createSchema: z.object({}),
    // The bay day on the calendar, with what the calendar needs (the form keeps only its own fields' values).
    toFormValues: (f) => ({ ...f, slotDate: { date: f.startDate?.slice(0, 10) ?? '', was: f.startDate?.slice(0, 10) ?? '', status: f.bayStatus ?? null, dealershipId: f.dealershipId } }),
    updateSchema: z.object({
      pboNo: optionalText(40),
      chassisNo: z.string().trim().min(1, 'Enter the chassis number').max(40),
      engineNo: z.string().trim().min(1, 'Enter the engine number').max(40),
      extraFields: z.record(z.string(), z.string()).optional(),
      customerName: requiredText(),
      customerEmail: z.email('Enter a valid email').trim(),
      customerAddress: requiredText(),
      salespersonName: optionalText(120),
      referredBy: optionalText(120),
      referredAsExecutive: z.boolean().optional(),
      handoverOn: optionalDate(),
      handoverNote: optionalText(500),
      customerCnic: z.string().trim().refine(isCnicOrNtn, 'Enter a CNIC (13 digits) or an NTN (7 or 8 digits)'),
      coverage: z.string().trim().min(1, 'Choose the coverage').max(80),
      finish: z.string().trim().min(1, 'Choose the finish').max(40),
      protectionPackage: z.string({ error: 'Choose the film brand' }).trim().min(1, 'Choose the film brand').max(200),
      filmBrand: optionalText(80),
      coverageDetails: optionalText(500),
      amount: money('PPF amount'),
      discount: money('Discount'),
      extraAmount: money('Extra amount'),
      addOns: z.preprocess(
        (v) => (Array.isArray(v) ? filledAddOns(v as PpfAddOn[]) : v),
        z.array(z.object({ name: z.string().min(1, 'Name each add-on'), amount: z.string().min(1, 'Price each add-on') })).optional(),
      ),
      // The form holds a loaded id as text and a picked one as a number.
      modelId: z.preprocess((v) => (v === undefined ? undefined : v === null || v === '' ? null : Number(v)), z.number().nullable().optional()),
      variant: optionalText(160),
      color: optionalText(40),
      advancePaid: money('Advance'),
      installationDate: optionalDate(),
      // Sent only when another day was picked.
      slotDate: z.preprocess((v) => { const b = v as BayDay | undefined; return b?.date && b.date !== b.was ? b.date : undefined; }, z.string().optional()),
      notes: optionalText(1000),
    }),
  },
  api: {
    useList: useListPpfFormsQuery,
    useGet: useGetPpfFormQuery,
    useHistory: useGetPpfFormHistoryQuery,
    update: { useMutation: useUpdatePpfFormMutation, toArg: (id, v) => ({ id, ppfFormUpdate: v }) },
  },
};
