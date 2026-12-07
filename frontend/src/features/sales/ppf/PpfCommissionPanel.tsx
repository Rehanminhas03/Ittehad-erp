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
    <Panel title={`Salespeople's commission, ${monthName(month)}`} subtitle="On the PPF each one sold" to="/sales/ppf-commission" toLabel="Every voucher">
      {!data?.people.length ? (
        <p className="text-sm text-slate-500">No PPF sold yet this month.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {data.people.map((p) => (
            <li key={p.name ?? ''} className="flex justify-between gap-3 py-1.5">
              <span>
                {p.name ?? 'No salesperson entered'} <span className="text-slate-500">· {p.vouchers.length} PPF</span>
              </span>
              <span className="font-semibold tabular-nums">{p.name ? formatMoney(p.commission) : '—'}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
