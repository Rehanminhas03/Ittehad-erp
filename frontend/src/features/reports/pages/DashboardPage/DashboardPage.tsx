import { Link } from 'react-router';
import { useMenuSections } from '@/app/AppShell/Sidebar';
import { NavIcon } from '@/app/AppShell/navIcons';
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
      {isModuleEnabled('parts') && perm.can('parts.issues.create') && <MenuButtons />}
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

/**
 * The store's dashboard buttons: every page of the left menu, grouped as there, to open straight from the dashboard.
 */
/** Not offered as dashboard buttons (still in the left menu). */
const HIDDEN_SECTIONS = ['Overview', 'Customers & vehicles'];
const HIDDEN_ITEMS = ['Stock movements', 'Suppliers', 'Adjustments'];

function MenuButtons() {
  const sections = useMenuSections()
    .filter((s) => !HIDDEN_SECTIONS.includes(s.title))
    .map((s) => ({ ...s, items: s.items.filter((i) => i.to !== '/' && !HIDDEN_ITEMS.includes(i.label)) }))
    .filter((s) => s.items.length);
  return (
    <section className="mb-6 space-y-4">
      {sections.map((s) => (
        <div key={s.title}>
          <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
            <NavIcon title={s.title} className="size-3.5" />
            {s.label ?? s.title}
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {s.items.map((i) => (
              <Link
                key={i.to + i.label}
                to={i.to}
                className="surface flex min-h-14 items-center rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 transition hover:-translate-y-0.5 hover:text-brand-700 hover:shadow-md"
              >
                {i.label}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
