import { describe, expect, it } from 'vitest';
import { ppfCommission, ppfListPrice, ppfTypeOfModel } from './ppfPrices';

describe('PPF price list', () => {
  it('pays less commission the bigger the discount', () => {
    expect([0, 1, 30000, 30001].map((d) => ppfCommission(d, 300000))).toEqual([8000, 6000, 6000, 4000]);
    expect(ppfCommission(0, 0)).toBe(0);
    // Above the price: 10,000 whatever the extra.
    expect([1000, 50000].map((x) => ppfCommission(0, 300000, x))).toEqual([10000, 10000]);
  });
  it('knows the type of each Jetour and Hyundai model', () => {
    const types = ['X70 Plus', 'Dashing', 'T1', 'T2', 'Elantra', 'Sonata', 'Tucson', 'Santa Fe', 'Palisade', 'Porter H-100'].map(ppfTypeOfModel);
    expect(types).toEqual(['crossover', 'crossover', 'suv', 'suv', 'sedan', 'sedan_large', 'crossover', 'suv', 'suv_large', '']);
  });
  it('prices a full-body package by vehicle type and film', () => {
    expect(ppfListPrice('suv', 'full_body', 'nenotek_prime', 'Platinum')).toBe(360000);
    expect(ppfListPrice('sedan', 'full_body', 'proskin_platinum', 'Hyper')).toBe(220000);
    expect(ppfListPrice('suv_large', 'full_body', 'proskin_platinum', 'Matte')).toBe(390000);
  });
  it('takes off the heat rejection film by vehicle type', () => {
    const types = ['sedan', 'sedan_large', 'crossover', 'suv', 'suv_large'];
    const off = types.map((t) => ppfListPrice(t, 'full_body', 'nenotek_prime', 'Platinum')! - ppfListPrice(t, 'full_body', 'nenotek_prime', 'Platinum', true)!);
    expect(off).toEqual([25000, 25000, 25000, 35000, 40000]);
    // Gold never had it, so there is nothing to take off.
    expect(ppfListPrice('suv', 'full_body', 'nenotek_prime', 'Gold', true)).toBe(330000);
  });
  it('leaves the rest to be typed', () => {
    expect(ppfListPrice('sedan', 'full_body', 'XPEL', '')).toBeNull();
    expect(ppfListPrice('sedan', 'front_package', 'nenotek_prime', 'Gold')).toBeNull();
    expect(ppfListPrice('', 'full_body', 'nenotek_prime', 'Gold')).toBeNull();
  });
});
