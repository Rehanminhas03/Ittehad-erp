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
    select: { quantity: true, issuedQty: true, jobCardLineId: true, partsRequest: { select: { status: true } } },
  });
  const name = `${part.description} (${part.partNo})`;
  if (asked.some((l) => l.partsRequest.status !== 'issued' && Number(l.issuedQty) < Number(l.quantity))) throw validationError([{ in: 'body', path, message: `${name} is already requested for this job card: issue it from the request, not here, or it is charged twice` }]);
  if (asked.some((l) => l.jobCardLineId && Number(l.issuedQty) > 0)) throw validationError([{ in: 'body', path, message: `${name} was already issued to this job card from its request. If more is needed, the advisor adds it to the job card and it is issued from the new request` }]);
}

/** The request lines that (will) fill these job card lines: not cancelled, and not ended by the workshop before anything was issued. */
async function liveLinks(ctx: EntityCtx, lineIds: number[]) {
  const rows = await ctx.tx.partsRequestLine.findMany({
    where: { jobCardLineId: { in: lineIds }, partsRequest: { kind: 'request', status: { not: 'cancelled' } } },
    include: { partsRequest: { select: { status: true } } },
    orderBy: { id: 'desc' },
  });
  return rows.filter((r) => r.partsRequest.status !== 'issued' || Number(r.issuedQty) > 0);
}

/** Takes a part the store has not given off its request; a request with nothing left to give is finished (or cancelled when it is empty). */
async function dropRequestLine(ctx: EntityCtx, line: { id: number; partsRequestId: number }) {
  await ctx.tx.partsRequestLine.delete({ where: { id: line.id } });
  const left = await ctx.tx.partsRequestLine.findMany({ where: { partsRequestId: line.partsRequestId }, select: { quantity: true, issuedQty: true } });
  const status = !left.length ? 'cancelled' : left.every((l) => Number(l.issuedQty) >= Number(l.quantity)) ? 'issued' : null;
  if (status) await ctx.tx.partsRequest.update({ where: { id: line.partsRequestId }, data: { status, updatedById: ctx.access.userId } });
}

/** The job card's own line of this part that the store is not asked for yet (its request was deleted): a new request fills it instead of adding a second line. */
export async function lineToFill(ctx: EntityCtx, jobCardId: number, partNo: string): Promise<number | null> {
  const lines = (await ctx.tx.jobCardLine.findMany({ where: { jobCardId, kind: { in: PART_KINDS }, source: { in: ['manual', 'estimate'] }, partNo: { not: null } }, select: { id: true, partNo: true }, orderBy: { id: 'asc' } })).filter(
    (l) => normalizePartNo(l.partNo!) === partNo,
  );
  if (!lines.length) return null;
  const taken = new Set((await liveLinks(ctx, lines.map((l) => l.id))).map((r) => r.jobCardLineId));
  return lines.find((l) => !taken.has(l.id))?.id ?? null;
}

export interface PartNotIssued {
  /** The job card line waiting for it; null when it is only on a parts request. */
  lineId: number | null;
  partNo: string | null;
  description: string;
  quantity: number;
  issued: number;
  /** The store has been asked for it (otherwise the line has no catalogue part number, or its request was deleted). */
  requested: boolean;
}

/**
 * The parts, lubricants and accessories of a job card the store has not issued (in full): those on its lines, and those only
 * asked for on a parts request. While there are any, the job card cannot be closed or invoiced.
 */
export async function partsNotIssued(ctx: EntityCtx, jobCardId: number): Promise<PartNotIssued[]> {
  const lines = await ctx.tx.jobCardLine.findMany({
    where: { jobCardId, kind: { in: PART_KINDS }, source: { not: 'parts' } },
    select: { id: true, partNo: true, description: true, quantity: true },
    orderBy: { id: 'asc' },
  });
  const asked = await ctx.tx.partsRequestLine.findMany({
    where: { partsRequest: { jobCardId, kind: 'request', status: { not: 'cancelled' } } },
    select: { jobCardLineId: true, partNo: true, description: true, quantity: true, issuedQty: true, returnedQty: true, partsRequest: { select: { status: true } } },
    orderBy: { id: 'asc' },
  });
  // In hundredths: quantities have two decimals.
  const n = (v: unknown) => Math.round(Number(v) * 100);
  const stillDue = (r: (typeof asked)[number]) => (r.partsRequest.status === 'issued' ? 0 : Math.max(0, n(r.quantity) - n(r.issuedQty)));
  const out: PartNotIssued[] = [];
  for (const l of lines) {
    const mine = asked.filter((r) => r.jobCardLineId === l.id);
    const issued = mine.reduce((sum, r) => sum + n(r.issuedQty) - n(r.returnedQty), 0);
    const due = mine.reduce((sum, r) => sum + stillDue(r), 0);
    const missing = Math.max(due, n(l.quantity) - issued);
    if (missing > 0) out.push({ lineId: l.id, partNo: l.partNo, description: l.description, quantity: (issued + missing) / 100, issued: issued / 100, requested: due > 0 });
  }
  const own = new Set(lines.map((l) => l.id));
  for (const r of asked) {
    if ((r.jobCardLineId && own.has(r.jobCardLineId)) || !stillDue(r)) continue;
    out.push({ lineId: null, partNo: r.partNo, description: r.description, quantity: Number(r.quantity), issued: Number(r.issuedQty), requested: true });
  }
  return out;
}

/** Why the job card cannot be closed or invoiced yet because of its parts, or null when the store has issued them all. */
export async function partsNotIssuedProblem(ctx: EntityCtx, jobCardId: number): Promise<string | null> {
  const waiting = await partsNotIssued(ctx, jobCardId);
  if (!waiting.length) return null;
  const names = waiting.slice(0, 5).map((p) => `${p.description} (${p.issued} of ${p.quantity} issued)`).join(', ');
  const more = waiting.length > 5 ? ` and ${waiting.length - 5} more` : '';
  return `The store has not issued all the parts: ${names}${more}. The job card cannot be closed or invoiced until the store issues them, or they are taken off the job card and its parts requests`;
}

/** A goods line nothing was issued for can be taken off the job card, even when it came from an approved estimate (e.g. the store cannot get the part). */
export async function nothingIssued(ctx: EntityCtx, line: Row): Promise<boolean> {
  if (!PART_KINDS.includes(line.kind as string) || line.source === 'parts') return false;
  return !(await liveLinks(ctx, [line.id as number])).some((r) => Number(r.issuedQty) > 0);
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
  // Customer-approved lines (an estimate) are asked for too; what the store issued by itself needs no request.
  if (!['manual', 'estimate'].includes(line.source as string)) return;
  const lineId = line.id as number;
  const wanted = change !== 'remove' && PART_KINDS.includes(line.kind as string) && !!line.partNo;
  if (change !== 'add') {
    const linked = (await liveLinks(ctx, [lineId]))[0];
    if (linked && Number(linked.issuedQty) > 0) return;
    if (linked && wanted && linked.partNo === normalizePartNo(line.partNo as string)) {
      await ctx.tx.partsRequestLine.update({ where: { id: linked.id }, data: { quantity: line.quantity as string, discountPercent: (line.discountPercent as string | undefined) ?? '0' } });
      return;
    }
    // Removed, or it is now another part (or no part at all): the store is no longer asked for the old one.
    if (linked) await dropRequestLine(ctx, linked);
  }
  if (!wanted) return;

  // add: only parts that are in the catalogue can be asked for.
  const part = await ctx.tx.part.findFirst({ where: { partNo: normalizePartNo(line.partNo as string), isActive: true }, select: { id: true, partNo: true, description: true } });
  if (!part) return;
  const dealershipId = jobCard.dealershipId as number;
  const branchId = await storeBranchId(ctx, dealershipId, (jobCard.branchId as number | null) ?? null);
  if (!branchId) return;
  // A part is once per request: a second line of the same part goes on a request of its own.
  let request = await ctx.tx.partsRequest.findFirst({
    where: { jobCardId: jobCard.id as number, kind: 'request', status: 'open', notes: AUTO_REQUEST_NOTE, branchId, partsRequestLines: { none: { partId: part.id } } },
  });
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
