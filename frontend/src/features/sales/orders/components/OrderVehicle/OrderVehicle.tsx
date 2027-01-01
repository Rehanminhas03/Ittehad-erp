import { ColorSelect } from '../../../components/ColorSelect';
import { useState } from 'react';
import { Badge, Button, Dialog, Field, Input, Section, Spinner, StatusBadge } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { apiFieldErrors, formatDate } from '@/shared/lib';
import { P } from '../../../permissions';
import { type SalesOrder, useAllocateVehicleMutation, useListAllocatableVehiclesQuery, useReleaseVehicleMutation, useSetOrderVehicleMutation, useUpdateSalesOrderMutation } from '../../../salesApi';

/**
 * The vehicle for an order. The Admin allocates it by entering the chassis / engine number when
 * the vehicle is in stock; until then it shows as pending. Identifiers stay editable until
 * delivery; the Delivery Team can complete them too.
 */
/** The cars in open stock that can go to this customer (the ordered model, at this dealership): the Admin picks one. */
function AllocateFromStock({ order, onClose }: { order: SalesOrder; onClose: () => void }) {
  const toast = useToast();
  const { data: cars, isFetching } = useListAllocatableVehiclesQuery({ id: order.id });
  const [allocate, { isLoading }] = useAllocateVehicleMutation();
  const [busy, setBusy] = useState<number | null>(null);
  const pick = async (id: number) => {
    setBusy(id);
    try {
      await allocate({ id: order.id, allocationRequest: { vehicleId: id } }).unwrap();
      toast.success('Car allocated to this customer: it has left the open stock');
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog open onClose={onClose} size="xl" title={`Allocate from open stock: ${order.customerName ?? order.orderNo}`}>
      <p className="mb-3 text-sm text-slate-600">
        Cars of the ordered model ({[order.modelName, order.variant].filter(Boolean).join(' ')}) that are in open stock at this dealership. Choose the car for this customer: it moves out of the open stock to this order, already received.
      </p>
      {isFetching ? (
        <Spinner className="mx-auto my-8 size-5 text-slate-400" />
      ) : !cars?.length ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">No car of this model is free in open stock right now.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="py-1 pr-3 font-medium">Chassis no.</th>
                <th className="py-1 pr-3 font-medium">Engine no.</th>
                <th className="py-1 pr-3 font-medium">Colour</th>
                <th className="py-1 pr-3 font-medium">Year</th>
                <th className="py-1 pr-3 font-medium">Received on</th>
                <th className="py-1 pr-3 text-right font-medium">Days in stock</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cars.map((c) => {
                const sameColour = !!order.color && !!c.color && order.color.trim().toLowerCase() === c.color.trim().toLowerCase();
                return (
                  <tr key={c.id}>
                    <td className="py-1.5 pr-3 font-mono">{c.vin ?? '—'}</td>
                    <td className="py-1.5 pr-3 font-mono">{c.engineNo ?? '—'}</td>
                    <td className="py-1.5 pr-3">
                      {c.color ?? '—'} {sameColour && <Badge tone="green">Customer's colour</Badge>}
                    </td>
                    <td className="py-1.5 pr-3">{c.modelYear ?? '—'}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(c.receivedOn)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{c.daysInStock}</td>
                    <td className="py-1.5 text-right">
                      <Button size="sm" loading={busy === c.id} disabled={isLoading} onClick={() => void pick(c.id)}>
                        Allocate
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}

export function OrderVehicle({ order }: { order: SalesOrder }) {
  const perm = usePermission();
  const toast = useToast();
  const [save, { isLoading }] = useSetOrderVehicleMutation();
  const [release, { isLoading: releasing }] = useReleaseVehicleMutation();
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  // The colour: changed when the customer asks for another one and the head office has changed it.
  const [saveColour, { isLoading: savingColour }] = useUpdateSalesOrderMutation();
  const [colouring, setColouring] = useState(false);
  const [colour, setColour] = useState(order.color ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [v, setV] = useState({ vin: order.vehicleVin ?? '', engineNo: order.vehicleEngineNo ?? '' });

  const live = !['delivered', 'cancelled'].includes(order.status);
  const canEdit = live && (perm.canIn(P.ordersUpdate, order.dealershipId, order.branchId) || perm.canIn(P.ordersAllocate, order.dealershipId, order.branchId));

  const canColour = live && perm.canIn(P.ordersUpdate, order.dealershipId, order.branchId);
  // The Admin and the Managers take the car off the order (e.g. to convert it to another model); the Delivery Team does it under Logistics.
  const canRelease = canColour && !!order.vehicleId && !perm.canIn(P.ordersAllocate, order.dealershipId, order.branchId);
  const submitRelease = async () => {
    try {
      await release({ id: order.id }).unwrap();
      toast.success('Vehicle released back to stock');
    } catch (e) {
      toast.error(e);
    }
  };
  const submitColour = async () => {
    try {
      await saveColour({ id: order.id, salesOrderUpdate: { color: colour.trim() || null } }).unwrap();
      toast.success("Colour changed: the delivery documents use it, and the change is in the order's history");
      setColouring(false);
    } catch (e) {
      toast.error(e);
    }
  };

  const submit = async () => {
    // Both numbers are required for the car on an order.
    const missing = {
      ...(!v.vin.trim() && { vin: 'Enter the chassis number' }),
      ...(!v.engineNo.trim() && { engineNo: 'Enter the engine number' }),
    };
    if (Object.keys(missing).length) {
      setErrors(missing);
      return;
    }
    setErrors({});
    try {
      await save({ id: order.id, orderVehicleRequest: { vin: v.vin || null, engineNo: v.engineNo || null } }).unwrap();
      toast.success('Vehicle details saved');
      setEditing(false);
    } catch (e) {
      const issues = apiFieldErrors(e);
      if (issues.length) setErrors(Object.fromEntries(issues.map((i) => [i.path, i.message])));
      else toast.error(e);
    }
  };

  return (
    <Section compact
      title="Vehicle"
      actions={
        !editing && (
          <span className="flex gap-2">
            {canColour && !colouring && (
              <Button size="sm" variant="secondary" onClick={() => { setColour(order.color ?? ''); setColouring(true); }}>
                Change colour
              </Button>
            )}
            {canEdit && !order.vehicleId && (
              <Button size="sm" onClick={() => setPicking(true)}>
                Allocate from open stock
              </Button>
            )}
            {canRelease && (
              <Button size="sm" variant="secondary" loading={releasing} onClick={() => void submitRelease()}>
                Release to stock
              </Button>
            )}
            {canEdit && (
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                {order.vehicleId ? 'Edit identifiers' : 'Enter chassis / engine no.'}
              </Button>
            )}
          </span>
        )
      }
    >
      <p className="mb-3 text-sm text-slate-700">
        <span className="text-slate-500">Colour:</span> <b>{order.color || '—'}</b>
      </p>
      {colouring && (
        <div className="mb-4 grid grid-cols-1 items-end gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-3">
          <Field label="New colour" htmlFor="ov-colour" required hint="When the head office has changed the colour the customer asked for">
            <ColorSelect id="ov-colour" value={colour} onChange={setColour} modelId={order.modelId} modelName={order.variant ?? order.modelName} dealershipId={order.dealershipId} />
          </Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button loading={savingColour} disabled={!colour.trim() || colour.trim() === (order.color ?? '')} onClick={() => void submitColour()}>
              Save colour
            </Button>
            <Button variant="secondary" onClick={() => setColouring(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {editing ? (
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <Field label="Chassis number (VIN)" htmlFor="ov-vin" required error={errors.vin}>
            <Input id="ov-vin" value={v.vin} onChange={(e) => setV((s) => ({ ...s, vin: e.target.value }))} invalid={!!errors.vin} className="font-mono uppercase" />
          </Field>
          <Field label="Engine number" htmlFor="ov-engine" required error={errors.engineNo}>
            <Input id="ov-engine" value={v.engineNo} onChange={(e) => setV((s) => ({ ...s, engineNo: e.target.value }))} invalid={!!errors.engineNo} className="font-mono uppercase" />
          </Field>
          <p className="text-xs text-slate-500 sm:col-span-2">Both the chassis and the engine number are required.</p>
          <div className="flex gap-2 sm:col-span-2">
            <Button loading={isLoading} onClick={submit}>
              Save
            </Button>
            <Button variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : order.vehicleId ? (
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Chassis number</dt>
            <dd className="font-mono text-slate-900">{order.vehicleVin ?? <Badge tone="amber">Pending</Badge>}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Engine number</dt>
            <dd className="font-mono text-slate-900">{order.vehicleEngineNo ?? <Badge tone="amber">Pending</Badge>}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Status</dt>
            <dd>{order.vehicleStatus && <StatusBadge status={order.vehicleStatus} />}</dd>
          </div>
          {order.vehicleReceivedOn && (
            <>
              <div>
                <dt className="text-slate-500">Car received on</dt>
                <dd className="text-slate-900">{formatDate(order.vehicleReceivedOn)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">In stock for</dt>
                <dd className="text-slate-900">{order.vehicleDaysInStock ?? 0} days</dd>
              </div>
            </>
          )}
        </dl>
      ) : (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Badge tone="amber">Pending</Badge> No vehicle allocated yet — the chassis / engine number is entered once the vehicle is in stock.
        </p>
      )}
      {picking && <AllocateFromStock order={order} onClose={() => setPicking(false)} />}
    </Section>
  );
}
