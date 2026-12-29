import { useEffect, useState } from 'react';
import { Spinner } from '@/shared/components/ui';
import { formatDate } from '@/shared/lib';
import { useListPpfSlotsQuery } from '../salesApi';

const todayPk = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** The first day of the PPF bay (the server's PPF_BAY_OPENS). */
const BAY_OPENS = '2026-11-23';

/**
 * The PPF bay as a month calendar, to pick the day the car comes: the next free day is chosen by default and any other free
 * day can be clicked. A booked day is taken for every dealership (greyed out); Sundays are closed. The estimated delivery date of the
 * chosen day (4 working days after it) is shown under the calendar.
 */
export function PpfSlotPicker({ dealershipId, value, onChange, error, own, team = false }: { dealershipId: number; value: string; onChange: (date: string, estimateDate?: string) => void; error?: string; /** Editing a voucher: the day its car is booked on now (shown booked, but it can be picked again). */ own?: string; /** The PPF team: any day since the bay opened (a voucher entered late), and a day that already has a car (one more car that day). */ team?: boolean }) {
  const today = todayPk();
  const back = team ? Math.min(120, Math.max(0, Math.round((Date.parse(today) - Date.parse(BAY_OPENS)) / 86_400_000))) : 0;
  const { data, isFetching } = useListPpfSlotsQuery({ dealershipId, days: 90, back }, { skip: !dealershipId, refetchOnMountOrArgChange: true });
  const byDate = new Map((data?.days ?? []).map((d) => [d.date, d]));
  const firstFree = (data?.days ?? []).find((d) => !d.booked && d.date >= today)?.date ?? '';

  // The next free day is chosen at once (until a day is picked by hand).
  useEffect(() => {
    if (!value && !own && firstFree) onChange(firstFree, byDate.get(firstFree)?.estimateDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the days arrive
  }, [firstFree]);

  const [month, setMonth] = useState<string | null>(null);
  const shown = month ?? (value || firstFree || today).slice(0, 7);
  const [y, m] = shown.split('-').map(Number) as [number, number];
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => ymd(new Date(y, m - 1, i + 1)))];
  while (cells.length % 7) cells.push(null);
  const move = (n: number) => setMonth(ymd(new Date(y, m - 1 + n, 1)).slice(0, 7));
  const last = (data?.days ?? []).at(-1)?.date ?? today;
  const picked = byDate.get(value);
  const carsOn = (d: { booked: boolean; extras?: unknown[] } | undefined) => (d ? (d.booked ? 1 : 0) + (d.extras?.length ?? 0) : 0);

  return (
    <div style={{ maxWidth: 420 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <button type="button" aria-label="Previous month" disabled={shown <= (team ? BAY_OPENS : today).slice(0, 7)} onClick={() => move(-1)} className="rounded-lg px-2 py-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30">
          ‹
        </button>
        <strong className="text-sm text-slate-900">{first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong>
        <button type="button" aria-label="Next month" disabled={shown >= last.slice(0, 7)} onClick={() => move(1)} className="rounded-lg px-2 py-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30">
          ›
        </button>
      </div>
      {isFetching && !data && <Spinner className="size-4 text-slate-400" />}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
        {HEAD.map((h) => (
          <span key={h} style={{ textAlign: 'center', fontSize: 11, color: '#94a3b8' }}>
            {h}
          </span>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <span key={`e${i}`} />;
          const d = byDate.get(iso);
          const sunday = new Date(`${iso}T00:00:00`).getDay() === 0;
          // A booked day the PPF team opened for one more car can be picked too.
          const opened = !!d && d.booked && d.openPlaces > 0 && iso >= today && iso !== own;
          // The PPF team: every open day (Sundays are closed), a day with a car marked with how many it has.
          const cars = team ? carsOn(d) : 0;
          const free = team ? !!d && !sunday : (!!d && !d.booked && iso >= today) || opened || (!!own && iso === own);
          const on = iso === value;
          if (team && free) {
            const busy = cars > 0;
            return (
              <button key={iso} type="button" title={busy ? `${cars} car${cars > 1 ? 's' : ''} already on this day: this one is added as one more` : 'Free'} onClick={() => onChange(on ? '' : iso, on ? undefined : d?.estimateDate)}
                style={{ height: 46, borderRadius: 10, fontSize: 14, lineHeight: 1.1, fontWeight: on ? 700 : 500, cursor: 'pointer', border: `1px solid ${on ? '#2563eb' : busy ? '#fca5a5' : '#bbf7d0'}`, background: on ? '#2563eb' : busy ? '#fef2f2' : '#f0fdf4', color: on ? '#fff' : '#0f172a', outline: iso === today && !on ? '2px solid #93c5fd' : 'none' }}>
                {Number(iso.slice(8))}
                {busy && <span style={{ display: 'block', fontSize: 9, fontWeight: 600, color: on ? '#dbeafe' : '#b91c1c' }}>{cars} car{cars > 1 ? 's' : ''}</span>}
              </button>
            );
          }
          const style = {
            height: 40,
            borderRadius: 10,
            fontSize: 14,
            fontWeight: on ? 700 : 500,
            border: `1px solid ${on ? '#2563eb' : opened ? '#fcd34d' : free ? '#bbf7d0' : 'transparent'}`,
            background: on ? '#2563eb' : opened ? '#fffbeb' : free ? '#f0fdf4' : 'transparent',
            color: on ? '#fff' : free ? '#0f172a' : '#cbd5e1',
            textDecoration: d?.booked && !opened && iso >= today && iso !== own ? 'line-through' : 'none',
            cursor: free ? 'pointer' : 'not-allowed',
            outline: iso === today && !on ? '2px solid #93c5fd' : 'none',
          } as const;
          return (
            <button key={iso} type="button" disabled={!free} title={sunday ? 'Closed on Sundays' : opened ? 'Opened for one more car by the PPF team' : d?.booked ? 'Booked' : free ? 'Free' : ''} onClick={() => onChange(on && !own ? '' : iso, on && !own ? undefined : d?.estimateDate)} style={style}>
              {Number(iso.slice(8))}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {team
          ? 'Green days are free; a red day already has a car (the number shows how many): you can still pick it, and this car is added as one more that day. Earlier days are open for a voucher entered late.'
          : 'Green days are free; yellow days are booked but opened for one more car by the PPF team; a crossed-out day is booked.'}{' '}
        {value ? '' : 'Pick the day the car comes.'}
      </p>
      {picked && (
        <p className="mt-1 text-sm text-slate-700">
          The car comes on <span className="font-semibold">{formatDate(picked.date)}</span>; the estimated delivery date is <span className="font-semibold">{formatDate(picked.estimateDate)}</span>.
          {team && carsOn(picked) > 0 && <span className="block text-red-700">This day already has {carsOn(picked)} car{carsOn(picked) > 1 ? 's' : ''}: this car is added as one more.</span>}
        </p>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
