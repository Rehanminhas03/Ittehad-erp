import { baseApi } from '@/shared/api/baseApi';
import { useAppDispatch, useAppSelector, useAuth } from '@/shared/hooks';
import { canPickDealership } from '@/shared/hooks/usePermission';
import { cn } from '@/shared/lib';
import { setScopeDealership } from './uiSlice';

/**
 * For someone who reaches every dealership: choose All dealerships, or one of them (Jetour, Hyundai, CSM…). The menu, the lists,
 * the dashboard and the reports then show only that dealership's data (the server narrows them too). Used in the left menu and at
 * the top of the dashboard: both change the same choice.
 */
export function DealershipSelect({ id, className }: { id: string; className?: string }) {
  const dispatch = useAppDispatch();
  const { me } = useAuth();
  const chosen = useAppSelector((s) => s.ui.dealershipId);
  if (!me || !canPickDealership(me)) return null;
  const change = (value: string) => {
    dispatch(setScopeDealership(value ? Number(value) : null));
    // Everything on screen is fetched again for the chosen dealership.
    dispatch(baseApi.util.resetApiState());
  };
  return (
    <select
      id={id}
      aria-label="Dealership"
      value={chosen ?? ''}
      onChange={(e) => change(e.target.value)}
      className={cn('rounded-xl bg-white/70 px-3 py-2 text-sm font-medium text-slate-900 ring-1 ring-white focus:ring-2 focus:ring-brand-500 focus:outline-none', className)}
    >
      <option value="">All dealerships</option>
      {me.dealerships.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </select>
  );
}
