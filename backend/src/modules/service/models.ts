// Tables: defined in prisma/schema.prisma (Prisma ORM); these are their generated identifiers for
// hand-written SQL (see src/db/tables.generated.ts). Prisma Client: tx.<table>.findMany(...).
export { reminderCall, scheduleItem, inspectionTemplateItem, vehicleSchedule, visit, jobCard, jobCardLine, inspection, inspectionItem, estimate, estimateLine } from '../../db/tables.generated';

// ffs / sfs: the first and second free service of a car (labour free; parts and oil charged).
export const VISIT_TYPES = ['scheduled', 'ffs', 'sfs', 'periodic_maintenance', 'general_repair', 'paid_service', 'repair', 'warranty', 'accident', 'inspection'] as const;
export const VISIT_STATES = ['open', 'in_progress', 'ready', 'delivered', 'cancelled'] as const;
export const JOB_CARD_STATES = ['open', 'in_progress', 'completed', 'cancelled'] as const;
export const ESTIMATE_STATES = ['draft', 'submitted', 'approved', 'rejected'] as const;
export const INSPECTION_STATES = ['in_progress', 'completed'] as const;
export const LINE_KINDS = ['labour', 'part', 'lubricant', 'accessory', 'sublet'] as const;
export const CONDITIONS = ['not_checked', 'ok', 'attention', 'urgent'] as const;

