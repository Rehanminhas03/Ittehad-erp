import type { EmiTerms } from '../salesApi';

/** The figures shared by a plan and an EMI order's terms. */
type Terms = Pick<
  EmiTerms,
  | 'months'
  | 'exDealershipPrice'
  | 'downPaymentPct'
  | 'advanceAmount'
  | 'wht'
  | 'freight'
  | 'adminCharges'
  | 'monthlyInstallment'
  | 'deferredAmount'
  | 'vehicleInsurance'
  | 'trackerCharges'
  | 'insuranceGuarantee'
  | 'cashMargin'
  | 'downPaymentTotal'
  | 'carTotal'
  | 'tplInsuranceTotal'
  | 'tplGuaranteeTotal'
  | 'lastInstallment'
>;

export const rs = (n: number | null | undefined) => `Rs ${Math.round(Number(n ?? 0)).toLocaleString('en-PK')}`;

/** "24 months · Rs 172,896 / month · down payment Rs 4,674,500" */
export const emiPlanLabel = (p: Pick<Terms, 'months' | 'monthlyInstallment' | 'downPaymentTotal' | 'downPaymentPct'>) =>
  `${p.months} months · ${rs(p.monthlyInstallment)} / month · down payment ${rs(p.downPaymentTotal)} (${Number(p.downPaymentPct)}%)`;

/** The payee and the step of each EMI payment (as on the Easy Drive plan). */
export const EMI_STEPS = {
  down: { step: 'Step 1', title: 'Down payment', payee: 'United Motors (PVT) LTD., NTN # 7154939-2' },
  tpl_insurance: { step: 'Step 3', title: 'Vehicle insurance & tracker', payee: 'TPL Insurance Limited WTO PTF' },
  tpl_guarantee: { step: 'Step 4', title: 'Guarantee & security', payee: 'TPL Insurance Limited' },
} as const;

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between border-t border-slate-200 pt-1 font-semibold text-slate-900' : 'flex justify-between text-slate-600'}>
      <span>{label}</span>
      <span className="tabular-nums">{rs(value)}</span>
    </div>
  );
}

/** The plan's breakdown: the down payment, the two TPL pay orders and the cheques. */
export function EmiPlanSummary({ terms: t }: { terms: Terms }) {
  return (
    <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
      <div className="space-y-1 rounded-xl bg-brand-50/60 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-800">
          {EMI_STEPS.down.step} · {EMI_STEPS.down.title}
        </p>
        <p className="text-xs text-slate-500">Pay order to {EMI_STEPS.down.payee}</p>
        <Line label={`Advance (${Number(t.downPaymentPct)}%)`} value={t.advanceAmount} />
        <Line label="WHT" value={t.wht} />
        <Line label="Freight" value={t.freight} />
        <Line label="Admin charges" value={t.adminCharges} />
        <Line label="Total down payment" value={t.downPaymentTotal} strong />
      </div>
      <div className="space-y-1 rounded-xl bg-slate-50 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">Steps 3 and 4 · TPL pay orders</p>
        <p className="text-xs text-slate-500">{EMI_STEPS.tpl_insurance.payee}</p>
        <Line label="Vehicle insurance" value={t.vehicleInsurance} />
        <Line label="Tracker" value={t.trackerCharges} />
        <Line label="Step 3 total" value={t.tplInsuranceTotal} strong />
        <p className="pt-1 text-xs text-slate-500">{EMI_STEPS.tpl_guarantee.payee}</p>
        <Line label="Insurance guarantee" value={t.insuranceGuarantee} />
        <Line label="Cash margin" value={t.cashMargin} />
        <Line label="Step 4 total" value={t.tplGuaranteeTotal} strong />
      </div>
      <div className="space-y-1 rounded-xl bg-emerald-50/60 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Instalments · {t.months} cheques</p>
        <Line label="Monthly instalment" value={t.monthlyInstallment} />
        {Math.round(t.lastInstallment) !== Math.round(t.monthlyInstallment) && <Line label={`Last cheque (no. ${t.months})`} value={t.lastInstallment} />}
        <Line label="Deferred amount" value={t.deferredAmount} strong />
        <div className="mt-2 rounded-lg bg-white/70 p-2">
          <Line label="Car total (down payment + instalments)" value={t.carTotal} strong />
          <p className="mt-1 text-xs text-slate-500">Ex-dealership price {rs(t.exDealershipPrice)}. The TPL pay orders are kept apart from the order total.</p>
        </div>
      </div>
    </div>
  );
}
