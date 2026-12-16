import { Badge } from '@/shared/components/ui';

/** What the customer paid at conversion: Full payment (green), Partial payment (amber), or EMI (Easy Drive instalments). */
export function PaymentTypeBadge({ type }: { type: string | null | undefined }) {
  if (!type) return null;
  if (type === 'emi') return <Badge tone="blue">EMI</Badge>;
  return <Badge tone={type === 'full' ? 'green' : 'amber'}>{type === 'full' ? 'Full payment' : 'Partial payment'}</Badge>;
}
