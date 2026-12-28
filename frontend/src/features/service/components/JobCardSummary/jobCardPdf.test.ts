import { describe, expect, it } from 'vitest';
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
    expect(first).toContain('Included in the service: General inspection');
    expect(first).toContain('All nut bolt tightening');
    expect(await print([service('2nd service (5,000 km)'), check('Engine oil and filter replace')])).toContain('SFS \\(5000 KM\\)');
    // Any other job stays in capitals.
    expect(await print([{ ...service('Wheel alignment'), source: 'manual', scheduleItemId: null }])).toContain('WHEEL ALIGNMENT');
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
