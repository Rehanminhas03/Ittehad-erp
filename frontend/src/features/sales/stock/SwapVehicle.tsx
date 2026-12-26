import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Dialog, Field, Input, Textarea } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { receivedToday } from '../orders/components/OrderPdi';
import { P } from '../permissions';
import { type StockVehicle, useSwapStockVehicleMutation } from '../salesApi';

/** "Swapped vehicles" at the top of Open stock: the list of cars swapped to other dealerships. */
export function SwappedVehiclesButton() {
  const perm = usePermission();
  if (!perm.can(P.stockView) && !perm.can(P.stockManage)) return null;
  return (
    <Link to="/sales/stock/swapped">
      <Button variant="secondary">Swapped vehicles</Button>
    </Link>
  );
}

/** "Swap" on an Open stock row: the car went to another dealership. It records the receiver and takes the car out of open stock. */
export function SwapCarButton({ car }: { car: StockVehicle }) {
  const perm = usePermission();
  const [open, setOpen] = useState(false);
  const can = car.dealershipId ? perm.canIn(P.stockManage, car.dealershipId) : perm.can(P.stockManage);
  if (!can) return null;
  return (
    // Inside a clickable row: pressing the button must not also open the row.
    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="inline-flex">
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Swap
      </Button>
      {/* The row cell is right-aligned: the form reads left-aligned. */}
      {open && (
        <span className="text-left">
          <SwapDialog car={car} onClose={() => setOpen(false)} />
        </span>
      )}
    </span>
  );
}

function SwapDialog({ car, onClose }: { car: StockVehicle; onClose: () => void }) {
  const toast = useToast();
  const [toDealership, setToDealership] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverMobile, setReceiverMobile] = useState('');
  const [receiverCnic, setReceiverCnic] = useState('');
  const [swappedOn, setSwappedOn] = useState(receivedToday());
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [swap, { isLoading }] = useSwapStockVehicleMutation();

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!toDealership.trim()) e.toDealership = 'Enter the dealership the car is swapped with';
    if (!receiverName.trim()) e.receiverName = 'Enter the receiver name';
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await swap({
        id: car.id,
        vehicleSwapRequest: {
          toDealership: toDealership.trim(),
          receiverName: receiverName.trim(),
          receiverMobile: receiverMobile.trim() || null,
          receiverCnic: receiverCnic.trim() || null,
          swappedOn: swappedOn || null,
          notes: notes.trim() || null,
        },
      }).unwrap();
      toast.success(`${car.vin ?? car.engineNo ?? 'The car'} swapped to ${toDealership.trim()}`);
      onClose();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Swap the car"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={submit}>
            Swap
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
          <p className="font-mono text-xs font-semibold text-slate-900">{car.vin ?? '—'}</p>
          <p className="font-mono text-xs text-slate-500">{car.engineNo ?? '—'}</p>
          <p className="mt-1 text-slate-700">{[car.modelName, car.variant, car.color, car.modelYear].filter(Boolean).join(' · ')}</p>
        </div>
        <Field label="Swapped with (dealership)" htmlFor="swap-to" required error={errors.toDealership}>
          <Input id="swap-to" value={toDealership} onChange={(e) => setToDealership(e.target.value)} placeholder="The dealership the car goes to" />
        </Field>
        <Field label="Receiver name" htmlFor="swap-name" required error={errors.receiverName}>
          <Input id="swap-name" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Receiver contact number" htmlFor="swap-mobile">
            <Input id="swap-mobile" inputMode="tel" value={receiverMobile} onChange={(e) => setReceiverMobile(e.target.value)} placeholder="03XX-XXXXXXX" />
          </Field>
          <Field label="Receiver CNIC" htmlFor="swap-cnic">
            <Input id="swap-cnic" value={receiverCnic} onChange={(e) => setReceiverCnic(e.target.value)} placeholder="XXXXX-XXXXXXX-X" />
          </Field>
        </div>
        <Field label="Swapped on" htmlFor="swap-on">
          <Input id="swap-on" type="date" value={swappedOn} max={receivedToday()} onChange={(e) => setSwappedOn(e.target.value)} />
        </Field>
        <Field label="Notes" htmlFor="swap-notes">
          <Textarea id="swap-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <p className="text-xs text-slate-500">The car leaves open stock and is listed under Swapped vehicles.</p>
      </div>
    </Dialog>
  );
}
