import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  useListAuditLogQuery,
  useListBranchesQuery,
  useListDealershipsQuery,
  useListUsersQuery,
} from '@/features/admin/adminApi';
import { useListCustomersQuery, useListVehiclesQuery } from '@/features/crm/crmApi';
import { useListDeliveriesQuery, useListLeadsQuery, useListSalesOrdersQuery, useListStockVehiclesQuery } from '@/features/sales/salesApi';
import { ServiceCallPanel } from '@/features/service';
import { useListEstimatesQuery, useListJobCardsQuery, useListVisitsQuery } from '@/features/service/serviceApi';
import { useListOpenJobCardsQuery, useListPartsRequestsQuery, useListPurchaseOrdersQuery } from '@/features/parts/partsApi';
import { useListInvoicesQuery } from '@/features/accounts/accountsApi';
import { DashboardWidget } from '@/shared/components';
import { useAppSelector } from '@/shared/hooks';
import type { ModuleKey } from '@/shared/config';
import { usePermission } from '@/shared/hooks';
import { apiErrorMessage, formatDateTime, formatMoney, humanize } from '@/shared/lib';

/**
 * Widget registry. A dashboard is the subset of widgets the user holds permissions for, so
 * every role automatically gets a different arrangement of the same building blocks.
 * Business modules append their widgets here as they ship.
 */
export interface WidgetDef {
  id: string;
  any: readonly string[];
  /** Hidden while its module is switched off (shared/config/modules.ts). */
  module?: ModuleKey;
  /** Grid width (of 3). */
  span?: 1 | 2 | 3;
  render: () => ReactNode;
}

function DealershipsKpi() {
  const { data, isLoading, error } = useListDealershipsQuery({ pageSize: 1 });
  return <DashboardWidget kind="kpi" title="Dealerships" value={data?.total} loading={isLoading} error={error && apiErrorMessage(error)} to="/admin/dealerships" />;
}

function BranchesKpi() {
  const { data, isLoading, error } = useListBranchesQuery({ pageSize: 1 });
  return <DashboardWidget kind="kpi" title="Branches" value={data?.total} loading={isLoading} error={error && apiErrorMessage(error)} to="/admin/branches" />;
}

function ActiveUsersKpi() {
  const { data, isLoading, error } = useListUsersQuery({ pageSize: 1, isActive: 'true' });
  return <DashboardWidget kind="kpi" title="Active users" value={data?.total} loading={isLoading} error={error && apiErrorMessage(error)} to="/admin/users" />;
}

function CustomersKpi() {
  const { data, isLoading, error } = useListCustomersQuery({ pageSize: 1, isActive: 'true' });
  return <DashboardWidget kind="kpi" title="Customers" value={data?.total} loading={isLoading} error={error && apiErrorMessage(error)} to="/crm/customers" />;
}

function VehiclesKpi() {
  const { data, isLoading, error } = useListVehiclesQuery({ pageSize: 1 });
  return <DashboardWidget kind="kpi" title="Vehicles" value={data?.total} loading={isLoading} error={error && apiErrorMessage(error)} to="/crm/vehicles" />;
}

/** Open leads (new / follow-up / visited): the salesperson's own, or the dealership's for managers. */
function OpenLeadsKpi() {
  const n = useListLeadsQuery({ pageSize: 1, status: 'new' });
  const f = useListLeadsQuery({ pageSize: 1, status: 'follow_up' });
  const v = useListLeadsQuery({ pageSize: 1, status: 'visited' });
  const loading = n.isLoading || f.isLoading || v.isLoading;
  const total = (n.data?.total ?? 0) + (f.data?.total ?? 0) + (v.data?.total ?? 0);
  return (
    <DashboardWidget kind="kpi" title="Open leads" value={loading ? undefined : total} loading={loading} hint={`${n.data?.total ?? 0} not yet followed up`} to="/sales/leads?range=all" />
  );
}

/** Leads logged today (Pakistan time). */
function LeadsTodayKpi() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const all = useListLeadsQuery({ pageSize: 1, createdOn: today });
  const walkIns = useListLeadsQuery({ pageSize: 1, createdOn: today, source: 'walk_in' });
  return (
    <DashboardWidget
      kind="kpi"
      title="Leads today"
      value={all.data?.total}
      loading={all.isLoading}
      hint={`${walkIns.data?.total ?? 0} walk-ins`}
      to={`/sales/leads?createdOn=${today}&range=all`}
    />
  );
}

/** Assistant Manager: leads escalated after a duplicate-phone block. */
function EscalatedLeadsKpi() {
  const { data, isLoading, error } = useListLeadsQuery({ pageSize: 1, escalated: 'true' });
  return (
    <DashboardWidget kind="kpi" title="Duplicate customers" value={data?.total} loading={isLoading} error={error && apiErrorMessage(error)} hint="Sent to you by salespeople" to="/sales/leads?escalated=true&range=all" />
  );
}

/** Admin: converted leads waiting for their sales order. */
function LeadsToOrderKpi() {
  const { data, isLoading, error } = useListLeadsQuery({ pageSize: 1, status: 'converted' });
  return (
    <DashboardWidget kind="kpi" title="Leads to raise orders for" value={data?.total} loading={isLoading} error={error && apiErrorMessage(error)} to="/sales/leads?status=converted&range=all" />
  );
}

/** Delivery Team: approved orders still waiting for a vehicle. */
function OrdersAwaitingVehicleKpi() {
  const { data, isLoading, error } = useListSalesOrdersQuery({ pageSize: 1, status: 'approved', hasVehicle: 'false' });
  return (
    <DashboardWidget kind="kpi" title="Orders waiting for a vehicle" value={data?.total} loading={isLoading} error={error && apiErrorMessage(error)} to="/sales/orders?range=all&status=approved&hasVehicle=false" />
  );
}

/** Open stock by stage (free stock is "Available"). */
const STOCK_STAGES = [['available', 'Available'], ['booked', 'Booked'], ['in_transit', 'In transit'], ['received', 'Received'], ['ready_for_delivery', 'Ready for delivery'], ['hold', 'On hold']] as const;
function OpenStock() {
  // Fixed list => fixed hook order.
  const results = STOCK_STAGES.map(([status, label]) => [label, useListStockVehiclesQuery({ pageSize: 1, status })] as const);
  return (
    <DashboardWidget
      kind="chart"
      title="Open stock by stage"
      loading={results.some(([, r]) => r.isLoading)}
      to="/sales/stock"
      data={results.map(([label, r]) => ({ label, value: r.data?.total ?? 0 }))}
    />
  );
}

/** Where the leads are, by status. */
const LEAD_FUNNEL = [['new', 'New'], ['follow_up', 'Follow-up'], ['visited', 'Visited'], ['converted', 'Converted'], ['processing', 'Processing'], ['completed', 'Completed']] as const;
function LeadFunnel() {
  // Fixed list => fixed hook order.
  const results = LEAD_FUNNEL.map(([status, label]) => [label, useListLeadsQuery({ pageSize: 1, status })] as const);
  return (
    <DashboardWidget
      kind="chart"
      title="Leads by status"
      loading={results.some(([, r]) => r.isLoading)}
      to="/sales/leads"
      data={results.map(([label, r]) => ({ label, value: r.data?.total ?? 0 }))}
    />
  );
}

function ScheduledDeliveriesKpi() {
  const { data, isLoading, error } = useListDeliveriesQuery({ pageSize: 1, status: 'scheduled' });
  return (
    <DashboardWidget
      kind="kpi"
      title="Deliveries scheduled"
      value={data?.total}
      loading={isLoading}
      error={error && apiErrorMessage(error)}
      to="/sales/deliveries?status=scheduled"
    />
  );
}

const PIPELINE = ['draft', 'submitted', 'approved', 'delivered'] as const;

function OrderPipeline() {
  // Fixed list => fixed hook order.
  const results = PIPELINE.map((status) => [status, useListSalesOrdersQuery({ pageSize: 1, status })] as const);
  const loading = results.some(([, r]) => r.isLoading);
  return (
    <DashboardWidget
      kind="chart"
      title="Sales orders by status"
      loading={loading}
      to="/sales/orders"
      data={results.map(([status, r]) => ({ label: humanize(status), value: r.data?.total ?? 0 }))}
    />
  );
}

function WorkshopKpis() {
  const open = useListVisitsQuery({ pageSize: 1, status: 'open' });
  const working = useListVisitsQuery({ pageSize: 1, status: 'in_progress' });
  const ready = useListVisitsQuery({ pageSize: 1, status: 'ready' });
  const loading = open.isLoading || working.isLoading || ready.isLoading;
  return (
    <DashboardWidget
      kind="chart"
      title="Workshop now"
      loading={loading}
      to="/service/visits"
      data={[
        { label: 'Checked in', value: open.data?.total ?? 0 },
        { label: 'In progress', value: working.data?.total ?? 0 },
        { label: 'Ready for hand-back', value: ready.data?.total ?? 0 },
      ]}
    />
  );
}

function EstimatesAwaitingKpi() {
  const { data, isLoading, error } = useListEstimatesQuery({ pageSize: 1, status: 'submitted' });
  return (
    <DashboardWidget
      kind="kpi"
      title="Quotations awaiting approval"
      value={data?.total}
      loading={isLoading}
      error={error && apiErrorMessage(error)}
      to="/service/estimates?status=submitted"
    />
  );
}

function PosAwaitingKpi() {
  const { data, isLoading, error } = useListPurchaseOrdersQuery({ pageSize: 1, status: 'submitted' });
  return (
    <DashboardWidget
      kind="kpi"
      title="Purchase orders awaiting approval"
      value={data?.total}
      loading={isLoading}
      error={error && apiErrorMessage(error)}
      to="/parts/purchase-orders?status=submitted"
    />
  );
}

function OpenPartsRequestsKpi() {
  const open = useListPartsRequestsQuery({ pageSize: 1, status: 'open', kind: 'request' });
  const partial = useListPartsRequestsQuery({ pageSize: 1, status: 'partially_issued', kind: 'request' });
  const loading = open.isLoading || partial.isLoading;
  return (
    <DashboardWidget
      kind="kpi"
      title="Parts requests to issue"
      value={loading ? undefined : (open.data?.total ?? 0) + (partial.data?.total ?? 0)}
      loading={loading}
      to="/parts/requests?status=open&kind=request"
    />
  );
}

/** Parts the workshop (the advisor) sent back to the store, waiting for the store to accept them into stock. */
function PartReturnsKpi() {
  const { data, isLoading, error } = useListPartsRequestsQuery({ pageSize: 1, status: 'open', kind: 'return' });
  return (
    <DashboardWidget
      kind="kpi"
      title="Parts returned by the workshop"
      value={data?.total}
      loading={isLoading}
      error={error && apiErrorMessage(error)}
      to="/parts/requests?status=open&kind=return"
    />
  );
}

/** One-click shortcuts for the store: stock in, parts out against an RO / job card, and a counter sale. */
function StoreActions() {
  const perm = usePermission();
  const actions = [
    { to: '/parts/receive', label: 'Add stock', hint: 'Receive parts into the store', show: perm.can('parts.receipts.create'), primary: true },
    { to: '/parts/issue', label: 'Issue parts to RO / job card', hint: 'Allocate parts against an open job card', show: perm.can('parts.issues.create') },
    { to: '/parts/issue?for=counter', label: 'Counter sale', hint: 'Sell parts over the counter, no repair order', show: perm.can('parts.issues.create') },
  ].filter((a) => a.show);
  return (
    <div className="flex flex-wrap gap-3">
      {actions.map((a) => (
        <Link
          key={a.to}
          to={a.to}
          className={`rounded-xl px-4 py-2 text-sm shadow-sm transition ${a.primary ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50'}`}
        >
          <span className="block font-semibold">{a.label}</span>
          <span className={`block text-xs ${a.primary ? 'text-white/80' : 'text-slate-500'}`}>{a.hint}</span>
        </Link>
      ))}
    </div>
  );
}

/** The accounts team's shortcuts: each tile opens a page of the accounts portal straight from the dashboard. */
function AccountsShortcuts() {
  const perm = usePermission();
  const groups: { title: string; links: { to: string; label: string; hint: string; any: readonly string[] }[] }[] = [
    {
      title: 'Your shortcuts',
      links: [
        { to: '/accounts/invoices', label: 'Invoices', hint: 'Service, parts and vehicle invoices', any: ['accounts.invoices.view'] },
        { to: '/service/job-cards', label: 'Job cards', hint: 'Repair orders of the workshop', any: ['service.job_cards.view'] },
        { to: '/accounts/payments', label: 'Payments', hint: 'Receipts and payments made', any: ['accounts.payments.view'] },
        { to: '/accounts/payments/new', label: 'Record payment', hint: 'Money received or paid', any: ['accounts.payments.create'] },
        { to: '/accounts/journals/new', label: 'Journal entry', hint: 'Post a manual journal', any: ['accounts.journals.post'] },
        { to: '/sales/ppf-commission', label: 'PPF commission', hint: 'Commission earned and paid', any: ['sales.ppf_commission.pay', 'sales.ppf.view_all'] },
        { to: '/accounts/invoices?sourceType=counter_sale', label: 'Counter sale invoices', hint: 'Parts sold over the counter', any: ['accounts.invoices.view'] },
        { to: '/parts/purchase-orders', label: 'Purchase orders', hint: 'Parts ordered from suppliers', any: ['parts.purchase_orders.view'] },
        { to: '/parts/suppliers', label: 'Suppliers', hint: 'Who the parts are bought from', any: ['parts.suppliers.view'] },
      ],
    },
    {
      title: 'Reports and masters',
      links: [
        { to: '/accounts/reports/receivables', label: 'Receivables', hint: 'What customers owe, by age', any: ['accounts.reports.view'] },
        { to: '/accounts/reports/payables', label: 'Payables', hint: 'What is owed to suppliers', any: ['accounts.reports.view'] },
        { to: '/accounts/reports/trial-balance', label: 'Trial balance', hint: 'Every account, debit and credit', any: ['accounts.reports.view'] },
        { to: '/accounts/journals', label: 'Journal', hint: 'Every posted entry', any: ['accounts.journals.view'] },
        { to: '/accounts/chart', label: 'Chart of accounts', hint: 'The accounts of the books', any: ['accounts.chart.view'] },
      ],
    },
  ];
  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const links = g.links.filter((l) => perm.can(l.any));
        if (!links.length) return null;
        return (
          <section key={g.title}>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">{g.title}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {links.map((l) => (
                <Link key={l.to} to={l.to} className="rounded-xl bg-white/80 px-4 py-3 shadow-sm ring-1 ring-slate-200 transition hover:bg-white hover:ring-brand-300">
                  <span className="block text-sm font-semibold text-slate-900">{l.label}</span>
                  <span className="block text-xs text-slate-500">{l.hint}</span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Every open job card of the workshop: the store clicks one to allocate the parts it needs. */
/** The job cards being worked on (open or in progress), for the service advisor: click one to open it. */
function OpenJobCards() {
  const open = useListJobCardsQuery({ status: 'open', pageSize: 10, sort: '-createdAt' });
  const working = useListJobCardsQuery({ status: 'in_progress', pageSize: 10, sort: '-createdAt' });
  const rows = [...(open.data?.items ?? []), ...(working.data?.items ?? [])];
  const total = (open.data?.total ?? 0) + (working.data?.total ?? 0);
  return (
    <DashboardWidget
      kind="table"
      title={`Open job cards${open.data && working.data ? ` (${total})` : ''}`}
      loading={open.isLoading || working.isLoading}
      error={(open.error || working.error) && apiErrorMessage(open.error || working.error)}
      to="/service/job-cards"
      columns={[
        { key: 'jobCardNo', header: 'Job card', render: (r) => <Link to={`/service/job-cards/${r.id}`} className="font-mono text-xs font-semibold text-brand-700 hover:underline">{String(r.jobCardNo)}</Link> },
        { key: 'customerName', header: 'Customer', render: (r) => String(r.customerName ?? '') },
        { key: 'registrationNo', header: 'Registration no.', render: (r) => String(r.registrationNo ?? '—') },
        { key: 'vin', header: 'Chassis no.', render: (r) => <span className="font-mono text-xs">{String(r.vin ?? '—')}</span> },
        { key: 'engineNo', header: 'Engine no.', render: (r) => <span className="font-mono text-xs">{String(r.engineNo ?? '—')}</span> },
        { key: 'totalAmount', header: 'Total (PKR)', align: 'right', render: (r) => formatMoney(String(r.totalAmount ?? '0')) },
        { key: 'advisorName', header: 'Advisor name', render: (r) => <span className="text-xs text-slate-600">{String(r.advisorName ?? '—')}</span> },
        { key: 'technicianName', header: 'Technician', render: (r) => String(r.technicianName ?? '—') },
        { key: 'status', header: 'Status', render: (r) => humanize(String(r.status)) },
      ]}
      rows={rows as unknown as Record<string, unknown>[]}
      empty="No open job cards right now."
    />
  );
}

function OpenJobCardsToIssue() {
  const perm = usePermission();
  const dealershipId = perm.dealershipsFor('parts.issues.create')[0]?.id ?? 0;
  const { data, isLoading, error } = useListOpenJobCardsQuery({ dealershipId }, { skip: !dealershipId });
  return (
    <DashboardWidget
      kind="table"
      title={`Open job cards${data ? ` (${data.length})` : ''}: click one to assign parts`}
      loading={isLoading}
      error={error && apiErrorMessage(error)}
      columns={[
        { key: 'jobCardNo', header: 'Job card', render: (r) => <Link to={`/parts/issue?jobCard=${r.id}`} className="font-mono text-xs font-semibold text-brand-700 hover:underline">{String(r.jobCardNo)}</Link> },
        { key: 'customerName', header: 'Customer', render: (r) => String(r.customerName ?? '') },
        { key: 'registrationNo', header: 'Registration no.', render: (r) => String(r.registrationNo ?? '—') },
        { key: 'vin', header: 'Chassis no.', render: (r) => <span className="font-mono text-xs">{String(r.vin ?? '—')}</span> },
        { key: 'engineNo', header: 'Engine no.', render: (r) => <span className="font-mono text-xs">{String(r.engineNo ?? '—')}</span> },
        { key: 'totalAmount', header: 'Total (PKR)', align: 'right', render: (r) => formatMoney(String(r.totalAmount ?? '0')) },
        { key: 'advisorName', header: 'Advisor name', render: (r) => <span className="text-xs text-slate-600">{String(r.advisorName ?? '—')}</span> },
        { key: 'technicianName', header: 'Technician', render: (r) => String(r.technicianName ?? '—') },
        { key: 'status', header: 'Status', render: (r) => humanize(String(r.status)) },
        { key: 'assign', header: '', align: 'right', render: (r) => <Link to={`/parts/issue?jobCard=${r.id}`} className="rounded-lg bg-brand-600 px-3 py-1 text-xs font-medium text-white hover:bg-brand-700">Assign parts</Link> },
      ]}
      rows={(data ?? []) as unknown as Record<string, unknown>[]}
      empty="No open job cards right now."
    />
  );
}

function DraftInvoicesKpi() {
  const { data, isLoading, error } = useListInvoicesQuery({ pageSize: 1, status: 'draft' });
  return (
    <DashboardWidget
      kind="kpi"
      title="Invoices to issue"
      value={data?.total}
      loading={isLoading}
      error={error && apiErrorMessage(error)}
      to="/accounts/invoices?status=draft"
    />
  );
}

function UnpaidInvoicesKpi() {
  const issued = useListInvoicesQuery({ pageSize: 1, status: 'issued' });
  const partial = useListInvoicesQuery({ pageSize: 1, status: 'partially_paid' });
  const loading = issued.isLoading || partial.isLoading;
  return (
    <DashboardWidget
      kind="kpi"
      title="Unpaid invoices"
      value={loading ? undefined : (issued.data?.total ?? 0) + (partial.data?.total ?? 0)}
      loading={loading}
      hint={`${partial.data?.total ?? 0} partly paid`}
      to="/accounts/reports/receivables"
    />
  );
}

function RecentActivity() {
  // The dealership picked in the menu (if any): only its activity.
  const picked = useAppSelector((s) => s.ui.dealershipId);
  const { data, isLoading, error } = useListAuditLogQuery({ pageSize: 8, dealershipId: picked ?? undefined });
  return (
    <DashboardWidget
      kind="table"
      title="Recent activity"
      loading={isLoading}
      error={error && apiErrorMessage(error)}
      to="/admin/audit"
      columns={[
        { key: 'occurredAt', header: 'When', render: (r) => formatDateTime(r.occurredAt as string) },
        { key: 'actorName', header: 'Who', render: (r) => (r.actorName as string | null) ?? 'system' },
        { key: 'action', header: 'What', render: (r) => `${humanize(r.action as string)} ${humanize(String(r.entityType).split('.')[1] ?? '')} #${r.entityId}` },
      ]}
      rows={(data?.items ?? []) as unknown as Record<string, unknown>[]}
      empty="No activity yet."
    />
  );
}


export const WIDGETS: WidgetDef[] = [
  { id: 'accounts-shortcuts', module: 'accounts', any: ['accounts.journals.post'], span: 3, render: () => <AccountsShortcuts /> },
  { id: 'invoices-draft', module: 'accounts', any: ['accounts.invoices.issue'], render: () => <DraftInvoicesKpi /> },
  { id: 'invoices-unpaid', module: 'accounts', any: ['accounts.invoices.view'], render: () => <UnpaidInvoicesKpi /> },
  { id: 'store-actions', module: 'parts', any: ['parts.issues.create', 'parts.receipts.create'], span: 3, render: () => <StoreActions /> },
  { id: 'store-open-job-cards', module: 'parts', any: ['parts.issues.create'], span: 3, render: () => <OpenJobCardsToIssue /> },
  { id: 'parts-requests', module: 'parts', any: ['parts.issues.create'], render: () => <OpenPartsRequestsKpi /> },
  { id: 'parts-returns', module: 'parts', any: ['parts.issues.create'], render: () => <PartReturnsKpi /> },
  { id: 'pos-awaiting', module: 'parts', any: ['parts.purchase_orders.approve'], render: () => <PosAwaitingKpi /> },
  { id: 'open-job-cards', module: 'service', any: ['service.job_cards.view'], span: 3, render: () => <OpenJobCards /> },
  { id: 'service-calls', module: 'service', any: ['service.reminders.view'], span: 3, render: () => <ServiceCallPanel /> },
  { id: 'workshop', module: 'service', any: ['service.visits.view', 'service.visits.view_own'], span: 2, render: () => <WorkshopKpis /> },
  { id: 'estimates-awaiting', module: 'service', any: ['service.estimates.approve'], render: () => <EstimatesAwaitingKpi /> },
  { id: 'open-leads', module: 'sales', any: ['sales.leads.view_all', 'sales.leads.view_own'], render: () => <OpenLeadsKpi /> },
  { id: 'leads-today', module: 'sales', any: ['sales.leads.view_all', 'sales.leads.view_own'], render: () => <LeadsTodayKpi /> },
  { id: 'escalated', module: 'sales', any: ['sales.leads.convert_escalated'], render: () => <EscalatedLeadsKpi /> },
  { id: 'to-order', module: 'sales', any: ['sales.orders.create'], render: () => <LeadsToOrderKpi /> },
  { id: 'lead-funnel', module: 'sales', any: ['sales.leads.view_all', 'sales.leads.view_own'], span: 3, render: () => <LeadFunnel /> },
  { id: 'awaiting-vehicle', module: 'sales', any: ['sales.orders.allocate'], render: () => <OrdersAwaitingVehicleKpi /> },
  { id: 'open-stock', module: 'sales', any: ['sales.stock.view'], span: 2, render: () => <OpenStock /> },
  { id: 'deliveries', module: 'sales', any: ['sales.deliveries.view_all', 'sales.deliveries.view_own'], render: () => <ScheduledDeliveriesKpi /> },
  { id: 'pipeline', module: 'sales', any: ['sales.orders.view_all', 'sales.orders.view_own'], span: 3, render: () => <OrderPipeline /> },
  { id: 'customers', module: 'crm', any: ['master.customers.view'], render: () => <CustomersKpi /> },
  { id: 'vehicles', module: 'crm', any: ['master.vehicles.view'], render: () => <VehiclesKpi /> },
  { id: 'dealerships', any: ['core.users.view'], render: () => <DealershipsKpi /> },
  { id: 'branches', any: ['core.users.view'], render: () => <BranchesKpi /> },
  { id: 'users', any: ['core.users.view'], render: () => <ActiveUsersKpi /> },
  { id: 'activity', any: ['core.audit.view'], span: 3, render: () => <RecentActivity /> },
];
