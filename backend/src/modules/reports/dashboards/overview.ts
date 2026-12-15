import { query } from '../../../db/client';
import { and, eq, inArray, sql } from '../../../db/sql';
import type { EntityCtx } from '../../../entity/types';
import { pakistanToday } from '../../../lib/dates';
import type { z } from '../../../lib/zod';
import { vehicle } from '../../master/models';
import { stockItem } from '../../parts/models';
import { delivery, lead, salesOrder } from '../../sales/models';
import { visit, estimate } from '../../service/models';
import { assemble, fmtMoney, m, n, pct, StatsByDealership, type MetricDef } from '../engine';
import { ReportsPerm as P } from '../permissions';
import type { DashboardQuery } from '../schemas';
import { ReportScope } from '../scope';

const count = sql`count(*)::int`;

/** The same dates one calendar month earlier (a day that does not exist there is clamped to its last day). */
function monthBefore(iso: string): string {
  const [y, mo, d] = iso.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, mo - 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, mo - 2, Math.min(d, last))).toISOString().slice(0, 10);
}

/** What happened inside one period (leads, orders, deliveries, money received, workshop visits). */
async function periodStats(ctx: EntityCtx, scope: ReportScope, service: ReportScope | null): Promise<StatsByDealership> {
  const stats = new StatsByDealership();
  const leadScope = scope.where({ dealership: lead.dealershipId, branch: lead.branchId });
  const orderScope = scope.where({ dealership: salesOrder.dealershipId, branch: salesOrder.branchId });
  const deliveryScope = scope.where({ dealership: delivery.dealershipId, branch: delivery.branchId });
  const live = sql`${salesOrder.status} <> 'cancelled'`;

  stats.put(
    await query<{ d: number; leads: number; won: number }>(
      ctx.tx,
      sql`select ${lead.dealershipId} as "d", ${count} as "leads",
                 (count(*) filter (where ${lead.status} in ('converted', 'processing', 'completed')))::int as "won"
            from ${lead} where ${and(leadScope, scope.inPeriod(lead.createdAt))} group by ${lead.dealershipId}`,
    ),
  );
  stats.put(
    await query<{ d: number; booked: number; bookedValue: string }>(
      ctx.tx,
      sql`select ${salesOrder.dealershipId} as "d", ${count} as "booked", coalesce(sum(${salesOrder.totalAmount}), 0)::numeric(14, 2)::text as "bookedValue"
            from ${salesOrder} where ${and(orderScope, live, scope.inPeriod(salesOrder.createdAt))} group by ${salesOrder.dealershipId}`,
    ),
  );
  stats.put(
    await query<{ d: number; delivered: number; deliveredValue: string }>(
      ctx.tx,
      sql`select ${delivery.dealershipId} as "d", ${count} as "delivered", coalesce(sum(${salesOrder.totalAmount}), 0)::numeric(14, 2)::text as "deliveredValue"
            from ${delivery} inner join ${salesOrder} on ${eq(salesOrder.id, delivery.salesOrderId)}
           where ${and(deliveryScope, eq(delivery.status, 'delivered'), scope.inPeriod(delivery.deliveredOn))} group by ${delivery.dealershipId}`,
    ),
  );
  // Money received against orders in the period (all payments, by the day they were received).
  stats.put(
    await query<{ d: number; received: string }>(
      ctx.tx,
      sql`select op.dealership_id as "d", coalesce(sum(op.amount), 0)::numeric(14, 2)::text as "received"
            from sales.order_payment op
           where ${and(scope.where({ dealership: sql`op.dealership_id` }), scope.inPeriod(sql`op.received_on`))} group by op.dealership_id`,
    ),
  );
  // PPF vouchers issued, and the accessories vouchers and their payments (Jetour).
  stats.put(
    await query<{ d: number; ppf: number; ppfValue: string }>(
      ctx.tx,
      sql`select pf.dealership_id as "d", count(*)::int as "ppf", coalesce(sum(pf.total_amount), 0)::numeric(14, 2)::text as "ppfValue"
            from sales.ppf_form pf where ${and(scope.where({ dealership: sql`pf.dealership_id` }), scope.inPeriod(sql`pf.created_at`))} group by pf.dealership_id`,
    ),
  );
  stats.put(
    await query<{ d: number; accessories: number }>(
      ctx.tx,
      sql`select av.dealership_id as "d", count(*)::int as "accessories"
            from sales.accessory_voucher av where av.kind = 'voucher' and ${and(scope.where({ dealership: sql`av.dealership_id` }), scope.inPeriod(sql`av.created_at`))} group by av.dealership_id`,
    ),
  );
  stats.put(
    await query<{ d: number; accessoriesPaid: string }>(
      ctx.tx,
      sql`select ap.dealership_id as "d", coalesce(sum(ap.amount), 0)::numeric(14, 2)::text as "accessoriesPaid"
            from sales.accessory_payment ap where ${and(scope.where({ dealership: sql`ap.dealership_id` }), scope.inPeriod(sql`ap.received_on`))} group by ap.dealership_id`,
    ),
  );
  if (service) {
    stats.put(
      await query<{ d: number; visits: number }>(
        ctx.tx,
        sql`select ${visit.dealershipId} as "d", ${count} as "visits" from ${visit}
             where ${and(service.where({ dealership: visit.dealershipId, branch: visit.branchId }), service.inPeriod(visit.arrivedAt))} group by ${visit.dealershipId}`,
      ),
    );
  }
  return stats;
}

/** How things stand right now (open leads, cars waiting / on the way / here, what is overdue, what is still due, the workshop, the store). */
async function nowStats(ctx: EntityCtx, stats: StatsByDealership, scope: ReportScope, service: ReportScope | null, parts: ReportScope | null): Promise<void> {
  const orderScope = scope.where({ dealership: salesOrder.dealershipId, branch: salesOrder.branchId });
  const leadScope = scope.where({ dealership: lead.dealershipId, branch: lead.branchId });
  const today = pakistanToday();

  stats.put(
    await query<{ d: number; openLeads: number }>(
      ctx.tx,
      sql`select ${lead.dealershipId} as "d", ${count} as "openLeads" from ${lead}
           where ${and(leadScope, inArray(lead.status, ['new', 'follow_up', 'visited']))} group by ${lead.dealershipId}`,
    ),
  );
  // Booked orders not yet delivered: the car's whereabouts, what is overdue, the invoice from the maker, and the balance.
  stats.put(
    await query<{ d: number; waiting: number; inTransit: number; atDealer: number; overdue: number; invoicePending: number; balanceDue: string }>(
      ctx.tx,
      sql`select ${salesOrder.dealershipId} as "d",
                 (count(*) filter (where ${vehicle.id} is null or ${vehicle.status} not in ('in_transit', 'received', 'ready_for_delivery')))::int as "waiting",
                 (count(*) filter (where ${vehicle.status} = 'in_transit'))::int as "inTransit",
                 (count(*) filter (where ${vehicle.status} in ('received', 'ready_for_delivery')))::int as "atDealer",
                 (count(*) filter (where ${salesOrder.expectedDeliveryDate} is not null and ${salesOrder.expectedDeliveryDate} < ${today}::date))::int as "overdue",
                 (count(*) filter (where ${salesOrder.invoiceReceivedOn} is null))::int as "invoicePending",
                 coalesce(sum(${salesOrder.totalAmount} - coalesce((select sum(op.amount) from sales.order_payment op where op.sales_order_id = ${salesOrder.id}), 0)), 0)::numeric(14, 2)::text as "balanceDue"
            from ${salesOrder} left join ${vehicle} on ${eq(vehicle.id, salesOrder.vehicleId)}
           where ${and(orderScope, eq(salesOrder.status, 'approved'))} group by ${salesOrder.dealershipId}`,
    ),
  );
  // The PPF bay: cars received and being worked on, and days booked from today.
  stats.put(
    await query<{ d: number; ppfInBay: number }>(
      ctx.tx,
      sql`select pf.dealership_id as "d", count(*)::int as "ppfInBay"
            from sales.ppf_form pf where ${and(scope.where({ dealership: sql`pf.dealership_id` }), sql`pf.bay_status = 'received'`)} group by pf.dealership_id`,
    ),
  );
  stats.put(
    await query<{ d: number; ppfBooked: number }>(
      ctx.tx,
      sql`select ps.dealership_id as "d", count(*)::int as "ppfBooked"
            from sales.ppf_slot ps where ${and(scope.where({ dealership: sql`ps.dealership_id` }), sql`ps.cancelled_at is null and ps.opening = false and ps.blocked = false and ps.finished_on is null and ps.slot_date >= ${today}::date`)} group by ps.dealership_id`,
    ),
  );
  if (service) {
    stats.put(
      await query<{ d: number; inWorkshop: number }>(
        ctx.tx,
        sql`select ${visit.dealershipId} as "d", ${count} as "inWorkshop" from ${visit}
             where ${and(service.where({ dealership: visit.dealershipId, branch: visit.branchId }), inArray(visit.status, ['open', 'in_progress', 'ready']))} group by ${visit.dealershipId}`,
      ),
    );
    stats.put(
      await query<{ d: number; estimatesWaiting: number }>(
        ctx.tx,
        sql`select ${estimate.dealershipId} as "d", ${count} as "estimatesWaiting" from ${estimate}
             where ${and(service.where({ dealership: estimate.dealershipId, branch: estimate.branchId }), eq(estimate.status, 'submitted'))} group by ${estimate.dealershipId}`,
      ),
    );
  }
  if (parts) {
    stats.put(
      await query<{ d: number; stockValue: string }>(
        ctx.tx,
        sql`select ${stockItem.dealershipId} as "d", coalesce(sum(${stockItem.quantityOnHand} * ${stockItem.averageCost}), 0)::numeric(14, 2)::text as "stockValue" from ${stockItem}
             where ${parts.where({ dealership: stockItem.dealershipId, branch: stockItem.branchId })} group by ${stockItem.dealershipId}`,
      ),
    );
  }
}

/**
 * The overview for the administrator: this period against the same dates a month earlier, how things stand now, and the
 * dealerships side by side. After-sales and store figures appear only for those who may see those dashboards.
 */
export async function overviewDashboard(ctx: EntityCtx, q: z.output<typeof DashboardQuery>) {
  const scope = new ReportScope(ctx, { view: P.salesView }, q);
  const before = new ReportScope(ctx, { view: P.salesView }, { dealershipId: q.dealershipId, from: monthBefore(scope.from), to: monthBefore(scope.to) });
  const service = ctx.access.has(P.serviceView) ? new ReportScope(ctx, { view: P.serviceView }, q) : null;
  const serviceBefore = service ? new ReportScope(ctx, { view: P.serviceView }, { dealershipId: q.dealershipId, from: before.from, to: before.to }) : null;
  const parts = ctx.access.has(P.partsView) ? new ReportScope(ctx, { view: P.partsView }, q) : null;

  const stats = await periodStats(ctx, scope, service);
  await nowStats(ctx, stats, scope, service, parts);
  const prev = await periodStats(ctx, before, serviceBefore);

  const G = { money: 'Sales and money', pipeline: 'Leads and orders', cars: 'Stock and delivery', ppf: 'PPF and accessories', after: 'After sales' };
  const metrics: (MetricDef & { group: string; previous?: (s: Record<string, string | number>) => string | number | null })[] = [
    { group: G.money, key: 'bookedValue', label: 'Booked value', format: 'money', value: (s) => m(s, 'bookedValue'), previous: (s) => m(s, 'bookedValue'), hint: (s) => `${n(s, 'booked')} orders`, to: '/sales/orders', compare: true },
    { group: G.money, key: 'deliveredValue', label: 'Delivered sales value', format: 'money', value: (s) => m(s, 'deliveredValue'), previous: (s) => m(s, 'deliveredValue'), hint: (s) => `${n(s, 'delivered')} cars delivered`, to: '/sales/delivery-status?stage=delivered&range=all' },
    { group: G.money, key: 'delivered', label: 'Cars delivered', format: 'number', value: (s) => n(s, 'delivered'), previous: (s) => n(s, 'delivered'), compare: true },
    { group: G.money, key: 'received', label: 'Money received', format: 'money', value: (s) => m(s, 'received'), previous: (s) => m(s, 'received'), hint: () => 'payments received in the period', to: '/sales/payments', compare: true },
    { group: G.money, key: 'balanceDue', label: 'Balance due on open orders', format: 'money', value: (s) => m(s, 'balanceDue'), hint: () => 'booked orders, not yet delivered', to: '/sales/payments', compare: true },
    { group: G.pipeline, key: 'leads', label: 'New leads', format: 'number', value: (s) => n(s, 'leads'), previous: (s) => n(s, 'leads'), to: '/sales/leads?range=all', compare: true },
    { group: G.pipeline, key: 'conversion', label: 'Lead conversion', format: 'percent', value: (s) => pct(n(s, 'won'), n(s, 'leads')), previous: (s) => pct(n(s, 'won'), n(s, 'leads')), hint: () => 'of the leads created' },
    { group: G.pipeline, key: 'openLeads', label: 'Open leads now', format: 'number', value: (s) => n(s, 'openLeads'), hint: () => 'new, follow-up or visited', to: '/sales/leads?range=all' },
    { group: G.pipeline, key: 'booked', label: 'Orders booked', format: 'number', value: (s) => n(s, 'booked'), previous: (s) => n(s, 'booked'), to: '/sales/orders' },
    { group: G.cars, key: 'waiting', label: 'Waiting for a car', format: 'number', value: (s) => n(s, 'waiting'), to: '/sales/delivery-status?stage=waiting&range=all' },
    { group: G.cars, key: 'inTransit', label: 'In transit', format: 'number', value: (s) => n(s, 'inTransit'), to: '/sales/delivery-status?stage=in_transit&range=all', compare: true },
    { group: G.cars, key: 'atDealer', label: 'Received, to hand over', format: 'number', value: (s) => n(s, 'atDealer'), to: '/sales/delivery-status?stage=received&range=all', compare: true },
    { group: G.cars, key: 'overdue', label: 'Past expected delivery', format: 'number', value: (s) => n(s, 'overdue'), to: '/sales/delivery-status?range=all&overdue=true' },
    { group: G.cars, key: 'invoicePending', label: 'Invoices not received', format: 'number', value: (s) => n(s, 'invoicePending'), to: '/sales/orders?invoice=pending&range=all' },
  ];
  metrics.push(
    { group: G.ppf, key: 'ppfValue', label: 'PPF sold', format: 'money', value: (s) => m(s, 'ppfValue'), previous: (s) => m(s, 'ppfValue'), hint: (s) => `${n(s, 'ppf')} vouchers`, to: '/sales/ppf-forms' },
    { group: G.ppf, key: 'ppfInBay', label: 'PPF cars in the bay', format: 'number', value: (s) => n(s, 'ppfInBay'), to: '/sales/ppf-slots' },
    { group: G.ppf, key: 'ppfBooked', label: 'PPF days booked ahead', format: 'number', value: (s) => n(s, 'ppfBooked'), to: '/sales/ppf-slots' },
    { group: G.ppf, key: 'accessories', label: 'Accessories vouchers', format: 'number', value: (s) => n(s, 'accessories'), previous: (s) => n(s, 'accessories'), to: '/sales/accessories' },
    { group: G.ppf, key: 'accessoriesPaid', label: 'Accessories payments received', format: 'money', value: (s) => m(s, 'accessoriesPaid'), previous: (s) => m(s, 'accessoriesPaid'), to: '/sales/accessories' },
  );
  if (service) {
    metrics.push(
      { group: G.after, key: 'visits', label: 'Service visits', format: 'number', value: (s) => n(s, 'visits'), previous: (s) => n(s, 'visits'), to: '/service/visits', compare: true },
      { group: G.after, key: 'inWorkshop', label: 'Cars in the workshop', format: 'number', value: (s) => n(s, 'inWorkshop'), to: '/service/visits', compare: true },
      { group: G.after, key: 'estimatesWaiting', label: 'Estimates awaiting approval', format: 'number', value: (s) => n(s, 'estimatesWaiting'), to: '/service/estimates' },
    );
  }
  if (parts) metrics.push({ group: G.after, key: 'stockValue', label: 'Parts stock value', format: 'money', value: (s) => m(s, 'stockValue'), to: '/parts/inventory' });

  const out = await assemble('overview', 'Overview', scope, stats, metrics);
  const priorTotal = prev.total();
  out.metrics = out.metrics.map((x) => {
    const def = metrics.find((d) => d.key === x.key)!;
    return { ...x, group: def.group, previous: def.previous ? def.previous(priorTotal) : null };
  });
  return out;
}
