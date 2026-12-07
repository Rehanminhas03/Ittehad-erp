import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { DashboardWidget } from '@/shared/components';
import { PageHeader, Spinner } from '@/shared/components/ui';
import { useAppSelector, useAuth, usePermission } from '@/shared/hooks';
import { cn } from '@/shared/lib';
import { PeriodPicker, type PeriodValue } from '../../components/PeriodPicker';
import { changeLabel } from '../../components/ReportDashboard/ReportDashboard';
import { WIDGETS } from '../../config/widgets';
import { formatValue } from '../../lib/format';
import { presetRange, type PeriodPreset } from '../../lib/period';
import { P } from '../../permissions';
import { type GetDashboardApiResponse, useGetDashboardQuery } from '../../reportsApi';

type Dash = GetDashboardApiResponse;

/** The reports at the end of the page (each shown when the person may open it). */
const REPORTS: { title: string; text: string; to: string; any: string[] }[] = [
  { title: 'All reports', text: 'Bookings, delivered cars, invoices and stock sheets, with Excel and PDF.', to: '/sales/reports', any: ['sales.orders.view_all', 'sales.stock.view'] },
  { title: 'Commission', text: 'What is earned on each car when its invoice is received, month by month, and what is received.', to: '/sales/commission', any: ['sales.commission.view'] },
  { title: 'Delivery report', text: 'Cars delivered by model and dealership, with the average days to deliver.', to: '/sales/delivery-report', any: ['sales.deliveries.view_all'] },
  { title: 'Leads report', text: 'Every lead with its follow-ups, social media and salespeople.', to: '/sales/leads-report', any: ['sales.leads.view_all'] },
  { title: 'Track record', text: 'Each salesperson’s monthly conversions, cars and PPF sales.', to: '/sales/track-record', any: ['sales.reports.view'] },
  { title: 'Team report', text: 'Leads, walk-ins, conversions and orders per person and per day.', to: '/sales/team', any: ['sales.reports.view'] },
  { title: 'Service visits', text: 'Cars checked in, in the workshop and handed back.', to: '/service/visits', any: ['service.visits.view'] },
  { title: 'Parts reports', text: 'Stock value, receipts, issues and the most used parts.', to: '/parts/reports', any: ['parts.receipts.view'] },
  { title: 'Receivables', text: 'What customers owe, by age.', to: '/accounts/reports/receivables', any: ['accounts.reports.view'] },
  { title: 'Trial balance', text: 'The books of the accounting entities.', to: '/accounts/reports/trial-balance', any: ['accounts.reports.view'] },
];

/** A section of the page: a coloured bar, its title, and what goes in it. */
function Section({ id, title, accent, children }: { id: string; title: string; accent: string; children: ReactNode }) {
  return (
    <section id={id} className="mb-8 scroll-mt-24">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
        <span className={cn('h-5 w-1.5 rounded-full', accent)} />
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

/** Figure cards, in the order of `keys` (those the dashboard has). */
function Cards({ d, keys }: { d: Dash | undefined; keys: string[] }) {
  if (!d) return <Spinner className="size-5 text-slate-400" />;
  const list = keys.flatMap((k) => d.metrics.filter((m) => m.key === k));
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
      {list.map((m) => (
        <DashboardWidget key={m.key} kind="kpi" title={m.label} value={formatValue(m.value, m.format)} hint={[m.hint, changeLabel(m)].filter(Boolean).join(' · ') || undefined} to={m.to ?? undefined} />
      ))}
    </div>
  );
}

/** Vertical bars for a trend (a month each): the figure above, the label below. */
function ColumnChart({ title, data, format, to }: { title: string; data: { label: string; value: number }[]; format: (v: number) => string; to?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const body = (
    <>
      <h3 className="mb-3 text-xs font-medium tracking-wide text-slate-500">{title}</h3>
      <div className="flex h-44 items-end gap-2">
        {data.map((d) => (
          <div key={d.label} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center">
            <span className="mb-1 truncate text-[11px] font-medium text-slate-700 tabular-nums">{d.value ? format(d.value) : ''}</span>
            <div className="w-full rounded-t-md bg-gradient-to-t from-brand-600 to-brand-400" style={{ height: `${Math.max(2, (d.value / max) * 78)}%` }} title={`${d.label}: ${format(d.value)}`} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2">
        {data.map((d) => (
          <span key={d.label} className="min-w-0 flex-1 truncate text-center text-[11px] text-slate-500">
            {d.label.replace(/ \d{4}$/, '')}
          </span>
        ))}
      </div>
    </>
  );
  const cls = 'surface group block p-3';
  return to ? (
    <Link to={to} className={cn(cls, 'transition-shadow hover:shadow-md hover:ring-1 hover:ring-brand-200')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const chartOf = (d: Dash | undefined, key: string) => d?.charts.find((c) => c.key === key);
const tableOf = (d: Dash | undefined, key: string) => d?.tables.find((t) => t.key === key);

/** A server chart: months as columns, anything else as bars. */
function Chart({ d, k, columns }: { d: Dash | undefined; k: string; columns?: boolean }) {
  const c = chartOf(d, k);
  if (!d) return <div className="surface p-3"><Spinner className="size-4 text-slate-300" /></div>;
  if (!c) return null;
  const fmt = (v: number) => formatValue(v, c.format);
  return columns ? <ColumnChart title={c.title} data={c.data} format={fmt} to={c.to ?? undefined} /> : <DashboardWidget kind="chart" title={c.title} data={c.data} format={fmt} to={c.to ?? undefined} />;
}

function Table({ d, k }: { d: Dash | undefined; k: string }) {
  const t = tableOf(d, k);
  if (!t) return null;
  return (
    <DashboardWidget
      kind="table"
      title={t.title}
      columns={t.columns.map((col) => ({ key: col.key, header: col.header, align: col.format === 'text' ? undefined : ('right' as const), render: (r: Record<string, unknown>) => formatValue(r[col.key] as string | number | null, col.format) }))}
      rows={t.rows as Record<string, unknown>[]}
      empty="Nothing in this period."
    />
  );
}

/**
 * Home of the System Admin / CEO: Sales, Delivered, Delivery and After sales, each with its figures (against the same dates a month
 * earlier), graphs and tables, then the latest activity and the reports. All for the dealership picked in the menu, or all of them.
 */
export function AdminDashboard() {
  const { user, me } = useAuth();
  const perm = usePermission();
  const picked = useAppSelector((s) => s.ui.dealershipId);
  const pickedName = me?.dealerships.find((d) => d.id === picked)?.name;
  const [period, setPeriod] = useState<PeriodValue>({ preset: 'this_month', ...presetRange('this_month') });
  const arg = { from: period.from, to: period.to };
  const canSales = perm.can(P.salesView);
  const canService = perm.can(P.serviceView);
  const canParts = perm.can(P.partsView);
  const overview = useGetDashboardQuery({ key: 'overview', ...arg }, { skip: !canSales }).data;
  const sales = useGetDashboardQuery({ key: 'sales', ...arg }, { skip: !canSales }).data;
  const service = useGetDashboardQuery({ key: 'service', ...arg }, { skip: !canService }).data;
  const parts = useGetDashboardQuery({ key: 'parts', ...arg }, { skip: !canParts }).data;
  const activity = WIDGETS.find((w) => w.id === 'activity');
  const reports = REPORTS.filter((r) => perm.can(r.any));

  const change = (v: Partial<PeriodValue>) =>
    setPeriod((cur) => {
      const preset = (v.preset ?? cur.preset) as PeriodPreset;
      if (v.preset && v.preset !== 'custom') return { preset, ...presetRange(v.preset) };
      return { preset, from: v.from ?? cur.from, to: v.to ?? cur.to };
    });
  const stage = (key: string) => Number(overview?.metrics.find((m) => m.key === key)?.value ?? 0);
  const stages = overview
    ? [
        { label: 'Waiting for a car', value: stage('waiting') },
        { label: 'In transit', value: stage('inTransit') },
        { label: 'At the dealership', value: stage('atDealer') },
        { label: 'Delivered (period)', value: stage('delivered') },
      ]
    : [];
  const jump = [canSales && ['sales', 'Sales'], canSales && ['delivered', 'Delivered'], canSales && ['delivery', 'Delivery'], canSales && ['ppf', 'PPF & accessories'], (canService || canParts) && ['after-sales', 'After sales'], ['reports', 'Reports']].filter(Boolean) as [string, string][];

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${user?.fullName.split(' ')[0] ?? ''}`}
        subtitle={pickedName ? `Showing ${pickedName} only. Change it in the menu on the left.` : 'Showing all dealerships. Pick one in the menu on the left to see only its data.'}
        actions={<PeriodPicker value={period} onChange={change} />}
      />
      <nav className="mb-5 flex flex-wrap gap-2" aria-label="Sections">
        {jump.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full bg-white/70 px-3.5 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-white hover:bg-white hover:text-brand-700">
            {label}
          </a>
        ))}
      </nav>

      {canSales && (
        <Section id="sales" title="Sales" accent="bg-blue-600">
          <Cards d={overview} keys={['bookedValue', 'booked', 'leads', 'conversion', 'openLeads', 'received', 'balanceDue']} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Chart d={sales} k="orders-by-model" />
            <Chart d={sales} k="leads-by-source" />
          </div>
          <Table d={sales} k="by-salesperson" />
          <Table d={overview} k="by-dealership" />
        </Section>
      )}

      {canSales && (
        <Section id="delivered" title="Delivered" accent="bg-emerald-600">
          <Cards d={overview} keys={['delivered', 'deliveredValue']} />
          <Chart d={sales} k="deliveries-trend" columns />
        </Section>
      )}

      {canSales && (
        <Section id="delivery" title="Delivery" accent="bg-amber-500">
          <Cards d={overview} keys={['waiting', 'inTransit', 'atDealer', 'overdue', 'invoicePending']} />
          {stages.length > 0 && <DashboardWidget kind="chart" title="Cars by stage" data={stages} format={(v) => formatValue(v, 'number')} to="/sales/delivery-status?range=all" />}
        </Section>
      )}

      {canSales && (
        <Section id="ppf" title="PPF and accessories" accent="bg-pink-500">
          <Cards d={overview} keys={['ppfValue', 'ppfInBay', 'ppfBooked', 'accessories', 'accessoriesPaid']} />
        </Section>
      )}

      {(canService || canParts) && (
        <Section id="after-sales" title="After sales" accent="bg-violet-600">
          <Cards d={overview} keys={['visits', 'inWorkshop', 'estimatesWaiting', 'stockValue']} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Chart d={service} k="visits-trend" columns />
            <Chart d={service} k="visits-by-type" />
            <Chart d={parts} k="consumption-trend" columns />
            <Chart d={parts} k="top-parts" />
          </div>
          <Table d={service} k="by-advisor" />
        </Section>
      )}

      {activity && perm.can(activity.any) && <div className="mb-8">{activity.render()}</div>}

      <Section id="reports" title="Reports" accent="bg-slate-600">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {reports.map((r) => (
            <Link key={r.to} to={r.to} className="surface group block p-3 transition-shadow hover:shadow-md hover:ring-1 hover:ring-brand-200">
              <p className="text-sm font-semibold text-slate-900">{r.title}</p>
              <p className="mt-0.5 text-xs text-slate-500">{r.text}</p>
              <span className="mt-2 inline-block text-xs font-medium text-brand-700">Open →</span>
            </Link>
          ))}
        </div>
      </Section>
    </div>
  );
}
