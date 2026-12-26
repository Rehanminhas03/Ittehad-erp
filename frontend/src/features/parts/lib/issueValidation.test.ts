import { describe, expect, it } from 'vitest';
import { counterCustomerErrors, issueLineError } from './issueValidation';

const none = { mobile: '', name: '', cnic: '', ntn: '' };
const line = { partNo: 'P-1', quantity: '1', unitPrice: '5,513.51', discountPercent: '' };

describe('counter sale customer', () => {
  it('may be left empty', () => expect(counterCustomerErrors(none)).toEqual({}));
  it.each(['35202-1234567-1', '3520212345671'])('takes the CNIC %s', (cnic) => expect(counterCustomerErrors({ ...none, cnic })).toEqual({}));
  it.each(['35202-1234567', '35202123456712', 'abc'])('refuses the CNIC %s', (cnic) => expect(counterCustomerErrors({ ...none, cnic }).cnic).toMatch('13 digits'));
  it('checks the mobile, its name and the NTN', () => {
    expect(Object.keys(counterCustomerErrors({ ...none, mobile: '0300', ntn: '12' }))).toEqual(['mobile', 'name', 'ntn']);
    for (const mobile of ['0300-1234567', '3001234567', '923001234567', '+923001234567']) expect(counterCustomerErrors({ ...none, mobile, name: 'Ali', ntn: '1234567-8' })).toEqual({});
  });
});

describe('issued line', () => {
  it('takes commas and an empty price', () => {
    expect(issueLineError({ ...line, quantity: '1,000' })).toBeNull();
    expect(issueLineError({ ...line, unitPrice: '' })).toBeNull();
  });
  it.each([{ quantity: '0' }, { quantity: '1.234' }, { unitPrice: '-5' }, { unitPrice: 'x' }, { discountPercent: '101' }, { discountPercent: '-1' }])('refuses %o', (p) => expect(issueLineError({ ...line, ...p })).toMatch('P-1'));
});
