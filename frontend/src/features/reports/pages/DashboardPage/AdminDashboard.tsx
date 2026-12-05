import { Link } from 'react-router';
import { PageHeader } from '@/shared/components/ui';
import { isModuleEnabled } from '@/shared/config';
import { useAppSelector, useAuth, usePermission } from '@/shared/hooks';
import { cn } from '@/shared/lib';
import { RoleDashboards } from '../../components/RoleDashboards';
import { WIDGETS } from '../../config/widgets';
import { ANY_REPORT } from '../../permissions';

/** Under the dashboards: the latest changes in the system. */
const WIDE = ['activity'];

const SHORTCUTS: { label: string; to: string; any: string[] }[] = [
  { label: 'Sales orders', to: '/sales/orders', any: ['sales.orders.view_all'] },
  { label: 'Deliveries', to: '/sales/delivery-status?range=all', any: ['sales.orders.view_all'] },
  { label: 'Open stock', to: '/sales/stock', any: ['sales.stock.view'] },
  { label: 'All reports', to: '/sales/reports', any: ['sales.orders.view_all'] },
  { label: 'Users & staff', to: '/admin/users', any: ['core.users.view'] },
  { label: 'Audit log', to: '/admin/audit', any: ['core.audit.view'] },
];

/**
 * Home of the System Admin / CEO: the Overview (this month against last month, how things stand now, the dealerships side by side),
 * then the Sales, Service, Parts and Finance dashboards, and the recent activity. All for the dealership picked in the menu, or all of them.
 */
export function AdminDashboard() {
  const { user, me } = useAuth();
  const perm = usePermission();
  const picked = useAppSelector((s) => s.ui.dealershipId);
  const pickedName = me?.dealerships.find((d) => d.id === picked)?.name;
  const live = WIDGETS.filter((w) => (!w.module || isModuleEnabled(w.module)) && perm.can(w.any));
  const wide = WIDE.flatMap((id) => live.filter((w) => w.id === id));
  const shortcuts = SHORTCUTS.filter((s) => perm.can(s.any));

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${user?.fullName.split(' ')[0] ?? ''}`}
        subtitle={pickedName ? `Showing ${pickedName} only. Change it in the menu on the left.` : 'Showing all dealerships. Pick one in the menu on the left to see only its data.'}
      />
      {shortcuts.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {shortcuts.map((s) => (
            <Link key={s.to} to={s.to} className="rounded-full bg-white/70 px-3.5 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-white hover:bg-white hover:text-brand-700">
              {s.label}
            </Link>
          ))}
        </div>
      )}
      {perm.can(ANY_REPORT) && (
        <div className="mb-5">
          <RoleDashboards />
        </div>
      )}
      {wide.length > 0 && (
        <section className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          {wide.map((w) => (
            <div key={w.id} className={cn(w.span === 2 && 'md:col-span-2', w.span === 3 && 'md:col-span-3')}>
              {w.render()}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
