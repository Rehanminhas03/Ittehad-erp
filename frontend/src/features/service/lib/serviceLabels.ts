/**
 * How the services of the service schedule are named on screen and on the job card.
 *
 * In the "Which service" lists, by their place in the schedule (sorted by sequence): the first is
 * "First Service (1,000 km)", the second "Second Service (5,000 km)", every later one just "Service (10,000 km)".
 * A service with free labour has " · free labour" after it.
 *
 * On the job card / repair order the 1st and 2nd services print as "FFS (1000 KM)" (first free service) and
 * "SFS (5000 KM)" (second free service).
 */
const km = (n: number) => n.toLocaleString('en-PK');

export function serviceOptionLabel(s: { dueKm: number; isFree?: boolean | null }, index: number): string {
  const name = index === 0 ? 'First Service' : index === 1 ? 'Second Service' : 'Service';
  return `${name} (${km(s.dueKm)} km)${s.isFree ? ' · free labour' : ''}`;
}

/** "1st service (1,000 km)" → "FFS (1000 KM)", "2nd service (5,000 km)" → "SFS (5000 KM)"; anything else is returned as it is. */
export function jobCardServiceName(name: string): string {
  const m = /^\s*(1st|2nd)\s+service\s*\(\s*([\d,]+)\s*km\s*\)/i.exec(name);
  if (!m) return name;
  return `${m[1]?.toLowerCase() === '1st' ? 'FFS' : 'SFS'} (${(m[2] ?? '').replace(/,/g, '')} KM)${name.slice(m[0].length)}`;
}
