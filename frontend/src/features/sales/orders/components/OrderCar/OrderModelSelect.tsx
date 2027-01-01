import { useRef } from 'react';
import { useParams } from 'react-router';
import { Select } from '@/shared/components/ui';
import type { CustomFieldProps } from '@/shared/entity';
import { useToast } from '@/shared/hooks';
import { jetourColours } from '../../../components/jetourColours';
import { useLeadModelOptions } from '../../../leads/useLeadModelOptions';
import { P } from '../../../permissions';
import { salesApi, useGetSalesOrderQuery } from '../../../salesApi';
import { listPrice, matchingVariant } from './orderCar';

const ORDER_ACCESS = [P.ordersViewAll, P.ordersViewOwn];

/**
 * The ordered model: only the models of the order's dealership (a Jetour order lists Jetour models).
 * Changing it converts the order to that car: its variant and its price from the price list are filled in
 * (an EMI order keeps its price: that comes from the EMI plan). Going back to the ordered model restores what was saved.
 */
export function OrderModelSelect({ id, value, onChange, invalid, values, setValues }: CustomFieldProps) {
  const { id: orderId } = useParams();
  const { data: order } = useGetSalesOrderQuery({ id: Number(orderId) }, { skip: !Number(orderId) });
  const models = useLeadModelOptions(order?.dealershipId, ORDER_ACCESS);
  const [loadVariants] = salesApi.endpoints.listVariantCodes.useLazyQuery();
  const toast = useToast();
  // Only the last model picked fills in the form (an earlier answer may arrive later).
  const picked = useRef('');
  if (!order) return <Select id={id} disabled />;

  const saved = String(order.modelId);
  const choose = async (modelId: string) => {
    picked.current = modelId;
    onChange(modelId);
    const price = (unitPrice: string) => (order.emiMonths ? {} : { unitPrice });
    if (modelId === saved) {
      setValues({ variant: order.variant ?? '', color: order.color ?? '', ...price(order.unitPrice) });
      return;
    }
    const name = models.find((m) => m.value === modelId)?.label ?? '';
    // A colour the new model does not come in has to be chosen again.
    const colours = jetourColours(name);
    const color = String(values.color ?? '');
    const keepsColour = !colours || colours.some((c) => c.toLowerCase() === color.trim().toLowerCase());
    // The old car's variant and price never stay on the new one.
    setValues({ variant: '', ...(keepsColour ? {} : { color: '' }), ...price('') });
    if (!modelId) return;
    try {
      const { items } = await loadVariants({ modelId: Number(modelId), dealershipId: order.dealershipId, isActive: 'true', pageSize: 100, sort: 'code' }).unwrap();
      if (picked.current !== modelId) return;
      const variant = matchingVariant(items, name, { variant: order.variant, modelName: order.modelName ?? '' });
      if (!variant) return;
      setValues({ variant: variant.description, ...price(String(listPrice(variant, String(values.filerStatus ?? '')) ?? '')) });
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Select id={id} value={String(value ?? '')} onChange={(e) => void choose(e.target.value)} invalid={invalid}>
      <option value="">Select…</option>
      {/* The saved model stays selectable even if it is no longer on the list. */}
      {!models.some((m) => m.value === saved) && <option value={saved}>{order.modelName ?? 'Ordered model'}</option>}
      {models.map((m) => (
        <option key={m.value} value={m.value}>
          {m.label}
        </option>
      ))}
    </Select>
  );
}
