import { useState } from 'react';
import { Button } from '@/shared/components/ui';
import { usePermission } from '@/shared/hooks';
import { P } from '../../../permissions';
import type { SalesOrder } from '../../../salesApi';
import { DeliverDialog } from './DeliverDialog';
import { ReceiveDialog } from './ReceiveDialog';

/** Orders the Delivery Team works: booked (raised by the Admin) until delivered or cancelled. */
export const LIVE_ORDER_STATES = ['draft', 'submitted', 'approved'];

type Perm = ReturnType<typeof usePermission>;

/** Which hand-over steps this user can take on the order now: mark the car received, or deliver it. */
export function logisticsActionsOf(order: SalesOrder, perm: Perm) {
  const can = (p: string) => perm.canIn(p, order.dealershipId, order.branchId);
  const status = order.vehicleStatus;
  const deliveryTeam = LIVE_ORDER_STATES.includes(order.status) && can(P.ordersAllocate);
  const receiveAsTeam = deliveryTeam && status === 'in_transit';
  const receiveAsAdmin =
    !deliveryTeam && order.status === 'approved' && !!order.vehicleId && can(P.stockManage) && (status === 'booked' || status === 'in_transit');
  const deliver = order.status === 'approved' && (status === 'received' || status === 'ready_for_delivery') && can(P.deliveriesComplete);
  return { receive: receiveAsTeam || receiveAsAdmin, receiveAsTeam, deliver };
}

/**
 * "Mark received" and "Mark as delivered" at the top of the order, beside its title, so they are the
 * first thing seen on a phone (the same steps are in the Logistics section further down).
 */
export function OrderTopActions({ order }: { order: SalesOrder }) {
  const perm = usePermission();
  const [open, setOpen] = useState<'receive' | 'deliver' | null>(null);
  const can = logisticsActionsOf(order, perm);
  if (!can.receive && !can.deliver) return null;
  const title = order.customerName ?? order.orderNo;
  return (
    <>
      {can.receive && (
        <Button size="sm" onClick={() => setOpen('receive')}>
          Mark received
        </Button>
      )}
      {can.deliver && (
        <Button size="sm" onClick={() => setOpen('deliver')}>
          Mark as delivered
        </Button>
      )}
      {open === 'receive' && <ReceiveDialog order={order} asDeliveryTeam={can.receiveAsTeam} onClose={() => setOpen(null)} />}
      {open === 'deliver' && <DeliverDialog orderId={order.id} title={title} customerName={order.customerName} onClose={() => setOpen(null)} />}
    </>
  );
}
