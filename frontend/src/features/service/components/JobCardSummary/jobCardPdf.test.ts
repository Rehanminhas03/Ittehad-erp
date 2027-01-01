import { describe, expect, it } from 'vitest';
import type { Customer, Vehicle } from '@/features/crm/crmApi';
import { mobileNo, regNo } from '@/features/sales/documents/workshopPdf';
import type { JobCard, JobCardLine, Visit } from '../../serviceApi';
import { buildRepairOrderPdf } from './jobCardPdf';

const jobCard = { id: 1, jobCardNo: 'JET-ITH-JC-2026-00021', status: 'open', notes: null, advisorName: null, vehicleLabel: 'Dashing', createdAt: '2026-12-21T10:00:00+05:00' } as unknown as JobCard;
const visit = { id: 1, visitNo: 'V1', visitType: 'scheduled', serviceName: null, customerName: 'A Customer', odometerKm: 1000, complaints: 'Checkup', arrivedAt: '2026-12-21T10:00:00+05:00' } as unknown as Visit;
const brand = { name: 'Jetour Ittehad', logo: '/logo/missing.png', addressLines: ['Plot 415'], appointmentLine: '+92' };
const service = (description: string) => ({ id: 1, kind: 'labour', description, quantity: '1', unitPrice: '2000', amount: '2000', billable: true, source: 'schedule', scheduleItemId: 61, status: 'pending' }) as unknown as JobCardLine;
const check = (description: string) => ({ id: 2, kind: 'labour', description, quantity: '1', unitPrice: '0', amount: '0', billable: false, source: 'schedule', scheduleItemId: null, status: 'pending' }) as unknown as JobCardLine;
// The pages as drawn (the finished file is compressed).
const print = async (lines: JobCardLine[]) => (await buildRepairOrderPdf({ jobCard, visit, lines, brand })).doc.internal.pages.flat().join('\n');

describe('Repair order print', () => {
  it('prints the service name, and what it includes in small letters under it', async () => {
    const first = await print([service('1st service (1,000 km)'), check('General inspection'), check('All nut bolt tightening')]);
    expect(first).toContain('FFS \\(1000 KM\\)');
    expect(first).toContain('General inspection');
    expect(first).not.toContain('Included in the service');
    expect(first).toContain('All nut bolt tightening');
    expect(await print([service('2nd service (5,000 km)'), check('Engine oil and filter replace')])).toContain('SFS \\(5000 KM\\)');
    // Any other job stays in capitals.
    expect(await print([{ ...service('Wheel alignment'), source: 'manual', scheduleItemId: null }])).toContain('WHEEL ALIGNMENT');
  });

  it('prints the mobile as 0333-1212123 and the registration number as CCB-37, however they were typed', async () => {
    for (const v of ['03331212123', '0333-1212123', '0333 1212123', '+923331212123', '923331212123', '3331212123']) expect(mobileNo(v)).toBe('0333-1212123');
    expect(mobileNo('0511234567')).toBe('0511234567');
    expect(mobileNo(null)).toBe('');
    for (const v of ['CCB37', 'CCB-37', 'CCB 37', 'ccb37']) expect(regNo(v)).toBe('CCB-37');
    expect(regNo('LEA-19-1234')).toBe('LEA-19-1234');
    expect(regNo(null)).toBe('');
    const customer = { mobile: '03331212123' } as unknown as Customer;
    const vehicle = { registrationNo: 'CCB37' } as unknown as Vehicle;
    const page = (await buildRepairOrderPdf({ jobCard, visit, lines: [service('Wheel alignment')], customer, vehicle, brand })).doc.internal.pages.flat().join('\n');
    expect(page).toContain('0333-1212123');
    expect(page).toContain('CCB-37');
  });

  it('always prints the standard note, apart from the dealership observation', async () => {
    const none = await print([service('Wheel alignment')]);
    expect(none).toContain('Note : Periodic Maintenance as per Manual / Warranty Book is mandatory');
    expect(none).not.toContain('Dealership observation : Periodic');
    const written = (await buildRepairOrderPdf({ jobCard: { ...jobCard, dealershipObservation: 'Front tyres worn' } as JobCard, visit, lines: [service('Wheel alignment')], brand })).doc.internal.pages.flat().join('\n');
    expect(written).toContain('Dealership observation : Front tyres worn');
    expect(written).toContain('Note : Periodic Maintenance as per Manual / Warranty Book is mandatory');
  });
});
