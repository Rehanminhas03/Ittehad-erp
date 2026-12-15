import { useMemo, useState } from 'react';
import { Button, ErrorState, Input, PageHeader, Select, Spinner } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { apiErrorMessage } from '@/shared/lib';
import { P } from '../../permissions';
import { useOrderIntakeQuery } from '../../salesApi';
import { buildSheet, dash, groups, numCols, SUB, sheetPdf, sheetXlsx } from './intakeSheet';

type Mode = 'daily' | 'monthly' | 'custom';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const lastOfMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number) as [number, number];
  return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`;
};

/**
 * Order intake report (Sales Admin, Managers), laid out like the dealership's "DAILY INTAKE ORDER / BALANCE PAYMENT REPORT":
 * per variant, the cars booked on each day, the order intake and the balance payments of the period. Today by default;
 * a month day by day, or chosen dates. Download as Excel or PDF.
 */
export default function OrderIntakeReportPage() {
  const perm = usePermission();
  const toast = useToast();
  const dealerships = perm.dealershipsFor(P.ordersViewAll);
  const [dealershipId, setDealershipId] = useState<number | undefined>(dealerships[0]?.id);
  const [mode, setMode] = useState<Mode>('daily');
  const [day, setDay] = useState(today());
  const [month, setMonth] = useState(today().slice(0, 7));
  const [custom, setCustom] = useState({ from: `${today().slice(0, 8)}01`, to: today() });
  const period =
    mode === 'daily' ? { from: day, to: day } : mode === 'monthly' ? { from: `${month}-01`, to: lastOfMonth(month) < today() ? lastOfMonth(month) : today() } : custom;
  const valid = !!period.from && !!period.to && period.from <= period.to && !!dealershipId;
  const { data, isLoading, isFetching, error, refetch } = useOrderIntakeQuery({ dealershipId: dealershipId ?? 0, from: period.from, to: period.to }, { skip: !valid });
  const sheet = useMemo(() => (data ? buildSheet(data, mode) : null), [data, mode]);
  const cols = sheet ? numCols(sheet) : [];
  const span = 3 + cols.length;
  const amount = data ? data.rows.reduce((s, r) => s + r.balanceAmount, 0) : 0;
  const [busy, setBusy] = useState<'xlsx' | 'pdf' | null>(null);
  const file = (sheet ? `${sheet.heading} ${sheet.title}` : 'Order intake report').replace(/[\\/:*?"<>|]/g, '-');

  const download = async (as: 'xlsx' | 'pdf') => {
    if (!sheet) return;
    setBusy(as);
    try {
      if (as === 'xlsx') {
        const blob = await sheetXlsx(sheet);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${file}.xlsx`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } else (await sheetPdf(sheet)).save(`${file}.pdf`);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };

  const th = 'border border-slate-900 bg-[#4A90D9] px-2 py-1.5 text-center font-mono text-sm font-bold whitespace-nowrap text-slate-900';
  const td = 'border border-slate-900 px-2 py-1 text-center font-mono text-sm whitespace-nowrap';
  const tot = 'border border-slate-900 bg-[#B8CCE4] px-2 py-1 text-center font-mono text-sm font-bold';

  return (
    <div>
      <PageHeader
        title="Order intake report"
        subtitle="Cars booked per variant on each day, with the order intake and the balance payments: today, a month day by day, or chosen dates."
        actions={
          <>
            <Button size="sm" variant="secondary" loading={busy === 'xlsx'} disabled={!sheet} onClick={() => void download('xlsx')}>
              Download Excel
            </Button>
            <Button size="sm" loading={busy === 'pdf'} disabled={!sheet} onClick={() => void download('pdf')}>
              Download PDF
            </Button>
          </>
        }
      />
      <div className="surface relative z-20 mb-3 flex flex-wrap items-center gap-2 p-3">
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="tablist" aria-label="Report">
          {(
            [
              ['daily', 'Daily report'],
              ['monthly', 'Monthly (day by day)'],
              ['custom', 'Custom dates'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              onClick={() => setMode(k)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${mode === k ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === 'daily' && (
          <>
            <Input type="date" value={day} max={today()} onChange={(e) => setDay(e.target.value)} className="!w-auto" aria-label="Day" />
            {day !== today() && (
              <Button size="sm" variant="secondary" onClick={() => setDay(today())}>
                Today
              </Button>
            )}
          </>
        )}
        {mode === 'monthly' && <Input type="month" value={month} max={today().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} className="!w-auto" aria-label="Month" />}
        {mode === 'custom' && (
          <>
            <Input type="date" value={custom.from} max={today()} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="!w-auto" aria-label="From" />
            <span className="text-sm text-slate-500">to</span>
            <Input type="date" value={custom.to} max={today()} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="!w-auto" aria-label="To" />
          </>
        )}
        {dealerships.length > 1 && (
          <Select value={dealershipId ?? ''} onChange={(e) => setDealershipId(Number(e.target.value))} className="!w-auto min-w-44" aria-label="Dealership">
            {dealerships.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        )}
        {isFetching && <Spinner className="size-4 text-slate-400" />}
      </div>

      {!valid ? (
        <p className="surface p-8 text-center text-sm text-slate-500">Choose the dates: the first day must come before the last.</p>
      ) : error ? (
        <ErrorState message={apiErrorMessage(error)} onRetry={refetch} />
      ) : isLoading || !sheet ? (
        <div className="flex justify-center py-12">
          <Spinner className="size-6 text-slate-400" />
        </div>
      ) : (
        <>
          <div className="surface overflow-x-auto bg-white p-3">
            <table className="border-collapse text-slate-900" style={{ minWidth: '100%' }}>
              <thead>
                <tr>
                  <th colSpan={span} className="border border-slate-900 bg-[#B8CCE4] px-3 py-2 text-center text-2xl font-bold">
                    {sheet.heading}
                  </th>
                </tr>
                <tr>
                  <th colSpan={span} className="border border-slate-900 bg-[#B8CCE4] px-3 py-2 text-center text-xl font-bold">
                    {sheet.title}
                  </th>
                </tr>
                <tr>
                  {['Sr#', 'Vehicle', 'Variants'].map((h) => (
                    <th key={h} rowSpan={2} className={th}>
                      {h}
                    </th>
                  ))}
                  {groups(sheet).map((g) => (
                    <th key={g} colSpan={2} className={th}>
                      {g}
                    </th>
                  ))}
                </tr>
                <tr>
                  {cols.map((c, i) => (
                    <th key={i} className={`${th} !px-1 !text-[10px] leading-tight !whitespace-normal`} style={{ minWidth: 64 }}>
                      {SUB[c.kind]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map((r, k) => (
                  <tr key={r.sr}>
                    <td className={td}>{r.sr}</td>
                    {k === 0 && (
                      <td rowSpan={sheet.rows.length} className={`${td} font-bold`}>
                        {sheet.brand}
                      </td>
                    )}
                    <td className={`${td} text-left`}>{r.variant}</td>
                    {cols.map((c, i) => (
                      <td key={i} title={`${c.group} · ${SUB[c.kind]}`} className={`${td} ${c.group !== 'TOTAL' && c.value(r) ? 'text-[#2F6EBA]' : ''} ${c.group === 'TOTAL' ? 'font-bold' : ''}`}>
                        {dash(c.value(r))}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className={tot} />
                  <td className={tot} />
                  <td className={tot}>TOTAL</td>
                  {cols.map((c, i) => (
                    <td key={i} className={tot}>
                      {c.value(sheet.total)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Under each date: ORDER INTAKE counts the cars booked that day (cancelled orders left out) and BALANCE PAYMENT the orders whose balance payment was received that day.
            Sundays are left out unless something came in that day.{amount ? ` Balance payments received in the period: Rs ${amount.toLocaleString('en-PK')}.` : ''}
          </p>
        </>
      )}
    </div>
  );
}
