import { ReceiveCarButton } from '../stock/VehicleReceived';
import { useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { Link } from 'react-router';
import { ServiceCallPanel } from '@/features/service';
import { TodayPanel } from './TodayPanel';
import { DateRangePicker, type DateRange, lastDays, rangeLabel } from '@/shared/components';
import { PpfBayPanel } from '../ppf/PpfDashboard';
import { Button, Select, StatusBadge } from '@/shared/components/ui';
import { useAuth, usePermission } from '@/shared/hooks';
import { cn, formatDate, formatMoney, humanize } from '@/shared/lib';
import { labelOf, LEAD_SOURCES, LEAD_STATES, ORDER_STATES, P, showsVisited } from '../permissions';
import {
  type Lead,
  type SalesOrder,
  type StockVehicle,
  useGetSalesDashboardQuery,
  useGetSalesTeamReportQuery,
  useListLeadsQuery,
  useListSalesOrdersQuery,
  useListStockVehiclesQuery,
} from '../salesApi';
import { BarList } from './charts/BarList';
import { TrendChart } from './charts/TrendChart';
import { Panel, RecordsTable, StatTile, type TileIcon, type TileTone } from './components';
import { MonthRecord } from './MonthRecord';
import { useSalespersonOptions } from '../team/useSalespersonOptions';
import { ActionNeeded } from '../actions';
import { VehicleReceivedButton } from '../stock/VehicleReceived';
import { DeliverDialog } from '../orders/components/OrderLogistics';
import { ExportButtons } from '../exports/ExportButtons';

// Validated categorical slots (dataviz reference palette): slot 1 blue, slot 2 orange.
const SERIES_LOGGED = { key: 'logged', label: 'Leads logged', color: '#2a78d6' };
const SERIES_CONVERTED = { key: 'converted', label: 'Converted', color: '#eb6834' };

/** Quick ranges; "Custom" in the picker allows any from / to (up to 92 days). */
const PERIODS = [7, 14, 30].map((n) => ({ key: String(n), label: `${n} days`, range: () => lastDays(n) }));
const STOCK_STAGES = ['available', 'booked', 'in_transit', 'received', 'ready_for_delivery', 'hold'] as const;

type Layout = 'manager' | 'admin' | 'delivery' | 'am' | 'sales';

/** Which home dashboard fits the user, decided from permissions (never role names). */
function useLayout(): Layout {
  const perm = usePermission();
  if (perm.can([P.reportsView])) return 'manager';
  if (perm.can([P.ordersCreate])) return 'admin';
  if (perm.can([P.ordersAllocate])) return 'delivery';
  if (perm.can([P.leadsConvertEscalated])) return 'am';
  return 'sales';
}

const SUBTITLES: Record<Layout, string> = {
  manager: 'Your sales department at a glance.',
  admin: 'Converted leads waiting for a sales order, and your orders.',
  delivery: 'Open stock, the delivery queue and hand-overs.',
  am: "Your dealership's leads, and duplicate customers sent to you.",
  sales: 'Your leads, follow-ups and conversions.',
};

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Karachi' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};


const leadColumns = [
  { header: 'Customer', render: (l: Lead) => l.prospectName },
  { header: 'Phone', render: (l: Lead) => <span className="text-slate-600 tabular-nums">{l.prospectMobile}</span> },
  { header: 'Interested in', render: (l: Lead) => <span className="text-slate-600">{l.modelName ?? '—'}</span>, hideOnMobile: true },
  { header: 'Source', render: (l: Lead) => <span className="text-slate-600">{labelOf(LEAD_SOURCES, l.source)}</span>, hideOnMobile: true },
  { header: 'Status', render: (l: Lead) => <StatusBadge status={l.status} /> },
  { header: 'Logged', render: (l: Lead) => <span className="text-slate-500">{formatDate(l.createdAt)}</span>, hideOnMobile: true },
];

/** Cars allocated from the plant to an order (chassis and engine number entered) that have not arrived yet. */
const incomingColumns = [
  { header: 'Chassis no.', render: (v: StockVehicle) => <span className="font-mono text-xs">{v.vin ?? '—'}</span> },
  { header: 'Engine no.', render: (v: StockVehicle) => <span className="font-mono text-xs">{v.engineNo ?? '—'}</span>, hideOnMobile: true },
  { header: 'Car', render: (v: StockVehicle) => <span className="text-slate-700">{[v.modelName, v.variant, v.color].filter(Boolean).join(' · ')}</span> },
  { header: 'Order', render: (v: StockVehicle) => (v.orderNo ? <span className="font-mono text-xs">{v.orderNo}</span> : <span className="text-slate-400">Free stock</span>), hideOnMobile: true },
  { header: 'Customer', render: (v: StockVehicle) => v.customerName ?? '—', hideOnMobile: true },
  { header: 'Allocated', render: (v: StockVehicle) => <span className="text-slate-500">{formatDate(v.updatedAt ?? v.createdAt)}</span> },
  { header: 'Status', render: (v: StockVehicle) => <StatusBadge status={v.status} /> },
  { header: '', render: (v: StockVehicle) => <ReceiveCarButton car={v} /> },
];

const arrivedColumns = (onDeliver: ((v: StockVehicle) => void) | null) => [
  { header: 'Chassis no.', render: (v: StockVehicle) => <span className="font-mono text-xs">{v.vin ?? '—'}</span> },
  { header: 'Engine no.', render: (v: StockVehicle) => <span className="font-mono text-xs">{v.engineNo ?? '—'}</span>, hideOnMobile: true },
  { header: 'Car', render: (v: StockVehicle) => <span className="text-slate-700">{[v.modelName, v.variant, v.color].filter(Boolean).join(' · ')}</span> },
  { header: 'Order', render: (v: StockVehicle) => (v.orderNo ? <span className="font-mono text-xs">{v.orderNo}</span> : <span className="text-slate-400">Free stock</span>), hideOnMobile: true },
  { header: 'Customer', render: (v: StockVehicle) => v.customerName ?? '—', hideOnMobile: true },
  { header: 'Received', render: (v: StockVehicle) => <span className="text-slate-500">{formatDate(v.updatedAt ?? v.createdAt)}</span> },
  { header: 'Status', render: (v: StockVehicle) => <StatusBadge status={v.status} /> },
  { header: '', render: (v: StockVehicle) => <DeliverCar car={v} onDeliver={onDeliver} /> },
];

/** "Car delivered" on a received car that is on an order: opens the hand-over once the car is ready for delivery. */
function DeliverCar({ car, onDeliver }: { car: StockVehicle; onDeliver: ((v: StockVehicle) => void) | null }) {
  if (!onDeliver || !car.orderId) return null;
  if (car.status === 'hold')
    return (
      <Link to={`/sales/orders/${car.orderId}`} className="text-xs font-medium text-brand-700 hover:underline">
        On hold: open the order
      </Link>
    );
  return (
    <Button size="sm" onClick={() => onDeliver(car)}>
      Car delivered
    </Button>
  );
}

/** On a phone the car panels show the car and its button only, so both fit without scrolling sideways. */
const carSummary = {
  header: 'Car',
  render: (v: StockVehicle) => (
    <span style={{ display: 'block', whiteSpace: 'normal' }}>
      <span className="block text-slate-900">{[v.modelName, v.variant, v.color].filter(Boolean).join(' · ')}</span>
      <span className="block font-mono text-xs text-slate-500">{v.vin ?? v.engineNo ?? '—'}</span>
      <span className="block text-xs text-slate-500">{[v.customerName ?? 'Free stock', humanize(v.status)].join(' · ')}</span>
    </span>
  ),
};

const PHONE = '(max-width: 767px)';
const usePhone = () =>
  useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(PHONE);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    () => window.matchMedia(PHONE).matches,
  );

/** The hand-over, opened straight from the dashboard (the PDI is asked first when it is not clear). */
function DeliverCarDialog({ car, onClose }: { car: StockVehicle; onClose: () => void }) {
  return <DeliverDialog orderId={car.orderId!} title={car.customerName ?? car.orderNo ?? ''} customerName={car.customerName} onClose={onClose} />;
}

const orderColumns = [
  { header: 'Order', render: (o: SalesOrder) => <span className="font-mono text-xs">{o.orderNo}</span> },
  { header: 'Customer', render: (o: SalesOrder) => o.customerName },
  { header: 'Model', render: (o: SalesOrder) => <span className="text-slate-600">{o.modelName}</span>, hideOnMobile: true },
  { header: 'Vehicle', render: (o: SalesOrder) => (o.vehicleStatus ? <StatusBadge status={o.vehicleStatus} /> : <span className="text-amber-700">Pending</span>) },
  { header: 'Total', render: (o: SalesOrder) => <span className="tabular-nums">{formatMoney(o.totalAmount)}</span>, className: 'text-right', hideOnMobile: true },
  { header: 'Status', render: (o: SalesOrder) => <StatusBadge status={o.status} /> },
];

/**
 * The home page of every sales role, in glass: four KPI tiles, a trend chart, a breakdown and the
 * latest records. All figures come from the server within the user's own scope.
 */
export function SalesDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const perm = usePermission();
  const layout = useLayout();
  const phone = usePhone();
  const [delivering, setDelivering] = useState<StockVehicle | null>(null);
  const [period, setPeriod] = useState<{ key: string; range: DateRange }>({ key: '14', range: lastDays(14) });
  const custom = period.key === 'custom';
  // Team views (Manager, Assistant Manager, Admin): every figure and list for one salesperson.
  const personOptions = useSalespersonOptions();
  const canPickPerson = (layout === 'manager' || layout === 'am' || layout === 'admin') && personOptions.length > 0;
  const [ownerId, setOwnerId] = useState<number | null>(null);
  const person = canPickPerson ? ownerId : null;
  const personName = personOptions.find((o) => Number(o.value) === person)?.label;
  const { data, isLoading, isFetching } = useGetSalesDashboardQuery({
    ...(custom ? { from: period.range.from, to: period.range.to } : { days: Number(period.key) }),
    ownerId: person ?? undefined,
  });

  const reportDealership = perm.dealershipsFor(P.reportsView)[0]?.id;
  const team = useGetSalesTeamReportQuery(
    { dealershipId: reportDealership!, from: data?.period.from, to: data?.period.to },
    { skip: layout !== 'manager' || !reportDealership || !data },
  );

  const canLeads = !!data?.leads;
  const recordsLeads = useListLeadsQuery(
    { ...(layout === 'admin' ? { pageSize: 6, status: 'converted', sort: '-convertedAt' } : layout === 'am' ? { pageSize: 6, escalated: 'true' } : { pageSize: 6 }), ownerId: person ?? undefined },
    { skip: layout === 'delivery' || layout === 'manager' || (!!data && !canLeads) },
  );
  // Delivery team: the cars allocated from the plant and not received yet (they arrive in a few days).
  const incomingCars = useListStockVehiclesQuery({ incoming: 'true', pageSize: 8, sort: '-createdAt' }, { skip: layout !== 'delivery' });
  // …and the cars that have arrived and are not delivered yet (they leave this list when handed over).
  const arrivedCars = useListStockVehiclesQuery({ arrived: 'true', pageSize: 8, sort: '-updatedAt' }, { skip: layout !== 'delivery' });
  // Received cars whose PDI is pending or has an issue: they cannot be delivered until it is done.
  const showPdi = (layout === 'delivery' || layout === 'admin' || layout === 'manager') && perm.can(P.stockView);
  const pdiOpenCars = useListStockVehiclesQuery({ pdiOpen: 'true', pageSize: 1 }, { skip: !showPdi });
  const recordsOrders = useListSalesOrdersQuery(
    { pageSize: 6, live: 'true' as const, sort: '-createdAt', salespersonId: person ?? undefined },
    { skip: layout !== 'delivery' && layout !== 'manager' },
  );

  const leads = data?.leads;
  const orders = data?.orders;
  const stock = data?.stock;
  const convertedInPeriod = leads?.daily.reduce((n, d) => n + d.converted, 0) ?? 0;
  const loggedInPeriod = leads?.daily.reduce((n, d) => n + d.logged, 0) ?? 0;
  const periodLabel = custom ? rangeLabel(period.range) : `last ${period.key} days`;

  // Each tile opens exactly what it counts: same period, same person.
  const who = person ? `&ownerId=${person}` : '';
  const todayPk = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const inPeriod = data ? `convertedFrom=${data.period.from}&convertedTo=${data.period.to}` : '';
  const links = {
    open: `/sales/leads?open=true&range=all${who}`,
    today: `/sales/leads?createdOn=${todayPk}&range=all${who}`,
    converted: `/sales/leads?${inPeriod}&range=all${who}`,
    delivered: data ? `/sales/deliveries?status=delivered&deliveredFrom=${data.period.from}&deliveredTo=${data.period.to}` : '/sales/deliveries?status=delivered',
  };

  type Tile = { label: string; value: number | undefined; icon: TileIcon; tone: TileTone; to?: string; hint?: string };
  const byLayout: Record<Layout, Tile[]> = {
    sales: [
      { label: 'Open leads', value: leads?.open, icon: 'leads', tone: 'blue', to: links.open, hint: `of ${leads?.total ?? 0} total leads` },
      { label: 'Follow-ups today', value: leads?.myFollowUpsToday, icon: 'phone', tone: 'aqua', hint: 'Recorded by you' },
      { label: 'Converted', value: convertedInPeriod, icon: 'check', tone: 'orange', to: links.converted, hint: periodLabel },
      { label: 'Processing', value: leads?.byStatus.processing ?? 0, icon: 'clock', tone: 'violet', to: '/sales/leads?status=processing&range=all', hint: 'Sales order raised' },
    ],
    am: [
      { label: 'Leads today', value: leads?.loggedToday, icon: 'today', tone: 'blue', to: links.today, hint: 'Logged today' },
      { label: 'Open leads', value: leads?.open, icon: 'leads', tone: 'aqua', to: links.open, hint: `of ${leads?.total ?? 0} total leads` },
      { label: 'Duplicate customers', value: leads?.escalatedOpen, icon: 'alert', tone: 'orange', to: '/sales/leads?escalated=true&open=true&range=all', hint: 'Sent to you by salespeople' },
      { label: 'Converted', value: convertedInPeriod, icon: 'check', tone: 'violet', to: links.converted, hint: periodLabel },
    ],
    manager: [
      { label: 'Leads today', value: leads?.loggedToday, icon: 'today', tone: 'blue', to: links.today, hint: 'Logged today' },
      { label: 'Open leads', value: leads?.open, icon: 'leads', tone: 'aqua', to: links.open, hint: `of ${leads?.total ?? 0} total leads` },
      { label: 'Cars booked', value: (orders ? (orders.byStatus.draft ?? 0) + (orders.byStatus.submitted ?? 0) + (orders.byStatus.approved ?? 0) : 0), icon: 'order', tone: 'orange', to: '/sales/orders?range=all&live=true', hint: 'Raised by the Sales Admin, not yet delivered' },
      { label: 'Delivered', value: data?.deliveries?.deliveredInPeriod, icon: 'truck', tone: 'violet', to: links.delivered, hint: periodLabel },
    ],
    admin: [
      { label: 'Leads to order', value: leads?.byStatus.converted ?? 0, icon: 'check', tone: 'blue', to: '/sales/leads?status=converted&range=all', hint: 'Converted, no order yet' },
      { label: 'Cars booked', value: (orders ? (orders.byStatus.draft ?? 0) + (orders.byStatus.submitted ?? 0) + (orders.byStatus.approved ?? 0) : 0), icon: 'order', tone: 'aqua', to: '/sales/orders?range=all&live=true', hint: 'Raised, not yet delivered' },
      { label: 'Car not here yet', value: orders?.awaitingVehicle ?? 0, icon: 'clock', tone: 'orange', to: '/sales/delivery-status?range=all&stage=waiting', hint: 'Booked, waiting for the car' },
      { label: 'Delivered', value: orders?.byStatus.delivered ?? 0, icon: 'truck', tone: 'violet', to: '/sales/orders?range=all&status=delivered' },
    ],
    delivery: [
      { label: 'Waiting for a vehicle', value: orders?.awaitingVehicle, icon: 'order', tone: 'orange', to: '/sales/delivery-status?range=all&stage=waiting', hint: 'Booked, car not dispatched yet' },
      { label: 'Free stock', value: stock?.free, icon: 'car', tone: 'blue', to: '/sales/stock?allocated=false' },
      { label: 'Ready for delivery', value: stock?.byStatus.ready_for_delivery ?? 0, icon: 'check', tone: 'aqua', to: '/sales/stock?status=ready_for_delivery' },
    ],
  };
  const tiles = byLayout[layout];

  const leadsByStatus = LEAD_STATES.filter(
    (s) => (s !== 'exhausted' || (leads?.byStatus.exhausted ?? 0) > 0) && (s !== 'visited' || showsVisited(perm)),
  ).map((s) => ({
    label: humanize(s),
    value: leads?.byStatus[s] ?? 0,
    to: `/sales/leads?status=${s}&range=all`,
  }));
  const ordersByStatus = ORDER_STATES.map((s) => ({ label: humanize(s), value: orders?.byStatus[s] ?? 0, to: `/sales/orders?range=all&status=${s}` }));
  const stockByStage = STOCK_STAGES.map((s) => ({ label: humanize(s), value: stock?.byStatus[s] ?? 0, to: `/sales/stock?status=${s}` }));

  const trend =
    layout === 'admin'
      ? { title: 'Leads converted per day', series: [SERIES_CONVERTED] }
      : { title: layout === 'sales' ? 'My leads per day' : 'Leads per day', series: [SERIES_LOGGED, SERIES_CONVERTED] };

  const onDeliver = perm.can(P.deliveriesComplete) ? setDelivering : null;
  // The Delivery Team's cars: on a phone they come first, above everything else.
  const carPanels = layout === 'delivery' && (
    <>
      <Panel title="Cars allocated, on their way" subtitle="Allocated from the plant, not received yet (usually 3 to 4 days). Click one, or use Vehicle received when it arrives." to="/sales/delivery-status?range=all&stage=in_transit">
        <RecordsTable
          rows={incomingCars.data?.items}
          columns={phone ? [carSummary, incomingColumns[incomingColumns.length - 1]!] : incomingColumns}
          href={(v) => `/sales/stock/${v.id}`}
          // A click on a row opens the car's sales order (mark it received, print its documents); a free car opens its page.
          onRowClick={(v) => navigate(v.orderId ? `/sales/orders/${v.orderId}` : `/sales/stock/${v.id}`)}
          loading={incomingCars.isLoading}
          empty="No car is waiting to arrive."
        />
      </Panel>
      <Panel title="Cars received, not delivered yet" subtitle="At the dealership and waiting for hand-over. A car leaves this list when it is delivered and appears under Cars delivered." to="/sales/delivery-status?range=all&stage=received">
        <RecordsTable
          rows={arrivedCars.data?.items}
          columns={phone ? [carSummary, arrivedColumns(onDeliver).at(-1)!] : arrivedColumns(onDeliver)}
          href={(v) => `/sales/stock/${v.id}`}
          onRowClick={(v) => navigate(v.orderId ? `/sales/orders/${v.orderId}` : `/sales/stock/${v.id}`)}
          loading={arrivedCars.isLoading}
          empty="No received car is waiting to be delivered."
        />
      </Panel>
    </>
  );

  return (
    <div className="space-y-3">
      {/* Header + the one row of filters above the charts */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            {greeting()}, {user?.fullName}
          </h1>
          <p className="text-sm text-slate-600">{personName ? `Showing ${personName} only.` : SUBTITLES[layout]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* The Delivery Team marks an arrived car (already in the system) received, with its PDI. */}
          {layout === 'delivery' && <VehicleReceivedButton />}
          {/* Straight to the two Delivery status tabs: the cars on their way, and the cars received. */}
          {layout === 'delivery' && (
            <>
              <Link to="/sales/delivery-status?range=all&stage=in_transit">
                <Button variant="secondary">Cars on the way (in transit)</Button>
              </Link>
              <Link to="/sales/delivery-status?range=all&stage=received">
                <Button variant="secondary">Cars received</Button>
              </Link>
            </>
          )}
          {/* The received cars whose PDI is pending or not clear, one click away. */}
          {showPdi && (
            <Link to="/sales/stock?pdiOpen=true">
              <Button variant="secondary">
                PDI pending / issues
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
                    pdiOpenCars.data?.total ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {pdiOpenCars.data?.total ?? 0}
                </span>
              </Button>
            </Link>
          )}
          {/* Log a walk-in or a call straight from the dashboard (everyone who logs leads). */}
          {perm.can(P.leadsCreate) && (
            <Link to="/sales/leads/new">
              <Button>
                <svg viewBox="0 0 20 20" className="size-4" fill="none" aria-hidden>
                  <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                New Lead
              </Button>
            </Link>
          )}
          {canPickPerson && (
            <Select
              aria-label="Salesperson"
              value={person ?? ''}
              onChange={(e) => setOwnerId(e.target.value ? Number(e.target.value) : null)}
              className={cn('w-48', !!person && '!bg-brand-50 !ring-brand-300')}
            >
              <option value="">{layout === 'manager' ? 'Everyone' : 'All salespeople'}</option>
              {personOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        {layout !== 'delivery' && (
          <DateRangePicker
            presets={PERIODS}
            value={period.key}
            custom={custom ? period.range : undefined}
            onChange={(key, range) => setPeriod({ key, range })}
            maxDays={92}
          />
        )}
        </div>
      </div>

      {phone && carPanels}
      {delivering && <DeliverCarDialog car={delivering} onClose={() => setDelivering(null)} />}

      {/* Today and tomorrow: customer appointments and car deliveries, first thing in the morning. */}
      <TodayPanel />

      {/* The CRO's customer call list (services due) and the appointments booked from it. */}
      {perm.can('service.reminders.view') && <ServiceCallPanel />}

      {/* What is waiting for you (approvals, cars to hand over…), with a pop-up when something is new. */}
      <ActionNeeded />
      {/* The free PPF bay days, with a button to book one. Not on the salespeople's dashboard (they use PPF slots in the sidebar). */}
      {layout !== 'delivery' && layout !== 'sales' && layout !== 'manager' && perm.can(P.ppfCreate) && <PpfBayPanel />}
      {!phone && carPanels}

      {/* Walk-ins and calls come first; the social media leads are shown under them. */}
      {data?.social && (
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">Other leads (walk-ins, calls)</h2>
          <ExportButtons kind="leads" group="salespeople" query={{ activityFrom: data.period.from, activityTo: data.period.to }} periodLabel={periodLabel} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <StatTile key={t.label} {...t} loading={isLoading} />
        ))}
      </div>

      {orders && perm.can(P.ordersInvoice) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile label="Vehicle invoices not received" value={orders.invoicesPending} icon="clock" tone="orange" to="/sales/orders?invoice=pending&range=all" hint="Cars on approved or delivered orders" loading={isLoading} />
          <StatTile label="Vehicle invoices received" value={orders.invoicesReceived} icon="check" tone="aqua" to="/sales/orders?invoice=received&range=all" hint="Recorded with their numbers" loading={isLoading} />
        </div>
      )}
      {leads && layout !== 'delivery' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile label="Test drives done" value={leads.testDrivesInPeriod} icon="check" tone="aqua" to={`/sales/leads?testDriveDone=true&range=all${who}`} hint={periodLabel} loading={isLoading} />
          <StatTile label="Waiting for a test drive" value={leads.testDrivesPending} icon="clock" tone="violet" to={`/sales/leads?open=true&testDriveDone=false&range=all${who}`} hint="Open leads without one" loading={isLoading} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {layout === 'delivery' ? (
          <Panel title="Open stock by stage" subtitle="Undelivered vehicles at your dealership" to="/sales/stock" className="lg:col-span-2">
            <BarList items={stockByStage} empty="No vehicles in stock yet." />
          </Panel>
        ) : (
          <Panel
            title={trend.title}
            subtitle={`${loggedInPeriod} logged · ${convertedInPeriod} converted · ${periodLabel}${isFetching && !isLoading ? ' · updating…' : ''}`}
            to="/sales/leads"
            className="lg:col-span-2"
          >
            {leads ? <TrendChart data={leads.daily} series={trend.series} /> : <div className="h-60" />}
          </Panel>
        )}

        {layout === 'manager' ? (
          <Panel title="Orders by salesperson" subtitle={`Orders raised, ${periodLabel}`} to="/sales/team" toLabel="Team report">
            <BarList
              items={(team.data?.members ?? [])
                .filter((m) => m.leads > 0 || m.ordersRaised > 0)
                .map((m) => ({ label: m.fullName, value: m.ordersRaised }))
                .slice(0, 8)}
              empty="No orders raised yet."
            />
          </Panel>
        ) : layout === 'admin' || layout === 'delivery' ? (
          <Panel title="Sales orders by status" to="/sales/orders">
            <BarList items={ordersByStatus} color="#2a78d6" empty="No sales orders yet." />
          </Panel>
        ) : (
          <Panel title={layout === 'sales' ? 'My leads by status' : 'Leads by status'} to="/sales/leads">
            <div className="mb-4 flex items-baseline gap-2 border-b border-slate-200/70 pb-3">
              <span className="text-3xl font-semibold tracking-tight text-slate-900">{(leads?.total ?? 0).toLocaleString()}</span>
              <span className="text-sm text-slate-600">total leads</span>
              <span className="ml-auto text-xs text-slate-500">{leads?.loggedInPeriod ?? 0} logged, {periodLabel}</span>
            </div>
            <BarList items={leadsByStatus} total={leads?.total} empty="No leads yet." />
          </Panel>
        )}
      </div>

      {/* This month: cars booked / delivered, PPF sold and for how much, quotations. */}
      {layout !== 'delivery' && <MonthRecord userId={person} />}

      {layout === 'manager' || layout === 'delivery' ? (
        <Panel
          title={layout === 'delivery' ? 'Delivery queue' : 'Latest booked orders'}
          subtitle={layout === 'delivery' ? 'Booked orders, newest first' : 'Newest first; the Vehicle column shows where the car is'}
          to={layout === 'delivery' ? '/sales/delivery-status?range=all' : '/sales/orders?range=all&live=true'}
        >
          <RecordsTable
            rows={recordsOrders.data?.items}
            columns={orderColumns}
            href={(o) => `/sales/orders/${o.id}`}
            loading={recordsOrders.isLoading}
            empty={layout === 'delivery' ? 'No booked orders waiting.' : 'No booked orders yet.'}
          />
        </Panel>
      ) : (
        <Panel
          title={layout === 'admin' ? 'Converted leads waiting for an order' : layout === 'am' ? 'Duplicate customers sent to you' : 'Latest leads'}
          to={layout === 'admin' ? '/sales/leads?status=converted&range=all' : layout === 'am' ? '/sales/leads?escalated=true&range=all' : '/sales/leads'}
        >
          <RecordsTable
            rows={recordsLeads.data?.items}
            columns={leadColumns}
            href={(l) => `/sales/leads/${l.id}`}
            loading={recordsLeads.isLoading}
            empty={layout === 'admin' ? 'No converted leads waiting.' : layout === 'am' ? 'No duplicate customers sent to you.' : 'No leads yet — log your first walk-in.'}
          />
        </Panel>
      )}

      {/* Social media (Meta ad) leads: under the other leads (walk-ins, calls). */}
      {data?.social && (
        <section className="space-y-3 border-t border-slate-200/70 pt-5" aria-label="Social media leads">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Social media leads (Meta ads)</h2>
              <p className="text-sm text-slate-600">Every lead from our Facebook / Instagram ads at your dealership, to call.</p>
            </div>
            <ExportButtons kind="leads" group="social" query={{ activityFrom: data.period.from, activityTo: data.period.to }} periodLabel={periodLabel} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="New today" value={data.social.loggedToday} icon="today" tone="blue" to="/sales/leads?group=social&range=all" hint="From the ads" />
            <StatTile label="Open social leads" value={data.social.open} icon="phone" tone="aqua" to="/sales/leads?group=social&open=true&range=all" hint={`of ${data.social.total} total`} />
            <StatTile label="Logged" value={data.social.loggedInPeriod} icon="leads" tone="orange" to="/sales/leads?group=social&range=all" hint={periodLabel} />
            <StatTile label="Converted" value={data.social.daily.reduce((n, d) => n + d.converted, 0)} icon="check" tone="violet" to={`/sales/leads?group=social&${inPeriod}&range=all`} hint={periodLabel} />
            <StatTile label="Test drives done" value={data.social.testDrivesInPeriod} icon="check" tone="aqua" to="/sales/leads?group=social&testDriveDone=true&range=all" hint={periodLabel} />
            <StatTile label="Waiting for a test drive" value={data.social.testDrivesPending} icon="clock" tone="violet" to="/sales/leads?group=social&open=true&testDriveDone=false&range=all" hint="Open social leads without one" />
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <Panel title="Social media leads per day" subtitle={periodLabel} to="/sales/leads?group=social&range=all" className="lg:col-span-2">
              <TrendChart data={data.social.daily} series={[SERIES_LOGGED, SERIES_CONVERTED]} />
            </Panel>
            <Panel title="Social media leads by status" to="/sales/leads?group=social&range=all">
              <BarList
                items={LEAD_STATES.filter((s) => s !== 'visited' || showsVisited(perm)).map((s) => ({ label: humanize(s), value: data.social!.byStatus[s] ?? 0, to: `/sales/leads?group=social&status=${s}&range=all` }))}
                total={data.social.total}
                empty="No social media leads yet."
              />
            </Panel>
          </div>
        </section>
      )}
    </div>
  );
}
