import { Link } from 'react-router';
import { Badge, Spinner } from '@/shared/components/ui';
import { type SalesToday, useGetSalesTodayQuery } from '../salesApi';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-PK', { timeZone: 'Asia/Karachi', hour: 'numeric', minute: '2-digit', hour12: true });

type Appt = SalesToday['appointmentsToday'][number];

function Appointments({ title, rows, empty }: { title: string; rows: Appt[]; empty: string }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
        {title} <Badge tone={rows.length ? 'amber' : 'gray'}>{rows.length}</Badge>
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((a) => (
            <li key={a.leadId}>
              <Link to={`/sales/leads/${a.leadId}`} className="flex flex-wrap items-baseline gap-x-2 rounded-lg px-2 py-1 text-sm hover:bg-white/70">
                <span className="w-16 shrink-0 font-semibold tabular-nums text-brand-700">{time(a.at)}</span>
                <span className="font-medium text-slate-900">{a.customerName}</span>
                {a.note && <span className="text-slate-600">· {a.note}</span>}
                {a.salespersonName && <span className="text-xs text-slate-500">· {a.salespersonName}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Today at a glance (top of the dashboard): customer appointments for today and tomorrow, so the Manager /
 * Assistant Manager see the day in the morning. Each row opens the lead. (Cars are not scheduled: see Deliveries.)
 */
export function TodayPanel() {
  const { data, isLoading } = useGetSalesTodayQuery({}, { pollingInterval: 5 * 60_000 });
  if (isLoading || !data) {
    return (
      <div className="surface flex justify-center p-3">
        <Spinner className="size-5 text-slate-400" />
      </div>
    );
  }
  return (
    <section className="surface p-3" aria-label="Today at a glance">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Today at a glance</h2>
        <span className="text-sm text-slate-500">{new Date(`${data.today}T12:00:00+05:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Appointments title="Appointments today" rows={data.appointmentsToday} empty="No appointments today." />
        <Appointments title="Appointments tomorrow" rows={data.appointmentsTomorrow} empty="None yet for tomorrow." />
      </div>
    </section>
  );
}
