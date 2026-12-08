import { useState } from 'react';
import { Button, Dialog, Field, Input } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { SelectOrType } from '../components/SelectOrType';
import { useListPpfCommissionQuery, useReceivePpfSlotMutation, useUpdatePpfSlotMutation } from '../salesApi';
import type { PpfSlotDay } from './PpfDayList';

const FIELDS = [
  ['customerName', 'Customer name'],
  ['customerMobile', 'Phone'],
  ['vehicle', 'Vehicle (model, variant, colour)'],
  ['chassisNo', 'Chassis no.'],
  ['engineNo', 'Engine no.'],
  ['registrationNo', 'Registration no.'],
  ['salespersonName', 'Salesperson'],
  ['amount', 'Amount (PKR)'],
] as const;
type Key = (typeof FIELDS)[number][0];

/** The car arrives: whatever the booking does not have yet is filled in, then it is marked received. */
export function ReceiveCarButton({ day, size, label = 'Mark received' }: { day: PpfSlotDay; size?: 'sm'; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={size} variant="secondary" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && <ReceiveDialog day={day} onClose={() => setOpen(false)} />}
    </>
  );
}

function ReceiveDialog({ day, onClose }: { day: PpfSlotDay; onClose: () => void }) {
  const toast = useToast();
  const [update, { isLoading: saving }] = useUpdatePpfSlotMutation();
  const [receive, { isLoading: receiving }] = useReceivePpfSlotMutation();
  const { data: commission } = useListPpfCommissionQuery({});
  const [typedAgain, setTypedAgain] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [f, setF] = useState<Record<Key, string>>({
    // A car booked without any details is only named "PPF car".
    customerName: day.customerName === 'PPF car' ? '' : (day.customerName ?? ''),
    customerMobile: day.customerMobile ?? '',
    vehicle: day.vehicle ?? '',
    chassisNo: day.chassisNo ?? '',
    engineNo: day.engineNo ?? '',
    registrationNo: day.registrationNo ?? '',
    salespersonName: day.salespersonName ?? '',
    amount: day.amount ? String(Number(day.amount)) : '',
  });
  // The registration is only for a car that has one; a voucher already carries the amount.
  const required = (k: Key) => k !== 'registrationNo' && !(k === 'amount' && day.ppfFormId);
  const set = (k: Key, value: string) => setF((s) => ({ ...s, [k]: value }));

  const save = async () => {
    const missing: Partial<Record<Key, string>> = {};
    for (const [k, label] of FIELDS) if (required(k) && !f[k].trim()) missing[k] = `Enter the ${label.replace(/ \(.*\)$/, '').toLowerCase()}`;
    if (typedAgain) missing.salespersonName = 'This name is already in the list. Select it from the list';
    setErrors(missing);
    if (Object.keys(missing).length) return;
    try {
      await update({
        id: day.bookingId!,
        ppfSlotUpdate: {
          customerName: f.customerName.trim(),
          customerMobile: f.customerMobile.trim(),
          vehicle: f.vehicle.trim(),
          chassisNo: f.chassisNo.trim(),
          engineNo: f.engineNo.trim(),
          registrationNo: f.registrationNo.trim() || null,
          salespersonName: f.salespersonName.trim(),
          amount: f.amount.trim() || undefined,
        },
      }).unwrap();
      await receive({ id: day.bookingId! }).unwrap();
      toast.success('Car marked as received');
      onClose();
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="Receive the car"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Back
          </Button>
          <Button loading={saving || receiving} onClick={() => void save()}>
            Save and mark received
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, label]) => (
          <Field key={k} label={label} htmlFor={`rc-${k}`} required={required(k)} error={errors[k]}>
            {k === 'salespersonName' ? (
              <SelectOrType
                id={`rc-${k}`}
                value={f[k]}
                onChange={(v) => set(k, v)}
                options={(commission?.names ?? []).map((n) => ({ value: n, label: n }))}
                upper
                onDuplicate={setTypedAgain}
                placeholder="Choose the salesperson…"
                typePlaceholder="Salesperson's name"
                maxLength={120}
              />
            ) : (
              <Input id={`rc-${k}`} inputMode={k === 'amount' ? 'decimal' : k === 'customerMobile' ? 'tel' : undefined} value={f[k]} invalid={!!errors[k]} onChange={(e) => set(k, e.target.value)} />
            )}
          </Field>
        ))}
      </div>
    </Dialog>
  );
}
