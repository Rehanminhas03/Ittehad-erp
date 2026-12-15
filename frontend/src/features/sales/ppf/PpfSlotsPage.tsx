import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button, Dialog, ErrorState, Field, Input, PageHeader, Select, Spinner } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { LeadModelSelect } from '../leads/components/LeadModelSelect';
import { VariantPicker } from '../leads/components/VariantPicker';
import { P } from '../permissions';
import { PpfDayList } from './PpfDayList';
import { BookingDelivery } from './PpfDelivery';
import { ReceiveCarButton } from './PpfReceive';
import { useBookPpfSlotMutation, useCancelPpfSlotMutation, useListPpfSlotsQuery, useOpenPpfDayMutation } from '../salesApi';

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' });

/**
 * The PPF bay calendar. One car starts per day and the bay is shared by Hyundai, Jetour and CSM: a day taken by any
 * dealership is taken for everyone. The PPF team sees who booked each day and the car; salespeople see free and booked days
 * (their own bookings in full) and book a day by issuing a PPF voucher.
 */
export default function PpfSlotsPage() {
  const perm = usePermission();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // How far ahead to list (weeks).
  const [weeks, setWeeks] = useState(4);
  const own = perm.dealershipsFor(P.ppfSlots);
  const dealers = own.length ? own : [...perm.dealershipsFor(P.ppfCreate), ...perm.dealershipsFor(P.ppfViewAll), ...perm.dealershipsFor(P.ppfViewOwn)];
  const dealershipId = dealers[0]?.id ?? 0;
  const { data, isFetching, isError, refetch } = useListPpfSlotsQuery({ dealershipId, days: weeks * 7, back: 7 }, { skip: !dealershipId, refetchOnMountOrArgChange: true });
  const [book, { isLoading: booking }] = useBookPpfSlotMutation();
  const [cancel] = useCancelPpfSlotMutation();
  const cancelSlot = async (id: number) => {
    if (!window.confirm('Cancel this booking? The day becomes free again.')) return;
    try {
      await cancel({ id }).unwrap();
      toast.success('Booking cancelled');
    } catch (e) {
      toast.error(e);
    }
  };
  // "+ Add another car": first asked how (open the day for the salespeople, or add the car here).
  const [choosing, setChoosing] = useState<string | null>(null);
  const [openDay, { isLoading: opening }] = useOpenPpfDayMutation();
  const openForSales = async (date: string) => {
    try {
      await openPpfDayFor(date);
      toast.success(`${dayLabel(date)} is open for one more car: salespeople can book it with their voucher`);
      setChoosing(null);
    } catch (e) {
      toast.error(e);
    }
  };
  const openPpfDayFor = (date: string) => openDay({ ppfSlotOpen: { dealershipId, slotDate: date } }).unwrap();
  const closePlace = async (id: number) => {
    if (!window.confirm('Close the place opened for one more car? Salespeople can no longer book this day.')) return;
    try {
      await cancel({ id }).unwrap();
      toast.success('Opened place closed');
    } catch (e) {
      toast.error(e);
    }
  };
  // The day being booked; `extra`: another car on a day that is already booked or closed.
  const [slot, setSlot] = useState<{ date: string; extra: boolean } | null>(null);
  const dialog = slot?.date ?? null;
  const setDialog = (date: string | null, extra = false) => setSlot(date ? { date, extra } : null);
  const BLANK = { customerName: '', customerMobile: '', modelId: '', variant: '', chassisNo: '', engineNo: '', registrationNo: '', salespersonName: '', amount: '', notes: '' };
  const [f, setF] = useState({ dealershipId: String(dealershipId), ...BLANK });
  const [err, setErr] = useState<string | null>(null);
  const canManage = !!data?.canManage;
  // Sent here from a day's page: "Book this day" / "Add another car".
  useEffect(() => {
    const add = params.get('add');
    if (!add || !canManage) return;
    if (params.get('extra') === '1') setChoosing(add);
    else setDialog(add);
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, [params, canManage]);

  const submit = async (closeDay = false) => {
    try {
      await book({
        ppfSlotBook: {
          dealershipId: Number(f.dealershipId) || dealershipId,
          slotDate: dialog!,
          customerName: closeDay ? 'Closed' : f.customerName.trim() || undefined,
          blocked: closeDay || undefined,
          customerMobile: f.customerMobile.trim() || null,
          modelId: Number(f.modelId) || undefined,
          variant: f.variant.trim() || null,
          chassisNo: f.chassisNo.trim() || null,
          engineNo: f.engineNo.trim() || null,
          registrationNo: f.registrationNo.trim() || null,
          salespersonName: f.salespersonName.trim() || null,
          amount: f.amount.trim() || undefined,
          extra: slot?.extra || undefined,
          notes: f.notes.trim() || null,
        },
      }).unwrap();
      setDialog(null);
      setErr(null);
      setF((s) => ({ ...s, ...BLANK }));
      toast.success(closeDay ? 'Day closed' : 'Day booked');
    } catch (e) {
      toast.error(e);
      void refetch();
    }
  };

  const free = (data?.days ?? []).filter((d) => !d.booked).length;
  return (
    <div>
      <PageHeader
        title="PPF slots"
        subtitle={`One car starts in the PPF bay each day (Sundays off), shared by every dealership. A car takes 4 to 5 days, so the estimated delivery date is 4 working days after the day it comes.${data ? ` ${free} free day${free === 1 ? '' : 's'} in the next 4 weeks.` : ''}`}
        actions={
          <Link to="/sales/ppf-forms" className="text-sm font-medium text-brand-700 hover:underline">
            PPF vouchers
          </Link>
        }
      />
      {isError && <ErrorState message="Could not load the PPF slots." onRetry={() => refetch()} />}
      <div className="surface relative p-3">
        {isFetching && <Spinner className="absolute top-3 right-3 size-4 text-slate-400" />}
        {!isFetching && !data?.days.length ? (
          <p className="py-8 text-center text-sm text-slate-500">No days to show.</p>
        ) : (
          <>
          <PpfDayList
            days={data?.days ?? []}
            details={canManage}
            allowPast={canManage}
            onOpen={(day) => navigate(`/sales/ppf-slots/${day.date}`)}
            onFree={canManage ? (date) => setDialog(date) : undefined}
            actions={(d) =>
              canManage ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {!d.booked && (d.date >= new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10) || canManage) && (
                    <Button size="sm" onClick={() => setDialog(d.date)}>
                      Book this day
                    </Button>
                  )}
                  {d.booked && !d.blocked && (
                    <Button size="sm" variant="secondary" onClick={() => setChoosing(d.date)}>
                      + Add another car
                    </Button>
                  )}
                  {d.openingIds.map((id) => (
                    <Button key={id} size="sm" variant="secondary" onClick={() => void closePlace(id)}>
                      Close opened place
                    </Button>
                  ))}
                  {d.booked && !d.blocked && !d.finishedOn && !d.receivedOn && d.bookingId && <ReceiveCarButton size="sm" day={d} />}
                  {d.booked && !d.blocked && d.bookingId && <BookingDelivery size="sm" bookingId={d.bookingId} ppfFormId={d.ppfFormId} received={!!d.receivedOn} who={d.customerName} />}
                  {d.booked && !d.blocked && !d.finishedOn && !d.receivedOn && d.bookingId && (
                    <Button size="sm" variant="secondary" onClick={() => void cancelSlot(d.bookingId!)}>
                      Cancel slot
                    </Button>
                  )}
                  {d.booked && (
                    <Button size="sm" variant="secondary" onClick={() => navigate(`/sales/ppf-slots/${d.date}`)}>
                      Open
                    </Button>
                  )}
                </div>
              ) : null
            }
          />
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
            <Button size="sm" variant="secondary" onClick={() => setWeeks((w) => Math.min(12, w + 4))} disabled={weeks >= 12}>
              {weeks >= 12 ? 'That is as far ahead as the list goes (12 weeks)' : 'Show 4 more weeks'}
            </Button>
          </div>
          </>
        )}
      </div>
      {choosing && (
        <Dialog
          open
          onClose={() => setChoosing(null)}
          title={`Another car on ${dayLabel(choosing)}`}
          footer={
            <Button variant="secondary" onClick={() => setChoosing(null)}>
              Back
            </Button>
          }
        >
          <div className="space-y-3">
            <button
              type="button"
              disabled={opening || choosing < new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)}
              onClick={() => void openForSales(choosing)}
              className="w-full rounded-xl p-3 text-left ring-1 ring-slate-200 hover:bg-brand-50 disabled:opacity-50"
            >
              <span className="block text-sm font-semibold text-slate-900">Open this day for one more car</span>
              <span className="block text-sm text-slate-600">The bay can take another car: the day shows as open to every salesperson, and the first one to issue a PPF voucher for it gets the place.</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setChoosing(null);
                setDialog(choosing, true);
              }}
              className="w-full rounded-xl p-3 text-left ring-1 ring-slate-200 hover:bg-brand-50"
            >
              <span className="block text-sm font-semibold text-slate-900">Add the car myself</span>
              <span className="block text-sm text-slate-600">Type the customer and car now (a car from our own reference, no voucher yet).</span>
            </button>
          </div>
        </Dialog>
      )}
      <Dialog
        open={!!dialog}
        onClose={() => setDialog(null)}
        title={dialog ? `${slot?.extra ? 'Add another car on' : 'Book'} ${dayLabel(dialog)}` : ''}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            {!slot?.extra && (
              <Button variant="secondary" onClick={() => submit(true)}>
                Close this day
              </Button>
            )}
            <Button loading={booking} onClick={() => submit()}>
              {slot?.extra ? 'Add this car' : 'Book this day'}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 sm:col-span-2">
            {slot?.extra ? 'This day is already booked or closed: the car is added as an extra car on it, next to the first one.' : 'Book a car from our own reference (no PPF voucher yet), including an earlier day for a car you started early. Or close the day (a holiday, the bay is busy): nobody can book it until you reopen it. Vouchers book their own day when the salesperson issues them.'}
          </p>
          {own.length > 1 && (
            <Field label="Dealership" htmlFor="slot-dealer" required className="sm:col-span-2">
              <Select id="slot-dealer" value={f.dealershipId} onChange={(e) => setF((s) => ({ ...s, dealershipId: e.target.value, modelId: '' }))}>
                {own.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Customer name" htmlFor="slot-name" hint="Optional: a car can be booked without any details" error={err ?? undefined}>
            <Input id="slot-name" value={f.customerName} onChange={(e) => setF((s) => ({ ...s, customerName: e.target.value }))} />
          </Field>
          <Field label="Phone" htmlFor="slot-phone">
            <Input id="slot-phone" inputMode="tel" value={f.customerMobile} onChange={(e) => setF((s) => ({ ...s, customerMobile: e.target.value.replace(/[^\d+]/g, '') }))} />
          </Field>
          <Field label="Vehicle model" htmlFor="slot-model">
            <LeadModelSelect id="slot-model" value={f.modelId} onChange={(modelId) => setF((s) => ({ ...s, modelId }))} dealershipId={Number(f.dealershipId) || dealershipId} access={[P.ppfSlots]} />
          </Field>
          <Field label="Variant" htmlFor="slot-variant">
            <VariantPicker id="slot-variant" value={f.variant} onChange={(variant) => setF((s) => ({ ...s, variant }))} modelId={Number(f.modelId) || null} dealershipId={Number(f.dealershipId) || dealershipId} printedOn="booking" />
          </Field>
          <Field label="Engine no." htmlFor="slot-engine">
            <Input id="slot-engine" value={f.engineNo} onChange={(e) => setF((s) => ({ ...s, engineNo: e.target.value }))} />
          </Field>
          <Field label="Chassis no." htmlFor="slot-chassis">
            <Input id="slot-chassis" value={f.chassisNo} onChange={(e) => setF((s) => ({ ...s, chassisNo: e.target.value }))} />
          </Field>
          <Field label="Registration no." htmlFor="slot-reg" hint="If the car has one">
            <Input id="slot-reg" value={f.registrationNo} onChange={(e) => setF((s) => ({ ...s, registrationNo: e.target.value }))} />
          </Field>
          <Field label="Salesperson" htmlFor="slot-sp" hint="Optional: who pitched the PPF and is responsible for it">
            <Input id="slot-sp" value={f.salespersonName} onChange={(e) => setF((s) => ({ ...s, salespersonName: e.target.value }))} />
          </Field>
          <Field label="Amount (PKR)" htmlFor="slot-amount" hint="Optional">
            <Input id="slot-amount" inputMode="decimal" value={f.amount} onChange={(e) => setF((s) => ({ ...s, amount: e.target.value }))} />
          </Field>
          <Field label="Notes" htmlFor="slot-notes">
            <Input id="slot-notes" value={f.notes} onChange={(e) => setF((s) => ({ ...s, notes: e.target.value }))} />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
