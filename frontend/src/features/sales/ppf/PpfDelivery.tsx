import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Dialog, Field, Input, Textarea } from '@/shared/components/ui';
import { useAuth, useToast } from '@/shared/hooks';
import { formatDate } from '@/shared/lib';
import { Panel } from '../dashboard/components';
import { type PpfDeliveries, useDeliverPpfCarMutation, useListPpfDeliveriesQuery, useMarkPpfMaintenanceMutation } from '../salesApi';
import { PpfPaymentButton } from './PpfPayments';

type Delivered = PpfDeliveries['delivered'][number];
const todayPk = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const ORDINAL = ['1st', '2nd'];
const carName = (c: { vehicle: string | null; chassisNo: string | null }) => c.vehicle || (c.chassisNo ? `Chassis ${c.chassisNo}` : 'Car');

/** "Car delivered to the customer": opens a box for the delivery date and any note. Delivering starts the maintenance reminders. */
export function DeliverCarButton({ ppfFormId, bookingId, who, variant, size }: { ppfFormId?: number | null; bookingId?: number | null; who?: string | null; variant?: 'secondary'; size?: 'sm' }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [deliveredOn, setDeliveredOn] = useState(todayPk);
  const [note, setNote] = useState('');
  const [deliver, { isLoading }] = useDeliverPpfCarMutation();
  const save = async () => {
    try {
      await deliver({ ppfDeliverRequest: { ppfFormId: ppfFormId ?? undefined, bookingId: bookingId ?? undefined, deliveredOn, note: note.trim() || null } }).unwrap();
      toast.success('Car delivered to the customer. You will be reminded for its maintenance.');
      setOpen(false);
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        Car delivered to the customer
      </Button>
      {open && (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title={who ? `Deliver the car to ${who}` : 'Deliver the car to the customer'}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Back
              </Button>
              <Button loading={isLoading} disabled={!deliveredOn} onClick={() => void save()}>
                Mark as delivered
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label="Delivered on" htmlFor="ppf-delivered-on">
              <Input id="ppf-delivered-on" type="date" max={todayPk()} value={deliveredOn} onChange={(e) => setDeliveredOn(e.target.value)} />
            </Field>
            <Field label="Notes" htmlFor="ppf-delivery-note" hint="Anything to remember or show about this delivery (optional)">
              <Textarea id="ppf-delivery-note" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <p className="text-xs text-slate-500">Maintenance reminders: the 1st after 10 days and the 2nd after 30 days, each shown from the day before.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}

function DoneButton({ delivery, visit }: { delivery: { id: number }; visit: number }) {
  const toast = useToast();
  const [mark, { isLoading }] = useMarkPpfMaintenanceMutation();
  return (
    <Button
      size="sm"
      variant="secondary"
      loading={isLoading}
      onClick={async () => {
        if (!window.confirm(`Mark the ${ORDINAL[visit - 1]} maintenance of this car as done today?`)) return;
        try {
          await mark({ id: delivery.id, ppfMaintenanceRequest: { visit: visit as 1 | 2 } }).unwrap();
          toast.success(`${ORDINAL[visit - 1]} maintenance done`);
        } catch (e) {
          toast.error(e);
        }
      }}
    >
      {ORDINAL[visit - 1]} maintenance done
    </Button>
  );
}

const visitText = (v: Delivered['visits'][number]) => (v.doneOn ? `Done ${formatDate(v.doneOn)}` : `${v.dueOn < todayPk() ? 'Overdue since' : 'Due'} ${formatDate(v.dueOn)}`);

/** The visits to remind about now (from the day before each is due), the earliest first. */
const dueNow = (list: Delivered[]) =>
  list.flatMap((d) => d.visits.filter((v) => v.remind).map((v) => ({ d, v }))).sort((a, b) => (a.v.dueOn < b.v.dueOn ? -1 : 1));

function DueList({ items }: { items: ReturnType<typeof dueNow> }) {
  return (
    <ul className="divide-y divide-slate-100">
      {items.map(({ d, v }) => (
        <li key={`${d.id}-${v.visit}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div>
            <p className="font-medium text-slate-900">
              {d.customerName ?? 'Customer'} {d.customerMobile ? `· ${d.customerMobile}` : ''}
            </p>
            <p className="text-slate-600">
              {carName(d)} · {ORDINAL[v.visit - 1]} maintenance · <span className={v.dueOn < todayPk() ? 'font-medium text-red-700' : 'font-medium text-amber-700'}>{visitText(v)}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {d.ppfFormId && (
              <Link to={`/sales/ppf-forms/${d.ppfFormId}`} className="text-xs font-medium text-brand-700 hover:underline">
                Voucher
              </Link>
            )}
            <DoneButton delivery={d} visit={v.visit} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * The PPF dashboard's delivery part: the pop-up when a maintenance is due (once per day and per change in this browser
 * session), the cars still to be delivered, and the delivered cars with their two maintenance dates.
 */
export function PpfDeliveryPanels() {
  const { user } = useAuth();
  const { data, isLoading } = useListPpfDeliveriesQuery(undefined, { pollingInterval: 300_000, refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const due = dueNow(data?.delivered ?? []);
  const signature = `${todayPk()}|${due.map(({ d, v }) => `${d.id}-${v.visit}`).join(',')}`;
  const key = `dms.ppf.maintenance.seen.${user?.id ?? 0}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const later = () => {
    try {
      sessionStorage.setItem(key, signature);
    } catch {
      // Blocked storage: the pop-up simply shows again next time.
    }
    setDismissed(signature);
  };
  const waiting = data?.waiting ?? [];
  const delivered = data?.delivered ?? [];
  const empty = (text: string) => <p className="px-1 py-3 text-sm text-slate-500">{isLoading ? 'Loading…' : text}</p>;

  return (
    <>
      {due.length > 0 && dismissed !== signature && (
        <Dialog
          open
          onClose={later}
          size="lg"
          title="PPF maintenance due"
          footer={
            <Button variant="secondary" onClick={later}>
              Later
            </Button>
          }
        >
          <p className="mb-1 text-sm text-slate-600">Call these customers for their maintenance:</p>
          <DueList items={due} />
        </Dialog>
      )}
      {due.length > 0 && (
        <Panel title={`Maintenance due (${due.length})`} subtitle="Shown from the day before it is due, until you mark it done">
          <DueList items={due} />
        </Panel>
      )}
      <Panel title={`Cars to deliver (${waiting.length})`} subtitle="Received and not yet handed back to the customer">
        {!waiting.length ? (
          empty('No car is waiting to be delivered.')
        ) : (
          <ul className="divide-y divide-slate-100">
            {waiting.map((c) => (
              <li key={`${c.bookingId}-${c.ppfFormId}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <p className="text-slate-700">
                  <b className="text-slate-900">{c.customerName ?? 'Customer'}</b> · {carName(c)}
                  {c.formNo ? ` · ${c.formNo}` : ''}
                  {c.receivedOn ? ` · received ${formatDate(c.receivedOn)}` : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  {c.ppfFormId && <PpfPaymentButton formId={c.ppfFormId} />}
                  <DeliverCarButton size="sm" ppfFormId={c.ppfFormId} bookingId={c.bookingId} who={c.customerName} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Delivered cars and maintenance" subtitle="1st maintenance 10 days after delivery, 2nd after 30 days">
        {!delivered.length ? (
          empty('No car has been delivered yet.')
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium tracking-wide text-slate-500">
                  <th className="py-1.5 pr-3 font-medium">Delivered</th>
                  <th className="py-1.5 pr-3 font-medium">Customer</th>
                  <th className="py-1.5 pr-3 font-medium">Car</th>
                  <th className="py-1.5 pr-3 font-medium">Notes</th>
                  <th className="py-1.5 pr-3 font-medium">1st maintenance</th>
                  <th className="py-1.5 font-medium">2nd maintenance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {delivered.map((d) => (
                  <tr key={d.id}>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(d.deliveredOn)}</td>
                    <td className="py-1.5 pr-3">
                      {d.ppfFormId ? (
                        <Link to={`/sales/ppf-forms/${d.ppfFormId}`} className="font-medium text-brand-700 hover:underline">
                          {d.customerName ?? 'Customer'}
                        </Link>
                      ) : (
                        (d.customerName ?? '—')
                      )}
                      <span className="block text-xs text-slate-500">{d.customerMobile}</span>
                    </td>
                    <td className="py-1.5 pr-3 text-slate-700">{carName(d)}</td>
                    <td className="py-1.5 pr-3 text-slate-600">{d.note ?? '—'}</td>
                    {d.visits.map((v) => (
                      <td key={v.visit} className="py-1.5 pr-3 whitespace-nowrap text-slate-600">
                        {visitText(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

/** Delivered or not, for one booking of the bay (the day page and its dialog). */
export function BookingDelivery({ bookingId, ppfFormId, received, who, size }: { bookingId: number; ppfFormId?: number | null; received: boolean; who?: string | null; size?: 'sm' }) {
  const { data } = useListPpfDeliveriesQuery();
  const d = data?.delivered.find((x) => x.bookingId === bookingId || (!!ppfFormId && x.ppfFormId === ppfFormId));
  if (d)
    return (
      <p className="text-sm font-medium text-emerald-700">
        Delivered to the customer on {formatDate(d.deliveredOn)}
        {d.note ? ` · ${d.note}` : ''}
      </p>
    );
  if (!data || !received) return null;
  return <DeliverCarButton size={size} bookingId={bookingId} ppfFormId={ppfFormId} who={who} />;
}
