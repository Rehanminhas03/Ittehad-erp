import { query } from '../../db/client';
import { sql } from '../../db/sql';
import { EntityService } from '../../entity/entityService';
import { withNames } from '../../entity/names';
import type { EntityConfig, EntityCtx, Row } from '../../entity/types';
import { conflict, HttpError, validationError } from '../../lib/errors';
import { cmpMoney } from '../../lib/money';
import { BoolQuery, IdQuery, z } from '../../lib/zod';
import { DocType, nextDocumentNumber } from '../core/documents';
import { CUSTOMER_NAME, MODEL_NAME, USER_NAME, VEHICLE_LABEL } from '../master/nameSources';
import { vehicle } from '../master/models';
import { normalizeIdentifier } from '../master/normalize';
import { link, vehicles } from '../master/service';
import { computeCheckIn, releaseCheckIn } from './checkin';
import { estimate, inspectionTemplateItem, jobCard, scheduleItem, visit } from './models';
import { ServicePerm as P } from './permissions';
import { jobCardTotals } from './taxFree';
import {
  EstimateSchema,
  EstimateUpdate,
  InspectionTemplateItemCreate,
  InspectionTemplateItemSchema,
  InspectionTemplateItemUpdate,
  JobCardSchema,
  JobCardUpdate,
  ScheduleItemCreate,
  ScheduleItemSchema,
  ScheduleItemUpdate,
  VisitCreate,
  VisitSchema,
  VisitUpdate,
} from './schemas';

const statusFilter = (states: readonly string[]) => ({ key: 'status', schema: z.enum(states as [string, ...string[]]) });
const JOB_CARD_NO = { table: jobCard, id: jobCard.id, label: jobCard.jobCardNo };
const VISIT_NO = { table: visit, id: visit.id, label: visit.visitNo };

// =============================================================================
// Setup (global configuration)
// =============================================================================
export const scheduleItemEntity: EntityConfig = {
  entityType: 'service.schedule_item',
  module: 'service',
  path: 'schedule-items',
  names: { singular: 'ScheduleItem', plural: 'ScheduleItems' },
  table: scheduleItem,
  schemas: { read: ScheduleItemSchema, create: ScheduleItemCreate, update: ScheduleItemUpdate },
  permissions: { view: P.setupView, create: P.setupManage, update: P.setupManage, delete: P.setupManage },
  tenant: null,
  search: ['name'],
  filters: {
    modelId: { key: 'modelId', schema: IdQuery },
    isActive: { key: 'isActive', schema: BoolQuery },
    // The schedules of one brand's models (each dealership works with its own brand).
    brand: { key: 'modelId', schema: z.string().trim().max(60), where: (v) => sql`${scheduleItem.modelId} in (select id from core.vehicle_model where brand = ${String(v)})` },
  },
  sort: { default: 'sequence', keys: ['sequence', 'dueKm', 'name'] },
  hooks: {
    decorate: (ctx, rows) => withNames(ctx.tx, rows, { modelName: { key: 'modelId', source: MODEL_NAME } }),
  },
};

export const inspectionTemplateEntity: EntityConfig = {
  entityType: 'service.inspection_template_item',
  module: 'service',
  path: 'inspection-template',
  names: { singular: 'InspectionTemplateItem', plural: 'InspectionTemplateItems' },
  table: inspectionTemplateItem,
  schemas: { read: InspectionTemplateItemSchema, create: InspectionTemplateItemCreate, update: InspectionTemplateItemUpdate },
  permissions: { view: P.setupView, create: P.setupManage, update: P.setupManage, delete: P.setupManage },
  tenant: null,
  search: ['area', 'item'],
  filters: { isActive: { key: 'isActive', schema: BoolQuery } },
  sort: { default: 'sortOrder', keys: ['sortOrder', 'area', 'item'] },
};

// =============================================================================
// Visits
// =============================================================================
export const visitEntity: EntityConfig = {
  entityType: 'service.visit',
  module: 'service',
  path: 'visits',
  names: { singular: 'Visit', plural: 'Visits' },
  table: visit,
  schemas: { read: VisitSchema, create: VisitCreate, update: VisitUpdate },
  permissions: { view: P.visitsView, viewOwn: P.visitsViewOwn, create: P.visitsCreate, update: P.visitsUpdate },
  tenant: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'advisorId',
  search: ['visitNo'],
  // The car by its VIN: the whole number or any part of it; up to 4 characters are the end of the VIN (its last 4 digits).
  searchExtra: (_p, q) => {
    const ident = normalizeIdentifier(q);
    if (ident.length < 3) return sql`false`;
    return sql`exists (select 1 from ${vehicle} where ${vehicle.id} = ${visit.vehicleId} and ${vehicle.vin} ilike ${ident.length <= 4 ? `%${ident}` : `%${ident}%`})`;
  },
  filters: {
    status: statusFilter(['open', 'in_progress', 'ready', 'delivered', 'cancelled']),
    visitType: { key: 'visitType', schema: z.string().max(20) },
    vehicleId: { key: 'vehicleId', schema: IdQuery },
    customerId: { key: 'customerId', schema: IdQuery },
  },
  sort: { default: '-arrivedAt', keys: ['arrivedAt', 'visitNo', 'status'] },
  workflow: {
    stateKey: 'status',
    initial: 'open',
    states: [
      { key: 'open', label: 'Checked in' },
      { key: 'in_progress', label: 'In progress' },
      { key: 'ready', label: 'Ready' },
      { key: 'delivered', label: 'Delivered', terminal: true },
      { key: 'cancelled', label: 'Cancelled', terminal: true },
    ],
    transitions: [
      // Driven by the job card.
      { action: 'start', label: 'Work started', from: ['open'], to: 'in_progress', permission: P.jobCardsWork, system: true },
      { action: 'ready', label: 'Work completed', from: ['in_progress'], to: 'ready', permission: P.jobCardsWork, system: true },
      // A completed job card opened again for changes.
      { action: 'reopen', label: 'Work reopened', from: ['ready'], to: 'in_progress', permission: P.jobCardsUpdate, system: true },
      {
        action: 'deliver',
        label: 'Hand back to customer',
        from: ['ready'],
        to: 'delivered',
        permission: P.visitsUpdate,
        effect: async (ctx, row) => {
          const on = new Date().toISOString().slice(0, 10);
          await ctx.tx.visit.update({ where: { id: row.id }, data: { deliveredAt: new Date() } });
          if (row.scheduleEntryId) {
            await ctx.tx.vehicleSchedule.updateMany({
              where: { id: row.scheduleEntryId as number },
              data: { status: 'done', visitId: row.id, completedOn: on },
            });
          }
          await ctx.tx.vehicle.updateMany({ where: { id: row.vehicleId as number }, data: { lastServiceOn: on } });
        },
      },
      {
        action: 'cancel',
        label: 'Cancel visit',
        from: ['open', 'in_progress', 'ready'],
        to: 'cancelled',
        permission: P.visitsUpdate,
        requiresComment: true,
        effect: async (ctx, row) => {
          await ctx.tx.jobCard.updateMany({ where: { visitId: row.id }, data: { status: 'cancelled', updatedById: ctx.access.userId } });
          await releaseCheckIn(ctx, row.vehicleId as number);
        },
      },
    ],
  },
  hooks: {
    beforeCreate: async (ctx, data) => {
      // The vehicle must be one the user can see; it becomes linked to the servicing dealership.
      await vehicles.findVisible(ctx, data.vehicleId as number);
      await link(ctx, data.vehicleId as number, data.dealershipId as number, 'service');
      // The receiving date: now unless a car entered late is back-dated (never the future, at most 30 days).
      if (data.arrivedAt) {
        const at = new Date(data.arrivedAt as string).getTime();
        if (at > Date.now() + 5 * 60_000) throw validationError([{ in: 'body', path: 'arrivedAt', message: 'The receiving date cannot be in the future' }]);
        if (at < Date.now() - 30 * 86_400_000) throw validationError([{ in: 'body', path: 'arrivedAt', message: 'The receiving date cannot be more than 30 days ago' }]);
      } else delete data.arrivedAt;
      const computed = await computeCheckIn(ctx, {
        vehicleId: data.vehicleId as number,
        dealershipId: data.dealershipId as number,
        customerId: data.customerId as number | null | undefined,
        visitType: data.visitType as string,
        odometerKm: data.odometerKm as number,
      });
      return {
        ...data,
        ...computed,
        advisorId: ctx.access.userId,
        visitNo: await nextDocumentNumber(ctx.tx, data.dealershipId as number, DocType.serviceVisit),
      };
    },
    beforeUpdate: async (_ctx, row, patch) => {
      if (['delivered', 'cancelled'].includes(row.status as string)) throw conflict(`This visit is ${row.status}`);
      return patch;
    },
    decorate: async (ctx, rows) => {
      const named = await withNames(ctx.tx, rows, {
        vehicleLabel: { key: 'vehicleId', source: VEHICLE_LABEL },
        customerName: { key: 'customerId', source: CUSTOMER_NAME },
        advisorName: { key: 'advisorId', source: USER_NAME },
      });
      const ids = rows.map((r) => r.id);
      const cards = ids.length
        ? await ctx.tx.jobCard.findMany({ where: { visitId: { in: ids } }, select: { id: true, visitId: true } })
        : [];
      const byVisit = new Map(cards.map((c) => [c.visitId, c.id]));
      const entryIds = [...new Set(rows.map((r) => r.scheduleEntryId as number | null).filter((x): x is number => !!x))];
      const entries = entryIds.length ? await ctx.tx.vehicleSchedule.findMany({ where: { id: { in: entryIds } }, select: { id: true, name: true } }) : [];
      const nameOf = new Map(entries.map((e) => [e.id, e.name]));
      return named.map((r) => ({ ...r, jobCardId: byVisit.get(r.id) ?? null, serviceName: nameOf.get((r.scheduleEntryId as number | null) ?? 0) ?? null }));
    },
  },
};

// =============================================================================
// Job cards
// =============================================================================
/** The store issues every part before the job card is closed: nothing is billed that was not given out. */
async function partsProblem(ctx: EntityCtx, row: Row) {
  return (await import('../parts/autoRequest')).partsNotIssuedProblem(ctx, row.id as number);
}

async function assertJobCardComplete(ctx: EntityCtx, row: Row): Promise<string | null> {
  const total = await ctx.tx.jobCardLine.count({ where: { jobCardId: row.id } });
  const pending = await ctx.tx.jobCardLine.count({ where: { jobCardId: row.id, status: 'pending' } });
  if (!total) return 'Add the work done before completing the job card';
  if (pending) return `${pending} line(s) are not marked done yet`;
  const open = await ctx.tx.estimate.count({ where: { jobCardId: row.id, status: 'submitted' } });
  if (open) return 'An estimate is still waiting for approval';
  return partsProblem(ctx, row);
}

/** The invoice made from a job card that is still alive (not void or cancelled). */
async function liveInvoice(ctx: EntityCtx, jobCardId: number) {
  return ctx.tx.invoice.findFirst({ where: { sourceType: 'job_card', sourceId: jobCardId, status: { notIn: ['void', 'cancelled'] } }, select: { id: true, invoiceNo: true, status: true } });
}

/** Changes to a job card are possible while its invoice is only a draft (or there is none): an issued or paid invoice is cancelled in Accounts first. */
async function assertInvoiceNotIssued(ctx: EntityCtx, row: Row, what: string): Promise<string | null> {
  const inv = await liveInvoice(ctx, row.id as number);
  if (inv && inv.status !== 'draft') return `Invoice ${inv.invoiceNo} is already ${inv.status.replace('_', ' ')}: cancel it in Accounts before you ${what} this job card`;
  return null;
}

/** Cancels the draft invoice of a job card, so a new one is drafted when it is closed again. */
async function cancelDraftInvoice(ctx: EntityCtx, row: Row, why: string) {
  const inv = await liveInvoice(ctx, row.id as number);
  if (inv?.status === 'draft') {
    const { invoices } = await import('../accounts/entities');
    await invoices.transition(ctx, Number(inv.id), 'cancel', why, { system: true });
  }
}

export const jobCardEntity: EntityConfig = {
  entityType: 'service.job_card',
  module: 'service',
  path: 'job-cards',
  names: { singular: 'JobCard', plural: 'JobCards' },
  table: jobCard,
  // Opened from a visit (see service.ts).
  schemas: { read: JobCardSchema, update: JobCardUpdate },
  permissions: { view: P.jobCardsView, update: P.jobCardsUpdate },
  tenant: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  search: ['jobCardNo'],
  filters: {
    status: statusFilter(['open', 'in_progress', 'completed', 'cancelled']),
    technicianId: { key: 'technicianId', schema: IdQuery },
    vehicleId: { key: 'vehicleId', schema: IdQuery },
  },
  sort: { default: '-createdAt', keys: ['createdAt', 'jobCardNo', 'status'] },
  workflow: {
    stateKey: 'status',
    initial: 'open',
    states: [
      { key: 'open', label: 'Open' },
      { key: 'in_progress', label: 'In progress' },
      { key: 'completed', label: 'Completed', terminal: true },
      { key: 'cancelled', label: 'Cancelled', terminal: true },
    ],
    transitions: [
      {
        action: 'start',
        label: 'Start work',
        from: ['open'],
        to: 'in_progress',
        permission: P.jobCardsWork,
        guard: (_ctx, row) => (row.technicianId ? null : 'Assign a technician first'),
        effect: async (ctx, row) => {
          await ctx.tx.jobCard.update({ where: { id: row.id }, data: { startedAt: new Date() } });
          await visits.transition(ctx, row.visitId as number, 'start', undefined, { system: true });
        },
      },
      {
        action: 'complete',
        label: 'Complete job card',
        from: ['in_progress'],
        to: 'completed',
        permission: P.jobCardsWork,
        guard: assertJobCardComplete,
        effect: async (ctx, row) => {
          await ctx.tx.jobCard.update({ where: { id: row.id }, data: { completedAt: new Date() } });
          await visits.transition(ctx, row.visitId as number, 'ready', undefined, { system: true });
        },
      },
      {
        // The advisor's close: "everything is done". No technician or manager step is needed; the work still
        // pending is marked done, the visit is ready and the draft invoice is made for the cashier.
        action: 'close',
        label: 'Everything is done: close the job card',
        from: ['open', 'in_progress'],
        to: 'completed',
        permission: P.jobCardsClose,
        guard: async (ctx, row) => {
          if (!(await ctx.tx.jobCardLine.count({ where: { jobCardId: row.id } }))) return 'Add the work done before closing the job card';
          if (await ctx.tx.estimate.count({ where: { jobCardId: row.id, status: 'submitted' } })) return 'An estimate is still waiting for approval';
          return partsProblem(ctx, row);
        },
        effect: async (ctx, row) => {
          const now = new Date();
          await ctx.tx.jobCardLine.updateMany({ where: { jobCardId: row.id, status: 'pending' }, data: { status: 'done', doneById: ctx.access.userId, doneAt: now } });
          await ctx.tx.jobCard.update({ where: { id: row.id }, data: { startedAt: (row.startedAt as Date | null) ?? now, completedAt: now } });
          const visit = await ctx.tx.visit.findFirst({ where: { id: row.visitId as number }, select: { status: true } });
          if (visit?.status === 'open') await visits.transition(ctx, row.visitId as number, 'start', undefined, { system: true });
          await visits.transition(ctx, row.visitId as number, 'ready', undefined, { system: true });
          // Straight on to the invoice: a draft for the cashier (issued at once when there is nothing to pay). No right to
          // invoice here: the job card is still closed.
          try {
            const { createInvoiceFromSource } = await import('../accounts/service');
            const inv = await createInvoiceFromSource(ctx, { sourceType: 'job_card', sourceId: row.id as number });
            // Nothing to pay (a free service): issued at once, so it is ready to print with the gate pass.
            if (Number(inv.totalAmount) === 0) {
              const { invoices } = await import('../accounts/entities');
              await invoices.transition(ctx, inv.id as number, 'issue');
            }
          } catch (e) {
            if (!(e instanceof HttpError) || ![403, 409].includes(e.status)) throw e;
          }
        },
      },
      {
        // Edit a finished job card: it goes back to "in progress" so its work lines can be changed; closing it again drafts the invoice afresh.
        action: 'reopen',
        label: 'Edit the job card (reopen)',
        from: ['completed'],
        to: 'in_progress',
        permission: P.jobCardsUpdate,
        guard: (ctx, row) => assertInvoiceNotIssued(ctx, row, 'reopen'),
        effect: async (ctx, row) => {
          await cancelDraftInvoice(ctx, row, 'Job card reopened for changes');
          await ctx.tx.jobCard.update({ where: { id: row.id }, data: { completedAt: null } });
          await visits.transition(ctx, row.visitId as number, 'reopen', undefined, { system: true });
        },
      },
      {
        action: 'cancel',
        label: 'Cancel the job card',
        from: ['open', 'in_progress', 'completed'],
        to: 'cancelled',
        permission: P.jobCardsUpdate,
        requiresComment: true,
        guard: async (ctx, row) => {
          const invoiceMessage = await assertInvoiceNotIssued(ctx, row, 'cancel');
          if (invoiceMessage) return invoiceMessage;
          // Parts the store issued and the workshop still holds are returned first (their stock is not given back by cancelling).
          const [held] = await query<{ n: string }>(
            ctx.tx,
            sql`select coalesce(sum(l.issued_qty - l.returned_qty), 0)::text as "n"
                 from parts.parts_request_line l join parts.parts_request r on r.id = l.parts_request_id
                where r.job_card_id = ${row.id as number} and r.kind <> 'return'`,
          );
          return Number(held?.n ?? 0) > 0 ? 'Parts were issued to this job card: send them back to the store first' : null;
        },
        effect: async (ctx, row) => {
          await cancelDraftInvoice(ctx, row, 'Job card cancelled');
          // Requests the store has not started on are cancelled with it.
          await ctx.tx.partsRequest.updateMany({ where: { jobCardId: row.id as number, status: 'open' }, data: { status: 'cancelled', updatedById: ctx.access.userId } });
          await visits.transition(ctx, row.visitId as number, 'cancel', 'Job card cancelled', { system: true });
        },
      },
    ],
  },
  hooks: {
    beforeUpdate: async (ctx, row, patch) => {
      // A completed job card can still have its technician and notes corrected; a cancelled one cannot.
      if (row.status === 'cancelled') throw conflict('This job card is cancelled');
      if (patch.technicianId) await assertTechnician(ctx, patch.technicianId as number, row.dealershipId as number);
      return patch;
    },
    // The customer is the visit's: looked up through it for the list.
    decorate: async (ctx, rows) => {
      const named = await withNames(ctx.tx, rows, {
        visitNo: { key: 'visitId', source: VISIT_NO },
        vehicleLabel: { key: 'vehicleId', source: VEHICLE_LABEL },
        advisorName: { key: 'advisorId', source: USER_NAME },
        technicianName: { key: 'technicianId', source: USER_NAME },
      });
      // Registration and chassis numbers of the car, and the total payable so far (billable lines + sales tax).
      const cars = await ctx.tx.vehicle.findMany({ where: { id: { in: [...new Set(rows.map((r) => Number(r.vehicleId)))] } }, select: { id: true, registrationNo: true, vin: true, engineNo: true } });
      const carOf = new Map(cars.map((c) => [Number(c.id), c]));
      const cardLines = rows.length ? await ctx.tx.jobCardLine.findMany({ where: { jobCardId: { in: rows.map((r) => r.id as number) }, billable: true }, select: { jobCardId: true, kind: true, amount: true, description: true, scheduleItemId: true } }) : [];
      const totalOf = await jobCardTotals(ctx, cardLines);
      const visits = await ctx.tx.visit.findMany({ where: { id: { in: [...new Set(rows.map((r) => Number(r.visitId)))] } }, select: { id: true, customerId: true } });
      const customerOf = new Map(visits.map((v) => [Number(v.id), Number(v.customerId)]));
      const withCustomer = await withNames(ctx.tx, named.map((r) => ({ ...r, customerId: customerOf.get(Number(r.visitId)) ?? null })), {
        customerName: { key: 'customerId', source: CUSTOMER_NAME },
      });
      return withCustomer.map(({ customerId: _customerId, ...r }) => ({
        ...r,
        registrationNo: carOf.get(Number(r.vehicleId))?.registrationNo ?? null,
        vin: carOf.get(Number(r.vehicleId))?.vin ?? null,
        engineNo: carOf.get(Number(r.vehicleId))?.engineNo ?? null,
        totalAmount: (totalOf.get(Number(r.id)) ?? 0).toFixed(2),
      }));
    },
  },
};

/** A technician must be an active user who can work job cards in this dealership. */
export async function assertTechnician(ctx: EntityCtx, userId: number, dealershipId: number) {
  const rows = await query<{ ok: boolean }>(ctx.tx, sql`
    select exists (
      select 1 from core.user_role ur
        join core.role_permission rp on rp.role_id = ur.role_id
        join core.permission p on p.id = rp.permission_id
        join core."user" u on u.id = ur.user_id
       where ur.user_id = ${userId} and u.is_active
         and p.code = ${P.jobCardsWork}
         and (ur.dealership_id is null or ur.dealership_id = ${dealershipId})
    ) as ok`);
  if (!rows[0]?.ok) throw validationError([{ in: 'body', path: 'technicianId', message: 'Choose a technician of this dealership' }]);
}

// =============================================================================
// Estimates
// =============================================================================
export const estimateEntity: EntityConfig = {
  entityType: 'service.estimate',
  module: 'service',
  path: 'estimates',
  names: { singular: 'Estimate', plural: 'Estimates' },
  table: estimate,
  // Created from a job card (see service.ts).
  schemas: { read: EstimateSchema, update: EstimateUpdate },
  // The store sees every estimate of its dealership (to add parts and prices).
  permissions: { view: P.estimatesView, viewOwn: P.estimatesViewOwn, viewWhen: { code: P.estimatesStoreView, condition: sql`true` }, update: P.estimatesUpdate },
  tenant: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'advisorId',
  search: ['estimateNo', 'customerName', 'registrationNo', 'vin'],
  filters: {
    status: statusFilter(['draft', 'submitted', 'approved', 'rejected']),
    jobCardId: { key: 'jobCardId', schema: IdQuery },
  },
  sort: { default: '-createdAt', keys: ['createdAt', 'estimateNo', 'totalAmount', 'status'] },
  workflow: {
    stateKey: 'status',
    initial: 'draft',
    states: [
      { key: 'draft', label: 'Draft' },
      { key: 'submitted', label: 'Awaiting approval' },
      { key: 'approved', label: 'Approved', terminal: true },
      { key: 'rejected', label: 'Rejected' },
    ],
    transitions: [
      {
        action: 'submit',
        label: 'Submit for approval',
        from: ['draft'],
        to: 'submitted',
        permission: P.estimatesSubmit,
        guard: async (ctx, row) => {
          const n = await ctx.tx.estimateLine.count({ where: { estimateId: row.id } });
          if (!n) return 'Add at least one line';
          return cmpMoney(row.totalAmount as string, '0') > 0 ? null : 'Price the lines before submitting';
        },
      },
      {
        action: 'approve',
        label: 'Approve (customer agreed)',
        from: ['submitted'],
        to: 'approved',
        permission: P.estimatesApprove,
        guard: async (ctx, row) => {
          // An estimate on its own has no job card: it is only the price given to the customer.
          if (!row.jobCardId) return null;
          const jc = await ctx.tx.jobCard.findFirst({ where: { id: row.jobCardId as number }, select: { status: true } });
          return jc && ['open', 'in_progress'].includes(jc.status) ? null : 'The job card is no longer open';
        },
        // Approved work goes onto the job card.
        effect: async (ctx, row) => {
          if (!row.jobCardId) return;
          const lines = await ctx.tx.estimateLine.findMany({ where: { estimateId: row.id } });
          const card = await ctx.tx.jobCard.findFirst({ where: { id: row.jobCardId as number }, select: { id: true, dealershipId: true, branchId: true, visit: { select: { freeService: true } } } });
          const freeVisit = !!card?.visit.freeService;
          if (lines.length) {
            await ctx.tx.jobCardLine.createMany({
              data: lines.map((l) => ({
                // Free service: the labour is free, parts and oil are charged to the customer.
                billable: !(freeVisit && l.kind === 'labour'),
                dealershipId: l.dealershipId,
                jobCardId: row.jobCardId as number,
                kind: l.kind,
                description: l.description,
                partNo: l.partNo,
                quantity: l.quantity,
                unitPrice: l.unitPrice,
                discountPercent: l.discountPercent,
                amount: l.amount,
                source: 'estimate' as const,
                estimateLineId: l.id,
              })),
            });
            // The approved parts are asked for from the store, like the ones the advisor adds.
            const { keepRequestInStep } = await import('../parts/autoRequest');
            const added = await ctx.tx.jobCardLine.findMany({ where: { jobCardId: row.jobCardId as number, estimateLineId: { in: lines.map((l) => l.id) } }, orderBy: { id: 'asc' } });
            for (const line of added) await keepRequestInStep(ctx, card as unknown as Row, line as unknown as Row, 'add');
          }
        },
      },
      { action: 'reject', label: 'Reject', from: ['submitted'], to: 'rejected', permission: P.estimatesApprove, requiresComment: true },
      { action: 'revise', label: 'Revise', from: ['rejected'], to: 'draft', permission: P.estimatesUpdate },
    ],
  },
  hooks: {
    beforeUpdate: async (_ctx, row, patch) => {
      if (row.status !== 'draft') throw conflict('Only draft estimates can be edited');
      // The customer and the car are typed only on an estimate made on its own (otherwise they are the job card's).
      if (row.jobCardId) for (const k of ['customerName', 'customerMobile', 'vehicleModel', 'registrationNo', 'vehicleVariant', 'vin', 'engineNo', 'color', 'modelYear']) delete patch[k];
      return patch;
    },
    decorate: async (ctx, rows) =>
      (await withNames(ctx.tx, rows, {
        jobCardNo: { key: 'jobCardId', source: JOB_CARD_NO },
        customerName: { key: 'customerId', source: CUSTOMER_NAME },
        advisorName: { key: 'advisorId', source: USER_NAME },
      })).map((r, i) => ({
        ...r,
        // An estimate on its own carries the customer and the car typed on it.
        customerName: r.customerName ?? (rows[i]!.customerName as string | null) ?? null,
        vehicleLabel: [rows[i]!.vehicleModel, rows[i]!.registrationNo].filter(Boolean).join(' · ') || null,
      })),
  },
};

export const visits = new EntityService(visitEntity);
export const jobCards = new EntityService(jobCardEntity);
export const estimates = new EntityService(estimateEntity);
