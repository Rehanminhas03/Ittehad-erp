/**
 * Starting role templates, applied by `npm run db:migrate` / `db:seed`.
 * Roles are ordinary data afterwards: an admin can rename them, edit their permissions,
 * or create new ones at runtime. Authorization code never checks role names.
 *
 * When a new permission code appears in the catalog (e.g. a new module ships), it is granted
 * to the existing roles whose template patterns match it. Permissions an admin removed
 * earlier are never re-added (only newly-created codes are considered).
 */
export interface RoleTemplate {
  name: string;
  description: string;
  patterns: readonly string[];
  /** Permissions the patterns would match but this role does not get. */
  except?: readonly string[];
  /** Permission that lets its holders assign this role and manage its holders (see role.delegatedBy). */
  delegatedBy?: string;
}

/** Sales staff roles a Sales Manager may hire, reset and deactivate at their dealership. */
const SALES_TEAM = 'sales.team.manage';

export const DEFAULT_ROLES: readonly RoleTemplate[] = [
  {
    name: 'System Admin',
    description: 'Full access to everything. Assign globally.',
    patterns: ['*'],
  },
  {
    name: 'Management',
    description: 'Read-only access across modules, including cross-dealership reports when assigned globally.',
    patterns: ['*.view', '*.view_all', 'reports.*', 'core.activity.*'],
  },
  {
    name: 'CEO',
    description: 'The administrator portal: sees everything across all dealerships, read-only: sales (leads, social media leads, quotations, orders, deliveries, stock), after-sales, the store (stock, receipts, price list, reports), dashboards and the activity log. Assign globally.',
    patterns: ['*.view', '*.view_*', 'reports.*', 'core.activity.*'],
  },
  {
    name: 'Dealership Manager',
    description: 'Runs one dealership: all operational rights and approvals within it.',
    patterns: [
      'core.dealerships.view', 'core.dealerships.update', 'core.branches.*', 'core.entities.view',
      'core.users.*', 'core.roles.view', 'core.audit.view', 'core.activity.*',
      'master.*', 'sales.*', 'service.*', 'parts.*', 'accounts.*', 'reports.*',
    ],
    // PPF commission is paid by Accounts, the Sales Manager and the System Admin.
    except: ['sales.ppf_commission.pay'],
  },
  // ---- Sales department: always assigned per dealership (see sales/permissions.ts) ----
  {
    name: 'Salesperson',
    delegatedBy: SALES_TEAM,
    description: 'Logs walk-ins and calls, follows them up and converts own leads. Sees only own leads and the sales orders raised for them.',
    patterns: [
      'sales.accessories.view_own', 'sales.accessories.create',
      'sales.leave.apply',
      'core.dealerships.view', 'core.branches.view', 'master.models.view',
      'sales.leads.view_own', 'sales.leads.create', 'sales.leads.update_own', 'sales.leads.convert_own', 'sales.orders.view_own',
      'sales.quotations.view_own', 'sales.quotations.create', 'sales.quotations.update_own', 'sales.ppf.view_own', 'sales.ppf.create', 'sales.ppf.update_own',
      'sales.variants.view', 'sales.stock.list',
    ],
  },
  {
    name: 'CRO',
    delegatedBy: SALES_TEAM,
    description: 'Works social / digital leads: at least 3 follow-ups before exhausting, marks visits, converts own leads.',
    patterns: [
      'sales.accessories.view_own', 'sales.accessories.create',
      'sales.leave.apply',
      'core.dealerships.view', 'core.branches.view', 'master.models.view',
      'sales.leads.view_own', 'sales.leads.create', 'sales.leads.update_own', 'sales.leads.convert_own', 'sales.leads.record_visit', 'sales.orders.view_own',
      'sales.leads.view_social', 'sales.leads.view_team', 'sales.leads.transfer',
      'sales.quotations.view_own', 'sales.quotations.create', 'sales.quotations.update_own', 'sales.ppf.view_own', 'sales.ppf.create', 'sales.ppf.update_own',
      'sales.variants.view',
      // After sales: the CRO calls customers whose service is due and sees their visits and job cards.
      'service.reminders.view', 'service.reminders.update', 'service.visits.view', 'service.job_cards.view', 'master.customers.view', 'master.vehicles.view',
    ],
  },
  {
    name: 'Assistant Manager',
    delegatedBy: SALES_TEAM,
    description: "Oversees every lead of the dealership; logs leads for a salesperson or themselves and converts their own; converts other salespeople's leads only when sent to them as a duplicate customer; reopens exhausted leads; follows orders: marks an approved order's car in transit and schedules the delivery once the car is received.",
    patterns: [
      'sales.accessories.view_all', 'sales.accessories.create',
      'master.customers.view',
      'sales.leave.apply', 'sales.leave.approve',
      'core.dealerships.view', 'core.branches.view', 'master.models.view', 'sales.leads.view_all', 'sales.leads.convert_escalated',
      'sales.leads.reassign', 'sales.leads.appointment', 'sales.leads.correct_conversion',
      'sales.leads.create', 'sales.leads.update_own', 'sales.leads.convert_own', 'sales.leads.reopen',
      'sales.orders.view_all', 'sales.orders.dispatch', 'sales.orders.invoice', 'sales.deliveries.view_all', 'sales.deliveries.schedule', 'sales.stock.view',
      'master.models.manage_brand',
      'sales.quotations.view_all', 'sales.quotations.create', 'sales.quotations.update', 'sales.ppf.view_all', 'sales.ppf.create', 'sales.ppf.update',
      'sales.templates.manage', 'sales.variants.view',
    ],
  },
  {
    name: 'Sales Manager',
    // A Sales Manager may appoint another Sales Manager at their dealership (a peer: no more rights).
    delegatedBy: SALES_TEAM,
    description: 'Department head: everything the Assistant Manager sees, the team report and track record, all orders and stock; logs and converts own leads and converts any lead for its salesperson (with quotations and PPF vouchers); reopens exhausted leads; approves orders (draft or submitted), marks their car in transit and schedules the delivery once the car is received; hires, resets and deactivates sales staff.',
    patterns: [
      'sales.accessories.view_all', 'sales.accessories.create', 'sales.accessories.manage_prices',
      'master.customers.view',
      'sales.leave.apply', 'sales.leave.approve',
      'core.dealerships.view', 'core.branches.view', 'master.models.view', 'master.models.manage_brand', 'core.roles.view',
      'core.users.view', 'core.users.create', 'core.users.update', 'core.users.assign_roles', 'sales.team.manage',
      'core.activity.view_team',
      'sales.leads.view_all', 'sales.leads.create', 'sales.leads.update_own', 'sales.leads.convert_own', 'sales.leads.convert_any', 'sales.leads.reopen',
      'sales.leads.reassign', 'sales.leads.appointment', 'sales.leads.correct_conversion', 'sales.orders.view_all', 'sales.orders.update', 'sales.orders.cancel', 'sales.emi.manage', 'sales.orders.dispatch', 'sales.orders.invoice', 'sales.deliveries.view_all', 'sales.deliveries.schedule', 'sales.stock.view',
      'sales.quotations.view_all', 'sales.quotations.create', 'sales.quotations.update_own', 'sales.ppf.view_all', 'sales.ppf.create', 'sales.ppf.update_own',
      'sales.templates.manage', 'sales.variants.view',
      'sales.reports.view', 'sales.ppf_commission.pay',
    ],
  },
  {
    name: 'Sales Admin',
    delegatedBy: SALES_TEAM,
    description: 'Sees leads once converted and raises the sales order (PBO / CBO); enters the vehicle chassis / engine number; marks an approved order\'s car in transit and schedules the delivery once the car is received.',
    patterns: [
      'sales.leave.apply', 'sales.payments.manage', 'sales.emi.manage', 'sales.orders.clear', 'sales.orders.invoice', 'sales.leads.correct_conversion', 'sales.stock.manage',
      'core.dealerships.view', 'core.branches.view', 'master.models.view', 'master.customers.view',
      // The Admin can also log a lead of their own and convert it.
      'sales.leads.create', 'sales.leads.view_own', 'sales.leads.update_own', 'sales.leads.convert_own',
      'sales.leads.view_converted', 'sales.leads.update_converted', 'sales.orders.view_all',
      // Every lead of the dealership, as the Sales Manager sees them, and converts any of them for its salesperson.
      'sales.leads.view_all', 'sales.leads.convert_any', 'sales.orders.create', 'sales.orders.update',
      'sales.orders.cancel', 'sales.orders.dispatch', 'sales.deliveries.view_all', 'sales.deliveries.schedule', 'sales.deliveries.complete', 'sales.stock.view', 'sales.quotations.view_all', 'sales.ppf.view_all', 'sales.variants.view',
    ],
  },
  {
    name: 'Delivery Team',
    delegatedBy: SALES_TEAM,
    description: 'Open stock: registers incoming vehicles (straight onto a waiting order), allocates them to booked orders, moves them through logistics (marks the car received when it arrives), sees and schedules deliveries, hands the car over once the order is approved. No access to leads.',
    patterns: [
      'sales.leave.apply',
      'core.dealerships.view', 'core.branches.view', 'master.models.view',
      'sales.stock.view', 'sales.stock.manage', 'sales.orders.view_all', 'sales.orders.allocate',
      'sales.deliveries.view_all', 'sales.deliveries.schedule', 'sales.deliveries.complete', 'sales.variants.view',
    ],
  },
  {
    name: 'PPF Team',
    description: 'The paint protection film bay (one login for the group): sees which days are free or booked for every dealership and who booked them, books cars into the bay directly (cars from our own reference), cancels bookings, and issues and corrects PPF vouchers. No access to leads or quotations.',
    patterns: [
      'sales.leave.apply',
      'core.dealerships.view', 'core.branches.view', 'master.models.view',
      'sales.ppf.view_all', 'sales.ppf.create', 'sales.ppf.update', 'sales.ppf.slots', 'sales.variants.view',
    ],
  },
  {
    name: 'Service Manager',
    description: 'Oversees workshop, approves estimates.',
    patterns: ['core.dealerships.view', 'core.branches.view', 'master.*', 'service.*', 'sales.variants.view', 'parts.requests.*', 'parts.catalog.view', 'parts.stock.view', 'accounts.invoices.view', 'accounts.invoices.create', 'accounts.invoices.issue', 'accounts.payments.view', 'accounts.payments.create', 'reports.service.*'],
  },
  {
    name: 'Service Advisor',
    description: 'Opens visits, job cards, inspections and estimates; keeps the service schedules and the inspection checklist up to date.',
    patterns: [
      'core.dealerships.view', 'core.branches.view', 'master.*.view', 'master.*.create', 'master.*.update',
      'master.ownership.manage', 'service.*.view', 'service.*.create', 'service.*.update', 'service.setup.manage', 'service.job_cards.close', 'service.estimates.submit', 'parts.requests.create', 'parts.requests.view', 'parts.requests.cancel',
      'accounts.invoices.view', 'accounts.invoices.create', 'accounts.invoices.issue', 'accounts.payments.view', 'accounts.payments.create', 'sales.variants.view',
      'parts.catalog.view', 'parts.stock.view', 'reports.service.view_own',
    ],
  },
  {
    name: 'Technician',
    description: 'Works job cards: inspections and marking work done.',
    patterns: [
      'core.dealerships.view', 'core.branches.view', 'master.vehicles.view',
      'service.job_cards.view', 'service.job_cards.work', 'service.inspections.*', 'service.setup.view',
    ],
  },
  {
    name: 'Store Manager',
    description: 'Runs the store: adds parts, changes part numbers and prices, receives and issues parts, approves stock adjustments, sees the store report, and sees and prints the counter sale invoices, creates estimates (no submitting for approval), issues Jetour accessories vouchers and keeps their price list. Assigned per dealership.',
    patterns: ['core.dealerships.view', 'core.branches.view', 'parts.*', 'sales.accessories.view_all', 'sales.accessories.create', 'sales.accessories.manage_prices', 'reports.parts.*', 'accounts.invoices.view', 'service.estimates.store_*', 'service.estimates.create', 'service.estimates.update', 'master.models.view', 'master.vehicles.view', 'sales.variants.view'],
  },
  {
    name: 'Storekeeper',
    description: 'The store desk: receives parts from head office, issues them to job cards / repair orders, takes unused parts back, looks up prices.',
    patterns: [
      'core.dealerships.view', 'core.branches.view',
      'sales.accessories.view_all',
      'parts.catalog.view', 'parts.catalog.manage', 'parts.suppliers.view', 'parts.purchase_orders.view', 'parts.purchase_orders.create', 'parts.purchase_orders.update', 'parts.purchase_orders.submit', 'parts.receipts.*', 'parts.stock.view',
      'parts.transfers.*', 'parts.requests.view', 'parts.requests.cancel', 'parts.issues.*', 'parts.adjustments.view', 'parts.adjustments.create',
      'accounts.invoices.view', 'service.estimates.store_*',
    ],
  },
  {
    name: 'Cashier',
    description: 'Takes the money at the counter: sees job cards and invoices, issues the invoice of a finished job card and records the customer payment (cash, card, transfer). Cannot change stock or prices.',
    patterns: [
      'core.dealerships.view', 'core.branches.view', 'master.customers.view', 'master.vehicles.view',
      'service.visits.view', 'service.job_cards.view',
      'accounts.invoices.view', 'accounts.invoices.create', 'accounts.invoices.issue', 'accounts.payments.view', 'accounts.payments.create',
      'parts.purchase_orders.view', 'parts.purchase_orders.approve',
    ],
  },
  {
    name: 'Accountant',
    description: 'Invoices, payments and the general ledger. Approves the store\'s purchase orders. Marks the salespeople\'s PPF commission as paid.',
    patterns: ['core.dealerships.view', 'core.branches.view', 'core.entities.view', 'master.customers.view', 'parts.suppliers.view', 'parts.purchase_orders.view', 'parts.purchase_orders.approve', 'accounts.*', 'reports.accounts.*', 'sales.ppf_commission.pay', 'service.job_cards.view'],
  },
];
