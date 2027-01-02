import { useAppSelector } from '@/shared/hooks';
import type { Dealership } from '@/shared/hooks/usePermission';

/** The accounts portal is used by Jetour: its books open first. */
const ACCOUNTS_DEALERSHIP_CODE = 'JET-ITH';

/**
 * The dealership an accounts page opens on: the one chosen in the left menu (if the page offers it), else Jetour, else the first
 * of the user's dealerships.
 */
export function useDefaultDealership(options: readonly Dealership[]): number | null {
  const chosen = useAppSelector((s) => s.ui.dealershipId);
  if (chosen && options.some((d) => d.id === chosen)) return chosen;
  return (options.find((d) => d.code === ACCOUNTS_DEALERSHIP_CODE) ?? options[0])?.id ?? null;
}
