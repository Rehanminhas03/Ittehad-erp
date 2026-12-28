import { karachiToday } from '@/shared/components';
import { formatMoney } from '@/shared/lib';
import { Panel } from '../dashboard/components';
import { useListPpfCommissionQuery } from '../salesApi';
import { monthName } from '../commission/months';

/** This month's PPF commission, one line per salesperson. */
export function PpfCommissionPanel() {
  const month = karachiToday().slice(0, 7);
  const { data } = useListPpfCommissionQuery({ month }, { refetchOnMountOrArgChange: true });
  return (
    <Panel title={`Salespeople's commission, ${monthName(month)}`} subtitle="Earned when the car is delivered to the customer; the rest is pending" to="/sales/ppf-commission" toLabel="Every voucher">
      {!data?.people.length ? (
        <p className="text-sm text-slate-500">No commission yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {data.people.map((p) => (
            <li key={p.key} className="flex justify-between gap-3 py-1.5">
              <span>
                {p.name ?? 'No salesperson entered'} <span className="text-slate-500">· {p.vouchers.length} earned, {p.pending.length} pending</span>
              </span>
              <span className="text-right tabular-nums">
                <b>{p.name ? formatMoney(p.commission) : '—'}</b>
                {Number(p.unpaid) > 0 && <span className="block text-xs text-red-700">{formatMoney(p.unpaid)} unpaid</span>}
                {p.name && p.pending.length > 0 && <span className="block text-xs text-amber-700">{formatMoney(p.pendingCommission)} pending</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
