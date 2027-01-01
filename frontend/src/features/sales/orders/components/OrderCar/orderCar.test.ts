import { describe, expect, it } from 'vitest';
import { listPrice, matchingVariant } from './orderCar';

const t1 = { exFactoryPrice: '10798999.00', advanceTaxFiler: '217479.00', freightCharges: '74999.00' };

describe('listPrice', () => {
  it('adds the advance tax and the freight to the ex-factory price', () => {
    expect(listPrice({ exFactoryPrice: '12795000.00', advanceTaxFiler: '257400.00', freightCharges: '75000.00' })).toBe(13127400);
    expect(listPrice(t1, 'active')).toBe(11091477);
  });
  it("takes the non-filer's tax for an inactive customer", () => {
    expect(listPrice({ exFactoryPrice: '7899000', advanceTaxFiler: '160140', advanceTaxNonFiler: '480420', freightCharges: '108000' }, 'inactive')).toBe(8487420);
  });
  it('has no price for a variant without one', () => {
    expect(listPrice({ exFactoryPrice: null })).toBeNull();
  });
});

describe('matchingVariant', () => {
  const t1s = [{ description: 'T1 i-DM PHEV' }, { description: 'T1 Petrol 1.5 TGDI' }];
  it('keeps the kind of car when the model changes', () => {
    expect(matchingVariant(t1s, 'Jetour T1', { variant: 'T2 i-DM PHEV', modelName: 'Jetour T2' })).toBe(t1s[0]);
    expect(matchingVariant(t1s, 'Jetour T1', { variant: 'T2 Petrol 2.0 TGDI AWD', modelName: 'Jetour T2' })).toBe(t1s[1]);
  });
  it("takes the model's only variant", () => {
    const only = [{ description: 'Dashing 1.5 TCI' }];
    expect(matchingVariant(only, 'Jetour Dashing', { variant: 'T2 i-DM PHEV', modelName: 'Jetour T2' })).toBe(only[0]);
  });
  it('leaves it to be chosen when it is not clear', () => {
    expect(matchingVariant(t1s, 'Jetour T1', { variant: 'Dashing 1.5 TCI', modelName: 'Jetour Dashing' })).toBeUndefined();
    expect(matchingVariant(t1s, 'Jetour T1', { variant: null, modelName: 'Jetour T2' })).toBeUndefined();
  });
});
