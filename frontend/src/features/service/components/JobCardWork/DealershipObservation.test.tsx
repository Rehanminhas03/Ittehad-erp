import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobCard } from '../../serviceApi';
import { DealershipObservation } from './DealershipObservation';

const h = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock('../../serviceApi', () => ({ useUpdateJobCardMutation: () => [h.save, { isLoading: false }] }));
vi.mock('@/shared/hooks', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

const NOTE = /^Periodic Maintenance as per Manual/;
const jobCard = { id: 5, dealershipObservation: null } as unknown as JobCard;
beforeEach(() => h.save.mockReset().mockReturnValue({ unwrap: () => Promise.resolve({}) }));
afterEach(cleanup);

describe('Dealership observation on the job card', () => {
  it('starts empty, with the standard note shown apart and locked', () => {
    render(<DealershipObservation jobCard={jobCard} editable />);
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    const box = screen.getByLabelText('Dealership observation') as HTMLTextAreaElement;
    expect(box.value).toBe('');
    expect(screen.getByText(NOTE).tagName).toBe('P');
    fireEvent.change(box, { target: { value: 'Front tyres worn ' } });
    fireEvent.click(screen.getByText('Save observation'));
    expect(h.save).toHaveBeenCalledWith({ id: 5, jobCardUpdate: { dealershipObservation: 'Front tyres worn' } });
  });
  it('keeps the note when the job card can only be read', () => {
    render(<DealershipObservation jobCard={{ ...jobCard, dealershipObservation: 'Front tyres worn' } as JobCard} editable={false} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(screen.getByText('Front tyres worn')).toBeTruthy();
  });
});
