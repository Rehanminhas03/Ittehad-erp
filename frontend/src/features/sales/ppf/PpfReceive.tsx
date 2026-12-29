import { useState } from 'react';
import { Button, Dialog, Field, Input } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { SelectOrType } from '../components/SelectOrType';
import { useListPpfCommissionQuery, useReceivePpfSlotMutation, useUndoPpfBayReceivedMutation, useUnreceivePpfSlotMutation, useUpdatePpfSlotMutation } from '../salesApi';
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

/** Today in Pakistan, as YYYY-MM-DD. */
export const pkToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

/** The "Received on" date: today by default; an earlier day for a car that came before it was marked. */
export function ReceivedOnField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Received on" htmlFor="rc-received-on" required hint="Today by default. Change it if the car came on an earlier day.">
      <Input id="rc-received-on" type="date" value={value} max={pkToday()} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** Asks for the day the car was received, then marks it. */
export function ReceivedOnDialog({
  title = 'Mark the car received',
  action = 'Mark received',
  label,
  hint,
  min,
  busy,
  onSave,
  onClose,
}: {
  title?: string;
  action?: string;
  label?: string;
  hint?: string;
  min?: string;
  busy?: boolean;
  onSave: (day: string) => Promise<void>;
  onClose: () => void;
}) {
  const [day, setDay] = useState(pkToday());
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Back
          </Button>
          <Button loading={busy} disabled={!day || day > pkToday() || (!!min && day < min)} onClick={() => void onSave(day)}>
            {action}
          </Button>
        </>
      }
    >
      {label ? (
        <Field label={label} htmlFor="rc-day" required hint={hint}>
          <Input id="rc-day" type="date" value={day} min={min} max={pkToday()} onChange={(e) => setDay(e.target.value)} />
        </Field>
      ) : (
        <ReceivedOnField value={day} onChange={setDay} />
      )}
    </Dialog>
  );
}

/** Undo a "received" mark made by mistake (the PPF team): the car is booked again. By the voucher, or by its bay booking. */
export function UndoReceivedButton({ formId, bookingId, size, onDone }: { formId?: number | null; bookingId?: number | null; size?: 'sm'; onDone?: () => void }) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [byForm, { isLoading: a }] = useUndoPpfBayReceivedMutation();
  const [bySlot, { isLoading: b }] = useUnreceivePpfSlotMutation();
  const undo = async () => {
    try {
      if (formId) await byForm({ id: formId }).unwrap();
      else await bySlot({ id: bookingId! }).unwrap();
      toast.success('Received mark undone: the car is booked again');
      setConfirming(false);
      onDone?.();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <>
      <Button size={size} variant="secondary" onClick={() => setConfirming(true)}>
        Undo received
      </Button>
      {confirming && (
        <Dialog
          open
          onClose={() => setConfirming(false)}
          title="Undo the received mark?"
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Back
              </Button>
              <Button variant="danger" loading={a || b} onClick={() => void undo()}>
                Undo received
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-700">For a car marked received by mistake: it goes back to booked, and can be marked received again when it really comes.</p>
        </Dialog>
      )}
    </>
  );
}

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
  const [receivedOn, setReceivedOn] = useState(pkToday());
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
    if (!receivedOn || receivedOn > pkToday()) {
      toast.error(new Error('Choose the day the car was received (not a future day)'));
      return;
    }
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
      await receive({ id: day.bookingId!, ppfReceive: { receivedOn } }).unwrap();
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
        <ReceivedOnField value={receivedOn} onChange={setReceivedOn} />
      </div>
    </Dialog>
  );
}
