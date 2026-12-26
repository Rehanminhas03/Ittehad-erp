import { amountNumber, isValidPhone, PHONE_ERROR } from '@/shared/lib';

export interface CounterCustomer {
  mobile: string;
  name: string;
  cnic: string;
  ntn: string;
}
export type CounterCustomerErrors = Partial<Record<keyof CounterCustomer, string>>;

const digits = (v: string) => v.replace(/[\s-]/g, '');

/** What is wrong with a counter sale's customer, per box. Every box may be left empty; a mobile needs the name. */
export function counterCustomerErrors(c: CounterCustomer): CounterCustomerErrors {
  const e: CounterCustomerErrors = {};
  const mobile = c.mobile.trim();
  // Also without its first 0 (3001234567) or the + (923001234567), as the server takes them.
  if (mobile && !isValidPhone(mobile) && !/^(92)?3\d{9}$/.test(digits(mobile))) e.mobile = PHONE_ERROR;
  if (mobile && !c.name.trim()) e.name = 'Enter the customer name';
  if (c.cnic.trim() && !/^\d{13}$/.test(digits(c.cnic))) e.cnic = 'CNIC must be 13 digits, e.g. 35202-1234567-1';
  if (c.ntn.trim() && !/^(\d{7,8}|\d{13})$/.test(digits(c.ntn))) e.ntn = 'NTN must be 7 or 8 digits, or a 13-digit CNIC';
  return e;
}

/** What is wrong with a part's line (quantity, price, discount), or null. An empty price is the price list's. */
export function issueLineError(l: { partNo: string; quantity: string; unitPrice: string; discountPercent: string }): string | null {
  const quantity = l.quantity.replace(/[,\s]/g, '');
  if (!(amountNumber(quantity) > 0)) return `${l.partNo}: enter the quantity`;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(quantity)) return `${l.partNo}: the quantity can have up to 2 decimals`;
  const price = l.unitPrice.replace(/[,\s]/g, '');
  if (price && !/^\d{1,12}(\.\d*)?$/.test(price)) return `${l.partNo}: enter a valid price`;
  const discount = l.discountPercent.replace(/[%\s]/g, '');
  if (discount && !(/^\d{1,3}(\.\d{1,2})?$/.test(discount) && Number(discount) <= 100)) return `${l.partNo}: the discount must be between 0 and 100 (up to 2 decimals)`;
  return null;
}
