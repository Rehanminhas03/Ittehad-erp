import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, ErrorState, PageHeader, Spinner } from '@/shared/components/ui';
import { formatDate } from '@/shared/lib';
import { PPF_COVERAGES, ppfLabel, ppfPackageText } from '../documents/labels';
import { ppfTier } from '../documents/ppfPrices';
import { type PpfDeliveries, useListPpfDeliveriesQuery } from '../salesApi';
import { MaintenanceDoneButton, VisitStatus } from './PpfDelivery';

type Row = PpfDeliveries['delivered'][number];
type Show = 'due' | 'open' | 'all';

const ppfText = (r: Row) => [ppfLabel(PPF_COVERAGES, r.coverage), ppfPackageText(r.protectionPackage, r.coverageDetails, r.filmBrand), ppfTier(r.protectionPackage, r.filmBrand, r.coverageDetails)].filter(Boolean).join(' · ') || '—';
/** The next maintenance not done yet, or null once both are done. */
const nextOpen = (r: Row) => r.visits.find((v) => !v.doneOn) ?? null;

/**
 * The PPF team's maintenance schedule: every car delivered to the customer with its 1st maintenance (10 days after
 * delivery) and 2nd (20 days after the 1st). A visit is flagged from the day before it is due and stays flagged, as overdue,
 * until it is marked done. The buttons on the right open the voucher right at that maintenance.
 */
export default function PpfMaintenancePage() {
  const navigate = useNavigate();
  const [show, setShow] = useState<Show>('due');
  const { data, isLoading, isError, refetch } = useListPpfDeliveriesQuery(undefined, { refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const all = data?.delivered ?? [];
  const dueCount = all.filter((r) => r.visits.some((v) => v.remind)).length;
  const rows = all
    .filter((r) => (show === 'due' ? r.visits.some((v) => v.remind) : show === 'open' ? !!nextOpen(r) : true))
    .sort((a, b) => {
      const x = nextOpen(a)?.dueOn ?? '9999';
      const y = nextOpen(b)?.dueOn ?? '9999';
      return x === y ? (a.deliveredOn < b.deliveredOn ? 1 : -1) : x < y ? -1 : 1;
    });

  const tabs: [Show, string][] = [
    ['due', `Due now (${dueCount})`],
    ['open', 'Not finished'],
    ['all', 'All delivered cars'],
  ];

  return (
    <div>
      <PageHeader title="Maintenance schedule" subtitle="1st maintenance 10 days after the car is delivered, 2nd 20 days after the 1st. Each shows from the day before it is due." />
      <div className="mb-3 flex flex-wrap gap-2">
        {tabs.map(([k, label]) => (
          <Button key={k} size="sm" variant={show === k ? undefined : 'secondary'} onClick={() => setShow(k)}>
            {label}
          </Button>
        ))}
      </div>
      {isLoading ? (
        <Spinner className="mx-auto my-8 size-5 text-slate-400" />
      ) : isError ? (
        <ErrorState message="The maintenance schedule could not be loaded." onRetry={() => void refetch()} />
      ) : !rows.length ? (
        <p className="surface p-4 text-sm text-slate-500">{show === 'due' ? 'No maintenance is due now.' : 'No car has been delivered yet.'}</p>
      ) : (
        <div className="surface overflow-x-auto p-3">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs tracking-wide text-slate-500">
                <th className="py-1.5 pr-3 font-medium">Customer name</th>
                <th className="py-1.5 pr-3 font-medium">Contact number</th>
                <th className="py-1.5 pr-3 font-medium">Vehicle</th>
                <th className="py-1.5 pr-3 font-medium">PPF done</th>
                <th className="py-1.5 pr-3 font-medium">Delivered</th>
                <th className="py-1.5 pr-3 font-medium">1st maintenance</th>
                <th className="py-1.5 pr-3 font-medium">2nd maintenance</th>
                <th className="py-1.5 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const open = nextOpen(r);
                return (
                  <tr key={r.id} className={r.visits.some((v) => v.remind) ? 'bg-amber-50/60' : undefined}>
                    <td className="py-2 pr-3 font-medium text-slate-900">
                      {r.ppfFormId ? (
                        <Link to={`/sales/ppf-forms/${r.ppfFormId}`} className="text-brand-700 hover:underline">
                          {r.customerName ?? 'Customer'}
                        </Link>
                      ) : (
                        (r.customerName ?? '—')
                      )}
                      {r.formNo && <span className="block text-xs font-normal text-slate-500">{r.formNo}</span>}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{r.customerMobile ? <a href={`tel:${r.customerMobile}`} className="hover:underline">{r.customerMobile}</a> : '—'}</td>
                    <td className="py-2 pr-3 text-slate-700">
                      {r.vehicle ?? '—'}
                      {r.chassisNo && <span className="block text-xs text-slate-500">Chassis {r.chassisNo}</span>}
                    </td>
                    <td className="py-2 pr-3 text-slate-700">{ppfText(r)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatDate(r.deliveredOn)}</td>
                    {r.visits.map((v) => (
                      <td key={v.visit} className="py-2 pr-3 whitespace-nowrap">
                        <VisitStatus v={v} />
                      </td>
                    ))}
                    <td className="py-2 text-right whitespace-nowrap">
                      {!open ? (
                        <span className="text-xs font-medium text-emerald-700">Both done</span>
                      ) : r.ppfFormId ? (
                        <Button size="sm" onClick={() => navigate(`/sales/ppf-forms/${r.ppfFormId}#ppf-maintenance-${open.visit}`)}>
                          Add {open.visit === 1 ? '1st' : '2nd'} maintenance
                        </Button>
                      ) : (
                        <MaintenanceDoneButton delivery={r} visit={open.visit as 1 | 2} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
