import { describe, expect, it } from 'vitest';
import { addonsFor, ppfCommission, ppfListPrice, ppfTypeOfModel } from './ppfPrices';

describe('PPF price list', () => {
  it('pays less commission the bigger the discount', () => {
    expect([0, 1, 30000, 30001].map((d) => ppfCommission(d, 300000))).toEqual([8000, 6000, 6000, 4000]);
    expect(ppfCommission(0, 0)).toBe(0);
  });
  it('knows the type of each Jetour and Hyundai model', () => {
    const types = ['X70 Plus', 'Dashing', 'T1', 'T2', 'Elantra', 'Sonata', 'Tucson', 'Santa Fe', 'Palisade', 'Porter H-100'].map(ppfTypeOfModel);
    expect(types).toEqual(['crossover', 'crossover', 'suv', 'suv', 'sedan', 'sedan_large', 'crossover', 'suv', 'suv_large', '']);
  });
  it('prices a full-body package by vehicle type and film', () => {
    expect(ppfListPrice('suv', 'full_body', 'nenotek_prime', 'Platinum', [])).toBe(360000);
    expect(ppfListPrice('sedan', 'full_body', 'proskin_platinum', 'Hyper', [])).toBe(220000);
    expect(ppfListPrice('suv_large', 'full_body', 'proskin_platinum', 'Matte', [])).toBe(390000);
  });
  it('adds only what the package does not include', () => {
    expect(ppfListPrice('crossover', 'full_body', 'nenotek_prime', 'Gold', ['nano_cool'])).toBe(347900);
    // Platinum already has Nano Cool: a leftover tick adds nothing.
    expect(addonsFor('full_body', 'nenotek_prime', 'Platinum')).toEqual([]);
    expect(ppfListPrice('crossover', 'full_body', 'nenotek_prime', 'Platinum', ['nano_cool'])).toBe(345000);
  });
  it('prices add-ons on their own, and leaves the rest to be typed', () => {
    expect(ppfListPrice('sedan', 'custom', 'custom', '', ['rain_coat', 'trim_treat'])).toBe(15100);
    expect(ppfListPrice('sedan', 'front_package', 'nenotek_prime', 'Gold', [])).toBeNull();
    expect(ppfListPrice('', 'full_body', 'nenotek_prime', 'Gold', [])).toBeNull();
  });
});
