import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button, ErrorState, PageHeader, Section, Spinner } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { formatDate } from '@/shared/lib';
import { PPF_COVERAGES, PPF_FINISHES, ppfLabel, ppfPackageText } from '../documents/labels';
import { P } from '../permissions';
import { useCancelPpfSlotMutation, useFinishPpfSlotMutation, useGetPpfFormQuery, useListPpfSlotsQuery, useReceivePpfSlotMutation } from '../salesApi';
import { dayTone } from './PpfDayList';
import { PpfSlotDetail } from './PpfSlotDetail';
import { BookingDelivery } from './PpfDelivery';
import { PpfPaymentButton } from './PpfPayments';

const long = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

const Row = ({ label, value, mono }: { label: string; value: string | null | undefined; mono?: boolean }) => (
  <div style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
    <dt style={{ width: 150, flex: 'none', color: '#64748b', fontSize: 13 }}>{label}</dt>
    <dd style={{ margin: 0, color: '#0f172a', fontWeight: 500, fontFamily: mono ? 'ui-monospace, monospace' : undefined }}>{value || '—'}</dd>
  </div>
);

/** One booked day of the PPF bay: everything known about the car, with a button to its PPF voucher and (the PPF team) the actions. */
export default function PpfSlotDayPage() {
  const { date = '' } = useParams();
  const navigate = useNavigate();
  const perm = usePermission();
  const toast = useToast();
  const own = perm.dealershipsFor(P.ppfSlots);
  const dealers = own.length ? own : [...perm.dealershipsFor(P.ppfCreate), ...perm.dealershipsFor(P.ppfViewAll), ...perm.dealershipsFor(P.ppfViewOwn)];
  const dealershipId = dealers[0]?.id ?? 0;
  const { data, isLoading, isError, refetch } = useListPpfSlotsQuery({ dealershipId, days: 90, back: 14 }, { skip: !dealershipId, refetchOnMountOrArgChange: true });
  const [receive, { isLoading: receiving }] = useReceivePpfSlotMutation();
  const [finish, { isLoading: finishing }] = useFinishPpfSlotMutation();
  const [cancel] = useCancelPpfSlotMutation();
  const [editing, setEditing] = useState(false);
  const day = data?.days.find((d) => d.date === date);
  const canManage = !!data?.canManage;
  // The voucher behind the booking, with all its details.
  const { data: form } = useGetPpfFormQuery({ id: day?.ppfFormId ?? 0 }, { skip: !day?.ppfFormId });
  const back = (
    <Link to="/sales/ppf-slots" className="text-sm font-medium text-brand-700 hover:underline">
      ← All PPF slots
    </Link>
  );

  if (isLoading) return <Spinner className="mx-auto my-12 size-5 text-slate-400" />;
  if (isError) return <ErrorState message="Could not load this day." onRetry={() => void refetch()} />;
  if (!day) return <div>{back}<p className="mt-4 text-sm text-slate-600">This day is not in the list (it is too far back or ahead).</p></div>;

  const tone = dayTone(day);
  const run = async (fn: () => Promise<unknown>, ok: string, leave = false) => {
    try {
      await fn();
      toast.success(ok);
      if (leave) navigate('/sales/ppf-slots');
    } catch (e) {
      toast.error(e);
    }
  };
  const showDetails = day.booked && (canManage || day.mine);

  return (
    <div className="space-y-3">
      <PageHeader
        title={long(day.date)}
        subtitle={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ background: tone.bg === 'transparent' ? '#ecfdf5' : tone.bg, color: tone.bg === 'transparent' ? '#047857' : tone.fg, borderRadius: 999, padding: '2px 12px', fontSize: 12, fontWeight: 600 }}>{tone.label}</span>
            {day.booked && !day.blocked && <span>{day.finishedOn ? `Done ${formatDate(day.finishedOn)}` : day.receivedOn ? `Received ${formatDate(day.receivedOn)}` : 'The car has not come yet'}</span>}
          </span>
        }
        actions={back}
      />

      {!day.booked ? (
        <Section compact>
          <p className="text-sm text-slate-600">This day is free.</p>
          {canManage && (
            <div className="mt-3">
              <Link to={`/sales/ppf-slots?add=${day.date}`}>
                <Button>Book this day</Button>
              </Link>
            </div>
          )}
        </Section>
      ) : (
        <>
          <Section compact title="The car">
            {showDetails ? (
              <dl style={{ margin: 0 }}>
                <Row label="Customer" value={day.customerName} />
                <Row label="Phone" value={day.customerMobile} />
                <Row label="Vehicle" value={(day.vehicle ?? '').replace(/\s*[·•]\s*Chassis.*$/i, '')} />
                <Row label="Chassis no." value={day.chassisNo} mono />
                <Row label="Engine no." value={day.engineNo} mono />
                <Row label="Registration no." value={day.registrationNo} />
                <Row label="Salesperson" value={day.salespersonName ?? day.bookedByName} />
                <Row label="Dealership" value={day.dealershipName} />
                <Row label="Amount" value={day.amount ? `PKR ${Number(day.amount).toLocaleString('en-GB')}` : form ? `PKR ${Number(form.totalAmount).toLocaleString('en-GB')}` : null} />
                <Row label="Estimate date" value={formatDate(day.estimateDate)} />
              </dl>
            ) : (
              <p className="text-sm text-slate-600">This day is taken. Only the PPF team and the salesperson who booked it see the car's details.</p>
            )}
            {day.formNo && day.ppfFormId && (
              <div style={{ marginTop: 14 }}>
                <Link to={`/sales/ppf-forms/${day.ppfFormId}`}>
                  <Button>Open PPF voucher {day.formNo}</Button>
                </Link>
                <span className="ml-3 text-xs text-slate-500">The voucher itself, the car received and its pictures.</span>
              </div>
            )}
          </Section>

          {showDetails && form && (
            <Section compact title={`PPF voucher ${form.formNo}`}>
              <dl style={{ margin: 0 }}>
                <Row label="Customer" value={form.customerName} />
                <Row label="Email" value={form.customerEmail} />
                <Row label="CNIC / NTN" value={form.customerCnic} />
                <Row label="Address" value={form.customerAddress} />
                <Row label="PBO / CBO no." value={form.pboNo} />
                <Row label="Coverage" value={ppfLabel(PPF_COVERAGES, form.coverage)} />
                <Row label="Protection package" value={ppfPackageText(form.protectionPackage, form.coverageDetails)} />
                <Row label="Finish" value={ppfLabel(PPF_FINISHES, form.finish)} />
                <Row label="Film brand" value={form.filmBrand} />
                <Row label="Amount" value={`PKR ${Number(form.amount).toLocaleString('en-GB')}`} />
                <Row label="Discount" value={`PKR ${Number(form.discount).toLocaleString('en-GB')}`} />
                {form.addOns.map((a, i) => (
                  <Row key={i} label={a.name} value={`PKR ${Number(a.amount).toLocaleString('en-GB')}`} />
                ))}
                {Number(form.extraAmount) > 0 && <Row label="Extra above price" value={`PKR ${Number(form.extraAmount).toLocaleString('en-GB')}`} />}
                <Row label="Price" value={`PKR ${Number(form.totalAmount).toLocaleString('en-GB')}`} />
                <Row label="Paid" value={`PKR ${Number(form.receivedAmount ?? form.advancePaid).toLocaleString('en-GB')}`} />
                <Row label="Un-paid" value={`PKR ${Number(form.balanceAmount ?? 0).toLocaleString('en-GB')}`} />
                <Row label="Sales executive" value={form.salesExecutiveName} />
                <Row label="Referred by" value={form.referredBy} />
                <Row label="Customer hands over on" value={form.handoverOn ? formatDate(form.handoverOn) : null} />
                <Row label="Hand-over details" value={form.handoverNote} />
                <Row label="Notes" value={form.notes} />
              </dl>
            </Section>
          )}

          {showDetails && day.extras.length > 0 && (
            <Section compact title="Other cars on this day">
              {day.extras.map((x) => (
                <div key={x.bookingId} style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9' }} className="text-sm text-slate-700">
                  <b>{x.customerName}</b> {x.vehicle ? `· ${x.vehicle}` : ''} {x.chassisNo ? `· Chassis ${x.chassisNo}` : ''} {x.salespersonName ? `· Salesperson ${x.salespersonName}` : ''}
                  {canManage && (
                    <button
                      type="button"
                      className="ml-3 text-xs font-medium text-red-600 hover:underline"
                      onClick={() => window.confirm('Cancel this extra car?') && void run(() => cancel({ id: x.bookingId }).unwrap(), 'Extra car cancelled')}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              ))}
            </Section>
          )}

          {canManage && day.bookingId && (
            <Section compact title="PPF team">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {!day.blocked && <BookingDelivery bookingId={day.bookingId} ppfFormId={day.ppfFormId} received={!!day.receivedOn} who={day.customerName} />}
                {day.ppfFormId && <PpfPaymentButton formId={day.ppfFormId} due={form ? Number(form.balanceAmount ?? 0) : undefined} />}
                {!day.blocked && !day.finishedOn && !day.receivedOn && (
                  <Button loading={receiving} onClick={() => void run(() => receive({ id: day.bookingId! }).unwrap(), 'Car marked as received')}>
                    Mark car received
                  </Button>
                )}
                {!day.blocked && !day.finishedOn && (
                  <Button
                    variant="secondary"
                    loading={finishing}
                    onClick={() => window.confirm('Mark the work on this car as done today? Its salesperson is told, and the estimate date becomes today.') && void run(() => finish({ id: day.bookingId! }).unwrap(), 'Marked as done')}
                  >
                    Mark done
                  </Button>
                )}
                {!day.blocked && (
                  <Button variant="secondary" onClick={() => setEditing(true)}>
                    Edit details
                  </Button>
                )}
                <Link to={`/sales/ppf-slots?add=${day.date}&extra=1`}>
                  <Button variant="secondary">Add another car on this day</Button>
                </Link>
                <Button
                  variant="secondary"
                  onClick={() => window.confirm(day.blocked ? 'Reopen this day?' : 'Cancel this booking? The day becomes free again.') && void run(() => cancel({ id: day.bookingId! }).unwrap(), day.blocked ? 'Day reopened' : 'Booking cancelled', true)}
                >
                  {day.blocked ? 'Reopen day' : 'Cancel booking'}
                </Button>
              </div>
            </Section>
          )}
        </>
      )}
      {editing && <PpfSlotDetail day={day} startEditing onClose={() => setEditing(false)} onAddExtra={() => undefined} />}
    </div>
  );
}
