import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobCard } from '../../serviceApi';
import { VoiceOfCustomer } from './VoiceOfCustomer';

const h = vi.hoisted(() => ({ visit: {} as Record<string, unknown>, save: vi.fn() }));
vi.mock('../../serviceApi', () => ({ useGetVisitQuery: () => ({ data: h.visit }), useUpdateVisitMutation: () => [h.save, { isLoading: false }] }));
vi.mock('@/shared/hooks', () => ({ usePermission: () => ({ canIn: () => true }), useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

const jobCard = { id: 5, visitId: 9, status: 'open' } as unknown as JobCard;
beforeEach(() => {
  h.visit = { id: 9, status: 'in_service', dealershipId: 2, branchId: 2, complaints: 'Brake noise' };
  h.save.mockReset().mockReturnValue({ unwrap: () => Promise.resolve({}) });
});

afterEach(cleanup);

describe('Voice of Customer on the job card', () => {
  it("shows what was written at check-in and saves the change on the visit", () => {
    render(<VoiceOfCustomer jobCard={jobCard} />);
    const box = screen.getByLabelText('Voice of Customer') as HTMLTextAreaElement;
    expect(box.value).toBe('Brake noise');
    expect(screen.queryByText('Save Voice of Customer')).toBeNull();
    fireEvent.change(box, { target: { value: 'Brake noise, AC not cooling ' } });
    fireEvent.click(screen.getByText('Save Voice of Customer'));
    expect(h.save).toHaveBeenCalledWith({ id: 9, visitUpdate: { complaints: 'Brake noise, AC not cooling' } });
  });
  it('is only shown once the car is handed back', () => {
    h.visit.status = 'delivered';
    render(<VoiceOfCustomer jobCard={jobCard} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Brake noise')).toBeTruthy();
  });
});
