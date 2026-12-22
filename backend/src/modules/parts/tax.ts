/**
 * The catalogue's selling price is the final MRP, WITH 18% sales tax (as on the price list). Job card and
 * invoice lines are priced without tax and the 18% is added once on top, so a part goes on them at its
 * price without tax: 104,784 on the list is 88,800 + 15,984 tax.
 */
export const PART_TAX_RATE = 0.18;
export const priceWithoutTax = (withTax: string | number) => (Math.round((Number(withTax) / (1 + PART_TAX_RATE)) * 100) / 100).toFixed(2);
