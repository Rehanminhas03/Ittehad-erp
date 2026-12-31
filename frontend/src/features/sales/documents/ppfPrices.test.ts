import { describe, expect, it } from 'vitest';
import { ppfListPrice, ppfTier, ppfTypeOfModel } from './ppfPrices';

describe('PPF price list', () => {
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
    expect(off).toEqual([25000, 25000, 31900, 41900, 46500]);
    // Gold never had it, so there is nothing to take off.
    expect(ppfListPrice('suv', 'full_body', 'nenotek_prime', 'Gold', true)).toBe(330000);
  });
  it('takes 4,000 off for Nano Cool without the roof on a Crossover (Large) / SUV', () => {
    expect(ppfListPrice('suv', 'full_body', 'nenotek_prime', 'Platinum', ['roof'])).toBe(356000);
    // Not on top of leaving the film out, and not where the list has no roof price.
    expect(ppfListPrice('suv', 'full_body', 'nenotek_prime', 'Platinum', ['heat', 'roof'])).toBe(318100);
    expect(ppfListPrice('crossover', 'full_body', 'nenotek_prime', 'Platinum', ['roof'])).toBe(345000);
  });
  it('names the package: Platinum with everything, Gold once anything is left out', () => {
    expect(ppfListPrice('suv', 'full_body', 'nenotek_prime', 'Prime')).toBe(360000);
    expect(ppfTier('nenotek_prime', 'Prime', null)).toBe('Platinum');
    expect(ppfTier('proskin_platinum', 'Hyper', 'without heat rejection film (Nano Cool)')).toBe('Gold');
    expect(ppfTier('proskin_platinum', 'Ultra', 'without Trim Treat, Rain Coat')).toBe('Gold');
    expect(ppfTier('proskin_platinum', 'Ultra', 'without heat rejection film (Nano Cool), Trim Treat, Rain Coat')).toBe('Silver');
    // Older vouchers keep what was chosen on them.
    expect(ppfTier('nenotek_prime', 'Gold', null)).toBe('Gold');
  });
  it('leaves the rest to be typed', () => {
    expect(ppfListPrice('sedan', 'full_body', 'XPEL', '')).toBeNull();
    expect(ppfListPrice('sedan', 'front_package', 'nenotek_prime', 'Gold')).toBeNull();
    expect(ppfListPrice('', 'full_body', 'nenotek_prime', 'Gold')).toBeNull();
  });
});
