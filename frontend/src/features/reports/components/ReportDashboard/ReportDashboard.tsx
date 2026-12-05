import { DashboardWidget } from '@/shared/components';
import { EmptyState, ErrorState, Spinner } from '@/shared/components/ui';
import { apiErrorMessage, cn } from '@/shared/lib';
import { formatValue } from '../../lib/format';
import { type GetDashboardApiArg, useGetDashboardQuery } from '../../reportsApi';

/**
 * Renders any dashboard the server returns: headline figures, charts and tables. The server
 * decides the figures and their reach; this component only lays them out.
 */
/** "▲ 12% vs last month" when the dashboard gives the figure for the same dates a month earlier. */
export function changeLabel(m: { value: string | number | null; previous?: string | number | null }): string | null {
  if (m.previous === undefined || m.previous === null || m.value === null) return null;
  const now = Number(m.value);
  const was = Number(m.previous);
  if (!Number.isFinite(now) || !Number.isFinite(was)) return null;
  if (was === 0) return now === 0 ? 'same as last month' : 'none last month';
  const diff = ((now - was) / Math.abs(was)) * 100;
  if (Math.abs(diff) < 0.5) return 'same as last month';
  return `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(0)}% vs last month`;
}

export function ReportDashboard({ arg }: { arg: GetDashboardApiArg }) {
  const { data, isLoading, isFetching, isError, error, refetch } = useGetDashboardQuery(arg);
  if (isLoading) return <Spinner className="my-8 size-5 text-slate-400" />;
  if (isError) return <ErrorState message={apiErrorMessage(error)} onRetry={refetch} />;
  if (!data) return <EmptyState title="No data" />;

  // The overview groups its figures into sections; the other dashboards are one block.
  const grouped = new Map<string | null, typeof data.metrics>();
  for (const m of data.metrics) grouped.set(m.group ?? null, [...(grouped.get(m.group ?? null) ?? []), m]);
  const groups = [...grouped];
  return (
    <div className={cn('space-y-5 transition-opacity', isFetching && 'opacity-60')}>
      {groups.map(([group, list]) => (
        <section key={group ?? 'all'}>
          {group && <h3 className="mb-2 text-sm font-semibold text-slate-900">{group}</h3>}
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
            {list.map((m) => (
              <DashboardWidget key={m.key} kind="kpi" title={m.label} value={formatValue(m.value, m.format)} hint={[m.hint, changeLabel(m)].filter(Boolean).join(' · ') || undefined} to={m.to ?? undefined} />
            ))}
          </div>
        </section>
      ))}
      {data.charts.length > 0 && (
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
          {data.charts.map((c) => (
            <DashboardWidget
              key={c.key}
              kind="chart"
              title={c.title}
              data={c.data}
              format={(v) => formatValue(v, c.format)}
              to={c.to ?? undefined}
            />
          ))}
        </div>
      )}
      {data.tables.map((t) => (
        <DashboardWidget
          key={t.key}
          kind="table"
          title={t.title}
          columns={t.columns.map((col) => ({
            key: col.key,
            header: col.header,
            align: col.format === 'text' ? undefined : ('right' as const),
            render: (r: Record<string, unknown>) => formatValue(r[col.key] as string | number | null, col.format),
          }))}
          rows={t.rows as Record<string, unknown>[]}
          empty="Nothing in this period."
        />
      ))}
    </div>
  );
}
