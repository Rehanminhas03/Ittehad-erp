import { Link } from 'react-router';
import { NewServiceButton, ServicePermissions as SvcP } from '@/features/service';
import { PpfDashboard, SalesDashboard, SalesPermissions as SP } from '@/features/sales';
import { Button, PageHeader } from '@/shared/components/ui';
import { isModuleEnabled } from '@/shared/config';
import { useAuth, usePermission } from '@/shared/hooks';
import { cn } from '@/shared/lib';
import { DealershipSelect } from '@/features/ui/DealershipSelect';
import { canPickDealership } from '@/shared/hooks/usePermission';
import { AdminDashboard } from './AdminDashboard';
import { SalesReportButton } from '../../components/SalesReport';
import { RoleDashboards } from '../../components/RoleDashboards';
import { WIDGETS } from '../../config/widgets';
import { ANY_REPORT } from '../../permissions';

/** Anyone who works in Sales (any lead, order, stock or delivery view). */
const SALES_VIEWS = [
  SP.leadsViewAll,
  SP.leadsViewOwn,
  SP.leadsViewConverted,
  SP.ordersViewAll,
  SP.ordersViewOwn,
  SP.stockView,
  SP.deliveriesViewAll,
  SP.deliveriesViewOwn,
];

/**
 * Home page. Sales staff get their glass sales dashboard (KPIs, charts, latest records, all in
 * their own scope); everyone else gets the live work queues and the performance dashboards.
 */
export default function DashboardPage() {
  const { me } = useAuth();
  // Someone who reaches every dealership can pick one here too (top left), as in the left menu.
  const picker = me && canPickDealership(me) ? (
    <div className="mb-3 flex items-center gap-2">
      <label htmlFor="dash-dealership" className="text-sm font-medium text-slate-600">
        Dealership
      </label>
      <DealershipSelect id="dash-dealership" className="min-w-52" />
    </div>
  ) : null;
  return (
    <>
      {picker}
      <DashboardBody />
    </>
  );
}

function DashboardBody() {
  const perm = usePermission();
  // The administrator's home (System Admin, CEO, Management: everyone who reaches all dealerships and reads the audit log).
  if (perm.isGlobal('core.users.view') && perm.can('core.audit.view')) return <AdminDashboard />;
  // The PPF team's home: the bay dashboard (cars in the bay, booked ahead, free days). Not for those who see every lead (managers).
  if (isModuleEnabled('sales') && perm.can(SP.ppfSlots) && !perm.can(SP.leadsViewAll)) return <PpfDashboard />;
  if (isModuleEnabled('sales') && perm.can(SALES_VIEWS)) return <SalesDashboard />;
  return <GeneralDashboard />;
}

function GeneralDashboard() {
  const { user } = useAuth();
  const perm = usePermission();
  const widgets = WIDGETS.filter((w) => (!w.module || isModuleEnabled(w.module)) && perm.can(w.any));
  const hasReports = perm.can(ANY_REPORT);

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${user?.fullName.split(' ')[0] ?? ''}`}
        subtitle="Figures reflect only the dealerships, branches and work you can access."
        actions={
          <div className="flex items-center gap-2">
            <SalesReportButton />
            {isModuleEnabled('parts') && perm.can('parts.issues.create') ? (
              <Link to="/parts/issue">
                <Button size="sm">Issue parts</Button>
              </Link>
            ) : isModuleEnabled('parts') && perm.can('parts.requests.view') ? (
              // The service advisor asks the store for parts (it issues them): their requests and what was issued.
              <Link to="/parts/requests?kind=request">
                <Button size="sm">Parts requests</Button>
              </Link>
            ) : null}
            {isModuleEnabled('service') && perm.can(SvcP.visitsCreate) ? <NewServiceButton /> : null}
          </div>
        }
      />
      {widgets.length === 0 && !hasReports && <p className="py-10 text-sm text-slate-500">No dashboard is available for your roles yet.</p>}
      {widgets.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-2 text-sm font-semibold text-slate-900">Right now</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {widgets.map((w) => (
              <div key={w.id} className={cn(w.span === 2 && 'md:col-span-2', w.span === 3 && 'md:col-span-3')}>
                {w.render()}
              </div>
            ))}
          </div>
        </section>
      )}
      {hasReports && <RoleDashboards />}
    </div>
  );
}
