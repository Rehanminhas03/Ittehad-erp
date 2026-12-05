import { setScopeDealership } from '@/features/ui/uiSlice';
import { baseApi } from '@/shared/api/baseApi';
import { useAppDispatch, useAppSelector, useAuth } from '@/shared/hooks';
import { canPickDealership } from '@/shared/hooks/usePermission';

/**
 * For someone who reaches every dealership (the System Admin, the CEO): choose All dealerships, or one of them (Jetour, Hyundai,
 * CSM…). The menu, the lists, the dashboard and the reports then show only that dealership's data (the server narrows them too).
 */
export function DealershipSwitch() {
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
    <div className="px-5 pb-1">
      <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase" htmlFor="scope-dealership">
        Dealership
      </label>
      <select
        id="scope-dealership"
        value={chosen ?? ''}
        onChange={(e) => change(e.target.value)}
        className="w-full rounded-xl bg-white/70 px-3 py-2 text-sm font-medium text-slate-900 ring-1 ring-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
      >
        <option value="">All dealerships</option>
        {me.dealerships.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
    </div>
  );
}
