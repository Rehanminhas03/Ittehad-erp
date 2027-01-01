import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EntityDetailView } from '@/shared/components/EntityDetailView';
import type { EntityViewConfig } from '@/shared/entity';
import type { JobCard } from '../../serviceApi';
import { CsiFormButton } from './CsiForm';

const { build, loaded } = vi.hoisted(() => ({ build: vi.fn(), loaded: (data: unknown) => () => ({ data, isLoading: false }) }));
vi.mock('./csiFormPdf', () => ({ buildCsiFormPdf: build }));
vi.mock('@/features/sales/documents/DocumentPreview', () => ({ usePdf: (b: (() => unknown) | null) => void b?.(), PdfDialog: ({ title }: { title: string }) => <p>{title}</p> }));
vi.mock('@/shared/hooks', () => ({ useToast: () => ({}), usePermission: () => ({ can: () => true, canIn: () => true, isGlobal: () => true, userId: 1 }) }));
vi.mock('@/features/admin/adminApi', () => ({ useGetDealershipQuery: loaded({ city: 'Islamabad' }) }));
vi.mock('@/features/crm/crmApi', () => ({
  useGetCustomerQuery: loaded({ fullName: 'A Customer', address: 'House 1', city: null, mobile: '03331212123', altPhone: null, email: null }),
  useGetVehicleQuery: loaded({ registrationNo: null, modelName: 'Jetour T2', variant: 'T2 i-DM PHEV', modelYear: null, activatedOn: '2026-11-19' }),
}));
vi.mock('../../serviceApi', () => ({
  useGetVisitQuery: loaded({ customerId: 3, odometerKm: 5000 }),
  usePreviewCheckInQuery: loaded({ delivered: { on: '2026-11-19', soldBy: 'Jetour Ittehad', pboNo: 'PBO-77' } }),
}));

const jobCard = { id: 5, jobCardNo: 'JET-ITH-JC-2027-0002', dealershipId: 2, visitId: 1, vehicleId: 9, status: 'open' } as unknown as JobCard;
afterEach(cleanup);

describe('CSI Form button', () => {
  it('stands above Edit on the job card', () => {
    const config = {
      singular: 'Job card', plural: 'Job cards', basePath: '/jc', permissions: { update: ['x'] }, scope: { dealershipKey: 'dealershipId' }, form: {},
      detail: { title: (j: JobCard) => j.jobCardNo, fields: [], aboveEdit: (j: JobCard) => <CsiFormButton jobCard={j} /> },
      api: { useGet: () => ({ data: jobCard }), update: {} },
    } as unknown as EntityViewConfig<JobCard>;
    render(<RouterProvider router={createMemoryRouter([{ path: '/jc/:id', element: <EntityDetailView config={config} /> }], { initialEntries: ['/jc/5'] })} />);
    const column = screen.getByText('CSI Form').closest('div')!;
    expect([...column.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['CSI Form', 'Edit']);
    expect(column.className).toContain('flex-col');
  });

  it('opens the form with the customer and the car of the job card; the PBO number when there is no registration', () => {
    render(<CsiFormButton jobCard={jobCard} />);
    fireEvent.click(screen.getByText('CSI Form'));
    expect(build).toHaveBeenCalledWith({
      jobCardNo: 'JET-ITH-JC-2027-0002', customerName: 'A Customer', address: 'House 1', phone: '', mobile: '0333-1212123', email: '', city: 'Islamabad',
      regNo: 'PBO-77', car: 'Jetour T2 T2 i-DM PHEV', modelYear: '', mileage: '5,000 km', sellingDealer: 'Jetour Ittehad', purchaseDate: '2026-11-19',
    });
  });

  it("is not on another dealership's job card, nor on a cancelled one", () => {
    const { container } = render(<><CsiFormButton jobCard={{ ...jobCard, jobCardNo: 'HYD-ISB-JC-2027-0001' } as JobCard} /><CsiFormButton jobCard={{ ...jobCard, status: 'cancelled' } as JobCard} /></>);
    expect(container.textContent).toBe('');
  });
});
