import type { VariantCode } from '../../../salesApi';

type Priced = Pick<VariantCode, 'exFactoryPrice' | 'advanceTaxFiler' | 'advanceTaxNonFiler' | 'freightCharges' | 'nevLevy' | 'cvt'>;

/**
 * The car's price from its variant's price list, worked out as when a lead is converted: ex-factory + advance tax
 * (non-filer's when the customer is inactive) + freight (+ levy / CVT where listed). Null: no price is listed.
 */
export function listPrice(v: Priced, filerStatus?: string | null): number | null {
  if (!v.exFactoryPrice) return null;
  const tax = filerStatus === 'inactive' ? v.advanceTaxNonFiler : v.advanceTaxFiler;
  return Math.round([v.exFactoryPrice, tax, v.freightCharges, v.nevLevy, v.cvt].reduce<number>((sum, x) => sum + Number(x ?? 0), 0));
}

/** What sets a variant apart from the model's others: the first word after the model's name ("T2 i-DM PHEV" → "i-dm"). */
function kindOf(description: string, modelName: string) {
  const model = new Set(modelName.toLowerCase().split(/\s+/));
  return description.toLowerCase().split(/\s+/).find((w) => w && !model.has(w));
}

/** The new model's variant that goes with the car ordered before (T2 i-DM → T1 i-DM), or its only one. Undefined: it has to be chosen. */
export function matchingVariant<V extends { description: string }>(variants: V[], modelName: string, before: { variant: string | null; modelName: string }): V | undefined {
  if (variants.length === 1) return variants[0];
  const kind = before.variant ? kindOf(before.variant, before.modelName) : undefined;
  const same = kind ? variants.filter((v) => kindOf(v.description, modelName) === kind) : [];
  return same.length === 1 ? same[0] : undefined;
}
