import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { RequirePermission } from '@/features/auth';
import { PageSpinner } from '@/shared/components/ui';
import { entityRoutes } from '@/shared/routing';
import { deliveryView } from './deliveries/deliveryView';
import { ppfView, quotationView, variantView } from './documents';
import { leadView } from './leads/leadView';
import { orderView } from './orders/orderView';
import { P } from './permissions';
import { stockView } from './stock/stockView';

const LeadsReportPage = lazy(() => import('./reports/LeadsReportPage'));
const OrderIntakeReportPage = lazy(() => import('./reports/OrderIntakeReportPage'));
const SalesReportsPage = lazy(() => import('./reports/SalesReportsPage'));
const TeamReportPage = lazy(() => import('./team/TeamReportPage'));
const TrackRecordPage = lazy(() => import('./team/TrackRecordPage'));
const DocumentFormatsPage = lazy(() => import('./documents/DocumentFormatsPage'));
const StandaloneDocumentPage = lazy(() => import('./documents/StandaloneDocumentPage'));
const PpfCommissionPage = lazy(() => import('./commission/PpfCommissionPage'));
const PpfSlotsPage = lazy(() => import('./ppf/PpfSlotsPage'));
const PpfSlotDayPage = lazy(() => import('./ppf/PpfSlotDayPage'));
const PpfMaintenancePage = lazy(() => import('./ppf/PpfMaintenancePage'));
const PaymentsPage = lazy(() => import('./payments/PaymentsPage'));
const EmiPage = lazy(() => import('./emi/EmiPage'));
const CancelledOrdersPage = lazy(() => import('./cancellations/CancelledOrdersPage'));
const CommissionPage = lazy(() => import('./commission/CommissionPage'));
const DeliveryReportPage = lazy(() => import('./deliveries/DeliveryReportPage'));
const DeliveryStatusPage = lazy(() => import('./deliveries/DeliveryStatusPage'));
const LeaveListPage = lazy(() => import('./leave/LeaveListPage'));
const LeaveDetailPage = lazy(() => import('./leave/LeaveDetailPage'));

const SwappedVehiclesPage = lazy(() => import('./stock/SwappedVehiclesPage'));
const AccessoriesPage = lazy(() => import('./accessories/AccessoriesPage'));

/** Sales module routes (lazy-loaded as one chunk from the app router). */
export default function SalesRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="leads" replace />} />
      {entityRoutes('leads', leadView)}
      {entityRoutes('orders', orderView)}
      {entityRoutes('deliveries', deliveryView)}
      <Route
        path="stock/swapped"
        element={
          <RequirePermission any={[P.stockView, P.stockManage]}>
            <Suspense fallback={<PageSpinner />}>
              <SwappedVehiclesPage />
            </Suspense>
          </RequirePermission>
        }
      />
      {entityRoutes('stock', stockView)}
      {entityRoutes('quotations', quotationView, { create: <Suspense fallback={<PageSpinner />}><StandaloneDocumentPage kind="quotation" /></Suspense> })}
      {entityRoutes('ppf-forms', ppfView, { create: <Suspense fallback={<PageSpinner />}><StandaloneDocumentPage kind="ppf" /></Suspense> })}
      {entityRoutes('variants', variantView)}
      <Route
        path="accessories"
        element={
          <RequirePermission any={['sales.accessories.view_own', 'sales.accessories.view_all']}>
            <Suspense fallback={<PageSpinner />}>
              <AccessoriesPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="document-formats"
        element={
          <RequirePermission any={[P.templatesManage]}>
            <Suspense fallback={<PageSpinner />}>
              <DocumentFormatsPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="delivery-status"
        element={
          <RequirePermission any={[P.ordersViewAll, P.deliveriesViewAll, P.ordersViewOwn, P.deliveriesViewOwn, P.leadsViewOwn]}>
            <Suspense fallback={<PageSpinner />}>
              <DeliveryStatusPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="reports"
        element={
          <RequirePermission any={[P.ordersViewAll, P.stockView, P.stockList, P.deliveriesViewAll, P.leadsViewAll]}>
            <Suspense fallback={<PageSpinner />}>
              <SalesReportsPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="delivery-report"
        element={
          <RequirePermission any={[P.deliveriesViewAll]}>
            <Suspense fallback={<PageSpinner />}>
              <DeliveryReportPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="ppf-slots"
        element={
          <RequirePermission any={[P.ppfViewAll, P.ppfViewOwn, P.ppfCreate, P.ppfSlots]}>
            <Suspense fallback={<PageSpinner />}>
              <PpfSlotsPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="ppf-maintenance"
        element={
          <RequirePermission any={[P.ppfSlots]}>
            <Suspense fallback={<PageSpinner />}>
              <PpfMaintenancePage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="commission"
        element={
          <RequirePermission any={[P.commissionView]}>
            <Suspense fallback={<PageSpinner />}>
              <CommissionPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="cancelled-orders"
        element={
          <RequirePermission any={[P.ordersViewAll, P.ordersViewOwn]}>
            <Suspense fallback={<PageSpinner />}>
              <CancelledOrdersPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="emi"
        element={
          <RequirePermission any={[P.emiManage]}>
            <Suspense fallback={<PageSpinner />}>
              <EmiPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="payments"
        element={
          <RequirePermission any={[P.paymentsManage]}>
            <Suspense fallback={<PageSpinner />}>
              <PaymentsPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="ppf-slots/:date"
        element={
          <RequirePermission any={[P.ppfViewAll, P.ppfViewOwn, P.ppfCreate, P.ppfSlots]}>
            <Suspense fallback={<PageSpinner />}>
              <PpfSlotDayPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="ppf-commission"
        element={
          <RequirePermission any={[P.ppfViewAll, P.ppfViewOwn, P.ppfSlots, P.ppfCommissionPay]}>
            <Suspense fallback={<PageSpinner />}>
              <PpfCommissionPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="track-record"
        element={
          <RequirePermission any={[P.ppfViewAll, P.ppfViewOwn, P.reportsView]}>
            <Suspense fallback={<PageSpinner />}>
              <TrackRecordPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="leave"
        element={
          <RequirePermission any={[P.leaveApply, P.leaveApprove]}>
            <Suspense fallback={<PageSpinner />}>
              <LeaveListPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="leave/:id"
        element={
          <RequirePermission any={[P.leaveApply, P.leaveApprove]}>
            <Suspense fallback={<PageSpinner />}>
              <LeaveDetailPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="order-intake"
        element={
          <RequirePermission any={[P.ordersViewAll]}>
            <Suspense fallback={<PageSpinner />}>
              <OrderIntakeReportPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="leads-report"
        element={
          <RequirePermission any={[P.leadsViewAll, P.leadsViewSocial, P.leadsViewTeam]}>
            <Suspense fallback={<PageSpinner />}>
              <LeadsReportPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="team"
        element={
          <RequirePermission any={[P.reportsView]}>
            <Suspense fallback={<PageSpinner />}>
              <TeamReportPage />
            </Suspense>
          </RequirePermission>
        }
      />
    </Routes>
  );
}
