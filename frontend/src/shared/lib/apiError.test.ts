import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './apiError';

const err = (status: number, error: object) => ({ status, data: { error } });

describe('apiErrorMessage', () => {
  it('shows the reasons of a validation error, not "Request validation failed"', () => {
    expect(apiErrorMessage(err(422, { code: 'validation_error', message: 'Request validation failed', details: [{ in: 'body', path: 'visitType', message: 'This vehicle has no warranty on record' }] }))).toBe('This vehicle has no warranty on record');
  });
  it('keeps the message of other errors', () => {
    expect(apiErrorMessage(err(409, { code: 'conflict', message: 'This job card is cancelled' }))).toBe('This job card is cancelled');
    expect(apiErrorMessage(err(422, { code: 'validation_error', message: 'Request validation failed', details: [] }))).toBe('Request validation failed');
  });
});
