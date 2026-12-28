/**
 * Sidebar navigation. Each item is shown only if the user holds any of its permissions
 * (UI convenience; every route and endpoint is still authorized server-side).
 * Modules add their sections here as they ship; sections of modules switched off in
 * shared/config/modules.ts are hidden.
 */
import { isModuleEnabled, type ModuleKey } from '@/shared/config';

export interface NavItem {
  label: string;
  to: string;
  any: readonly string[];
  /** Hidden for someone who holds any of these (a view-only permission can give access without the menu item). */
  hideIf?: readonly string[];
  /** Unless they also hold any of these (e.g. hidden for the Sales Admin, shown to whoever also books PPF). */
  unlessAlso?: readonly string[];
  /** Never shown to whoever holds any of these (they have it in another section). */
  notIf?: readonly string[];
  /** Only for those who hold one of `any` at a dealership of this brand. */
  brand?: string;
}

export interface NavSection {
  /** The key (also picks the icon). */
  title: string;
  /** What the menu shows, when different from the key ("After sales" for Service). */
  label?: string;
  module?: ModuleKey;
  items: NavItem[];
}

const ALL_SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', to: '/', any: [] },
      // Everyone sees their own activity; managers also get their team's (a tab on the page).
      { label: 'Activity', to: '/activity', any: [] },
      // Everyone: what happens at their dealership, live (the bell in the top bar opens the latest).
      { label: 'Notifications', to: '/notifications', any: [] },
    ],
  },
  {
    title: 'Sales',
    module: 'sales',
    items: [
      { label: 'Leads', to: '/sales/leads', any: ['sales.leads.view_all', 'sales.leads.view_own', 'sales.leads.view_converted'] },
      // The CRO: every social media (Meta ad) lead of the dealership to call, and the salespeople's leads (read-only).
      // Managers and the Assistant Manager too: their Leads tab is the salespeople's leads; the social media ones are here.
      { label: 'Social media leads', to: '/sales/leads?group=social&range=all', any: ['sales.leads.view_social', 'sales.leads.view_all'] },
      { label: 'Salesperson leads', to: '/sales/leads?group=salespeople&range=all', any: ['sales.leads.view_team'] },
      // Leads the customer is not interested in (each person sees their own; managers the team's).
      { label: 'Lost leads', to: '/sales/leads?lost=true&range=all', any: ['sales.leads.view_all', 'sales.leads.view_own'] },
      // Reports of leads (social media and salespeople's), with every follow-up remark: Excel (CSV) and PDF.
      { label: 'Duplicate customers', to: '/sales/leads?escalated=true&range=all', any: ['sales.leads.convert_escalated'] },
      // Every booked order by stage (a salesperson: their own customers' cars).
      { label: 'Deliveries', to: '/sales/delivery-status', any: ['sales.orders.view_all', 'sales.deliveries.view_all', 'sales.deliveries.view_own', 'sales.leads.convert_own'] },
      { label: 'Open stock', to: '/sales/stock', any: ['sales.stock.view', 'sales.stock.list'] },
      { label: 'Sales orders', to: '/sales/orders', any: ['sales.orders.view_all', 'sales.orders.view_own'] },
      { label: 'Cancelled orders', to: '/sales/cancelled-orders', any: ['sales.orders.view_all', 'sales.orders.view_own'] },
      { label: 'Payments', to: '/sales/payments', any: ['sales.payments.manage'] },
      // EMI (Easy Drive) orders, their monthly cheques and the plan list.
      { label: 'EMI orders', to: '/sales/emi', any: ['sales.emi.manage'] },
      { label: 'Cars delivered', to: '/sales/orders?status=delivered&range=all', any: ['sales.orders.view_all', 'sales.deliveries.view_all'] },
      // Not for the Delivery Team (who move the cars but do not record the invoices).
      { label: 'Invoices received', to: '/sales/orders?invoice=received&range=all', any: ['sales.orders.invoice', 'sales.orders.view_all'], hideIf: ['sales.orders.allocate'], unlessAlso: ['sales.orders.invoice'] },
      { label: 'Invoices not received', to: '/sales/orders?invoice=pending&range=all', any: ['sales.orders.invoice', 'sales.orders.view_all'], hideIf: ['sales.orders.allocate'], unlessAlso: ['sales.orders.invoice'] },
      // Not for the Sales Admin (who only looks at quotations and can still reach one by link): no Quotations menu.
      { label: 'Quotations', to: '/sales/quotations', any: ['sales.quotations.view_all', 'sales.quotations.view_own'], hideIf: ['sales.orders.create'], unlessAlso: ['sales.quotations.create'] },
      // Not for the Sales Admin: they raise orders and only look at PPF vouchers (still reachable by link), so no PPF menu.
      { label: 'PPF slots', to: '/sales/ppf-slots', any: ['sales.ppf.slots', 'sales.ppf.create', 'sales.ppf.view_all', 'sales.ppf.view_own'], hideIf: ['sales.orders.create'], unlessAlso: ['sales.ppf.slots', 'sales.ppf.create'] },
      { label: 'PPF cars & vouchers', to: '/sales/ppf-forms', any: ['sales.ppf.view_all', 'sales.ppf.view_own'], hideIf: ['sales.orders.create'], unlessAlso: ['sales.ppf.slots', 'sales.ppf.create'] },
      // The PPF team: delivered cars and their 1st / 2nd maintenance dates.
      { label: 'Maintenance schedule', to: '/sales/ppf-maintenance', any: ['sales.ppf.slots'] },
      // Jetour only, for the sales team (not the Sales Admin); the store has them in its own section.
      { label: 'Accessories vouchers', to: '/sales/accessories', any: ['sales.accessories.view_own', 'sales.accessories.view_all'], brand: 'Jetour', hideIf: ['sales.orders.create'], unlessAlso: ['sales.accessories.manage_prices'], notIf: ['parts.catalog.manage'] },
      { label: 'Document formats', to: '/sales/document-formats', any: ['sales.templates.manage'] },
      { label: 'Variant codes', to: '/sales/variants', any: ['sales.templates.manage'] },
      // Every member of the sales department applies; the Assistant Manager / Manager approve.
      { label: 'Leave applications', to: '/sales/leave', any: ['sales.leave.apply', 'sales.leave.approve'] },
    ],
  },
  {
    // Every report in one place: cards for the bookings, delivered cars, invoices and stock sheets, and the older reports.
    title: 'Our reports',
    module: 'sales',
    items: [
      { label: 'All reports', to: '/sales/reports', any: ['sales.orders.view_all', 'sales.stock.view', 'sales.stock.list', 'sales.deliveries.view_all', 'sales.reports.view', 'sales.leads.view_all'] },
      { label: 'Order intake report', to: '/sales/order-intake', any: ['sales.orders.view_all'] },
      { label: 'Leads report', to: '/sales/leads-report', any: ['sales.leads.view_social', 'sales.leads.view_team', 'sales.leads.view_all'] },
      { label: 'Delivery report', to: '/sales/delivery-report', any: ['sales.deliveries.view_all'] },
      { label: 'Commission', to: '/sales/commission', any: ['sales.commission.view'] },
      { label: 'PPF commission', to: '/sales/ppf-commission', any: ['sales.ppf.view_all', 'sales.ppf.view_own', 'sales.ppf.slots', 'sales.ppf_commission.pay'], hideIf: ['sales.orders.create'], unlessAlso: ['sales.ppf.slots', 'sales.ppf.create', 'sales.ppf_commission.pay'] },
      { label: 'Track record', to: '/sales/track-record', any: ['sales.ppf.view_all', 'sales.ppf.view_own', 'sales.reports.view'] },
      { label: 'Team report', to: '/sales/team', any: ['sales.reports.view'] },
    ],
  },
  {
    title: 'Service',
    label: 'After sales',
    module: 'service',
    items: [
      { label: 'Services due (call list)', to: '/service/reminders', any: ['service.reminders.view'] },
      // Booked from the call list by the CRO; the service advisors see who is coming in.
      { label: 'Appointments', to: '/service/appointments', any: ['service.reminders.view'] },
      { label: 'Service visits', to: '/service/visits', any: ['service.visits.view', 'service.visits.view_own'] },
      { label: 'Job cards', to: '/service/job-cards', any: ['service.job_cards.view'] },
      { label: 'Quotations', to: '/service/estimates', any: ['service.estimates.view', 'service.estimates.view_own'] },
      { label: 'Service schedules', to: '/service/setup/schedules', any: ['service.setup.view'] },
      { label: 'Inspection checklist', to: '/service/setup/checklist', any: ['service.setup.view'] },
    ],
  },
  {
    title: 'Parts',
    label: 'Store (parts)',
    module: 'parts',
    items: [
      { label: 'Store stock', to: '/parts/inventory', any: ['parts.stock.view'] },
      { label: 'Quotations', to: '/service/estimates', any: ['service.estimates.store_view'] },
      { label: 'Receive parts', to: '/parts/receive', any: ['parts.receipts.create'] },
      { label: 'Parts requests', to: '/parts/requests?kind=request', any: ['parts.requests.view'] },
      { label: 'Part returns (from the workshop)', to: '/parts/requests?kind=return', any: ['parts.receipts.view'] },
      { label: 'Issue parts (RO / job card)', to: '/parts/issue', any: ['parts.issues.create'] },
      { label: 'Counter sale', to: '/parts/issue?for=counter', any: ['parts.issues.create'] },
      { label: 'Counter sale invoices', to: '/accounts/invoices?sourceType=counter_sale', any: ['parts.issues.create'] },
      // Jetour's accessories vouchers, for the store: the Store Manager issues them and keeps the price list; other store staff look at them.
      { label: 'Accessories vouchers', to: '/sales/accessories', any: ['sales.accessories.view_all'], brand: 'Jetour', hideIf: ['sales.accessories.create'], unlessAlso: ['parts.catalog.manage'] },
      { label: 'Reports', to: '/parts/reports', any: ['parts.receipts.view'] },
      { label: 'Price list', to: '/parts/prices', any: ['parts.catalog.view'] },
      { label: 'Items and prices', to: '/parts/manage', any: ['parts.catalog.manage'] },
      { label: 'Purchase orders', to: '/parts/purchase-orders', any: ['parts.purchase_orders.view'] },
      { label: 'Goods receipts', to: '/parts/goods-receipts', any: ['parts.receipts.view'] },
      { label: 'Adjustments', to: '/parts/adjustments', any: ['parts.adjustments.view'] },
      { label: 'Stock movements', to: '/parts/movements', any: ['parts.receipts.view'] },
      { label: 'Suppliers', to: '/parts/suppliers', any: ['parts.suppliers.view'] },
    ],
  },
  {
    title: 'Accounts',
    module: 'accounts',
    items: [
      { label: 'Invoices', to: '/accounts/invoices', any: ['accounts.invoices.view'] },
      { label: 'Payments', to: '/accounts/payments', any: ['accounts.payments.view'] },
      { label: 'Receivables', to: '/accounts/reports/receivables', any: ['accounts.reports.view'] },
      { label: 'Payables', to: '/accounts/reports/payables', any: ['accounts.reports.view'] },
      { label: 'Trial balance', to: '/accounts/reports/trial-balance', any: ['accounts.reports.view'] },
      { label: 'Journal', to: '/accounts/journals', any: ['accounts.journals.view'] },
      { label: 'Chart of accounts', to: '/accounts/chart', any: ['accounts.chart.view'] },
    ],
  },
  {
    title: 'Customers & vehicles',
    module: 'crm',
    items: [
      { label: 'Search', to: '/crm/search', any: ['master.customers.view', 'master.vehicles.view'] },
      { label: 'Customers', to: '/crm/customers', any: ['master.customers.view'] },
      { label: 'Vehicles', to: '/crm/vehicles', any: ['master.vehicles.view'] },
      { label: 'Vehicle models', to: '/crm/vehicle-models', any: ['master.models.manage'] },
    ],
  },
  {
    title: 'Administration',
    module: 'admin',
    items: [
      { label: 'Dealerships', to: '/admin/dealerships', any: ['core.dealerships.update'] },
      { label: 'Branches', to: '/admin/branches', any: ['core.branches.update'] },
      { label: 'Users & staff', to: '/admin/users', any: ['core.users.view'] },
      { label: 'Roles & permissions', to: '/admin/roles', any: ['core.roles.manage', 'core.audit.view'] },
      { label: 'Legal entities', to: '/admin/legal-entities', any: ['core.entities.view'] },
      { label: 'Accounting entities', to: '/admin/accounting-entities', any: ['core.entities.view'] },
      { label: 'Audit log', to: '/admin/audit', any: ['core.audit.view'] },
      { label: 'Reverse PPF commission', to: '/admin/ppf-commission', any: ['core.ppf_commission.reverse'] },
    ],
  },
];

export const NAVIGATION: NavSection[] = ALL_SECTIONS.filter((s) => !s.module || isModuleEnabled(s.module));
