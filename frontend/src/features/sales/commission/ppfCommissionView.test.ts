import { describe, expect, it } from 'vitest';
import type { PpfCommission } from '../salesApi';
import { commissionFor, commissionTotals, narrowPeople, ratesText } from './ppfCommissionView';

// As the server sends them.
const RATES = [{ upTo: 0, amount: '10000' }, { upTo: 30000, amount: '8000' }, { upTo: null, amount: '6000' }];
const v = (id: number, dealershipId: number, status: string, commission: string) => ({ id, dealershipId, status, commission, price: '300000' });
const people = [
  { key: 'user-1', name: 'AQEEL', vouchers: [v(1, 1, 'paid', '10000'), v(2, 2, 'unpaid', '8000')], pending: [v(3, 1, 'pending', '6000')] },
  { key: 'user-2', name: 'AQEEL', vouchers: [v(4, 2, 'unpaid', '6000')], pending: [] },
] as unknown as PpfCommission['people'];

describe('PPF commission shown to staff', () => {
  it('follows the discount alone, at the rates the server sends', () => {
    expect([0, 1, 20000, 30000, 30001, 35000].map((d) => commissionFor(RATES, 300000, d))).toEqual([10000, 8000, 8000, 8000, 6000, 6000]);
    expect(commissionFor(RATES, 300000, 300000)).toBe(0); // given free
    expect(commissionFor(undefined, 300000, 0)).toBeNull(); // not loaded yet
  });
  it('names the rates of the month', () => {
    expect(ratesText('new', RATES)).toBe('10,000 without a discount · 8,000 with a discount up to 30,000 · 6,000 with a bigger discount');
    expect(ratesText('old', RATES)).toContain('before December 2026');
  });
  it('totals only what the filters show, and keeps two people of the same name apart', () => {
    const all = { dealershipId: '', person: '', status: '' };
    expect(commissionTotals(narrowPeople(people, all))).toEqual({ count: 3, total: 24000, paid: 10000, unpaid: 14000, pendingCount: 1, pending: 6000 });
    expect(commissionTotals(narrowPeople(people, { ...all, dealershipId: '2' }))).toMatchObject({ count: 2, unpaid: 14000, pendingCount: 0 });
    expect(narrowPeople(people, { ...all, status: 'paid' }).map((p) => p.key)).toEqual(['user-1']);
    expect(commissionTotals(narrowPeople(people, { ...all, person: 'user-2' }))).toMatchObject({ count: 1, total: 6000 });
  });
});
