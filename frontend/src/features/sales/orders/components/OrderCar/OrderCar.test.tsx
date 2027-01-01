import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrderModelSelect, OrderVariantSelect } from '.';

const { order, variants } = vi.hoisted(() => ({
  order: { id: 7, dealershipId: 2, modelId: 13, modelName: 'Jetour T2', variant: 'T2 i-DM PHEV', color: 'Aero Silver', unitPrice: '13000000.00', totalAmount: '13000000.00', amountReceived: '2500000.00', vehicleId: null, emiMonths: null as number | null },
  variants: [
    { id: 24, code: 'T1-IDM', description: 'T1 i-DM PHEV', exFactoryPrice: '10798999.00', advanceTaxFiler: '217479.00', freightCharges: '74999.00' },
    { id: 25, code: 'T1-PETROL', description: 'T1 Petrol 1.5 TGDI', exFactoryPrice: null },
  ],
}));
vi.mock('react-router', () => ({ useParams: () => ({ id: '7' }) }));
vi.mock('@/shared/hooks', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('../../../leads/useLeadModelOptions', () => ({ useLeadModelOptions: () => [{ value: '12', label: 'Jetour T1' }, { value: '13', label: 'Jetour T2' }] }));
vi.mock('../../../salesApi', () => ({
  useGetSalesOrderQuery: () => ({ data: order }),
  useListVariantCodesQuery: ({ modelId }: { modelId: number }) => ({ data: { items: modelId === 12 ? variants : [] } }),
  salesApi: { endpoints: { listVariantCodes: { useLazyQuery: () => [() => ({ unwrap: () => Promise.resolve({ items: variants }) })] } } },
}));

function Form() {
  const [values, setAll] = useState<Record<string, unknown>>({ modelId: '13', variant: order.variant, color: order.color, unitPrice: order.unitPrice, discount: '0', filerStatus: 'active' });
  const setValues = (patch: Record<string, unknown>) => setAll((v) => ({ ...v, ...patch }));
  const field = (name: string) => ({ id: name, value: values[name], onChange: (v: unknown) => setValues({ [name]: v }), invalid: false, values, setValues });
  return (
    <>
      <label htmlFor="modelId">Model</label>
      <OrderModelSelect {...field('modelId')} />
      <label htmlFor="variant">Variant</label>
      <OrderVariantSelect {...field('variant')} />
      <span data-testid="price">{String(values.unitPrice)}</span>
    </>
  );
}
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const price = () => screen.getByTestId('price').textContent;

afterEach(cleanup);

describe('converting an order to another car', () => {
  it("fills in the new car's variant and price, and restores the order's own when going back", async () => {
    render(<Form />);
    pick('Model', '12');
    expect(price()).toBe('');
    await waitFor(() => expect(price()).toBe('11091477'));
    expect((screen.getByLabelText('Variant') as HTMLSelectElement).value).toBe('T1 i-DM PHEV');
    expect(screen.getByRole('status').textContent).toMatch(/13,000,000.*11,091,477.*balance.*8,591,477/);
    // Not on the price list: the price has to be entered.
    pick('Variant', 'T1 Petrol 1.5 TGDI');
    expect(price()).toBe('');
    pick('Model', '13');
    expect(price()).toBe('13000000.00');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps the price of an order on EMI', async () => {
    order.emiMonths = 12;
    render(<Form />);
    pick('Model', '12');
    await waitFor(() => expect((screen.getByLabelText('Variant') as HTMLSelectElement).value).toBe('T1 i-DM PHEV'));
    expect(price()).toBe('13000000.00');
    order.emiMonths = null;
  });
});
