import { useParams } from 'react-router';
import { Input } from '@/shared/components/ui';
import type { CustomFieldProps } from '@/shared/entity';
import { amountNumber, formatMoney } from '@/shared/lib';
import { SelectOrType } from '../../../components/SelectOrType';
import { type SalesOrder, useGetSalesOrderQuery, useListVariantCodesQuery } from '../../../salesApi';
import { listPrice } from './orderCar';

/** The ordered variant: the model's variants (or typed). Choosing another one fills in its price from the price list. */
export function OrderVariantSelect({ id, value, onChange, invalid, values, setValues }: CustomFieldProps) {
  const { id: orderId } = useParams();
  const { data: order } = useGetSalesOrderQuery({ id: Number(orderId) }, { skip: !Number(orderId) });
  const modelId = Number(values.modelId) || 0;
  const { data } = useListVariantCodesQuery({ modelId, dealershipId: order?.dealershipId, isActive: 'true', pageSize: 100, sort: 'code' }, { skip: !modelId || !order });
  const variants = modelId ? (data?.items ?? []) : [];
  const text = String(value ?? '');

  const choose = (next: string) => {
    onChange(next);
    // An EMI order's price comes from its plan.
    if (!order || order.emiMonths) return;
    if (modelId === order.modelId && next === order.variant) {
      setValues({ unitPrice: order.unitPrice });
      return;
    }
    const variant = variants.find((v) => v.description === next);
    if (variant) setValues({ unitPrice: String(listPrice(variant, String(values.filerStatus ?? '')) ?? '') });
  };

  return (
    <>
      {variants.length ? (
        // A new model starts from the list again, not from what was being typed.
        <SelectOrType key={modelId} id={id} value={text} onChange={choose} options={variants.map((v) => ({ value: v.description, label: v.description }))} invalid={invalid} placeholder="Choose the variant…" typePlaceholder="Type the variant" />
      ) : (
        <Input id={id} value={text} onChange={(e) => onChange(e.target.value)} invalid={invalid} />
      )}
      {order && modelId !== 0 && (modelId !== order.modelId || text !== (order.variant ?? '')) && <CarChange order={order} modelChanged={modelId !== order.modelId} values={values} />}
    </>
  );
}

/** Before saving: what the change of car does to the order's total and balance. */
function CarChange({ order, modelChanged, values }: { order: SalesOrder; modelChanged: boolean; values: Record<string, unknown> }) {
  const price = amountNumber(String(values.unitPrice ?? ''));
  const total = price - amountNumber(String(values.discount ?? ''));
  const balance = total - Number(order.amountReceived ?? 0);
  return (
    <div className="mt-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
      {order.emiMonths ? (
        <p>This order is on EMI: its price does not change here. After saving, choose the new car&apos;s plan in the EMI section.</p>
      ) : price > 0 ? (
        <>
          <p>
            Total: {formatMoney(order.totalAmount)} → <strong>{formatMoney(String(total))}</strong>
          </p>
          <p>
            Received {formatMoney(order.amountReceived ?? '0')} · {balance < 0 ? `${formatMoney(String(-balance))} more than the new total` : `balance ${formatMoney(String(balance))}`}
          </p>
        </>
      ) : (
        <p>No price filled in yet: choose the variant, or enter the price if it is not on the price list.</p>
      )}
      {modelChanged && order.vehicleId && <p>A car is allocated to this order. Press Release to stock on the order page first, then change the model.</p>}
    </div>
  );
}
