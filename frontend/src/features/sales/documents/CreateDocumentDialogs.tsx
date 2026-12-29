import { ColorSelect } from '../components/ColorSelect';
import { PHONE_HINT } from '@/shared/lib';
import { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Dialog, Field, Input, Select, Textarea } from '@/shared/components/ui';
import { useAuth, usePermission, useToast } from '@/shared/hooks';
import { P } from '../permissions';
import { apiFieldErrors } from '@/shared/lib';
import { digitsOnly } from '@/shared/components';
import {
  type Lead,
  useCreateLeadPpfFormMutation,
  useCreateLeadQuotationMutation,
  useCreateStandalonePpfFormMutation,
  useCreateStandaloneQuotationMutation,
  useGetDocumentTemplateQuery,
  useListPpfCommissionQuery,
  useGetLeadOrderVehicleQuery,
  useListVariantCodesQuery,
} from '../salesApi';
import { LeadModelSelect } from '../leads/components/LeadModelSelect';
import { useLeadModelOptions } from '../leads/useLeadModelOptions';
import { SelectOrType } from '../components/SelectOrType';
import { formatCnic, maskCnic } from '@/features/crm';
import { formatAmount, formatMoney } from '@/shared/lib';
import type { VariantCode } from '../salesApi';
import { VariantPicker } from '../leads/components/VariantPicker';
import { CustomerSearch, type FoundCustomer } from '../components/CustomerSearch';
import { PpfSlotPicker } from '../ppf/PpfSlotPicker';
import { PPF_COMMISSION_CLAUSE } from '../commission/clause';
import { commissionFor } from '../commission/ppfCommissionView';
import { PPF_COVERAGES, PPF_FINISHES, PPF_PACKAGES } from './labels';
import { isCnicOrNtn } from './labels';
import { addOnsTotal, filledAddOns, type PpfAddOn, PpfAddOnsInput } from './PpfAddOnsInput';
import { filmOf, leftOutText, PPF_FILMS, PPF_INCLUDED, PPF_LEFT_OUT_PRICE, PPF_OPTIONAL, PPF_VEHICLE_TYPES, ppfListPrice, ppfTypeOfModel, type PpfOptional, type PpfVehicleType } from './ppfPrices';

/** Jetour's usual tentative delivery period (its quotations print a sentence, not a number of days). */
const P_QUOTATIONS_CREATE = 'sales.quotations.create';

export const JETOUR_DELIVERY_PERIOD = '45-60 DAYS AFTER PAYMENT.';
/** CSM's usual delivery time (its quotation prints "The vehicle delivery time is ... from the date of Advance Payment Clearing"). */
export const CSM_DELIVERY_PERIOD = '90 to 120 days';

/** From a lead's page (lead), or on its own from the Quotations / PPF vouchers list (dealershipId: no lead, the customer is typed in). */
type Props = { lead?: Lead; dealershipId?: number; open: boolean; onClose: () => void; onCreated: (id: number) => void };
const blank = (s: string) => s.trim() || null;

/** Shared submit handling: server field errors next to the fields, anything else as a toast. */
function useSubmit() {
  const toast = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const run = async (fn: () => Promise<{ id: number }>, done: (id: number) => void) => {
    setErrors({});
    try {
      done((await fn()).id);
    } catch (e) {
      const issues = apiFieldErrors(e);
      if (issues.length) setErrors(Object.fromEntries(issues.map((i) => [i.path, i.message])));
      else toast.error(e);
    }
  };
  return { errors, setErrors, run };
}

/**
 * Issue a vehicle quotation: the price quoted (prefilled from the sales order once one exists). It is
 * saved and numbered, then opened in the preview to check before it is downloaded or printed.
 */
export function QuotationDialog({ lead, dealershipId: dealer, open, onClose, onCreated }: Props) {
  const [create, { isLoading: creating }] = useCreateLeadQuotationMutation();
  const [createStandalone, { isLoading: creatingStandalone }] = useCreateStandaloneQuotationMutation();
  const isLoading = creating || creatingStandalone;
  const dealershipId = lead?.dealershipId ?? dealer ?? 0;
  const { errors, setErrors, run } = useSubmit();
  const hasOrder = !!lead?.salesOrderId;
  // Without a lead: the customer written on the quotation.
  const [customer, setCustomer] = useState({ name: '', mobile: '', email: '' });
  // Jetour's quotation: a delivery period sentence, the note under the title, no non-filer tax line.
  const perm = usePermission();
  const brand = perm.dealershipsFor(P_QUOTATIONS_CREATE).find((d) => d.id === dealershipId)?.brand;
  const jetour = brand === 'Jetour';
  // CSM's quotation: the battery / torque lines, the advance payment and a delivery-time sentence.
  const csm = brand === 'Capital Smart Motors';
  const [v, setV] = useState({
    // From the lead; the customer may now want another model or variant.
    modelId: lead?.interestedModelId ? String(lead.interestedModelId) : '',
    variantCode: '',
    billTo: '',
    quantity: '1',
    unitPrice: '',
    discount: '',
    freightInsurance: '',
    nevLevy: '',
    cvt: '',
    withholdingTax: '',
    withholdingTaxNonFiler: '',
    bookingAmount: '',
    variant: lead?.variant ?? '',
    color: lead?.preferredColor ?? '',
    interiorColor: '',
    employeeName: '',
    referredBy: '',
    taxPaidByCustomer: false,
    employeeNo: '',
    validDays: '7',
    deliveryDays: '',
    deliveryPeriod: '',
    paymentMode: '',
    specs: '',
    notes: '',
  });
  // Validity, delivery period and payment mode start from the dealership's quotation format.
  const { data: format } = useGetDocumentTemplateQuery({ kind: 'quotation', dealershipId }, { skip: !dealershipId });
  useEffect(() => {
    if (!format) return;
    setV((s) => ({
      ...s,
      validDays: String(format.defaultValidityDays),
      deliveryDays: format.defaultDeliveryDays != null ? String(format.defaultDeliveryDays) : s.deliveryDays,
      // CSM's payment text is built from the advance on the quotation, not typed.
      paymentMode: csm ? '' : s.paymentMode || (format.defaultPaymentMode ?? ''),
      deliveryPeriod: s.deliveryPeriod || (jetour ? JETOUR_DELIVERY_PERIOD : csm ? CSM_DELIVERY_PERIOD : ''),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once the format is known
  }, [format]);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  // The chosen variant's price list fills the amounts: ex-factory price, freight, advance (withholding) tax,
  // booking price. Everything stays editable. Jetour: Filer (the default) or Non-filer tax.
  const [prices, setPrices] = useState<VariantCode | null>(null);
  const [taxStatus, setTaxStatus] = useState<'filer' | 'non_filer'>('filer');
  const amt = (x: string | null | undefined) => (x ? formatAmount(String(Number(x))) : '');
  const applyPrices = (row: VariantCode, status: 'filer' | 'non_filer') =>
    setV((s) => ({
      ...s,
      ...(row.exFactoryPrice && !hasOrder ? { unitPrice: amt(row.exFactoryPrice) } : {}),
      ...(row.freightCharges ? { freightInsurance: amt(row.freightCharges) } : {}),
      // Hybrid / electric cars: the NEV levy and CVT (1%) of the price list (cleared again for a car without them).
      nevLevy: amt(row.nevLevy),
      cvt: amt(row.cvt),
      // CSM: the specification lines and the advance (booking) of the price list.
      ...(csm ? { specs: row.specs ?? '', ...(row.bookingPrice ? { bookingAmount: amt(row.bookingPrice) } : {}) } : {}),
      withholdingTax: status === 'filer' ? amt(row.advanceTaxFiler) || s.withholdingTax : amt(row.advanceTaxNonFiler),
      ...(!jetour && row.advanceTaxNonFiler ? { withholdingTaxNonFiler: amt(row.advanceTaxNonFiler) } : {}),
    }));
  const netPrice = prices?.exFactoryPrice
    ? Number(prices.exFactoryPrice) + Number((taxStatus === 'filer' ? prices.advanceTaxFiler : prices.advanceTaxNonFiler) ?? 0) + Number(prices.freightCharges ?? 0) + Number(prices.nevLevy ?? 0) + Number(prices.cvt ?? 0)
    : null;
  // Hyundai (a Ref prefix): the chosen model's variant codes; the code goes in the Ref (HI/<code>/<date>).
  // A typed variant ("Other") is allowed too; its Ref is then the quotation number.
  const { data: modelCodes } = useListVariantCodesQuery(
    { dealershipId, modelId: Number(v.modelId) || 0, isActive: 'true', pageSize: 1 },
    { skip: !v.modelId },
  );
  const needsVariant = !!format?.refPrefix && (modelCodes?.total ?? 0) > 0;

  const submit = () => {
    if (!lead && !customer.name.trim()) return setErrors({ customerName: 'Enter the customer name' });
    // The phone is optional on a quotation; when typed it must be a full number.
    if (!lead && customer.mobile.trim() && digitsOnly(customer.mobile).replace(/\D/g, '').length < 10) return setErrors({ customerMobile: 'Enter a valid phone number, e.g. 03001234567, or leave it empty' });
    if (!v.modelId) return setErrors({ modelId: 'Choose the model' });
    if (needsVariant && !v.variantCode && !v.variant.trim()) return setErrors({ variantCode: 'Choose the variant code (it goes in the Ref), or type it under "Other"' });
    if (!hasOrder && !v.unitPrice.trim()) return setErrors({ unitPrice: 'Enter the price to quote' });
    const quotationCreate = {
            unitPrice: v.unitPrice.trim() || undefined,
            discount: v.discount.trim() || undefined,
            // Empty stays empty: no booking amount is printed unless the salesperson enters one.
            bookingAmount: (v.bookingAmount.trim() || null) as string | undefined,
            modelId: Number(v.modelId),
            // The printed description: the picked code's, as the salesperson edited it, or the typed variant.
            variant: blank(v.variant),
            color: blank(v.color),
            interiorColor: jetour ? blank(v.interiorColor) : null,
            employeeName: jetour ? blank(v.employeeName) : null,
            referredBy: blank(v.referredBy),
            taxPaidByCustomer: jetour ? v.taxPaidByCustomer : false,
            employeeNo: jetour ? blank(v.employeeNo) : null,
            validDays: Number(v.validDays) || 7,
            notes: blank(v.notes),
            variantCode: blank(v.variantCode),
            billTo: blank(v.billTo),
            quantity: Number(v.quantity) || 1,
            // Empty: the row is not printed on the quotation. 0: printed as 0.
            freightInsurance: v.freightInsurance.trim() || undefined,
            nevLevy: v.nevLevy.trim() || undefined,
            cvt: v.cvt.trim() || undefined,
            withholdingTax: v.withholdingTax.trim() || undefined,
            // Jetour's quotation has no non-filer tax.
            withholdingTaxNonFiler: jetour || csm ? undefined : v.withholdingTaxNonFiler.trim() || undefined,
            deliveryDays: jetour || csm ? null : v.deliveryDays.trim() ? Number(v.deliveryDays) : null,
            deliveryPeriod: jetour || csm ? blank(v.deliveryPeriod) : null,
            paymentMode: csm ? null : blank(v.paymentMode),
            specs: csm ? blank(v.specs) : null,
            taxStatus: jetour ? taxStatus : undefined,
          };
    return run(
      () =>
        lead
          ? create({ id: lead.id, quotationCreate }).unwrap()
          : createStandalone({
              standaloneQuotationCreate: {
                ...quotationCreate,
                dealershipId,
                modelId: Number(v.modelId),
                customerName: customer.name.trim(),
                customerMobile: customer.mobile,
                customerEmail: customer.email.trim() || null,
              },
            }).unwrap(),
      onCreated,
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={lead ? `New vehicle quotation — ${lead.prospectName}` : 'New vehicle quotation'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={submit}>
            Save &amp; preview
          </Button>
        </>
      }
    >
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          {!lead && (
            <>
              <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 sm:col-span-2">
                A quotation without a lead: write the customer's details. It is not added to the leads list.
              </p>
              <Field label="Customer name" htmlFor="qt-cname" required error={errors.customerName}>
                <Input id="qt-cname" value={customer.name} onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))} invalid={!!errors.customerName} />
              </Field>
              <Field label="Phone" htmlFor="qt-cphone" error={errors.customerMobile} hint={PHONE_HINT}>
                <Input id="qt-cphone" type="tel" inputMode="tel" maxLength={16} placeholder="03001234567" value={customer.mobile} onChange={(e) => setCustomer((c) => ({ ...c, mobile: digitsOnly(e.target.value) }))} invalid={!!errors.customerMobile} />
              </Field>
              <Field label="Email" htmlFor="qt-cemail" error={errors.customerEmail}>
                <Input id="qt-cemail" type="email" value={customer.email} onChange={(e) => setCustomer((c) => ({ ...c, email: e.target.value }))} invalid={!!errors.customerEmail} />
              </Field>
              <div className="hidden sm:block" />
            </>
          )}
          <p className="text-sm text-slate-600 sm:col-span-2">
            {lead ? 'The model and variant start from the lead; change them if the customer wants a quotation for another vehicle.' : 'Choose the vehicle and enter the price you are quoting.'}
            {lead ? (hasOrder ? ' Leave the price empty to use the sales order price.' : ' Enter the price you are quoting.') : null}
          </p>
          <Field label="Model" htmlFor="qt-model" required error={errors.modelId}>
            <LeadModelSelect
              id="qt-model"
              value={v.modelId}
              onChange={(modelId) => setV((s) => ({ ...s, modelId }))}
              invalid={!!errors.modelId}
              dealershipId={dealershipId}
            />
          </Field>
          <Field
            label="Variant"
            htmlFor="qt-variant"
            required={needsVariant}
            error={errors.variantCode ?? errors.variant}
            hint={needsVariant ? 'A code goes in the Ref (e.g. HI/NX4FL16THAW/26-09-26); a typed variant uses the quotation number' : 'Printed with the model'}
          >
            <VariantPicker
              id="qt-variant"
              value={v.variant}
              onChange={(variant) => setV((s) => ({ ...s, variant }))}
              onCode={(code, row) => {
                setV((s) => ({ ...s, variantCode: code ?? '' }));
                setPrices(row ?? null);
                if (row) applyPrices(row, taxStatus);
              }}
              invalid={!!(errors.variantCode ?? errors.variant)}
              modelId={Number(v.modelId) || null}
              dealershipId={dealershipId}
            />
          </Field>
          <Field label="To" htmlFor="qt-billto" className="sm:col-span-2" error={errors.billTo} hint="Leave empty for the customer's name; e.g. a bank A/C the customer">
            <Input id="qt-billto" value={v.billTo} onChange={set('billTo')} placeholder={lead?.prospectName ?? (customer.name || "The customer's name")} />
          </Field>
          <Field label="Price (PKR)" htmlFor="qt-price" required={!hasOrder} error={errors.unitPrice}>
            <Input id="qt-price" inputMode="decimal" value={v.unitPrice} onChange={set('unitPrice')} invalid={!!errors.unitPrice} placeholder={hasOrder ? 'From the sales order' : 'e.g. 9500000'} />
          </Field>
          <Field label="Discount (PKR)" htmlFor="qt-discount" error={errors.discount} hint="Limited by the group discount policy">
            <Input id="qt-discount" inputMode="decimal" value={v.discount} onChange={set('discount')} invalid={!!errors.discount} placeholder="0" />
          </Field>
          {/* Jetour: the advance tax is the filer's (default) or the non-filer's. */}
          {jetour && (
            <div className="sm:col-span-2">
              <Field label="Withholding tax" htmlFor="qt-taxstatus" hint="Printed as WITH HOLDING TAX (Filer / Non-Filer) Will be paid by customer">
                <Select
                  id="qt-taxstatus"
                  value={taxStatus}
                  onChange={(e) => {
                    const value = e.target.value as 'filer' | 'non_filer';
                    setTaxStatus(value);
                    if (prices) applyPrices(prices, value);
                  }}
                >
                  <option value="filer">Filer</option>
                  <option value="non_filer">Non-filer</option>
                </Select>
              </Field>
              <div className="mt-2">
                <Checkbox label='Print "Will be paid by customer" after the withholding tax' checked={v.taxPaidByCustomer} onChange={(e) => setV((s) => ({ ...s, taxPaidByCustomer: e.target.checked }))} />
              </div>
              {taxStatus === 'non_filer' && prices && !prices.advanceTaxNonFiler && <p className="mt-1 text-xs text-amber-700">The price list has no non-filer figure for this variant: enter the amount.</p>}
            </div>
          )}
          {netPrice !== null && (
            <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 sm:col-span-2">
              Price list: ex-factory {formatMoney(String(prices!.exFactoryPrice))} + advance tax ({taxStatus === 'filer' ? 'filer' : 'non-filer'}){' '}
              {formatMoney(String((taxStatus === 'filer' ? prices!.advanceTaxFiler : prices!.advanceTaxNonFiler) ?? 0))} + freight {formatMoney(String(prices!.freightCharges ?? 0))}{prices!.nevLevy ? ` + NEV levy ${formatMoney(String(prices!.nevLevy))}` : ''}{prices!.cvt ? ` + CVT (1%) ${formatMoney(String(prices!.cvt))}` : ''} = net price{' '}
              <span className="font-semibold">{formatMoney(String(netPrice))}</span>. The amounts below were filled in from it; you can change them.
            </p>
          )}
          <Field label="Freight & transit insurance (PKR)" htmlFor="qt-freight" error={errors.freightInsurance}>
            <Input id="qt-freight" inputMode="decimal" value={v.freightInsurance} onChange={set('freightInsurance')} invalid={!!errors.freightInsurance} placeholder="e.g. 68000" />
          </Field>
          {!jetour && !csm && (
            <>
              <Field label="NEV levy (PKR)" htmlFor="qt-nev" error={errors.nevLevy} hint="Hybrid / electric cars (e.g. Palisade HEV): from the price list. Empty: not printed">
                <Input id="qt-nev" inputMode="decimal" value={v.nevLevy} onChange={set('nevLevy')} invalid={!!errors.nevLevy} placeholder="e.g. 684169" />
              </Field>
              <Field label="CVT 1% (PKR)" htmlFor="qt-cvt" error={errors.cvt} hint="Capital value tax. Empty: not printed">
                <Input id="qt-cvt" inputMode="decimal" value={v.cvt} onChange={set('cvt')} invalid={!!errors.cvt} placeholder="e.g. 180639" />
              </Field>
            </>
          )}
          <Field label="Quantity" htmlFor="qt-qty" error={errors.quantity}>
            <Input id="qt-qty" type="number" min={1} max={50} value={v.quantity} onChange={set('quantity')} />
          </Field>
          <Field label={jetour && taxStatus === 'non_filer' ? 'Withholding tax — non-filer (PKR)' : 'Withholding tax — filer (PKR)'} htmlFor="qt-wht" error={errors.withholdingTax} hint="Leave empty to leave the row off the quotation; enter 0 to print it as 0">
            <Input id="qt-wht" inputMode="decimal" value={v.withholdingTax} onChange={set('withholdingTax')} invalid={!!errors.withholdingTax} placeholder="e.g. 246160" />
          </Field>
          {!jetour && !csm && (
            <Field label="Withholding tax — non-filer (PKR)" htmlFor="qt-wht-nf" error={errors.withholdingTaxNonFiler} hint="Quoted in the terms">
              <Input id="qt-wht-nf" inputMode="decimal" value={v.withholdingTaxNonFiler} onChange={set('withholdingTaxNonFiler')} invalid={!!errors.withholdingTaxNonFiler} placeholder="e.g. 1311450" />
            </Field>
          )}
          <Field label={jetour ? 'Exterior colour' : 'Colour'} htmlFor="qt-color" hint={jetour ? 'Optional. With a colour, "Standard Equipment: As per Brochure" is printed inside the table; without one it stays under the table' : undefined}>
            <ColorSelect id="qt-color" value={v.color} onChange={(color) => setV((s) => ({ ...s, color }))} modelId={v.modelId} modelName={lead?.variant ?? lead?.modelName} dealershipId={dealershipId} />
          </Field>
          {jetour && (
            <>
              <Field label="Interior colour" htmlFor="qt-icolor" hint="Optional: only if the customer wants a specific interior colour">
                <Input id="qt-icolor" value={v.interiorColor} onChange={set('interiorColor')} />
              </Field>
              <Field label="Employee name" htmlFor="qt-ename" hint="Optional: only when the customer wants it on the quotation">
                <Input id="qt-ename" value={v.employeeName} onChange={set('employeeName')} maxLength={120} />
              </Field>
              <Field label="Employee ID" htmlFor="qt-eno" hint="Optional">
                <Input id="qt-eno" value={v.employeeNo} onChange={set('employeeNo')} maxLength={40} />
              </Field>
            </>
          )}
          <Field label={csm ? 'Advance payment (PKR)' : 'Booking amount (PKR)'} htmlFor="qt-booking" error={errors.bookingAmount} hint={csm ? 'Printed in the Advance Payment row, with the advance and balance percentages in the terms. Empty: not printed' : jetour ? 'Empty by default. Enter it only if you want it printed as "Booking Price" in the table' : 'Empty by default: enter it only if there is a booking amount'}>
            <Input id="qt-booking" inputMode="decimal" value={v.bookingAmount} onChange={set('bookingAmount')} invalid={!!errors.bookingAmount} />
          </Field>
          <Field label="Referred by" htmlFor="qt-referred" hint="Optional: type the name when someone else asked for it, e.g. the General Manager. Printed on the quotation and shown in the list">
            <Input id="qt-referred" value={v.referredBy} onChange={set('referredBy')} maxLength={120} />
          </Field>
          <Field label="Valid for (days)" htmlFor="qt-valid" error={errors.validDays}>
            <Input id="qt-valid" type="number" min={1} max={60} value={v.validDays} onChange={set('validDays')} />
          </Field>
          {jetour || csm ? (
            <Field label={csm ? 'Delivery time' : 'Tentative delivery period'} htmlFor="qt-delivery" error={errors.deliveryPeriod} hint={csm ? 'e.g. 60 to 90 days: printed as "The vehicle delivery time is ... from the date of Advance Payment Clearing"' : 'e.g. ONE MONTH AFTER FULL PAYMENT. or DECEMBER 26 & JANUARY 27.'}>
              <Input id="qt-delivery" value={v.deliveryPeriod} onChange={set('deliveryPeriod')} />
            </Field>
          ) : (
            <Field label="Tentative delivery (days)" htmlFor="qt-delivery" error={errors.deliveryDays}>
              <Input id="qt-delivery" type="number" min={0} max={365} value={v.deliveryDays} onChange={set('deliveryDays')} />
            </Field>
          )}
          {!csm && (
            <Field label="Payment mode" htmlFor="qt-payment" error={errors.paymentMode}>
              <Input id="qt-payment" value={v.paymentMode} onChange={set('paymentMode')} />
            </Field>
          )}
          {csm && (
            <Field label="Specifications (one per line)" htmlFor="qt-specs" className="sm:col-span-2" error={errors.specs} hint="Printed under the vehicle, e.g. Battery Capacity: 66 kWh. From the price list; you can change it">
              <Textarea id="qt-specs" rows={3} value={v.specs} onChange={set('specs')} placeholder="Battery Capacity: 30.24 kWh, then Maximum Torque (N m): 125" />
            </Field>
          )}
          <Field label={jetour ? 'Note (printed under QUOTATION)' : 'Notes on the quotation'} htmlFor="qt-notes" className="sm:col-span-2">
            <Textarea id="qt-notes" rows={2} value={v.notes} onChange={set('notes')} placeholder={jetour ? '(Limited Stock & Limited Time Offer Price)' : 'e.g. Includes registration and one-year insurance'} />
          </Field>
        </div>
    </Dialog>
  );
}

/** The customer agreed to Paint Protection Film: what is covered and what it costs. */
/** Whose dealerships' models a PPF voucher offers: the PPF team has no lead access, only voucher access. */
const PPF_MODEL_ACCESS = ['sales.ppf.create'];

export function PpfDialog({ lead, dealershipId: dealer, open, onClose, onCreated }: Props) {
  const access = usePermission();
  const ppfTeam = access.can(P.ppfSlots) && !access.can(P.leadsViewAll) && !access.can(P.leadsViewOwn);
  const { user } = useAuth();
  const [referredAsExecutive, setReferredAsExecutive] = useState(false);
  // The price list: the vehicle type, and the add-ons (Nano Cool, Trim Treat, Rain Coat) the customer leaves out.
  const [vehicleType, setVehicleType] = useState('');
  const [leftOut, setLeftOut] = useState<PpfOptional[]>([]);
  const [addOns, setAddOns] = useState<PpfAddOn[]>([]);
  // A car that is not on the model list: its name is typed.
  const [typingModel, setTypingModel] = useState(false);
  const [typedModel, setTypedModel] = useState('');
  const priced = useRef(false);
  const [create, { isLoading: creating }] = useCreateLeadPpfFormMutation();
  const [createStandalone, { isLoading: creatingStandalone }] = useCreateStandalonePpfFormMutation();
  const isLoading = creating || creatingStandalone;
  const dealershipId = lead?.dealershipId ?? dealer ?? 0;
  // Without a lead: the customer's phone and the vehicle written on the voucher.
  const [standalone, setStandalone] = useState({ mobile: '', modelId: '', variant: '', color: '' });
  const { errors, setErrors, run } = useSubmit();
  // The customer as printed on the voucher: name and email from the lead (check them), the address typed.
  const [v, setV] = useState({
    customerName: lead?.prospectName ?? '',
    customerEmail: lead?.email ?? '',
    customerAddress: lead?.customerAddress ?? '',
    salespersonName: '',
    referredBy: '',
    handoverOn: '',
    handoverNote: '',
    customerCnic: lead?.customerCnic ? formatCnic(lead.customerCnic) : '',
    pboNo: '',
    chassisNo: '',
    engineNo: '',
    coverage: 'full_body',
    protectionPackage: '',
    filmBrand: '',
    finish: 'gloss',
    amount: '',
    discount: '',
    extraAmount: '',
    advancePaid: '',
    slotDate: '',
    // 4 working days after the bay day by default; can be changed.
    installationDate: '',
    notes: '',
  });
  // Processing / vehicle received / delivered: the sales order already has these.
  const { data: fromOrder } = useGetLeadOrderVehicleQuery({ id: lead?.id ?? 0 }, { skip: !lead, refetchOnMountOrArgChange: true });
  useEffect(() => {
    if (!fromOrder) return;
    setV((s) => ({ ...s, pboNo: fromOrder.orderNo ?? s.pboNo, chassisNo: fromOrder.chassisNo ?? s.chassisNo, engineNo: fromOrder.engineNo ?? s.engineNo }));
  }, [fromOrder]);
  // Required once the lead has a sales order; before that they may be left blank (the voucher shows the
  // order's numbers as soon as it exists).
  const hasOrder = !!lead?.salesOrderId;
  const locked = { pboNo: !!fromOrder?.orderNo, chassisNo: !!fromOrder?.chassisNo, engineNo: !!fromOrder?.engineNo };
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  // A customer found in the leads / sales orders fills what we know; whatever we do not have stays as typed.
  const fillFrom = (c: FoundCustomer) => {
    setV((s) => ({
      ...s,
      customerName: c.name || s.customerName,
      customerEmail: c.email || s.customerEmail,
      customerAddress: c.address || s.customerAddress,
      customerCnic: c.cnic ? formatCnic(c.cnic) : s.customerCnic,
      pboNo: c.pboNo || s.pboNo,
      chassisNo: c.chassisNo || s.chassisNo,
      engineNo: c.engineNo || s.engineNo,
    }));
    setStandalone((s) => ({ ...s, mobile: digitsOnly(c.mobile) || s.mobile, modelId: c.modelId ? String(c.modelId) : s.modelId, variant: c.variant || s.variant, color: c.color || s.color }));
  };
  // The vehicle type follows the model on the voucher; it can be changed.
  const models = useLeadModelOptions(dealershipId, PPF_MODEL_ACCESS);
  const modelName = lead ? lead.modelName : typingModel ? typedModel : models.find((m) => String(m.value) === standalone.modelId)?.label;
  useEffect(() => setVehicleType(ppfTypeOfModel(modelName)), [modelName]);
  // The price follows the list as soon as the type, package and film are chosen, and is then fixed.
  const listed = PPF_PACKAGES.some((p) => p.value === v.protectionPackage);
  // Nano Cool is left out only of a package that has it (not Gold).
  const chosenFilm = filmOf(v.protectionPackage, v.filmBrand);
  const included = v.coverage === 'full_body' ? chosenFilm : undefined;
  const effectiveOut = leftOut.filter((k) => k !== 'heat' || !!included?.nanoCool);
  const listPrice = ppfListPrice(vehicleType, v.coverage, v.protectionPackage, v.filmBrand, effectiveOut);
  useEffect(() => {
    if (listPrice !== null) {
      priced.current = true;
      setV((s) => ({ ...s, amount: String(listPrice) }));
    } else if (priced.current) {
      priced.current = false;
      setV((s) => ({ ...s, amount: '' }));
    }
  }, [vehicleType, v.coverage, v.protectionPackage, v.filmBrand, effectiveOut.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // A newly chosen package comes with everything in it.
  useEffect(() => setLeftOut([]), [v.protectionPackage, v.filmBrand]);
  const outPrice = (k: PpfOptional) => (vehicleType ? PPF_LEFT_OUT_PRICE[k][vehicleType as PpfVehicleType] : 0);
  const outTotal = effectiveOut.reduce((s, k) => s + outPrice(k), 0);
  // The amount boxes add commas as you type: read the number without them.
  const typed = (s: string) => Number(s.replace(/,/g, '')) || 0;
  const price = typed(v.amount);
  const afterDiscount = Math.max(0, price - typed(v.discount));
  const extraCharged = typed(v.extraAmount);
  const addOnsSum = addOnsTotal(addOns);
  const rupees = (n: number) => `PKR ${n.toLocaleString('en-GB')}`;
  const { data: commission } = useListPpfCommissionQuery({}, { skip: !open, refetchOnMountOrArgChange: true });
  // At today's rates; the ones that count are those of the delivery day.
  const salesCommission = commissionFor(commission?.rates, price, price - afterDiscount);
  const nameOptions = (commission?.names ?? []).map((n) => ({ value: n, label: n }));
  // A name typed again instead of picked from the list.
  const [typedAgain, setTypedAgain] = useState(false);
  // The dealership's own voucher fields (PPF format).
  const { data: format } = useGetDocumentTemplateQuery({ kind: 'ppf', dealershipId }, { skip: !dealershipId });
  const customFields = format?.customFields ?? [];
  const [extra, setExtra] = useState<Record<string, string>>({});

  const submit = () => {
    // PBO, chassis and engine: required once there is a sales order (from the order, or typed here).
    const missing: Record<string, string> = {};
    if (hasOrder && !v.pboNo.trim()) missing.pboNo = 'Enter the PBO / CBO number';
    if (!v.chassisNo.trim()) missing.chassisNo = 'Enter the chassis number';
    if (!v.engineNo.trim()) missing.engineNo = 'Enter the engine number';
    if (!v.customerName.trim()) missing.customerName = 'Enter the customer name';
    if (!/^\S+@\S+\.\S+$/.test(v.customerEmail.trim())) missing.customerEmail = 'Enter a valid email address';
    if (!v.customerAddress.trim()) missing.customerAddress = 'Enter the address';
    if (!isCnicOrNtn(v.customerCnic)) missing.customerCnic = 'Enter a CNIC (13 digits) or an NTN (7 or 8 digits)';
    if (!v.protectionPackage.trim()) missing.protectionPackage = 'Choose the film brand';
    if (!v.coverage.trim()) missing.coverage = 'Choose the coverage';
    if (!v.finish.trim()) missing.finish = 'Choose the finish';
    if (!v.amount.trim()) missing.amount = 'Enter the PPF price';
    if (typedAgain) missing[ppfTeam ? 'salespersonName' : 'referredBy'] = 'This name is already in the list. Select it from the list';
    if (filledAddOns(addOns).some((a) => !a.name || !a.amount)) missing.addOns = 'Give each add-on a name and a price';
    if (!v.slotDate) missing.slotDate = 'Pick the day the car comes to the PPF bay';
    else if (v.installationDate && v.installationDate < v.slotDate) missing.installationDate = 'The estimated delivery date cannot be before the bay day';
    if (!lead && standalone.mobile.replace(/\D/g, '').length < 10) missing.customerMobile = 'Enter a valid phone number, e.g. 03001234567';
    if (!lead && (typingModel ? !typedModel.trim() : !standalone.modelId)) missing.modelId = 'Choose the model, or type it';
    if (Object.keys(missing).length) return setErrors(missing);
    const ppfFormCreate = {
            pboNo: blank(v.pboNo),
            chassisNo: blank(v.chassisNo),
            engineNo: blank(v.engineNo),
            customerName: v.customerName.trim(),
            customerEmail: v.customerEmail.trim(),
            customerAddress: v.customerAddress.trim(),
            customerCnic: v.customerCnic.trim(),
            salespersonName: blank(v.salespersonName),
            referredBy: blank(v.referredBy),
            referredAsExecutive: !ppfTeam && referredAsExecutive && !!v.referredBy.trim(),
            handoverOn: v.handoverOn || null,
            handoverNote: blank(v.handoverNote),
            coverage: v.coverage as 'full_body',
            protectionPackage: v.protectionPackage as 'nenotek_prime',
            filmBrand: blank(v.filmBrand),
            // Printed with the package.
            coverageDetails: included ? leftOutText(effectiveOut) : null,
            warrantyYears: v.coverage === 'full_body' ? (chosenFilm?.years ?? null) : null,
            finish: v.finish as 'gloss',
            amount: v.amount.trim(),
            discount: v.discount.trim() || '0',
            extraAmount: v.extraAmount.trim() || '0',
            addOns: filledAddOns(addOns),
            advancePaid: v.advancePaid.trim() || '0',
            // The bay day: booked for everyone with the voucher; the estimated delivery date follows 4 working days later.
            slotDate: v.slotDate,
            installationDate: v.installationDate || undefined,
            notes: blank(v.notes),
            extraFields: extra,
          };
    return run(
      () =>
        lead
          ? create({ id: lead.id, ppfFormCreate }).unwrap()
          : createStandalone({
              standalonePpfCreate: {
                ...ppfFormCreate,
                dealershipId,
                customerMobile: standalone.mobile,
                ...(typingModel ? { modelName: typedModel.trim() } : { modelId: Number(standalone.modelId) }),
                variant: blank(standalone.variant),
                color: blank(standalone.color),
              },
            }).unwrap(),
      onCreated,
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={lead ? `New PPF voucher — ${lead.prospectName}` : 'New PPF voucher'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={submit}>
            Save &amp; preview
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {!lead && (
          <div className="sm:col-span-2">
            <CustomerSearch dealershipId={dealershipId} onPick={fillFrom} />
          </div>
        )}
        {!lead && (
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 sm:col-span-2">
            A PPF voucher without a lead (e.g. a customer who bought the car elsewhere): write the customer's and the vehicle's details. It is not added to the leads list.
          </p>
        )}
        <Field label="Customer name" htmlFor="ppf-name" required error={errors.customerName} hint={lead ? 'From the lead; correct it if needed' : undefined}>
          <Input id="ppf-name" value={v.customerName} onChange={set('customerName')} invalid={!!errors.customerName} />
        </Field>
        <Field label="Email" htmlFor="ppf-email" required error={errors.customerEmail}>
          <Input id="ppf-email" type="email" value={v.customerEmail} onChange={set('customerEmail')} invalid={!!errors.customerEmail} placeholder="customer@example.com" />
        </Field>
        <Field label="CNIC / NTN" htmlFor="ppf-cnic" required error={errors.customerCnic} hint="CNIC: 13 digits. NTN: 7 or 8 digits">
          <Input id="ppf-cnic" inputMode="numeric" value={v.customerCnic} onChange={(e) => setV((s) => ({ ...s, customerCnic: e.target.value.replace(/\D/g, '').length > 8 ? maskCnic(e.target.value) : e.target.value.replace(/[^\d-]/g, '') }))} invalid={!!errors.customerCnic} placeholder="61101-1234567-1 or 1234567-8" />
        </Field>
        <Field label="Address" htmlFor="ppf-address" required className="sm:col-span-2" error={errors.customerAddress}>
          <Input id="ppf-address" value={v.customerAddress} onChange={set('customerAddress')} invalid={!!errors.customerAddress} placeholder="House, street, sector, city" />
        </Field>
        {lead ? (
          <p className="text-sm text-slate-500 sm:col-span-2">Phone: {lead.prospectMobile} (from the lead)</p>
        ) : (
          <>
            <Field label="Phone" htmlFor="ppf-phone" required error={errors.customerMobile} hint={PHONE_HINT}>
              <Input id="ppf-phone" type="tel" inputMode="tel" maxLength={16} placeholder="03001234567" value={standalone.mobile} onChange={(e) => setStandalone((s) => ({ ...s, mobile: digitsOnly(e.target.value) }))} invalid={!!errors.customerMobile} />
            </Field>
            <Field label="Model" htmlFor="ppf-model" required error={errors.modelId}>
              <div className="space-y-2">
                <Select
                  id="ppf-model"
                  value={typingModel ? 'other' : standalone.modelId}
                  invalid={!!errors.modelId && !typingModel}
                  onChange={(e) => {
                    const other = e.target.value === 'other';
                    setTypingModel(other);
                    setStandalone((s) => ({ ...s, modelId: other ? '' : e.target.value }));
                  }}
                >
                  <option value="">Select…</option>
                  {models.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                  <option value="other">Other (type it)</option>
                </Select>
                {typingModel && <Input aria-label="Car name" value={typedModel} maxLength={80} onChange={(e) => setTypedModel(e.target.value)} invalid={!!errors.modelId} placeholder="Type the car, e.g. Toyota Corolla" />}
              </div>
            </Field>
            <Field label="Variant" htmlFor="ppf-variant">
              {typingModel ? (
                <Input id="ppf-variant" value={standalone.variant} maxLength={70} onChange={(e) => setStandalone((s) => ({ ...s, variant: e.target.value }))} />
              ) : (
              <VariantPicker
                id="ppf-variant"
                value={standalone.variant}
                onChange={(variant) => setStandalone((s) => ({ ...s, variant }))}
                modelId={Number(standalone.modelId) || null}
                dealershipId={dealershipId}
                printedOn="voucher"
              />
              )}
            </Field>
            <Field label="Colour" htmlFor="ppf-color">
              <ColorSelect id="ppf-color" value={standalone.color} onChange={(color) => setStandalone((s) => ({ ...s, color }))} modelId={standalone.modelId} modelName={standalone.variant} dealershipId={dealershipId} access={PPF_MODEL_ACCESS} allowOther />
            </Field>
          </>
        )}
        <p className="text-sm text-slate-600 sm:col-span-2">
          {!lead
            ? 'Chassis and engine numbers are required; fill in the PBO / CBO if you have it.'
            : fromOrder?.orderNo
            ? 'PBO, chassis and engine are taken from the sales order; enter anything the order does not have yet.'
            : 'No sales order yet: fill in the PBO / CBO, chassis and engine if you have them. Otherwise leave them blank; the voucher shows the order’s numbers once it is raised.'}
        </p>
        <Field label="PBO / CBO no." htmlFor="ppf-pbo" required={hasOrder} error={errors.pboNo} hint={locked.pboNo ? 'From the sales order' : undefined}>
          <Input id="ppf-pbo" value={v.pboNo} onChange={set('pboNo')} readOnly={locked.pboNo} invalid={!!errors.pboNo} className={locked.pboNo ? 'bg-slate-50' : undefined} />
        </Field>
        <Field label="Chassis" htmlFor="ppf-chassis" required error={errors.chassisNo} hint={locked.chassisNo ? 'From the sales order' : undefined}>
          <Input id="ppf-chassis" value={v.chassisNo} onChange={set('chassisNo')} readOnly={locked.chassisNo} invalid={!!errors.chassisNo} className={locked.chassisNo ? 'bg-slate-50' : undefined} />
        </Field>
        <Field label="Engine" htmlFor="ppf-engine" required error={errors.engineNo} hint={locked.engineNo ? 'From the sales order' : undefined}>
          <Input id="ppf-engine" value={v.engineNo} onChange={set('engineNo')} readOnly={locked.engineNo} invalid={!!errors.engineNo} className={locked.engineNo ? 'bg-slate-50' : undefined} />
        </Field>
        {customFields.map((name, i) => (
          <Field key={name} label={name} htmlFor={`ppf-extra-${i}`}>
            <Input id={`ppf-extra-${i}`} value={extra[name] ?? ''} onChange={(e) => setExtra((x) => ({ ...x, [name]: e.target.value }))} />
          </Field>
        ))}
        <Field label="Coverage" htmlFor="ppf-coverage" required error={errors.coverage}>
          <SelectOrType id="ppf-coverage" value={v.coverage} onChange={(coverage) => setV((s) => ({ ...s, coverage }))} options={PPF_COVERAGES} invalid={!!errors.coverage} typePlaceholder="Type the coverage" />
        </Field>
        <Field label="Finish" htmlFor="ppf-finish" error={errors.finish}>
          <SelectOrType id="ppf-finish" value={v.finish} onChange={(finish) => setV((s) => ({ ...s, finish }))} options={PPF_FINISHES} invalid={!!errors.finish} typePlaceholder="Type the finish" maxLength={40} />
        </Field>
        <Field label="Vehicle type" htmlFor="ppf-type" hint={ppfTypeOfModel(modelName) ? `Set from the model (${modelName})` : 'From the price list: chooses the price'}>
          <Select id="ppf-type" disabled={!!ppfTypeOfModel(modelName)} value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
            <option value="">Choose the vehicle type…</option>
            {PPF_VEHICLE_TYPES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Film brand" htmlFor="ppf-package" required error={errors.protectionPackage}>
          <SelectOrType
            id="ppf-package"
            value={v.protectionPackage}
            onChange={(protectionPackage) => setV((s) => ({ ...s, protectionPackage, filmBrand: PPF_PACKAGES.some((p) => p.value === protectionPackage) ? '' : s.filmBrand }))}
            options={PPF_PACKAGES}
            invalid={!!errors.protectionPackage}
            placeholder="Choose the film brand…"
            otherLabel="Custom (type it)"
            typePlaceholder="Type the film brand"
            maxLength={200}
          />
        </Field>
        <Field label="Protection package" htmlFor="ppf-brand" hint={chosenFilm ? `${chosenFilm.years} years warranty` : undefined}>
          <SelectOrType
            // A new package starts its film list afresh.
            key={listed ? v.protectionPackage : 'typed'}
            id="ppf-brand"
            value={v.filmBrand}
            onChange={(filmBrand) => setV((s) => ({ ...s, filmBrand, finish: filmOf(s.protectionPackage, filmBrand)?.finish ?? s.finish }))}
            options={(v.protectionPackage === 'nenotek_prime' || v.protectionPackage === 'proskin_platinum' ? PPF_FILMS[v.protectionPackage] : Object.values(PPF_FILMS).flat()).map((f) => ({ value: f.name, label: f.name }))}
            placeholder="Choose the package…"
            typePlaceholder="Type the package"
          />
        </Field>
        {included && (
          <fieldset className="sm:col-span-2">
            <legend className="mb-1 text-sm font-medium text-slate-700">Included in this package</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PPF_INCLUDED.map((name) => (
                <Checkbox key={name} label={name} checked disabled readOnly />
              ))}
              {PPF_OPTIONAL.map((o) =>
                o.key === 'heat' && !included.nanoCool ? (
                  <Checkbox key={o.key} label={`${o.label}: not in Gold`} checked={false} disabled readOnly />
                ) : (
                  <Checkbox
                    key={o.key}
                    label={outPrice(o.key) ? `${o.label} (${rupees(outPrice(o.key))})` : o.label}
                    checked={!leftOut.includes(o.key)}
                    onChange={(e) => setLeftOut((s) => (e.target.checked ? s.filter((k) => k !== o.key) : [...s, o.key]))}
                  />
                ),
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {outTotal ? `Left out: ${rupees(outTotal)} taken off the price` : 'Untick what the customer does not want: its price comes off the package'}
            </p>
          </fieldset>
        )}
        <Field label="Price (PKR)" htmlFor="ppf-amount" required error={errors.amount} hint={listPrice === null ? 'Before discount' : outTotal ? `Fixed: price list less ${rupees(outTotal)} for what is left out` : 'Fixed by the price list. Use Discount or Extra above price'}>
          <Input id="ppf-amount" inputMode="decimal" readOnly={listPrice !== null} className={listPrice !== null ? 'bg-slate-100' : undefined} value={v.amount} onChange={set('amount')} invalid={!!errors.amount} placeholder="e.g. 350000" />
        </Field>
        <Field label="Discount (PKR)" htmlFor="ppf-discount" error={errors.discount}>
          <Input id="ppf-discount" inputMode="decimal" value={v.discount} onChange={set('discount')} invalid={!!errors.discount} placeholder="0" />
        </Field>
        <Field label="Extra above price (PKR)" htmlFor="ppf-extra-amount" error={errors.extraAmount} hint="Sold higher than the price? Printed on the voucher">
          <Input id="ppf-extra-amount" inputMode="decimal" value={v.extraAmount} onChange={set('extraAmount')} invalid={!!errors.extraAmount} placeholder="0" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Add-ons" htmlFor="ppf-add-ons" error={errors.addOns}>
            <PpfAddOnsInput id="ppf-add-ons" value={addOns} onChange={setAddOns} />
          </Field>
        </div>
        {price > 0 && (
          <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 sm:col-span-2">
            <span>
              Total price <b>{rupees(price)}</b>
            </span>
            <span>
              Discount <b>{rupees(price - afterDiscount)}</b>
            </span>
            {extraCharged > 0 && (
              <span>
                Extra <b>{rupees(extraCharged)}</b>
              </span>
            )}
            {addOnsSum > 0 && (
              <span>
                Add-ons <b>{rupees(addOnsSum)}</b>
              </span>
            )}
            <span className="text-emerald-700">
              Customer pays <b>{rupees(afterDiscount + extraCharged + addOnsSum)}</b>
            </span>
            {salesCommission !== null && (
              <span className="text-slate-600">
                Sales commission <b>{rupees(salesCommission)}</b>
              </span>
            )}
            <span className="w-full text-xs text-amber-800">{PPF_COMMISSION_CLAUSE}</span>
          </div>
        )}
        <Field label="Paid (PKR)" htmlFor="ppf-advance" error={errors.advancePaid} hint="What the customer pays now; add the rest later with Add payment">
          <Input id="ppf-advance" inputMode="decimal" value={v.advancePaid} onChange={set('advancePaid')} invalid={!!errors.advancePaid} placeholder="0" />
        </Field>
        <Field label="Customer hands over the car on" htmlFor="ppf-handover" hint="When the customer will bring the car (for information)">
          <Input id="ppf-handover" type="date" value={v.handoverOn} onChange={set('handoverOn')} />
        </Field>
        <Field label="Hand-over details" htmlFor="ppf-handover-note">
          <Input id="ppf-handover-note" value={v.handoverNote} onChange={set('handoverNote')} maxLength={500} placeholder="e.g. after 2 weeks, in the evening" />
        </Field>
        {ppfTeam ? (
          <Field label="Sales executive (referred by)" error={errors.salespersonName} htmlFor="ppf-salesperson" className="sm:col-span-2" hint="Who sold it: printed as Sales Executive, and the commission goes to this name">
            <SelectOrType
              id="ppf-salesperson"
              value={v.salespersonName}
              onChange={(salespersonName) => setV((s) => ({ ...s, salespersonName }))}
              options={nameOptions}
              upper
              onDuplicate={setTypedAgain}
              placeholder="Choose the salesperson…"
              typePlaceholder="Salesperson's name"
              maxLength={120}
            />
          </Field>
        ) : (
          <>
            <Field label="Sales executive" htmlFor="ppf-salesperson" hint="Printed on the voucher">
              <Input id="ppf-salesperson" value={(referredAsExecutive && v.referredBy.trim() ? v.referredBy.trim() : (user?.fullName ?? '')).toUpperCase()} readOnly disabled />
            </Field>
            <Field label="Referred by" error={errors.referredBy} htmlFor="ppf-referred" hint="Optional, e.g. Shaban, Sir Tahir">
              <SelectOrType id="ppf-referred" value={v.referredBy} onChange={(referredBy) => setV((s) => ({ ...s, referredBy }))} options={nameOptions} upper onDuplicate={setTypedAgain} placeholder="No one" typePlaceholder="Who referred the customer" maxLength={120} />
              <div className="mt-2">
                <Checkbox label="Show this name as the Sales Executive" checked={referredAsExecutive && !!v.referredBy.trim()} disabled={!v.referredBy.trim()} onChange={(e) => setReferredAsExecutive(e.target.checked)} />
              </div>
            </Field>
          </>
        )}
        <Field label="PPF bay day" htmlFor="ppf-slot" required className="sm:col-span-2" hint="One car starts per day, shared by Hyundai, Jetour and CSM. A booked day is taken for everyone; the estimated delivery date is set 4 working days after the day you pick.">
          <PpfSlotPicker team={access.can(P.ppfSlots)} dealershipId={dealershipId} value={v.slotDate} onChange={(slotDate, estimateDate) => setV((s) => ({ ...s, slotDate, installationDate: slotDate ? (estimateDate ?? s.installationDate) : '' }))} error={errors.slotDate} />
        </Field>
        <Field label="Estimated delivery date" htmlFor="ppf-delivery" error={errors.installationDate} hint="Set to 4 working days after the bay day. Change it if the car will be ready on another day">
          <Input id="ppf-delivery" type="date" value={v.installationDate} min={v.slotDate || undefined} disabled={!v.slotDate} onChange={set('installationDate')} invalid={!!errors.installationDate} />
        </Field>
        <Field label="Notes" htmlFor="ppf-notes" className="sm:col-span-2">
          <Textarea id="ppf-notes" rows={2} value={v.notes} onChange={set('notes')} />
        </Field>
      </div>
    </Dialog>
  );
}
