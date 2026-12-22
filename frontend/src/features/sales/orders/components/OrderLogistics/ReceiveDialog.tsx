import { Dialog } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { type SalesOrder, useAdvanceVehicleStatusMutation, useReceiveIncomingVehicleMutation } from '../../../salesApi';
import { PdiForm } from '../OrderPdi';

/**
 * "Mark received": the PDI is asked first. The Delivery Team moves the car along the order's logistics
 * (in transit → received); the Sales Admin receives it as stock manager.
 */
export function ReceiveDialog({ order, asDeliveryTeam, onClose }: { order: SalesOrder; asDeliveryTeam: boolean; onClose: () => void }) {
  const toast = useToast();
  const [advance, { isLoading: advancing }] = useAdvanceVehicleStatusMutation();
  const [receive, { isLoading: receiving }] = useReceiveIncomingVehicleMutation();
  return (
    <Dialog open onClose={onClose} title={`PDI before marking the car received — ${order.customerName ?? order.orderNo}`}>
      <PdiForm
        submitLabel="Save PDI and mark received"
        withReceivedDate
        loading={advancing || receiving}
        onCancel={onClose}
        onSubmit={async (pdi) => {
          try {
            if (asDeliveryTeam) await advance({ id: order.id, advanceVehicleStatusRequest: { status: 'received', pdi } }).unwrap();
            else await receive({ id: order.vehicleId!, pdiRequest: pdi }).unwrap();
            toast.success('Vehicle marked received');
            onClose();
          } catch (e) {
            toast.error(e);
          }
        }}
      />
    </Dialog>
  );
}
