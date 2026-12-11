/** Parts, lubricants and accessories are priced without tax: 18% sales tax is added on top. */
export const GOODS_TAX_PERCENT = 18;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The sales tax on an amount before tax, and the total with the tax. */
export const goodsTax = (net: number) => round2((net * GOODS_TAX_PERCENT) / 100);
export const withGoodsTax = (net: number) => round2(net + goodsTax(net));
