import { DealershipSelect } from '@/features/ui/DealershipSelect';
import { useAuth } from '@/shared/hooks';
import { canPickDealership } from '@/shared/hooks/usePermission';

/** The dealership picker at the top of the left menu (see DealershipSelect). */
export function DealershipSwitch() {
  const { me } = useAuth();
  if (!me || !canPickDealership(me)) return null;
  return (
    <div className="px-5 pb-1">
      <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase" htmlFor="scope-dealership">
        Dealership
      </label>
      <DealershipSelect id="scope-dealership" className="w-full" />
    </div>
  );
}
