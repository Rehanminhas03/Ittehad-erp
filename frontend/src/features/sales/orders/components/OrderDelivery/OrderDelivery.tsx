import { Link } from 'react-router';
import { Section, StatusBadge } from '@/shared/components/ui';
import { usePermission } from '@/shared/hooks';
import { formatDate, formatDateTime } from '@/shared/lib';
import { DeliveryNoteButton } from '../../../documents/DocumentPreview';
import { P } from '../../../permissions';
import { type SalesOrder, useListOrderDeliveriesQuery } from '../../../salesApi';

/**
 * The order's delivery record: once the car is handed over (Mark as delivered) it shows the date and who handed it over,
 * with their designation. There is no scheduling.
 */
export function OrderDelivery({ order }: { order: SalesOrder }) {
  const perm = usePermission();
  const { data: list } = useListOrderDeliveriesQuery({ id: order.id }, { skip: !['approved', 'delivered', 'cancelled'].includes(order.status) });
  // Only those who can open deliveries get a link (the Sales Admin sees the number only).
  const canOpen = perm.can([P.deliveriesViewAll, P.deliveriesViewOwn]);
  const shown = (list ?? []).filter((d) => d.status === 'delivered');
  if (!shown.length) return null;
  return (
    <Section compact title="Delivery">
      <ul className="divide-y divide-slate-100">
        {shown.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            {canOpen ? (
              <Link to={`/sales/deliveries/${d.id}`} className="font-mono text-xs text-slate-800 hover:text-brand-700">
                {d.deliveryNo}
              </Link>
            ) : (
              <span className="font-mono text-xs text-slate-800">{d.deliveryNo}</span>
            )}
            <span className="flex flex-wrap items-center gap-2 text-slate-600">
              <span className="flex flex-col">
                <span>Car handed over on {formatDate(d.deliveredOn)}</span>
                <span className="text-xs text-slate-500">
                  Delivery note created {d.deliveredAt ? formatDateTime(d.deliveredAt) : formatDate(d.deliveredOn)}
                  {d.deliveredByName ? ` by ${d.deliveredByName}` : ''}
                  {d.deliveredByRole ? ` (${d.deliveredByRole})` : ''}
                </span>
              </span>
              <StatusBadge status={d.status} />
              {canOpen && <DeliveryNoteButton deliveryId={d.id} />}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
