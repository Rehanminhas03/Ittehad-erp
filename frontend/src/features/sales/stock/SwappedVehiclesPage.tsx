import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button, EmptyState, ErrorState, Input, PageHeader, Section, Spinner } from '@/shared/components/ui';
import { formatDate } from '@/shared/lib';
import { useListVehicleSwapsQuery } from '../salesApi';

/** Swapped vehicles: the cars swapped from open stock to other dealerships, with the received and swapped dates and the receiver. */
export default function SwappedVehiclesPage() {
  const { data, isLoading, isError, refetch } = useListVehicleSwapsQuery();
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const items = data?.items ?? [];
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter((s) =>
      [s.vin, s.engineNo, s.model, s.color, s.toDealership, s.fromDealership, s.receiverName, s.receiverMobile, s.receiverCnic].some((v) => v?.toLowerCase().includes(t)),
    );
  }, [data, q]);

  return (
    <div>
      <PageHeader
        title="Swapped vehicles"
        subtitle="Cars swapped from open stock to another dealership: when they were received and swapped, and who received them."
        actions={
          <Link to="/sales/stock">
            <Button size="sm" variant="secondary">
              Back to open stock
            </Button>
          </Link>
        }
      />
      <Section compact>
        <div className="mb-3 w-full max-w-sm">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chassis, engine, dealership or receiver" aria-label="Search" />
        </div>
        {isLoading ? (
          <Spinner />
        ) : isError ? (
          <ErrorState message="Could not load the swapped vehicles" onRetry={() => void refetch()} />
        ) : !rows.length ? (
          <EmptyState title={q ? 'No swapped car matches the search' : 'No car has been swapped yet'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  {['Sr', 'Vehicle', 'Chassis / Engine', 'Received on', 'Swapped on', 'From → To', 'Receiver', 'Contact', 'CNIC', 'Notes', 'By'].map((h) => (
                    <th key={h} className="py-1 pr-3 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((s, i) => (
                  <tr key={s.id} className="align-top leading-snug">
                    <td className="py-1.5 pr-3 text-slate-500">{i + 1}</td>
                    <td className="py-1.5 pr-3">
                      <span className="block font-medium text-slate-900">{[s.model, s.variant].filter(Boolean).join(' ') || '—'}</span>
                      <span className="text-slate-500">{[s.color, s.modelYear].filter(Boolean).join(' · ')}</span>
                    </td>
                    <td className="py-1.5 pr-3 font-mono whitespace-nowrap">
                      <span className="block text-slate-900">{s.vin ?? '—'}</span>
                      <span className="text-slate-500">{s.engineNo ?? '—'}</span>
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(s.receivedOn)}</td>
                    <td className="py-1.5 pr-3 font-medium whitespace-nowrap text-slate-900">{formatDate(s.swappedOn)}</td>
                    <td className="py-1.5 pr-3">
                      <span className="block text-slate-500">{s.fromDealership ?? '—'}</span>
                      <span className="font-medium text-slate-900">→ {s.toDealership}</span>
                    </td>
                    <td className="py-1.5 pr-3 font-medium text-slate-900">{s.receiverName}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{s.receiverMobile ?? '—'}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{s.receiverCnic ?? '—'}</td>
                    <td className="py-1.5 pr-3" style={{ minWidth: 140 }}>
                      {s.notes ?? ''}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-slate-500">{s.swappedBy ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
