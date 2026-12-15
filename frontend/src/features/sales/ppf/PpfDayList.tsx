import type { CSSProperties, ReactNode } from 'react';
import { formatDate } from '@/shared/lib';
import type { PpfSlots } from '../salesApi';

export type PpfSlotDay = PpfSlots['days'][number];

const todayPk = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const dt = (iso: string) => new Date(`${iso}T00:00:00`);
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const mondayOf = (iso: string) => {
  const d = dt(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
};
const plusDays = (iso: string, n: number) => {
  const d = dt(iso);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const short = (iso: string) => dt(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
const weekday = (iso: string) => dt(iso).toLocaleDateString('en-GB', { weekday: 'short' });
/** The car as written on the booking, without the chassis (it is shown beside it). */
const carOf = (v: string | null | undefined) => (v ?? '').replace(/\s*[·•]\s*Chassis.*$/i, '').replace(/\s*[·]\s*/g, ' • ');

type Tone = { label: string; bg: string; fg: string; edge: string };
/** How a day looks: its label, colours and the edge of its row. */
export function dayTone(d: PpfSlotDay): Tone {
  if (d.blocked) return { label: 'Closed', bg: '#e2e8f0', fg: '#475569', edge: '#94a3b8' };
  if (d.finishedOn) return { label: 'Done', bg: '#d1fae5', fg: '#047857', edge: '#10b981' };
  if (d.booked && d.receivedOn) return { label: 'In the bay', bg: '#dbeafe', fg: '#1d4ed8', edge: '#3b82f6' };
  if (d.booked) return { label: d.mine ? 'Booked by you' : 'Booked', bg: '#e0e7ff', fg: '#4338ca', edge: '#6366f1' };
  return { label: 'Free', bg: 'transparent', fg: '#0f172a', edge: '#e2e8f0' };
}

const card: CSSProperties = { display: 'flex', alignItems: 'stretch', gap: 0, background: '#fff', borderRadius: 14, boxShadow: '0 1px 2px rgba(15,23,42,.06)', overflow: 'hidden' };
const chip: CSSProperties = { width: 62, flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#eef2f7', color: '#334155' };
const dot: CSSProperties = { color: '#cbd5e1' };

/**
 * The PPF bay as a list of days, week by week (Sunday is off): the day, whether it is free, booked, in the bay or done,
 * and who and what it is for. A booked day opens its page; the PPF team gets buttons under each day.
 */
export function PpfDayList({
  days,
  details = false,
  compact = false,
  selected,
  allowPast = false,
  onFree,
  onOpen,
  actions,
}: {
  days: PpfSlotDay[];
  /** Show the customer, car and salesperson of booked days (the PPF team and a salesperson's own bookings). */
  details?: boolean;
  compact?: boolean;
  selected?: string;
  /** The PPF team can also open an earlier free day. */
  allowPast?: boolean;
  /** Makes a free day clickable. */
  onFree?: (date: string) => void;
  /** A booked day was clicked. */
  onOpen?: (day: PpfSlotDay) => void;
  /** Buttons under a day (the PPF team). */
  actions?: (d: PpfSlotDay) => ReactNode;
}) {
  const today = todayPk();
  const weeks = new Map<string, PpfSlotDay[]>();
  for (const d of days) {
    const m = mondayOf(d.date);
    weeks.set(m, [...(weeks.get(m) ?? []), d]);
  }
  return (
    <div>
      {[...weeks.entries()].map(([mon, list]) => (
        <section key={mon} style={{ marginBottom: 18 }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 600, color: '#0f172a' }}>
            Week of {short(mon)} – {short(plusDays(mon, 5))}
          </h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {list.map((d) => {
              const tone = dayTone(d);
              const open = d.booked && !!onOpen && (details || d.mine);
              const pick = !d.booked && !!onFree && (d.date >= today || allowPast);
              const clickable = open || pick;
              const isToday = d.date === today;
              const on = selected === d.date;
              return (
                <div key={d.date}>
                  <div
                    role={clickable ? 'button' : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    onClick={clickable ? () => (open ? onOpen!(d) : onFree!(d.date)) : undefined}
                    onKeyDown={clickable ? (e) => e.key === 'Enter' && (open ? onOpen!(d) : onFree!(d.date)) : undefined}
                    style={{
                      ...card,
                      cursor: clickable ? 'pointer' : 'default',
                      borderLeft: `4px solid ${on ? '#2563eb' : tone.edge}`,
                      outline: isToday || on ? '2px solid #2563eb' : 'none',
                      outlineOffset: -2,
                      opacity: d.date < today && !d.booked && !allowPast ? 0.55 : 1,
                    }}
                  >
                    <div style={chip}>
                      <span style={{ fontSize: 12 }}>{weekday(d.date)}</span>
                      <span style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: '#0f172a' }}>{dt(d.date).getDate()}</span>
                    </div>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 14px', padding: compact ? '8px 12px' : '12px 16px' }}>
                      {d.booked ? (
                        <span style={{ background: tone.bg, color: tone.fg, borderRadius: 999, padding: '3px 12px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {on ? 'Selected' : tone.label}
                        </span>
                      ) : (
                        <span style={{ fontWeight: 700, fontSize: 15, color: on ? '#1d4ed8' : '#0f172a' }}>{on ? 'Selected' : 'Free'}</span>
                      )}
                      {d.booked && (details || d.mine) && (
                        <>
                          {d.customerName && <strong style={{ fontSize: 15, color: '#0f172a' }}>{d.customerName}</strong>}
                          {carOf(d.vehicle) && <span style={{ color: '#334155' }}>{carOf(d.vehicle)}</span>}
                          {!compact && (d.chassisNo || d.salespersonName) && (
                            <span style={{ color: '#64748b', fontSize: 13 }}>
                              {d.chassisNo && (
                                <>
                                  Chassis: <span style={{ fontFamily: 'ui-monospace, monospace', color: '#0f172a' }}>{d.chassisNo}</span>
                                </>
                              )}
                              {d.chassisNo && d.salespersonName && <span style={{ ...dot, margin: '0 8px' }}>•</span>}
                              {d.salespersonName && (
                                <>
                                  Salesperson: <b style={{ color: '#0f172a' }}>{d.salespersonName}</b>
                                </>
                              )}
                            </span>
                          )}
                        </>
                      )}
                      {d.booked && !details && !d.mine && <span style={{ color: '#94a3b8', fontSize: 13 }}>Taken</span>}
                      {d.openPlaces > 0 && (
                        <span title="The PPF team opened this day for one more car: book it with a PPF voucher" style={{ background: '#fef3c7', color: '#92400e', borderRadius: 999, padding: '3px 12px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
                          Open for {d.openPlaces === 1 ? 'one more car' : `${d.openPlaces} more cars`}
                        </span>
                      )}
                      {!d.blocked && (
                        <span style={{ marginLeft: 'auto', color: '#64748b', fontSize: 13, whiteSpace: 'nowrap' }}>
                          {d.finishedOn ? `Done ${formatDate(d.finishedOn)}` : `Ready ${formatDate(d.estimateDate)}`}
                        </span>
                      )}
                    </div>
                  </div>
                  {d.extras.map((x) => (
                    <div key={x.bookingId} style={{ margin: '4px 0 0 76px', padding: '6px 12px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, fontSize: 13, color: '#334155' }}>
                      <b>+ {x.customerName}</b>
                      {x.vehicle ? ` · ${carOf(x.vehicle)}` : ''}
                      {x.chassisNo ? ` · Chassis ${x.chassisNo}` : ''}
                      {x.salespersonName ? ` · Salesperson ${x.salespersonName}` : ''}
                    </div>
                  ))}
                  {actions && <div style={{ margin: '5px 0 0 76px' }}>{actions(d)}</div>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
