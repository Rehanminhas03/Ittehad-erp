import type { EntityCtx, Row } from '../../entity/types';
import { validationError } from '../../lib/errors';
import { DocType, nextDocumentNumber } from '../core/documents';
import { normalizePartNo } from './entities';
import { itemTypeOf } from './lubricant';

/** Note on the request that is made by itself when the workshop adds parts to a job card. */
export const AUTO_REQUEST_NOTE = 'Added to the job card by the workshop';
const PART_KINDS = ['part', 'lubricant', 'accessory'];

/**
 * The kind of a line with a part number, from the catalogue: engine oil is a lubricant whatever was chosen in the list, so it
 * is billed under Lubricants. Labour, and a part that is not in the catalogue, keep the kind they were given.
 */
export async function catalogueKind(ctx: EntityCtx, data: Record<string, unknown>): Promise<unknown> {
  if (!PART_KINDS.includes(data.kind as string) || !data.partNo) return data.kind;
  const part = await ctx.tx.part.findFirst({ where: { partNo: normalizePartNo(data.partNo as string) }, select: { category: true, uom: true, description: true } });
  return part ? itemTypeOf(part) : data.kind;
}

/** A part already on the job card and still waiting for the store is not added again: the customer would be charged for it twice. */
export async function assertNotWaiting(ctx: EntityCtx, jobCardId: number, data: Record<string, unknown>) {
  if (!PART_KINDS.includes(data.kind as string) || !data.partNo) return;
  const waiting = await ctx.tx.partsRequestLine.findFirst({
    where: { partNo: normalizePartNo(data.partNo as string), jobCardLineId: { not: null }, partsRequest: { jobCardId, kind: 'request', status: 'open' } },
    select: { description: true, quantity: true },
  });
  if (waiting) throw validationError([{ in: 'body', path: 'partNo', message: `${waiting.description} is already on this job card (quantity ${Number(waiting.quantity)}): change its quantity instead of adding it again` }]);
}

/**
 * The store issues a job card's parts from its request. Issuing the same part again outside the request would put a second
 * line on the job card and the invoice, and take it out of stock twice.
 */
export async function assertNotOnRequest(ctx: EntityCtx, jobCardId: number, part: { id: number | bigint; partNo: string; description: string }, path: string) {
  const asked = await ctx.tx.partsRequestLine.findMany({
    where: { partId: Number(part.id), partsRequest: { jobCardId, kind: 'request', status: { in: ['open', 'partially_issued', 'issued'] } } },
    select: { quantity: true, issuedQty: true, jobCardLineId: true },
  });
  const name = `${part.description} (${part.partNo})`;
  if (asked.some((l) => Number(l.issuedQty) < Number(l.quantity))) throw validationError([{ in: 'body', path, message: `${name} is already requested for this job card: issue it from the request, not here, or it is charged twice` }]);
  if (asked.some((l) => l.jobCardLineId)) throw validationError([{ in: 'body', path, message: `${name} was already issued to this job card from its request. If more is needed, the advisor adds it to the job card and it is issued from the new request` }]);
}

/** The store a job card's parts come from: its own branch, else the dealership's main branch. */
async function storeBranchId(ctx: EntityCtx, dealershipId: number, branchId: number | null) {
  if (branchId) return branchId;
  const main = await ctx.tx.branch.findFirst({ where: { dealershipId, code: 'MAIN' }, select: { id: true } });
  return (main ?? (await ctx.tx.branch.findFirst({ where: { dealershipId }, orderBy: { id: 'asc' }, select: { id: true } })))?.id ?? null;
}

/**
 * When the workshop puts a part, lubricant or accessory on a job card, the store is asked for it by itself: the line goes
 * on one open request of that job card (made if there is none), linked to the job card line so that what the store
 * issues fills that line instead of adding a second one. Changing or removing the line changes or removes what is asked
 * for, as long as the store has not started giving it.
 */
export async function keepRequestInStep(ctx: EntityCtx, jobCard: Row, line: Row, change: 'add' | 'update' | 'remove') {
  if (!PART_KINDS.includes(line.kind as string) || line.source !== 'manual' || !line.partNo) return;
  const lineId = line.id as number;
  const linked = await ctx.tx.partsRequestLine.findFirst({ where: { jobCardLineId: lineId } });

  if (change === 'remove') {
    if (!linked || Number(linked.issuedQty) > 0) return;
    await ctx.tx.partsRequestLine.delete({ where: { id: linked.id } });
    const left = await ctx.tx.partsRequestLine.count({ where: { partsRequestId: linked.partsRequestId } });
    if (!left) await ctx.tx.partsRequest.update({ where: { id: linked.partsRequestId }, data: { status: 'cancelled', updatedById: ctx.access.userId } });
    return;
  }
  if (change === 'update') {
    if (linked && Number(linked.issuedQty) === 0) {
      await ctx.tx.partsRequestLine.update({ where: { id: linked.id }, data: { quantity: line.quantity as string, discountPercent: (line.discountPercent as string | undefined) ?? '0' } });
    }
    return;
  }

  // add: only parts that are in the catalogue can be asked for.
  const part = await ctx.tx.part.findFirst({ where: { partNo: normalizePartNo(line.partNo as string), isActive: true }, select: { id: true, partNo: true, description: true } });
  if (!part) return;
  const dealershipId = jobCard.dealershipId as number;
  const branchId = await storeBranchId(ctx, dealershipId, (jobCard.branchId as number | null) ?? null);
  if (!branchId) return;
  let request = await ctx.tx.partsRequest.findFirst({ where: { jobCardId: jobCard.id as number, kind: 'request', status: 'open', notes: AUTO_REQUEST_NOTE, branchId } });
  if (!request) {
    request = await ctx.tx.partsRequest.create({
      data: {
        dealershipId,
        branchId,
        requestNo: await nextDocumentNumber(ctx.tx, dealershipId, DocType.partsRequest),
        jobCardId: jobCard.id as number,
        requestedById: ctx.access.userId,
        notes: AUTO_REQUEST_NOTE,
        createdById: ctx.access.userId,
        updatedById: ctx.access.userId,
      },
    });
  }
  const sameParts = await ctx.tx.partsRequestLine.findFirst({ where: { partsRequestId: request!.id, partId: part.id } });
  // A part is once per request: a second line of the same part joins the first one's quantity.
  if (sameParts) return;
  await ctx.tx.partsRequestLine.create({
    data: {
      dealershipId,
      partsRequestId: request!.id,
      partId: part.id,
      partNo: part.partNo,
      description: part.description,
      quantity: line.quantity as string,
      discountPercent: (line.discountPercent as string | undefined) ?? '0',
      jobCardLineId: lineId,
    },
  });
  await ctx.audit({ entityType: 'parts.parts_request', entityId: request!.id, action: 'create', dealershipId, branchId, changes: { fromJobCardLine: lineId } });
}
