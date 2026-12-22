import { useState } from 'react';
import { Dialog, Spinner } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { useDeliverOrderMutation, useGetOrderPdiQuery, useRecordOrderPdiMutation } from '../../../salesApi';
import { HandOverForm } from '../../../deliveries/components/HandOverForm';
import { PdiForm } from '../OrderPdi';

/**
 * "Mark as delivered": the car is handed over only after a clear PDI. When the PDI is pending or not
 * clear, the PDI is asked first; once it is saved as done (no issue) the hand-over form opens.
 * Used by the Delivery Team and the Sales Admin, on the order and on the dashboard.
 */
export function DeliverDialog({ orderId, title, customerName, onClose }: { orderId: number; title: string; customerName?: string | null; onClose: () => void }) {
  const toast = useToast();
  const { data: pdi, isLoading } = useGetOrderPdiQuery({ id: orderId }, { refetchOnMountOrArgChange: true });
  const [record, { isLoading: saving }] = useRecordOrderPdiMutation();
  const [deliver, { isLoading: delivering }] = useDeliverOrderMutation();
  // Set once the PDI is saved as clear in this dialog (the query refetches behind it).
  const [cleared, setCleared] = useState(false);
  const clear = cleared || (!!pdi?.done && !pdi.issue);

  return (
    <Dialog open onClose={onClose} size="lg" title={clear ? `Mark as delivered — ${title}` : `PDI before delivery — ${title}`}>
      {isLoading || !pdi ? (
        <Spinner className="size-5 text-slate-400" />
      ) : !clear ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {pdi.issue ? 'The PDI is not clear' : pdi.recorded ? 'The PDI is pending' : 'The PDI is not recorded yet'}: the car cannot be delivered until the PDI is done. Is the PDI done?
          </p>
          <PdiForm
            initial={pdi.recorded ? { done: pdi.done, issue: pdi.issue, notes: pdi.notes ?? '' } : undefined}
            submitLabel="Save PDI"
            loading={saving}
            onCancel={onClose}
            onSubmit={async (body) => {
              try {
                const saved = await record({ id: orderId, pdiRequest: body }).unwrap();
                if (saved.done && !saved.issue) {
                  toast.success('PDI done: now record the hand-over');
                  setCleared(true);
                } else {
                  toast.error(saved.issue ? 'PDI saved as not clear: the car cannot be delivered until the issue is fixed' : 'PDI saved as pending: the car cannot be delivered until the PDI is done');
                  onClose();
                }
              } catch (e) {
                toast.error(e);
              }
            }}
          />
        </div>
      ) : (
        <HandOverForm
          orderId={orderId}
          customerName={customerName}
          submitLabel="Mark as delivered"
          loading={delivering}
          onCancel={onClose}
          onSubmit={async (request) => {
            try {
              await deliver({ id: orderId, completeDeliveryRequest: request }).unwrap();
              toast.success('Car delivered: the order is closed and the customer is the owner');
              onClose();
            } catch (e) {
              toast.error(e);
            }
          }}
        />
      )}
    </Dialog>
  );
}
