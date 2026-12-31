import { useRef, useState } from 'react';
import { Button, Dialog, Section, Spinner } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { formatDate, formatDateTime } from '@/shared/lib';
import {
  type PpfCar,
  useAddPpfPhotoMutation,
  useGetPpfCarQuery,
  useGetPpfPhotoQuery,
  useMarkPpfBayDoneMutation,
  useMarkPpfBayReceivedMutation,
  useMarkPpfHandoverReceivedMutation,
  useRemovePpfPhotoMutation,
} from '../salesApi';
import { DeliverCarButton, PpfMaintenanceSection } from './PpfDelivery';
import { PpfPaymentButton } from './PpfPayments';
import { ReceivedOnDialog, UndoReceivedButton } from './PpfReceive';
import { ReopenRoButton, RoCloseButton, UndoDeliveryButton, UndoDoneButton } from './PpfWorkflow';

type Photo = PpfCar['photos'][number];
const SIDES = [
  { key: 'sales', title: 'Pictures by the salesperson' },
  { key: 'ppf', title: 'Pictures by the PPF team' },
] as const;

/** A photo from the phone or the computer, scaled down to a JPEG small enough to send (longest side `max` px). */
async function shrink(file: File, max: number, quality: number, limit: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(`${file.name} is not a picture this browser can read (use JPG or PNG)`));
      i.src = url;
    });
    let scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    for (;;) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= limit || scale < 0.1) return data;
      scale *= 0.8;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

function PhotoDialog({ formId, photo, onClose }: { formId: number; photo: Photo; onClose: () => void }) {
  const toast = useToast();
  const { data, isError } = useGetPpfPhotoQuery({ id: formId, photoId: photo.id });
  const [remove, { isLoading }] = useRemovePpfPhotoMutation();
  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title={`Picture added by ${photo.createdByName ?? 'unknown'} · ${formatDateTime(photo.createdAt)}`}
      footer={
        <>
          {photo.canRemove && (
            <Button
              variant="secondary"
              loading={isLoading}
              onClick={async () => {
                if (!window.confirm('Remove this picture?')) return;
                try {
                  await remove({ id: formId, photoId: photo.id }).unwrap();
                  toast.success('Picture removed');
                  onClose();
                } catch (e) {
                  toast.error(e);
                }
              }}
            >
              Remove
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {isError ? (
        <p className="text-sm text-red-700">This picture could not be loaded.</p>
      ) : !data ? (
        <Spinner className="mx-auto my-10 size-5 text-slate-400" />
      ) : (
        <img src={data.data} alt="Car" style={{ display: 'block', margin: '0 auto', maxWidth: '100%', maxHeight: '70vh' }} />
      )}
    </Dialog>
  );
}

/**
 * Under a PPF voucher: when the customer hands the car over, the salesperson's and the PPF team's "received" marks, and the
 * car's pictures. For information only: none of it is printed on the voucher.
 */
export function PpfCarPanel({ formId }: { formId: number }) {
  const toast = useToast();
  const { data: car, isLoading, isError } = useGetPpfCarQuery({ id: formId });
  const [markSales, { isLoading: markingSales }] = useMarkPpfHandoverReceivedMutation();
  const [markBay, { isLoading: markingBay }] = useMarkPpfBayReceivedMutation();
  const [add] = useAddPpfPhotoMutation();
  const [sending, setSending] = useState<string | null>(null);
  const [opened, setOpened] = useState<Photo | null>(null);
  const [askDay, setAskDay] = useState(false);
  const [askDone, setAskDone] = useState(false);
  const [markDone, { isLoading: markingDone }] = useMarkPpfBayDoneMutation();
  const input = useRef<HTMLInputElement>(null);

  if (isLoading) return <Spinner className="mx-auto my-6 size-5 text-slate-400" />;
  if (isError || !car) return <p className="text-sm text-red-700">The car's details and pictures could not be loaded.</p>;

  const mine = car.photos.filter((p) => p.side === car.side).length;
  // Pictures are added once that side has marked the car received.
  const received = car.side === 'ppf' ? !!car.bayReceivedOn : !!car.salesReceivedAt;

  const mark = async (receivedOn?: string) => {
    try {
      await (car.side === 'ppf' ? markBay({ id: formId, ppfReceive: { receivedOn } }) : markSales({ id: formId })).unwrap();
      setAskDay(false);
      toast.success('Car marked received: add its pictures now');
    } catch (e) {
      toast.error(e);
    }
  };

  const done = async (finishedOn: string) => {
    try {
      await markDone({ id: formId, ppfDone: { finishedOn } }).unwrap();
      setAskDone(false);
      toast.success('PPF marked done: the car can be delivered to the customer now');
    } catch (e) {
      toast.error(e);
    }
  };

  const upload = async (files: File[]) => {
    const room = car.maxPerSide - mine;
    if (files.length > room) toast.error(new Error(`Only ${room} more picture${room === 1 ? '' : 's'} can be added: the rest are left out`));
    const chosen = files.slice(0, room);
    let done = 0;
    try {
      for (const file of chosen) {
        setSending(`Adding picture ${done + 1} of ${chosen.length}…`);
        const [data, thumb] = await Promise.all([shrink(file, 1600, 0.75, 850_000), shrink(file, 240, 0.6, 55_000)]);
        await add({ id: formId, ppfPhotoRequest: { data, thumb } }).unwrap();
        done += 1;
      }
      if (done) toast.success(`${done} picture${done === 1 ? '' : 's'} added`);
    } catch (e) {
      toast.error(e);
    } finally {
      setSending(null);
    }
  };

  const rows: [string, string][] = [
    ['Customer hands over on', car.handoverOn ? formatDate(car.handoverOn) : '—'],
    ['Hand-over details', car.handoverNote ?? '—'],
    ['Received by the salesperson', car.salesReceivedAt ? `${formatDateTime(car.salesReceivedAt)}${car.salesReceivedByName ? ` · ${car.salesReceivedByName}` : ''}` : 'Not yet'],
    ['Received by the PPF team', car.bayReceivedOn ? `${formatDate(car.bayReceivedOn)}${car.bayReceivedByName ? ` · ${car.bayReceivedByName}` : ''}` : 'Not yet'],
    ['PPF done on', car.bayDoneOn ? formatDate(car.bayDoneOn) : 'Not yet'],
    ['RO closed on', car.roClosedOn ? `${formatDate(car.roClosedOn)}${car.roClosedByName ? ` · ${car.roClosedByName}` : ''}` : 'Not yet'],
    ['Delivered to the customer', car.delivery ? `${formatDate(car.delivery.deliveredOn)}${car.delivery.byName ? ` · ${car.delivery.byName}` : ''}` : 'Not yet'],
    ...(car.delivery ? [['Delivery notes', car.delivery.note ?? '—'] as [string, string]] : []),
  ];

  return (
    <>
    <Section compact title="Car received and pictures">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="text-sm font-medium text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>

      {car.side && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {!received ? (
            <Button loading={markingSales || markingBay} onClick={() => (car.side === 'ppf' ? setAskDay(true) : void mark())}>
              Mark as received
            </Button>
          ) : (
            <>
              <input
                ref={input}
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  e.target.value = '';
                  if (files.length) void upload(files);
                }}
              />
              <Button disabled={!!sending || mine >= car.maxPerSide} loading={!!sending} onClick={() => input.current?.click()}>
                Add pictures
              </Button>
              <span className="text-sm text-slate-600">{sending ?? `${mine} of ${car.maxPerSide} added by your side`}</span>
              {car.side === 'ppf' && !car.delivery && !car.bayDoneOn && !car.roClosedOn && <UndoReceivedButton formId={formId} />}
            </>
          )}
        </div>
      )}

      {askDone && (
        <ReceivedOnDialog
          title="PPF applied: the car is ready"
          action="PPF done (car ready)"
          label="PPF done on"
          hint="The day the PPF was applied and the car was ready. Today by default; change it if it was an earlier day."
          min={car.bayReceivedOn ?? undefined}
          busy={markingDone}
          onClose={() => setAskDone(false)}
          onSave={done}
        />
      )}
      {askDay && <ReceivedOnDialog busy={markingBay} onClose={() => setAskDay(false)} onSave={(d) => mark(d)} />}

      <div className="mt-3 flex flex-wrap gap-2">
        <PpfPaymentButton formId={formId} />
        {/* Received → PPF done → RO Close (the commission) → delivered to the customer; each step can be undone. */}
        {car.side === 'ppf' && !!car.bayReceivedOn && !car.bayDoneOn && !car.delivery && <Button onClick={() => setAskDone(true)}>PPF done (car ready)</Button>}
        {car.side === 'ppf' && !!car.bayDoneOn && !car.roClosedOn && !car.delivery && <RoCloseButton formId={formId} doneOn={car.bayDoneOn} />}
        {car.side === 'ppf' && !!car.roClosedOn && !!car.bayReceivedOn && !car.delivery && <DeliverCarButton ppfFormId={formId} />}
        {car.side === 'ppf' && !!car.bayDoneOn && !car.roClosedOn && !car.delivery && <UndoDoneButton formId={formId} />}
        {car.side === 'ppf' && !!car.roClosedOn && !car.delivery && <ReopenRoButton formId={formId} />}
        {car.side === 'ppf' && !!car.delivery && <UndoDeliveryButton formId={formId} />}
        {!!car.delivery && <span className="self-center text-sm font-medium text-green-700">✓ Completed</span>}
      </div>

      {SIDES.map(({ key, title }) => {
        const photos = car.photos.filter((p) => p.side === key);
        return (
          <div key={key} className="mt-4">
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              {title} ({photos.length})
            </h3>
            {!photos.length ? (
              <p className="text-sm text-slate-500">No picture yet.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 8 }}>
                {photos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setOpened(p)}
                    title={`${p.createdByName ?? ''} · ${formatDateTime(p.createdAt)}`}
                    className="overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200"
                    style={{ aspectRatio: '1 / 1', cursor: 'pointer' }}
                  >
                    {p.thumb ? <img src={p.thumb} alt="Car" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span className="text-xs text-slate-500">Missing file</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <p className="mt-3 text-xs text-slate-500">For information only: none of this is printed on the voucher.</p>
      {opened && <PhotoDialog formId={formId} photo={opened} onClose={() => setOpened(null)} />}
    </Section>
    <PpfMaintenanceSection delivery={car.delivery} canMark={car.side === 'ppf'} />
    </>
  );
}
