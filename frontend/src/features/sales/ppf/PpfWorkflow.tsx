import { useState } from 'react';
import { Badge, Button, Dialog, Field, Input, Spinner } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { useClosePpfRoMutation, useGetPpfPaymentsQuery, useReopenPpfRoMutation, useUndoPpfBayDoneMutation, useUndoPpfDeliveryMutation } from '../salesApi';
import { PpfPaymentButton } from './PpfPayments';
import { pkToday } from './PpfReceive';

const money = (n: number) => n.toLocaleString('en-GB');

/** An undo, asked once more before it is done. */
function UndoButton({ label, title, text, busy, run, ok }: { label: string; title: string; text: string; busy: boolean; run: () => Promise<unknown>; ok: string }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const go = async () => {
    try {
      await run();
      toast.success(ok);
      setAsking(false);
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setAsking(true)}>
        {label}
      </Button>
      {asking && (
        <Dialog
          open
          onClose={() => setAsking(false)}
          title={title}
          footer={
            <>
              <Button variant="secondary" onClick={() => setAsking(false)}>
                Back
              </Button>
              <Button variant="danger" loading={busy} onClick={() => void go()}>
                {label}
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-700">{text}</p>
        </Dialog>
      )}
    </>
  );
}

export function UndoDoneButton({ formId }: { formId: number }) {
  const [undo, { isLoading }] = useUndoPpfBayDoneMutation();
  return (
    <UndoButton
      label="Undo PPF done"
      title="Undo PPF done?"
      text="For PPF done marked by mistake: the car goes back to received, and can be marked done again."
      busy={isLoading}
      run={() => undo({ id: formId }).unwrap()}
      ok="PPF done undone: the car is back to received"
    />
  );
}

export function ReopenRoButton({ formId }: { formId: number }) {
  const [reopen, { isLoading }] = useReopenPpfRoMutation();
  return (
    <UndoButton
      label="Undo RO close"
      title="Undo the RO close?"
      text="The RO is opened again and the salesperson's commission made at the close is voided (the history keeps it). It is made again when the RO is closed again. Not possible once the commission is paid."
      busy={isLoading}
      run={() => reopen({ id: formId }).unwrap()}
      ok="RO reopened: its commission is voided"
    />
  );
}

export function UndoDeliveryButton({ formId }: { formId: number }) {
  const [undo, { isLoading }] = useUndoPpfDeliveryMutation();
  return (
    <UndoButton
      label="Undo delivery"
      title="Undo the delivery to the customer?"
      text="For a delivery marked by mistake: the car goes back to RO closed (not delivered). The RO and the salesperson's commission stay as they are."
      busy={isLoading}
      run={() => undo({ id: formId }).unwrap()}
      ok="Delivery undone: the car is back to RO closed"
    />
  );
}

/**
 * RO Close: the voucher's payments (any can be added now; nothing has to be paid first), the closing day, then the RO is
 * closed and the salesperson's commission is made.
 */
export function RoCloseButton({ formId, doneOn }: { formId: number; doneOn: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(pkToday());
  const [close, { isLoading }] = useClosePpfRoMutation();
  const { data } = useGetPpfPaymentsQuery({ id: formId }, { skip: !open });
  const save = async () => {
    try {
      await close({ id: formId, ppfRoClose: { closedOn: day } }).unwrap();
      toast.success("RO closed: the salesperson's commission is recorded");
      setOpen(false);
    } catch (e) {
      toast.error(e);
    }
  };
  const bad = !day || day > pkToday() || day < doneOn;
  return (
    <>
      <Button onClick={() => setOpen(true)}>RO Close</Button>
      {open && (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title="Close the RO"
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Back
              </Button>
              <Button loading={isLoading} disabled={bad} onClick={() => void save()}>
                Close RO
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200">
              <p className="mb-1 font-medium text-slate-700">Payment</p>
              {!data ? (
                <Spinner className="size-4 text-slate-400" />
              ) : (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  <span>
                    Price <b>PKR {money(data.total)}</b>
                  </span>
                  <span>
                    Received <b>PKR {money(data.received)}</b>
                  </span>
                  <span>
                    Still due <b>PKR {money(data.balance)}</b>
                  </span>
                  {data.balance <= 0 ? <Badge tone="green">✓ Paid</Badge> : data.received > 0 ? <Badge tone="amber">Part paid</Badge> : <Badge tone="gray">Not paid</Badge>}
                </div>
              )}
              <div className="mt-2">
                <PpfPaymentButton formId={formId} due={data?.balance} />
              </div>
              <p className="mt-2 text-xs text-slate-500">Add any payment received now (part or full). The RO can be closed without payment.</p>
            </div>
            <Field label="RO closed on" htmlFor="ro-close-on" required hint="Today by default; an earlier day is allowed (not before the PPF was done).">
              <Input id="ro-close-on" type="date" value={day} min={doneOn} max={pkToday()} onChange={(e) => setDay(e.target.value)} />
            </Field>
            <p className="text-sm text-slate-600">Closing the RO records the salesperson's commission (one per voucher). The car can then be delivered to the customer.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}
