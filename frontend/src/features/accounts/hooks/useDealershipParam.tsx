import { useSearchParams } from 'react-router';
import { Select } from '@/shared/components/ui';
import { usePermission } from '@/shared/hooks';
import { useDefaultDealership } from './useDefaultDealership';

/**
 * The dealership a report is for, kept in the URL (`?dealershipId=`), defaulting to the first
 * dealership where the user holds `permission`: the one chosen in the left menu, else Jetour. Returns the id and a ready-made picker.
 */
export function useDealershipParam(permission: string) {
  const perm = usePermission();
  const [params, setParams] = useSearchParams();
  const options = perm.dealershipsFor(permission);
  const fallback = useDefaultDealership(options);
  const fromUrl = Number(params.get('dealershipId'));
  const dealershipId = options.some((d) => d.id === fromUrl) ? fromUrl : fallback;
  const picker =
    options.length > 1 ? (
      <Select
        value={dealershipId ?? ''}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          next.set('dealershipId', e.target.value);
          next.delete('page');
          setParams(next, { replace: true });
        }}
        className="w-auto"
        aria-label="Dealership"
      >
        {options.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </Select>
    ) : null;
  return { dealershipId, picker, dealerships: options };
}
