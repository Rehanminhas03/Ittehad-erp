import { formatMoney } from '@/shared/lib';
import type { PpfForm } from '../salesApi';

/** A voucher's total, with how it is made up under it: the price plus add-ons and extra, or less the discount. */
export function PpfPriceBreakdown({ f }: { f: PpfForm }) {
  const added = f.addOns.reduce((sum, a) => sum + Number(a.amount), Number(f.extraAmount));
  const discount = Number(f.discount);
  return (
    <span className="inline-block">
      {formatMoney(f.totalAmount)}
      {(added > 0 || discount > 0) && (
        <span className="block text-xs font-normal whitespace-nowrap text-slate-500">
          {formatMoney(f.amount)}
          {discount > 0 && ` − ${formatMoney(String(discount))} discount`}
          {added > 0 && ` + ${formatMoney(String(added))} add-on`}
        </span>
      )}
    </span>
  );
}
