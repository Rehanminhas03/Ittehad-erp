import type { Access } from '../../auth/access';
import { CANCELLING } from './services/cancelFlag';
import { POLICIES } from '../../config/policies';
import { query } from '../../db/client';
import { type SQL, and, eq, inArray, isNull, or, sql } from '../../db/sql';
import { EntityService, escapeLike } from '../../entity/entityService';
import { withNames } from '../../entity/names';
import type { EntityConfig, EntityCtx, Row } from '../../entity/types';
import { conflict, forbidden, validationError } from '../../lib/errors';
import { addMoney, cmpMoney, fromPaisa, mulMoney, percentOf, subMoney, toPaisa } from '../../lib/money';
import { BoolQuery, IdQuery, z } from '../../lib/zod';
import { DocType, nextDocumentNumber } from '../core/documents';
import { pakistanToday } from '../../lib/dates';
import { dealership, user } from '../core/models';
import { assertActiveModel } from '../master/entities';
import { customer, vehicle, vehicleDealership, VEHICLE_STATUSES } from '../master/models';
import { CUSTOMER_ADDRESS, CUSTOMER_CNIC, CUSTOMER_EMAIL, CUSTOMER_FILER_STATUS, CUSTOMER_MOBILE, CUSTOMER_NTN, CUSTOMER_OCCUPATION, CUSTOMER_NAME, MODEL_NAME, USER_NAME, VEHICLE_LABEL, VEHICLE_STATUS } from '../master/nameSources';
import { mobileSearchTerm, normalizeCnic, normalizeIdentifier, normalizeMobile } from '../master/normalize';
import { findVehicleByIdentifiers, vehicleVisibility } from '../master/repository';
import { ACTIVE_LEAD_STATES, delivery, lead, LEAD_STATES, LEAD_TEMPERATURES, nextFollowUpAfter, ppfForm, quotation, salesOrder, vehicleVariant } from './models';
import { ppfLeftOutKey, ppfListPrice } from './ppfPrices';
import { SalesPerm as P } from './permissions';
import { detectModel } from './variantCatalog';
import { LEAD_NAME, ORDER_INVOICE_NO, ORDER_INVOICE_ON, ORDER_NO, ORDER_VEHICLE_STAGE } from './repository';
import {
  DeliverySchema,
  LeadCreate,
  LeadSchema,
  LeadUpdate,
  PpfFormSchema,
  PpfFormUpdate,
  QuotationSchema,
  QuotationUpdate,
  VehicleVariantCreate,
  VehicleVariantSchema,
  VehicleVariantUpdate,
  SalesOrderCreate,
  SalesOrderSchema,
  SalesOrderUpdate,
  StockVehicleSchema,
  StockVehicleUpdate,
} from './schemas';

const statusFilter = (states: readonly string[]) => ({ key: 'status', schema: z.enum(states as [string, ...string[]]) });

// ---- Search ----------------------------------------------------------------------------------------
/**
 * The search box across the sales lists, from the text as typed: names (any part), a phone typed any
 * way (0300…, +92 300…, with dashes or spaces, or its last digits), a CNIC, PBO / order numbers, and
 * chassis / engine / registration numbers (with or without dashes).
 */
type Search = { text: string; phone: string | null; ident: string | null };
function searchOf(raw: string): Search {
  const typed = raw.trim();
  let digits = typed.replace(/\D/g, '');
  const numeric = /^[\d\s()+-]+$/.test(typed) && digits.length >= 3;
  // Phones are matched on their digits without the country / trunk prefix (0300… = 92300…).
  if (digits.startsWith('0092')) digits = digits.slice(4);
  else if (digits.startsWith('92') && digits.length >= 12) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  const ident = normalizeIdentifier(typed);
  return { text: `%${escapeLike(typed)}%`, phone: numeric && digits ? `%${digits}%` : null, ident: ident.length >= 3 ? `%${ident}%` : null };
}
const digitsOf = (col: SQL) => sql`regexp_replace(coalesce(${col}, ''), '\\D', '', 'g')`;
const phoneLike = (col: SQL, s: Search) => (s.phone ? sql`${digitsOf(col)} like ${s.phone}` : undefined);
/** The customer: name, email, phone or CNIC. */
const customerMatches = (customerId: SQL, s: Search) =>
  sql`exists (select 1 from ${customer} where ${customer.id} = ${customerId} and (${or(
    sql`${customer.fullName} ilike ${s.text}`,
    sql`${customer.email} ilike ${s.text}`,
    phoneLike(customer.mobileNormalized, s),
    phoneLike(customer.altPhone, s),
    s.phone ? sql`${customer.cnic} like ${s.phone}` : undefined,
  )}))`;
/** The car: chassis (VIN), engine or registration number. */
const vehicleMatches = (vehicleId: SQL, s: Search) =>
  s.ident
    ? sql`exists (select 1 from ${vehicle} where ${vehicle.id} = ${vehicleId} and (${vehicle.vin} ilike ${s.ident} or ${vehicle.engineNo} ilike ${s.ident} or ${vehicle.registrationNo} ilike ${s.ident}))`
    : undefined;
/** The sales order: PBO or order number. */
const orderMatches = (orderId: SQL, s: Search) =>
  sql`exists (select 1 from ${salesOrder} where ${salesOrder.id} = ${orderId} and (${salesOrder.pboNo} ilike ${s.text} or ${salesOrder.orderNo} ilike ${s.text}))`;
/** The lead: prospect name or phone, and its order's PBO / order number. */
const leadMatches = (leadId: SQL, s: Search) =>
  sql`exists (select 1 from ${lead} where ${lead.id} = ${leadId} and (${or(
    sql`${lead.prospectName} ilike ${s.text}`,
    phoneLike(lead.prospectMobileNormalized, s),
    orderMatches(lead.salesOrderId, s),
  )}))`;

/** Follow-ups needed before a lead may be marked exhausted (enforced, not advisory). */
export const MIN_FOLLOW_UPS_TO_EXHAUST = 3;
export const DUPLICATE_LEAD_MESSAGE = 'Duplicate lead already exists';

/** A customer referenced by a sales document must belong to the same dealership. */
async function assertCustomerInDealership(ctx: EntityCtx, customerId: number, dealershipId: number) {
  const c = await ctx.tx.customer.findUnique({ where: { id: customerId }, select: { dealershipId: true } });
  if (!c || c.dealershipId !== dealershipId) {
    throw validationError([{ in: 'body', path: 'customerId', message: 'Choose a customer of this dealership' }]);
  }
}

/**
 * Logging a lead for someone else: only team leaders (who see every lead there), and only for staff
 * who work their own leads at that dealership (Salesperson, CRO).
 */
async function assertCanLogFor(ctx: EntityCtx, ownerId: number, dealershipId: number) {
  if (!ctx.access.canIn(P.leadsViewAll, { dealershipId })) throw forbidden('You can only log leads for yourself');
  const rows = await query(ctx.tx, sql`
    select 1 from core.user_role ur
      join core.role_permission rp on rp.role_id = ur.role_id
      join core.permission p on p.id = rp.permission_id
      join core."user" u on u.id = ur.user_id
     where ur.user_id = ${ownerId} and ur.dealership_id = ${dealershipId} and u.is_active and p.code = ${P.leadsConvertOwn}
       -- not another team leader (they see every lead)
       and not exists (select 1 from core.user_role ur2
                         join core.role_permission rp2 on rp2.role_id = ur2.role_id
                         join core.permission p2 on p2.id = rp2.permission_id
                        where ur2.user_id = ${ownerId} and ur2.dealership_id = ${dealershipId} and p2.code = ${P.leadsViewAll})
     limit 1`);
  if (!rows.length) throw validationError([{ in: 'body', path: 'ownerId', message: 'Choose a salesperson of this dealership' }]);
}

/** Assigning a record to someone else requires the "all" update permission there. */
function assertCanAssign(ctx: EntityCtx, assigneeId: unknown, perm: string, target: { dealershipId: number; branchId: number | null }) {
  if (assigneeId !== undefined && assigneeId !== ctx.access.userId && !ctx.access.canIn(perm, target)) {
    throw forbidden('You can only assign records to yourself');
  }
}

/**
 * Duplicate control: a phone number may have only one active lead per dealership. The existing
 * lead is looked up regardless of who owns it (RLS still confines it to the dealership); its id is
 * returned only to callers who may open it (e.g. the Assistant Manager), others can escalate.
 */
export async function assertNoActiveLead(ctx: EntityCtx, dealershipId: number, mobileNormalized: string, exceptId?: number) {
  const existing = await ctx.tx.lead.findFirst({
    where: {
      dealershipId,
      prospectMobileNormalized: mobileNormalized,
      status: { in: [...ACTIVE_LEAD_STATES] },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true, escalatedAt: true },
  });
  if (!existing) return;
  const [visible] = await query<{ id: number; ownerName: string }>(
    ctx.tx,
    sql`select ${lead.id} as id, ${user.fullName} as "ownerName"
          from ${lead} join ${user} on ${user.id} = ${lead.ownerId}
         where ${lead.id} = ${existing.id} and ${leads.viewCondition(ctx.access)}`,
  );
  throw conflict(DUPLICATE_LEAD_MESSAGE, {
    duplicate: true,
    escalated: !!existing.escalatedAt,
    existingId: visible ? existing.id : undefined,
    // Who has it (only for those who may open it, e.g. a team leader).
    ownerName: visible ? visible.ownerName : undefined,
  });
}

// =============================================================================
// Leads
// =============================================================================
export const leadEntity: EntityConfig = {
  entityType: 'sales.lead',
  module: 'sales',
  path: 'leads',
  names: { singular: 'Lead', plural: 'Leads' },
  table: lead,
  schemas: { read: LeadSchema, create: LeadCreate, update: LeadUpdate },
  permissions: {
    view: P.leadsViewAll,
    viewOwn: P.leadsViewOwn,
    // The Admin sees a lead only once it is converted (to raise the order).
    viewWhen: [
      { code: P.leadsViewConverted, condition: inArray(lead.status, ['converted', 'processing', 'completed']) },
      // The CRO calls every social media (Meta ad) lead of the dealership, and sees the salespeople's leads (read-only).
      { code: P.leadsViewSocial, condition: sql`${lead.source} = 'social'` },
      { code: P.leadsViewTeam, condition: sql`true` },
      // A salesperson sees (read-only) the social media leads they dealt with.
      { code: P.leadsViewOwn, condition: sql`${lead.dealtById} = core.app_user_id()` },
    ],
    create: P.leadsCreate,
    update: P.leadsUpdate,
    updateOwn: P.leadsUpdateOwn,
  },
  tenant: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'ownerId',
  search: ['prospectName', 'prospectMobileNormalized', 'leadNo'],
  // Also by email, the sales order's PBO or order number (e.g. the last digits of a PBO), and the
  // converted customer's CNIC or the car's chassis / engine number.
  searchExtra: (_p, q) => {
    const s = searchOf(q);
    return or(sql`${lead.email} ilike ${s.text}`, sql`${lead.campaignName} ilike ${s.text}`, sql`${lead.city} ilike ${s.text}`, orderMatches(lead.salesOrderId, s), customerMatches(lead.customerId, s), sql`exists (select 1 from ${salesOrder} where ${salesOrder.id} = ${lead.salesOrderId} and ${vehicleMatches(salesOrder.vehicleId, s) ?? sql`false`})`)!;
  },
  // Name, or phone typed any way (full or partial, with or without dashes / spaces).
  normalizeSearch: mobileSearchTerm,
  filters: {
    status: statusFilter(LEAD_STATES),
    ownerId: { key: 'ownerId', schema: IdQuery },
    source: { key: 'source', schema: z.string().max(20) },
    // The CRO's tabs: social media (Meta ad) leads, or the salespeople's leads.
    group: { key: 'source', schema: z.enum(['social', 'salespeople', 'all']), where: (v) => (v === 'all' ? sql`true` : v === 'social' ? sql`${lead.source} = 'social'` : sql`${lead.source} <> 'social'`) },
    // The Assistant Manager's queue: leads flagged by a duplicate-phone escalation.
    escalated: { key: 'escalatedAt', schema: BoolQuery, where: (v) => (v ? sql`${lead.escalatedAt} is not null` : sql`${lead.escalatedAt} is null`) },
    // Test drive done / not done yet.
    testDriveDone: { key: 'testDriveDone', schema: BoolQuery },
    // Still open (new, follow-up, visited): the "Open leads" figure.
    open: {
      key: 'status',
      schema: BoolQuery,
      where: (v) => (v ? sql`${lead.status} in ('new', 'follow_up', 'visited')` : sql`${lead.status} not in ('new', 'follow_up', 'visited')`),
    },
    // Converted in a period (dashboard "Converted" tile).
    convertedFrom: { key: 'convertedAt', schema: z.iso.date(), where: (v) => sql`(${lead.convertedAt} at time zone 'Asia/Karachi')::date >= ${v}::date` },
    convertedTo: { key: 'convertedAt', schema: z.iso.date(), where: (v) => sql`(${lead.convertedAt} at time zone 'Asia/Karachi')::date <= ${v}::date` },
    // Logged before a day ("not followed up for over a day").
    createdBefore: { key: 'createdAt', schema: z.iso.date(), where: (v) => sql`(${lead.createdAt} at time zone 'Asia/Karachi')::date < ${v}::date` },
    // Where the car on the lead's sales order is (e.g. ready_for_delivery: "let the customer know").
    vehicleStage: {
      key: 'salesOrderId',
      schema: z.enum(VEHICLE_STATUSES),
      where: (v) =>
        sql`exists (select 1 from ${salesOrder} join ${vehicle} on ${vehicle.id} = ${salesOrder.vehicleId} where ${salesOrder.id} = ${lead.salesOrderId} and ${vehicle.status} = ${v})`,
    },
    temperature: { key: 'temperature', schema: z.enum(LEAD_TEMPERATURES) },
    // Open leads whose follow-up is due today or earlier (the reminder's list).
    followUpDue: {
      key: 'nextFollowUpOn',
      schema: BoolQuery,
      where: (v) =>
        v
          ? sql`${lead.nextFollowUpOn} <= ${pakistanToday()}::date and ${lead.status} in ('new', 'follow_up', 'visited')`
          : sql`(${lead.nextFollowUpOn} is null or ${lead.nextFollowUpOn} > ${pakistanToday()}::date or ${lead.status} not in ('new', 'follow_up', 'visited'))`,
    },
    // Leads logged on one day (Assistant Manager: leads per day).
    createdOn: { key: 'createdAt', schema: z.iso.date(), where: (v) => sql`(${lead.createdAt} at time zone 'Asia/Karachi')::date = ${v}::date` },
    // Latest activity (logged, followed up, converted, order raised, delivered, corrected): an old lead
    // converted today belongs to today. updated_at moves with every change to the lead.
    activityFrom: { key: 'updatedAt', schema: z.iso.date(), where: (v) => sql`(${lead.updatedAt} at time zone 'Asia/Karachi')::date >= ${v}::date` },
    activityTo: { key: 'updatedAt', schema: z.iso.date(), where: (v) => sql`(${lead.updatedAt} at time zone 'Asia/Karachi')::date <= ${v}::date` },
    // "Lost leads": only the lost ones (true) — otherwise they are hidden (see listDefault).
    // Show all: also completed leads and those whose order is approved (see listDefault).
    everything: { key: 'status', schema: BoolQuery, where: () => sql`true` },
    lost: { key: 'status', schema: BoolQuery, where: (v) => (v ? sql`${lead.status} = 'lost'` : sql`${lead.status} <> 'lost'`) },
    // Appointments on one day (e.g. "today" from Action needed), and upcoming ones (from now on).
    appointmentOn: { key: 'appointmentAt', schema: z.iso.date(), where: (v) => sql`(${lead.appointmentAt} at time zone 'Asia/Karachi')::date = ${v}::date` },
    upcomingAppointment: {
      key: 'appointmentAt',
      schema: BoolQuery,
      where: (v) => (v ? sql`${lead.appointmentAt} >= date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'` : sql`${lead.appointmentAt} is null`),
    },
  },
  // Lost leads are out of the way: listed only when asked for (Lost leads, or the Lost status).
  // By default the leads list is the work in progress: lost leads, completed ones and those whose sales
  // order the Manager has approved (they live under Sales orders) are left out unless asked for
  // (a status, Lost leads, or Show all).
  listDefault: (f) =>
    f.status !== undefined || f.lost !== undefined || f.everything === true
      ? undefined
      : sql`${lead.status} not in ('lost', 'completed') and not exists (select 1 from ${salesOrder} where ${salesOrder.id} = ${lead.salesOrderId} and ${salesOrder.status} in ('approved', 'delivered'))`,
  sort: { default: '-updatedAt', keys: ['updatedAt', 'createdAt', 'prospectName', 'status', 'followUpCount', 'convertedAt', 'appointmentAt', 'lostAt', 'nextFollowUpOn'] },
  workflow: {
    stateKey: 'status',
    initial: 'new',
    states: [
      { key: 'new', label: 'New' },
      { key: 'follow_up', label: 'Follow-up' },
      { key: 'visited', label: 'Visited' },
      { key: 'converted', label: 'Converted' },
      { key: 'processing', label: 'Processing' },
      { key: 'completed', label: 'Completed', terminal: true },
      { key: 'exhausted', label: 'Exhausted', terminal: true },
      { key: 'lost', label: 'Lost', terminal: true },
    ],
    transitions: [
      {
        action: 'exhaust',
        label: 'Mark exhausted',
        from: ['new', 'follow_up', 'visited'],
        to: 'exhausted',
        permission: P.leadsUpdate,
        ownPermission: P.leadsUpdateOwn,
        requiresComment: true,
        guard: (_ctx, row) =>
          (row.followUpCount as number) < MIN_FOLLOW_UPS_TO_EXHAUST
            ? `At least ${MIN_FOLLOW_UPS_TO_EXHAUST} follow-ups are required before a lead is exhausted (${row.followUpCount as number} recorded)`
            : null,
      },
      // Not interested (any follow-up): lost, out of the leads list. Recorded with the follow-up.
      { action: 'mark_lost', label: 'Mark as lost', from: ['new', 'follow_up', 'visited'], to: 'lost', permission: P.leadsUpdate, ownPermission: P.leadsUpdateOwn, system: true },
      { action: 'reopen', label: 'Reopen', from: ['exhausted', 'lost'], to: 'follow_up', permission: P.leadsReopen },
      // Set by the server: follow-ups, conversion and the order lifecycle.
      { action: 'follow_up', label: 'Follow-up', from: ['new'], to: 'follow_up', permission: P.leadsUpdateOwn, system: true },
      { action: 'visit', label: 'Visited', from: ['new', 'follow_up', 'visited'], to: 'visited', permission: P.leadsUpdateOwn, system: true },
      { action: 'convert', label: 'Converted', from: ['new', 'follow_up', 'visited'], to: 'converted', permission: P.leadsConvertOwn, system: true },
      { action: 'raise_order', label: 'Sales order raised', from: ['converted'], to: 'processing', permission: P.ordersCreate, system: true },
      { action: 'complete', label: 'Order delivered', from: ['processing'], to: 'completed', permission: P.deliveriesComplete, system: true },
      { action: 'order_cancelled', label: 'Order cancelled', from: ['processing'], to: 'converted', permission: P.ordersCancel, system: true },
    ],
  },
  hooks: {
    beforeCreate: async (ctx, data) => {
      const mobileNormalized = normalizeMobile(String(data.prospectMobile))!;
      // The customer of a social media lead came to the showroom: no second lead; the social lead becomes Visited
      // and records who dealt with the customer.
      const dealer = (data.ownerId as number | undefined) ?? ctx.access.userId;
      const social = await ctx.tx.lead.findFirst({
        where: { dealershipId: data.dealershipId as number, prospectMobileNormalized: mobileNormalized, source: 'social', status: { in: ['new', 'follow_up', 'visited'] } },
        select: { id: true, ownerId: true, dealtById: true, campaignName: true },
      });
      if (social && social.ownerId !== dealer && (social.dealtById == null || social.dealtById === dealer)) {
        // What the customer said is mandatory here: asked for first (nothing is saved until it is given).
        const said = typeof data.visitRemarks === 'string' ? data.visitRemarks.trim() : '';
        if (!said) {
          const cro = await ctx.tx.user.findUnique({ where: { id: social.ownerId }, select: { fullName: true } });
          throw conflict('This customer is a social media lead: write what the customer said (will buy, will not, needs time…)', {
            socialLead: true,
            ownerName: cro?.fullName ?? null,
            campaignName: social.campaignName ?? null,
          });
        }
        await markSocialLeadVisited(ctx, social.id, dealer, said);
        return { $existingId: social.id };
      }
      await assertNoActiveLead(ctx, data.dealershipId as number, mobileNormalized);
      if (data.interestedModelId) await assertActiveModel(ctx, data.interestedModelId as number);
      // A lead belongs to whoever logged it, unless a team leader logs it for a salesperson.
      const ownerId = (data.ownerId as number | undefined) ?? ctx.access.userId;
      if (ownerId !== ctx.access.userId) await assertCanLogFor(ctx, ownerId, data.dealershipId as number);
      // The first follow-up is due 2 days after the lead is logged.
      return {
        ...data,
        ...testDriveDates(data, null),
        ownerId,
        prospectMobileNormalized: mobileNormalized,
        nextFollowUpOn: nextFollowUpAfter(0, pakistanToday()),
        leadNo: await nextDocumentNumber(ctx.tx, data.dealershipId as number, DocType.lead),
      };
    },
    beforeUpdate: async (ctx, row, patch) => {
      if (!['new', 'follow_up', 'visited'].includes(row.status as string)) {
        throw conflict('Only open leads can be edited; converted details are fixed once the Admin has them');
      }
      const target = { dealershipId: row.dealershipId as number, branchId: (row.branchId as number | null) ?? null };
      if (patch.ownerId !== undefined && patch.ownerId !== row.ownerId) assertCanAssign(ctx, patch.ownerId, P.leadsUpdate, target);
      if (patch.interestedModelId) await assertActiveModel(ctx, patch.interestedModelId as number);
      if (typeof patch.prospectMobile === 'string') {
        patch.prospectMobileNormalized = normalizeMobile(patch.prospectMobile);
        await assertNoActiveLead(ctx, target.dealershipId, patch.prospectMobileNormalized as string, row.id);
      }
      return { ...patch, ...testDriveDates(patch, row) };
    },
    decorate: async (ctx, rows) => withPreviousPurchases(ctx, await withNames(ctx.tx, rows, {
        ownerName: { key: 'ownerId', source: USER_NAME },
        modelName: { key: 'interestedModelId', source: MODEL_NAME },
        escalatedByName: { key: 'escalatedById', source: USER_NAME },
        convertedByName: { key: 'convertedById', source: USER_NAME },
        appointmentSetByName: { key: 'appointmentSetById', source: USER_NAME },
        lostByName: { key: 'lostById', source: USER_NAME },
        customerAddress: { key: 'customerId', source: CUSTOMER_ADDRESS },
        customerCnic: { key: 'customerId', source: CUSTOMER_CNIC },
        customerNtn: { key: 'customerId', source: CUSTOMER_NTN },
        customerFilerStatus: { key: 'customerId', source: CUSTOMER_FILER_STATUS },
        customerOccupation: { key: 'customerId', source: CUSTOMER_OCCUPATION },
        createdByName: { key: 'createdById', source: USER_NAME },
        dealtByName: { key: 'dealtById', source: USER_NAME },
        orderNo: { key: 'salesOrderId', source: ORDER_NO },
        // The car's progress (booked → in transit → received → ready), for the salesperson / AM.
        vehicleStage: { key: 'salesOrderId', source: ORDER_VEHICLE_STAGE },
        // The vehicle invoice received for the customer's car.
        invoiceNo: { key: 'salesOrderId', source: ORDER_INVOICE_NO },
        invoiceReceivedOn: { key: 'salesOrderId', source: ORDER_INVOICE_ON },
      })),
  },
};

/**
 * A returning customer: cars this customer bought before at the dealership (delivered orders of the
 * same customer record, or of a customer with the same phone), not counting this lead's own order.
 */
async function withPreviousPurchases(ctx: EntityCtx, rows: Row[]): Promise<Row[]> {
  const ids = rows.map((r) => r.id as number);
  if (!ids.length) return rows;
  const counts = await query<{ id: number; n: number }>(
    ctx.tx,
    sql`select l.id::int as id, count(distinct o.id)::int as n
          from ${lead} l
          join ${salesOrder} o on o.dealership_id = l.dealership_id and o.status = 'delivered' and o.id is distinct from l.sales_order_id
          left join ${customer} c on c.id = o.customer_id
         where ${inArray(sql`l.id`, ids)}
           and (o.customer_id = l.customer_id or c.mobile_normalized = l.prospect_mobile_normalized)
         group by l.id`,
  );
  const byId = new Map(counts.map((c) => [c.id, c.n]));
  return rows.map((r) => ({ ...r, previousPurchases: byId.get(r.id as number) ?? 0 }));
}

// =============================================================================
// Sales orders (raised by the Admin from a converted lead)
// =============================================================================
/** Server-computed commercial fields; enforces the discount policy. */
export function priceOrder(data: Record<string, unknown>, before?: Row) {
  const unitPrice = String(data.unitPrice ?? before?.unitPrice ?? '0');
  const discount = String(data.discount ?? before?.discount ?? '0');
  if (cmpMoney(discount, unitPrice) > 0) throw validationError([{ in: 'body', path: 'discount', message: 'Discount cannot exceed the price' }]);
  const pct = percentOf(discount, unitPrice);
  if (pct > POLICIES.sales.maxDiscountPercent) {
    throw validationError([
      { in: 'body', path: 'discount', message: `Discount is ${pct}% of the price; the maximum is ${POLICIES.sales.maxDiscountPercent}%` },
    ]);
  }
  return { ...data, totalAmount: subMoney(unitPrice, discount) };
}

/** Moves the order's lead with it (processing → completed / back to converted). */
async function moveLead(ctx: EntityCtx, row: Row, action: 'complete' | 'order_cancelled') {
  if (!row.leadId) return;
  const l = await ctx.tx.lead.findUnique({ where: { id: row.leadId as number }, select: { status: true } });
  if (l?.status === 'processing') await leads.transition(ctx, row.leadId as number, action, `Order ${row.orderNo as string}`, { system: true });
}

/**
 * Correcting an order's customer (name, phone, CNIC, NTN) and its corporate details: allowed to whoever may update any order
 * (the Sales Admin and the Managers). The keys are taken out of the order's patch.
 */
async function saveOrderParties(ctx: EntityCtx, row: Row, patch: Record<string, unknown>, target: { dealershipId: number; branchId: number | null }) {
  const take = (k: string) => {
    const v = patch[k] as string | null | undefined;
    delete patch[k];
    return v;
  };
  const name = take('customerName');
  const mobile = take('customerMobile');
  const cnicGiven = take('customerCnic');
  const ntn = take('customerNtn');
  const address = take('customerAddress');
  const email = take('customerEmail');
  const occupation = take('customerOccupation');
  const company = { companyName: take('companyName'), contactDesignation: take('contactDesignation'), purchaseOrderNo: take('purchaseOrderNo') };
  if (!ctx.access.canIn(P.ordersUpdate, target)) return;
  const bad = (path: string, message: string) => validationError([{ in: 'body', path, message }]);
  const c = await ctx.tx.customer.findFirst({ where: { id: row.customerId as number }, select: { fullName: true, mobile: true, cnic: true, ntn: true, address: true, email: true, occupation: true } });
  if (!c) return;
  const next: Record<string, unknown> = {};
  if (name && name !== c.fullName) next.fullName = name;
  if (mobile && mobile !== c.mobile) {
    const normalized = normalizeMobile(mobile);
    if (!normalized) throw bad('customerMobile', 'Enter a valid phone number');
    const other = await ctx.tx.customer.findFirst({ where: { dealershipId: target.dealershipId, mobileNormalized: normalized, id: { not: row.customerId as number } }, select: { fullName: true } });
    if (other) throw bad('customerMobile', `Another customer already has this phone number: ${other.fullName}`);
    Object.assign(next, { mobile, mobileNormalized: normalized });
  }
  if (cnicGiven) {
    const cnic = normalizeCnic(cnicGiven);
    if (!cnic) throw bad('customerCnic', 'CNIC must be 13 digits, e.g. 35202-1234567-1');
    if (cnic !== c.cnic) {
      const other = await ctx.tx.customer.findFirst({ where: { dealershipId: target.dealershipId, cnic, id: { not: row.customerId as number } }, select: { fullName: true } });
      if (other) throw bad('customerCnic', `This CNIC belongs to another customer (${other.fullName})`);
      next.cnic = cnic;
    }
  }
  if (ntn !== undefined && ntn !== c.ntn) next.ntn = ntn;
  if (address !== undefined && address !== c.address) next.address = address;
  if (email !== undefined && email !== c.email) next.email = email;
  if (occupation !== undefined && occupation !== c.occupation) next.occupation = occupation;
  if (Object.keys(next).length) {
    await ctx.tx.customer.update({ where: { id: row.customerId as number }, data: { ...next, updatedById: ctx.access.userId }, select: { id: true } });
    await ctx.audit({ entityType: 'master.customer', entityId: row.customerId as number, action: 'update', dealershipId: target.dealershipId, changes: Object.fromEntries(Object.entries(next).map(([k, v]) => [k, { from: (c as Record<string, unknown>)[k] ?? null, to: v }])) });
  }
  const details = Object.fromEntries(Object.entries(company).filter(([, v]) => v !== undefined));
  if (row.leadId && Object.keys(details).length) await ctx.tx.lead.update({ where: { id: row.leadId as number }, data: { ...details, updatedById: ctx.access.userId }, select: { id: true } });
}

/** Converting an order to another model (T2 → T1): one of the dealership's own brand, and not while a car of another model is on the order. */
async function assertOrderModelChange(ctx: EntityCtx, row: Row, modelId: number) {
  await assertActiveModel(ctx, modelId);
  const bad = (message: string) => validationError([{ in: 'body', path: 'modelId', message }]);
  const brand = await brandOf(ctx, row.dealershipId as number);
  const m = await ctx.tx.vehicleModel.findFirst({ where: { id: modelId }, select: { brand: true } });
  if (m?.brand.toLowerCase() !== brand.toLowerCase()) throw bad(`Choose a ${brand} model`);
  if (!row.vehicleId) return;
  const car = await ctx.tx.vehicle.findFirst({ where: { id: row.vehicleId as number }, select: { modelId: true } });
  if (car && Number(car.modelId) !== Number(modelId)) throw bad('A car of another model is allocated to this order: release it to stock first, then change the model');
}

export const salesOrderEntity: EntityConfig = {
  entityType: 'sales.order',
  module: 'sales',
  path: 'orders',
  names: { singular: 'SalesOrder', plural: 'SalesOrders' },
  table: salesOrder,
  schemas: { read: SalesOrderSchema, create: SalesOrderCreate, update: SalesOrderUpdate },
  permissions: {
    view: P.ordersViewAll,
    viewOwn: P.ordersViewOwn,
    create: P.ordersCreate,
    update: P.ordersUpdate,
    updateOwn: P.ordersUpdateOwn,
  },
  tenant: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'salespersonId',
  search: ['orderNo', 'pboNo'],
  // Also by the customer (name, phone, CNIC, email) and the car (chassis, engine, registration).
  searchExtra: (_p, q) => {
    const s = searchOf(q);
    return or(customerMatches(salesOrder.customerId, s), vehicleMatches(salesOrder.vehicleId, s), sql`${salesOrder.color} ilike ${s.text}`)!;
  },
  filters: {
    status: statusFilter(['draft', 'submitted', 'approved', 'delivered', 'cancelled']),
    orderType: { key: 'orderType', schema: z.enum(['pbo', 'cbo']) },
    customerId: { key: 'customerId', schema: IdQuery },
    salespersonId: { key: 'salespersonId', schema: IdQuery },
    modelId: { key: 'modelId', schema: IdQuery },
    leadId: { key: 'leadId', schema: IdQuery },
    // Delivery Team queue: booked and not yet delivered or cancelled (draft, submitted, approved).
    live: {
      key: 'status',
      schema: BoolQuery,
      where: (v) => (v ? sql`${salesOrder.status} in ('draft', 'submitted', 'approved')` : sql`${salesOrder.status} in ('delivered', 'cancelled')`),
    },
    // Not approved yet (draft or submitted): the Manager's approvals.
    awaitingApproval: {
      key: 'status',
      schema: BoolQuery,
      where: (v) => (v ? sql`${salesOrder.status} in ('draft', 'submitted')` : sql`${salesOrder.status} not in ('draft', 'submitted')`),
    },
    // Where the order's car is (e.g. ready_for_delivery: to hand over / approve).
    vehicleStage: {
      key: 'vehicleId',
      schema: z.enum(VEHICLE_STATUSES),
      where: (v) => sql`exists (select 1 from ${vehicle} where ${vehicle.id} = ${salesOrder.vehicleId} and ${vehicle.status} = ${v})`,
    },
    // Orders still waiting for a vehicle (with `live`: the Delivery Team's to-do).
    hasVehicle: { key: 'vehicleId', schema: BoolQuery, where: (v) => (v ? sql`${salesOrder.vehicleId} is not null` : sql`${salesOrder.vehicleId} is null`) },
    // The vehicle invoice: received (recorded), or pending (a car on an approved / delivered order, no invoice yet).
    invoice: {
      key: 'invoiceNo',
      schema: z.enum(['received', 'pending']),
      where: (v) =>
        v === 'received'
          ? sql`${salesOrder.invoiceNo} is not null`
          : sql`(${salesOrder.invoiceNo} is null and ${salesOrder.vehicleId} is not null and ${salesOrder.status} in ('approved', 'delivered'))`,
    },
    // Delivery clearance (e.g. requested: waiting for the Sales Admin).
    clearanceStatus: { key: 'clearanceStatus', schema: z.enum(['none', 'requested', 'approved', 'rejected']) },
    // Booked between two Pakistan calendar days (inclusive).
    bookedFrom: { key: 'createdAt', schema: z.iso.date(), where: (v) => sql`(${salesOrder.createdAt} at time zone 'Asia/Karachi')::date >= ${v}::date` },
    bookedTo: { key: 'createdAt', schema: z.iso.date(), where: (v) => sql`(${salesOrder.createdAt} at time zone 'Asia/Karachi')::date <= ${v}::date` },
  },
  // Cancelled orders have their own list (Cancelled orders): this one shows the others, unless a status is asked for.
  listDefault: (f) => (f.status !== undefined ? undefined : sql`${salesOrder.status} <> 'cancelled'`),
  sort: { default: '-createdAt', keys: ['createdAt', 'orderNo', 'totalAmount', 'expectedDeliveryDate', 'status', 'invoiceReceivedOn'] },
  workflow: {
    stateKey: 'status',
    // An order is booked the moment the Sales Admin raises it: there is no Manager approval. (`draft` and `submitted`
    // only remain for orders raised before that; a migration moved them to `approved`.) The state key stays `approved`;
    // screens call it Booked (partial payment) or Ordered (full payment).
    initial: 'approved',
    states: [
      { key: 'draft', label: 'Draft' },
      { key: 'submitted', label: 'Submitted' },
      { key: 'approved', label: 'Booked' },
      { key: 'delivered', label: 'Delivered', terminal: true },
      { key: 'cancelled', label: 'Cancelled', terminal: true },
    ],
    transitions: [
      {
        action: 'cancel',
        label: 'Cancel order',
        from: ['draft', 'submitted', 'approved'],
        to: 'cancelled',
        permission: P.ordersCancel,
        requiresComment: true,
        // Run by the cancel-order operation (cancelled by, reason, refund): not offered as a plain button, and refused elsewhere.
        hidden: true,
        guard: (ctx) => (CANCELLING.has(ctx) ? null : 'Cancel the order with the Cancel order button on its page: it records who cancelled it and why'),
        // A scheduled delivery is cancelled with the order, its vehicle freed and its lead reopened.
        effect: async (ctx, row) => {
          await ctx.tx.delivery.updateMany({
            where: { salesOrderId: row.id, status: 'scheduled' },
            data: { status: 'cancelled', updatedById: ctx.access.userId },
          });
          if (row.vehicleId) {
            await ctx.tx.vehicle.updateMany({ where: { id: row.vehicleId as number }, data: { status: 'available', updatedById: ctx.access.userId } });
            await ctx.audit({ entityType: 'master.vehicle', entityId: row.vehicleId as number, action: 'status.update', dealershipId: row.dealershipId as number, branchId: null, changes: { status: 'available' } });
          }
          await moveLead(ctx, row, 'order_cancelled');
        },
      },
      // Set when the delivery is completed.
      {
        action: 'deliver',
        label: 'Delivered',
        from: ['approved'],
        to: 'delivered',
        permission: P.deliveriesComplete,
        system: true,
        effect: (ctx, row) => moveLead(ctx, row, 'complete'),
      },
    ],
  },
  hooks: {
    beforeCreate: async (ctx, data) => {
      const dealershipId = data.dealershipId as number;
      const target = { dealershipId, branchId: (data.branchId as number | null) ?? null };
      assertCanAssign(ctx, data.salespersonId, P.ordersUpdate, target);
      await assertCustomerInDealership(ctx, data.customerId as number, dealershipId);
      await assertActiveModel(ctx, data.modelId as number);
      const d = await ctx.tx.dealership.findUnique({ where: { id: dealershipId }, select: { legalEntityId: true, accountingEntityId: true } });
      return {
        ...priceOrder(data),
        salespersonId: data.salespersonId ?? ctx.access.userId,
        legalEntityId: d?.legalEntityId ?? null,
        accountingEntityId: d?.accountingEntityId ?? null,
        orderNo: await nextDocumentNumber(ctx.tx, dealershipId, DocType.salesOrder),
      };
    },
    beforeUpdate: async (ctx, row, patch) => {
      const closed = row.status === 'delivered' || row.status === 'cancelled';
      const target = { dealershipId: row.dealershipId as number, branchId: (row.branchId as number | null) ?? null };
      // The booking date (the day the order was booked, kept as its creation time): the Sales Admin corrects it, at any stage.
      const bookedOn = patch.bookedOn as string | undefined;
      delete patch.bookedOn;
      const moved: Record<string, unknown> = {};
      if (bookedOn) {
        const at = new Date(row.createdAt as string | Date);
        const was = at.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
        if (bookedOn !== was) {
          if (!ctx.access.canIn(P.ordersCreate, target)) throw forbidden('Only the Sales Admin changes the booking date');
          if (bookedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'bookedOn', message: 'The booking date cannot be in the future' }]);
          // Same time of day, on the new day (Pakistan time).
          const time = at.toLocaleTimeString('en-GB', { timeZone: 'Asia/Karachi', hour12: false });
          moved.createdAt = new Date(`${bookedOn}T${time}+05:00`);
        }
      }
      // The day the car was received (kept on the car): the Admin or a Manager corrects it, e.g. a car marked received by mistake on the wrong day.
      const carReceivedOn = patch.carReceivedOn as string | undefined;
      delete patch.carReceivedOn;
      if (carReceivedOn && row.vehicleId) {
        const car = await ctx.tx.vehicle.findFirst({ where: { id: row.vehicleId as number }, select: { id: true, receivedOn: true, createdAt: true, status: true } });
        const karachi = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
        const was = car ? (car.receivedOn ? String(car.receivedOn).slice(0, 10) : karachi(car.createdAt)) : null;
        if (car && carReceivedOn !== was) {
          if (!ctx.access.canIn(P.ordersUpdate, target)) throw forbidden('Only the Sales Admin or a Manager changes the day the car was received');
          if (!['received', 'ready_for_delivery', 'delivered'].includes(car.status)) throw validationError([{ in: 'body', path: 'carReceivedOn', message: 'The car is not marked received yet' }]);
          if (carReceivedOn > pakistanToday()) throw validationError([{ in: 'body', path: 'carReceivedOn', message: 'The day the car was received cannot be in the future' }]);
          await ctx.tx.vehicle.update({ where: { id: car.id }, data: { receivedOn: new Date(`${carReceivedOn}T00:00:00Z`) }, select: { id: true } });
          await ctx.audit({ entityType: 'master.vehicle', entityId: Number(car.id), action: 'update', dealershipId: target.dealershipId, branchId: target.branchId, changes: { receivedOn: { from: was, to: carReceivedOn } } });
        }
      }
      // On lease, and the lease holder: the Sales Admin sets them, at any stage (a delivered car can be put on lease).
      const onLease = patch.onLease as boolean | undefined;
      const leaseHolder = patch.leaseHolder as string | null | undefined;
      delete patch.onLease;
      delete patch.leaseHolder;
      if (onLease !== undefined || leaseHolder !== undefined) {
        const lease = onLease ?? (row.onLease as boolean);
        const holder = lease ? (leaseHolder !== undefined ? leaseHolder : (row.leaseHolder as string | null)) : null;
        if (lease !== row.onLease || holder !== row.leaseHolder) {
          if (!ctx.access.canIn(P.ordersCreate, target)) throw forbidden('Only the Sales Admin puts a car on lease');
          if (lease && !holder?.trim()) throw validationError([{ in: 'body', path: 'leaseHolder', message: 'Enter the lease holder' }]);
          moved.onLease = lease;
          moved.leaseHolder = holder?.trim() || null;
        }
      }
      // A delivered or cancelled order keeps its price and car; only the customer's details can still be corrected (by the Admin or a Manager).
      if (closed && !ctx.access.canIn(P.ordersUpdate, target)) throw conflict(`The order is ${row.status as string} and can no longer be edited`);
      // The customer's and the company's details are not the order's own columns: saved where they belong.
      await saveOrderParties(ctx, row, patch, target);
      // The filer status lives on the customer: the Admin's or the Manager's to enter or change.
      const filer = patch.filerStatus as string | undefined;
      delete patch.filerStatus;
      if (filer && ctx.access.canIn(P.ordersUpdate, target)) {
        const c = await ctx.tx.customer.findFirst({ where: { id: row.customerId as number }, select: { filerStatus: true } });
        if (c?.filerStatus !== filer) {
          await ctx.tx.customer.update({ where: { id: row.customerId as number }, data: { filerStatus: filer, updatedById: ctx.access.userId }, select: { id: true } });
          await ctx.audit({ entityType: 'master.customer', entityId: row.customerId as number, action: 'update', dealershipId: target.dealershipId, changes: { filerStatus: { from: c?.filerStatus ?? null, to: filer } } });
        }
      }
      if (closed) {
        const same = (a: unknown, b: unknown) => {
          const n = (v: unknown) => (v == null || v === '' ? null : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v);
          return n(a) === n(b);
        };
        if (Object.entries(patch).some(([k, v]) => !same(v, row[k]))) throw conflict(`The order is ${row.status as string}: only the customer's details can be changed`);
        return moved;
      }
      if (patch.salespersonId !== undefined && patch.salespersonId !== row.salespersonId) {
        assertCanAssign(ctx, patch.salespersonId, P.ordersUpdate, target);
      }
      if (patch.customerId) await assertCustomerInDealership(ctx, patch.customerId as number, target.dealershipId);
      if (patch.modelId && Number(patch.modelId) !== Number(row.modelId)) await assertOrderModelChange(ctx, row, patch.modelId as number);
      // A PBO number is used once per dealership (a cancelled order frees it).
      if (typeof patch.pboNo === 'string' && patch.pboNo.trim() && patch.pboNo !== row.pboNo) {
        const same = await ctx.tx.salesOrder.findFirst({
          where: { dealershipId: target.dealershipId, pboNo: { equals: patch.pboNo.trim(), mode: 'insensitive' }, status: { not: 'cancelled' }, id: { not: row.id as number } },
          select: { orderNo: true },
        });
        if (same) throw validationError([{ in: 'body', path: 'pboNo', message: `PBO ${patch.pboNo} is already on sales order ${same.orderNo}` }]);
      }
      // EMI: the price is the plan's car money (change the plan in the EMI section, not the price).
      if (row.emiMonths && patch.unitPrice !== undefined && String(patch.unitPrice) !== String(row.unitPrice) && Number(patch.unitPrice) !== Number(row.unitPrice)) {
        throw conflict('This order is on EMI: its price comes from the EMI plan');
      }
      return { ...(patch.unitPrice !== undefined || patch.discount !== undefined ? priceOrder(patch, row) : patch), ...moved };
    },
    decorate: async (ctx, rows) => {
      const named = await withNames(ctx.tx, rows, {
        customerName: { key: 'customerId', source: CUSTOMER_NAME },
        customerCnic: { key: 'customerId', source: CUSTOMER_CNIC },
        customerNtn: { key: 'customerId', source: CUSTOMER_NTN },
        customerMobile: { key: 'customerId', source: CUSTOMER_MOBILE },
        customerEmail: { key: 'customerId', source: CUSTOMER_EMAIL },
        customerAddress: { key: 'customerId', source: CUSTOMER_ADDRESS },
        customerOccupation: { key: 'customerId', source: CUSTOMER_OCCUPATION },
        customerFilerStatus: { key: 'customerId', source: CUSTOMER_FILER_STATUS },
        salespersonName: { key: 'salespersonId', source: USER_NAME },
        modelName: { key: 'modelId', source: MODEL_NAME },
        vehicleLabel: { key: 'vehicleId', source: VEHICLE_LABEL },
        vehicleStatus: { key: 'vehicleId', source: VEHICLE_STATUS },
        clearanceRequestedByName: { key: 'clearanceRequestedById', source: USER_NAME },
        clearanceDecidedByName: { key: 'clearanceDecidedById', source: USER_NAME },
        invoiceReceivedByName: { key: 'invoiceReceivedById', source: USER_NAME },
      });
      const orderIds = rows.map((r) => r.id as number);
      const leadIds = rows.map((r) => r.leadId).filter((x): x is number => typeof x === 'number');
      const vehicleIds = rows.map((r) => r.vehicleId).filter((x): x is number => typeof x === 'number');
      const [vs, paid, ls] = await Promise.all([
        vehicleIds.length ? ctx.tx.vehicle.findMany({ where: { id: { in: vehicleIds } }, select: { id: true, vin: true, engineNo: true, createdAt: true, receivedOn: true } }) : [],
        // Payments received so far (the balance is what is still due).
        orderIds.length
          ? query<{ id: number; received: string }>(ctx.tx, sql`select sales_order_id::int as id, sum(amount)::text as received from sales.order_payment where ${inArray(sql`sales_order_id`, orderIds)} group by sales_order_id`)
          : [],
        // Corporate customer details, from the lead.
        leadIds.length
          ? ctx.tx.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true, customerType: true, companyName: true, contactDesignation: true, purchaseOrderNo: true, paymentType: true, referredBy: true, leadNo: true, prospectName: true, paymentInstrument: true, paymentInstrumentRef: true, paymentInstrumentBank: true, notes: true } })
          : [],
      ]);
      const vById = new Map(vs.map((v) => [v.id, v]));
      // The day the car was received: the one entered, else the day it was registered in stock.
      const receivedOnOf = (v?: { createdAt: Date; receivedOn: string | null }) => (v ? (v.receivedOn ? String(v.receivedOn).slice(0, 10) : new Date(v.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })) : null);
      const paidById = new Map(paid.map((p) => [p.id, p.received]));
      const lById = new Map(ls.map((l) => [l.id, l]));
      return named.map((r) => {
        const received = money2(paidById.get(r.id as number) ?? '0');
        const l = lById.get(r.leadId as number);
        return {
          ...r,
          vehicleVin: vById.get(r.vehicleId as number)?.vin ?? null,
          vehicleEngineNo: vById.get(r.vehicleId as number)?.engineNo ?? null,
          vehicleReceivedOn: receivedOnOf(vById.get(r.vehicleId as number)),
          vehicleDaysInStock: receivedOnOf(vById.get(r.vehicleId as number)) ? Math.max(0, Math.round((Date.parse(pakistanToday()) - Date.parse(receivedOnOf(vById.get(r.vehicleId as number))!)) / 86_400_000)) : null,
          amountReceived: received,
          balanceDue: subMoney(money2(r.totalAmount), received),
          customerType: l?.customerType ?? 'individual',
          companyName: l?.companyName ?? null,
          contactDesignation: l?.contactDesignation ?? null,
          purchaseOrderNo: l?.purchaseOrderNo ?? null,
          // What was entered with the lead and its conversion, shown on the order.
          leadNo: l?.leadNo ?? null,
          contactName: l?.prospectName ?? null,
          paymentInstrument: l?.paymentInstrument ?? null,
          paymentInstrumentRef: l?.paymentInstrumentRef ?? null,
          paymentInstrumentBank: l?.paymentInstrumentBank ?? null,
          conversionNotes: l?.notes ?? null,
          // Who referred the customer (entered at conversion): the order list's Reference.
          referredBy: (r.referredBy as string | null | undefined) ?? l?.referredBy ?? null,
          // Partial or full payment, as recorded at conversion; once everything is received it is a full payment.
          paymentType: r.emiMonths ? 'emi' : cmpMoney(received, '0') > 0 && cmpMoney(subMoney(money2(r.totalAmount), received), '0') <= 0 ? 'full' : (l?.paymentType ?? null),
        };
      });
    },
  },
};

// =============================================================================
// Deliveries
// =============================================================================
export const deliveryEntity: EntityConfig = {
  entityType: 'sales.delivery',
  module: 'sales',
  path: 'deliveries',
  names: { singular: 'Delivery', plural: 'Deliveries' },
  table: delivery,
  // Created by scheduling from an order; completed via its own endpoint (see deliveries.ts).
  schemas: { read: DeliverySchema },
  permissions: { view: P.deliveriesViewAll, viewOwn: P.deliveriesViewOwn },
  tenant: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'salespersonId',
  search: ['deliveryNo'],
  // Also by PBO / order number, the customer (name, phone, CNIC, email) and the car (chassis, engine).
  searchExtra: (_p, q) => {
    const s = searchOf(q);
    return or(orderMatches(delivery.salesOrderId, s), customerMatches(delivery.customerId, s), vehicleMatches(delivery.vehicleId, s))!;
  },
  filters: {
    status: statusFilter(['scheduled', 'delivered', 'cancelled']),
    salesOrderId: { key: 'salesOrderId', schema: IdQuery },
    // Due: scheduled for today or earlier (Pakistan calendar day).
    due: {
      key: 'scheduledDate',
      schema: BoolQuery,
      where: (v) => (v ? sql`${delivery.scheduledDate} <= ${pakistanToday()}::date` : sql`${delivery.scheduledDate} > ${pakistanToday()}::date`),
    },
    // Handed over in a period (dashboard "Delivered" tile).
    deliveredFrom: { key: 'deliveredOn', schema: z.iso.date(), where: (v) => sql`${delivery.deliveredOn} >= ${v}::date` },
    deliveredTo: { key: 'deliveredOn', schema: z.iso.date(), where: (v) => sql`${delivery.deliveredOn} <= ${v}::date` },
  },
  sort: { default: '-createdAt', keys: ['scheduledDate', 'deliveredOn', 'deliveryNo', 'createdAt'] },
  workflow: {
    stateKey: 'status',
    initial: 'scheduled',
    states: [
      { key: 'scheduled', label: 'Scheduled' },
      { key: 'delivered', label: 'Delivered', terminal: true },
      { key: 'cancelled', label: 'Cancelled', terminal: true },
    ],
    transitions: [
      { action: 'cancel', label: 'Cancel delivery', from: ['scheduled'], to: 'cancelled', permission: P.deliveriesSchedule, requiresComment: true },
      // Run by the "complete delivery" endpoint, which records odometer, ownership and activation.
      { action: 'complete', label: 'Delivered', from: ['scheduled'], to: 'delivered', permission: P.deliveriesComplete, system: true },
    ],
  },
  hooks: {
    decorate: async (ctx, rows) => {
      const named = await withNames(ctx.tx, rows, {
        orderNo: { key: 'salesOrderId', source: ORDER_NO },
        customerName: { key: 'customerId', source: CUSTOMER_NAME },
        salespersonName: { key: 'salespersonId', source: USER_NAME },
        vehicleLabel: { key: 'vehicleId', source: VEHICLE_LABEL },
        deliveredByName: { key: 'deliveredById', source: USER_NAME },
      });
      // Their designation: the role(s) they hold at the dealership.
      const by = [...new Set(rows.map((r) => r.deliveredById).filter((x): x is number => typeof x === 'number'))];
      const roles = by.length
        ? await query<{ userId: number; dealershipId: number | null; roles: string }>(
            ctx.tx,
            sql`select ur.user_id::int as "userId", ur.dealership_id::int as "dealershipId", string_agg(distinct r.name, ', ') as roles
                from core.user_role ur join core.role r on r.id = ur.role_id
               where ${inArray(sql`ur.user_id`, by)} group by ur.user_id, ur.dealership_id`,
          )
        : [];
      return named.map((r) => ({
        ...r,
        deliveredByRole:
          roles.filter((x) => x.userId === r.deliveredById && (x.dealershipId === null || x.dealershipId === r.dealershipId)).map((x) => x.roles).join(', ') || null,
      }));
    },
  },
};

// =============================================================================
// Open stock (Delivery Team): the dealership's undelivered vehicles
// =============================================================================
/** Live (not cancelled) order holding each vehicle, with its customer. */
async function decorateStock(ctx: EntityCtx, rows: Row[]): Promise<Row[]> {
  const named = await withNames(ctx.tx, rows, { modelName: { key: 'modelId', source: MODEL_NAME } });
  const ids = rows.map((r) => r.id);
  if (!ids.length) return named;
  const orders = await ctx.tx.salesOrder.findMany({
    where: { vehicleId: { in: ids }, status: { not: 'cancelled' } },
    select: { vehicleId: true, id: true, orderNo: true, status: true, customerId: true },
  });
  const customers = orders.length
    ? await ctx.tx.customer.findMany({ where: { id: { in: orders.map((o) => o.customerId) } }, select: { id: true, fullName: true } })
    : [];
  const links = await query<{ vehicleId: number; dealershipId: number; name: string }>(
    ctx.tx,
    sql`select ${vehicleDealership.vehicleId} as "vehicleId", ${vehicleDealership.dealershipId} as "dealershipId", ${dealership.name} as name
          from ${vehicleDealership} join ${dealership} on ${dealership.id} = ${vehicleDealership.dealershipId}
         where ${inArray(vehicleDealership.vehicleId, ids)}
         order by ${vehicleDealership.id}`,
  );
  const byVehicle = new Map(orders.map((o) => [o.vehicleId, o]));
  const names = new Map(customers.map((c) => [c.id, c.fullName]));
  return named.map((r) => {
    const o = byVehicle.get(r.id);
    const link = links.find((l) => l.vehicleId === r.id && ctx.access.canIn(P.stockView, { dealershipId: l.dealershipId })) ?? links.find((l) => l.vehicleId === r.id);
    return {
      ...r,
      dealershipId: link?.dealershipId ?? null,
      dealershipName: link?.name ?? null,
      orderId: o?.id ?? null,
      orderNo: o?.orderNo ?? null,
      orderStatus: o?.status ?? null,
      customerName: o ? (names.get(o.customerId) ?? null) : null,
    };
  });
}

const liveOrderExists = sql`exists (select 1 from ${salesOrder} so where so.vehicle_id = ${vehicle.id} and so.status <> 'cancelled')`;

export const stockVehicleEntity: EntityConfig = {
  entityType: 'sales.stock_vehicle',
  module: 'sales',
  path: 'stock',
  names: { singular: 'StockVehicle', plural: 'StockVehicles' },
  table: vehicle,
  // Registered through POST /sales/stock (see services/stock.ts); delivered vehicles leave the stock.
  schemas: { read: StockVehicleSchema, update: StockVehicleUpdate },
  // The salespeople see the list too, read only (stock list): which cars have arrived and who holds them.
  permissions: { view: P.stockView, viewOwn: P.stockList, update: P.stockManage },
  tenant: null,
  linkedScope: {
    // Not delivered or swapped to another dealership yet, and not a car bought elsewhere that came for service (those are "delivered", with their customer).
    view: (access, codes) => and(isNull(vehicle.activatedOn), sql`${vehicle.status} not in ('delivered', 'transferred')`, vehicleVisibility(access, codes))!,
    writeDealership: async (ctx, row, permission) => {
      const links = await ctx.tx.vehicleDealership.findMany({ where: { vehicleId: row.id }, select: { dealershipId: true }, orderBy: { id: 'asc' } });
      return links.find((l) => ctx.access.canIn(permission, { dealershipId: l.dealershipId }))?.dealershipId ?? null;
    },
  },
  search: ['vin', 'engineNo', 'registrationNo'],
  normalizeSearch: normalizeIdentifier,
  // Also by the order it is allocated to: PBO / order number or the customer.
  searchExtra: (_p, q) => {
    const s = searchOf(q);
    return sql`exists (select 1 from ${salesOrder} where ${salesOrder.vehicleId} = ${vehicle.id} and ${salesOrder.status} <> 'cancelled' and (${or(sql`${salesOrder.pboNo} ilike ${s.text}`, sql`${salesOrder.orderNo} ilike ${s.text}`, customerMatches(salesOrder.customerId, s))}))`;
  },
  filters: {
    status: { key: 'status', schema: z.enum(VEHICLE_STATUSES) },
    modelId: { key: 'modelId', schema: IdQuery },
    dealershipId: {
      key: 'id',
      schema: IdQuery,
      where: (v) => sql`exists (select 1 from ${vehicleDealership} vd where vd.vehicle_id = ${vehicle.id} and vd.dealership_id = ${v as number})`,
    },
    // Cars still on their way (booked or in transit): the ones the Delivery Team marks received.
    incoming: { key: 'status', schema: BoolQuery, where: (v) => (v ? sql`${vehicle.status} in ('booked', 'in_transit')` : sql`${vehicle.status} not in ('booked', 'in_transit')`) },
    // Cars that have arrived and are not delivered yet: received, ready for delivery, or on hold.
    arrived: { key: 'status', schema: BoolQuery, where: (v) => (v ? sql`${vehicle.status} in ('received', 'ready_for_delivery', 'hold')` : sql`${vehicle.status} not in ('received', 'ready_for_delivery', 'hold')`) },
    // Arrived cars whose PDI is not clear: pending, not recorded, or an issue found (they cannot be delivered yet).
    pdiOpen: {
      key: 'status',
      schema: BoolQuery,
      where: (v) =>
        v
          ? sql`(${vehicle.status} in ('received', 'ready_for_delivery', 'hold') and coalesce(${vehicle.pdiStatus}, 'pending') <> 'done')`
          : sql`not (${vehicle.status} in ('received', 'ready_for_delivery', 'hold') and coalesce(${vehicle.pdiStatus}, 'pending') <> 'done')`,
    },
    // Free stock vs. vehicles already on a live order.
    allocated: { key: 'id', schema: BoolQuery, where: (v) => (v ? liveOrderExists : sql`not ${liveOrderExists}`) },
  },
  // Open stock is the free cars: cars already on an order are left out unless asked for ("On an order", a status, or "Not received yet").
  listDefault: (f) => (f.allocated !== undefined || f.status !== undefined || f.incoming !== undefined || f.arrived !== undefined || f.pdiOpen !== undefined ? undefined : sql`not ${liveOrderExists}`),
  sort: { default: '-createdAt', keys: ['createdAt', 'updatedAt', 'vin', 'modelYear', 'status'] },
  hooks: {
    beforeUpdate: async (ctx, row, patch) => {
      const clash = await findVehicleByIdentifiers(ctx.tx, { vin: patch.vin as string | undefined, engineNo: patch.engineNo as string | null | undefined }, row.id);
      if (clash.length) throw conflict('Another vehicle in the group already has this chassis or engine number');
      if (patch.modelId !== undefined && patch.modelId !== row.modelId) {
        const live = await ctx.tx.salesOrder.findFirst({ where: { vehicleId: row.id, status: { not: 'cancelled' } }, select: { id: true } });
        if (live) throw conflict('The vehicle is on a sales order; release it before changing its model');
        await assertActiveModel(ctx, patch.modelId as number);
      }
      return patch;
    },
    decorate: decorateStock,
  },
};

export const leads = new EntityService(leadEntity);

/**
 * A salesperson tried to enter a customer who is already a social media lead (the customer visited): the social
 * lead becomes Visited, the salesperson is recorded as the one who dealt with the customer (the lead stays with
 * the CRO, who enters the conversion), a follow-up notes the visit, and the CRO is notified.
 */
async function markSocialLeadVisited(ctx: EntityCtx, leadId: number, dealerId: number, said: string) {
  const l = await ctx.tx.lead.findUnique({ where: { id: leadId }, select: { dealershipId: true, branchId: true, status: true } });
  const who = await ctx.tx.user.findUnique({ where: { id: dealerId }, select: { fullName: true } });
  const remarks = `Visited the showroom: dealt with by ${who?.fullName ?? 'a salesperson'} (entered as a walk-in). The customer said: ${said}`;
  await ctx.tx.leadFollowUp.create({ data: { dealershipId: l!.dealershipId, leadId, outcome: 'visited', remarks, createdById: dealerId } });
  await ctx.tx.lead.update({
    where: { id: leadId },
    data: { dealtById: dealerId, dealtAt: new Date(), followUpCount: { increment: 1 }, lastFollowUpAt: new Date(), updatedById: ctx.access.userId },
  });
  if (l!.status !== 'visited') await leads.transition(ctx, leadId, 'visit', remarks, { system: true });
  await ctx.audit({
    entityType: 'sales.lead',
    entityId: leadId,
    action: 'social.visited',
    dealershipId: l!.dealershipId,
    branchId: l!.branchId,
    changes: { dealtBy: who?.fullName ?? null, status: 'visited' },
  });
}

/**
 * The caller's own leads: the list scope for personal figures (dashboard, today, action needed).
 * Someone who also sees other people's leads read-only (the CRO) still gets their own numbers.
 */
export function personalLeads(access: Access) {
  const own = access.hasAny([P.leadsViewAll, P.leadsViewConverted]);
  return own ? leads.viewCondition(access) : and(leads.viewCondition(access), eq(lead.ownerId, access.userId))!;
}
export const orders = new EntityService(salesOrderEntity);
export const deliveries = new EntityService(deliveryEntity);
export const stock = new EntityService(stockVehicleEntity);

// =============================================================================
// Customer documents: vehicle quotations and Paint Protection Film (PPF) forms
// =============================================================================
// Issued from a lead (services/documents.ts); the salesperson and the Assistant Manager correct them
// afterwards; the Manager and the Admin view, download and print them. Who created and who last
// changed each one is on the row, and every change is in its history and the activity log.
const docTrailNames = {
  customerName: { key: 'leadId', source: LEAD_NAME },
  ownerName: { key: 'ownerId', source: USER_NAME },
  createdByName: { key: 'createdById', source: USER_NAME },
  updatedByName: { key: 'updatedById', source: USER_NAME },
};
const docFilters = (t: typeof quotation | typeof ppfForm) => ({
  leadId: { key: 'leadId', schema: IdQuery },
  ownerId: { key: 'ownerId', schema: IdQuery },
  // Issued between two Pakistan calendar days (inclusive).
  createdFrom: { key: 'createdAt', schema: z.iso.date(), where: (v: unknown) => sql`(${t.createdAt} at time zone 'Asia/Karachi')::date >= ${v}::date` },
  createdTo: { key: 'createdAt', schema: z.iso.date(), where: (v: unknown) => sql`(${t.createdAt} at time zone 'Asia/Karachi')::date <= ${v}::date` },
});
/**
 * Test drive done: the day is today unless it was already recorded; not done: no day. Left out of the change:
 * nothing changes.
 */
export function testDriveDates(change: Record<string, unknown>, row: Row | null): Record<string, unknown> {
  if (change.testDriveDone === undefined) return {};
  if (change.testDriveDone === false) return { testDriveOn: null };
  return { testDriveOn: row?.testDriveDone && row.testDriveOn ? row.testDriveOn : pakistanToday() };
}

/** Always two decimals, like every other amount (9500000 -> 9500000.00). */
export const money2 = (x: unknown) => fromPaisa(toPaisa(String(x)));

/**
 * Quotation total = quantity x (price - discount + freight & transit insurance + withholding tax),
 * with the order's discount rules.
 */
export function priceQuotation(data: Record<string, unknown>, before?: Row) {
  // A charge left empty (null) counts as 0 in the total; a patch that clears it overrides the stored value.
  const v = (k: string, d: string) => String((k in data ? data[k] : before?.[k]) ?? d);
  const { totalAmount: net } = priceOrder({ unitPrice: v('unitPrice', '0'), discount: v('discount', '0') }) as { totalAmount: string };
  const quantity = Number(data.quantity ?? before?.quantity ?? 1);
  return { ...data, totalAmount: mulMoney(addMoney(net, v('freightInsurance', '0'), v('withholdingTax', '0'), v('nevLevy', '0'), v('cvt', '0')), quantity) };
}

/**
 * A variant code picked on a quotation: its description becomes the printed variant. Empty clears
 * the code (the variant text stays as typed).
 */
export async function resolveVariant(ctx: EntityCtx, dealershipId: number, code: string | null | undefined) {
  if (!code) return { variantCode: null };
  const v = await ctx.tx.vehicleVariant.findFirst({
    where: { dealershipId, code: code.trim().toUpperCase(), isActive: true },
    select: { code: true, description: true, modelId: true },
  });
  if (!v) throw validationError([{ in: 'body', path: 'variantCode', message: 'Unknown variant code for this dealership' }]);
  return { variantCode: v.code, variant: v.description, ...(v.modelId ? { modelId: v.modelId } : {}) };
}

/**
 * Where the Ref carries the variant code (a format with a Ref prefix, e.g. Hyundai's "HI"), every
 * quotation needs a code once the dealership has codes. Jetour / CSM have neither.
 */
export async function assertVariantCodeGiven(ctx: EntityCtx, dealershipId: number, code: string | null | undefined, modelId?: number) {
  if (code) return;
  const t = await ctx.tx.documentTemplate.findUnique({ where: { dealershipId_kind: { dealershipId, kind: 'quotation' } }, select: { refPrefix: true } });
  // No saved format: Hyundai's built-in format has the "HI" prefix.
  const prefix = t ? t.refPrefix : (await brandOf(ctx, dealershipId)) === 'Hyundai' ? 'HI' : null;
  if (!prefix) return;
  // With a model: only if that model has codes (e.g. none yet for a new model).
  const any = await ctx.tx.vehicleVariant.findFirst({ where: { dealershipId, isActive: true, ...(modelId ? { modelId } : {}) }, select: { id: true } });
  if (any) throw validationError([{ in: 'body', path: 'variantCode', message: 'Choose the variant code (it goes in the Ref), or type the variant under "Other"' }]);
}

export const quotationEntity: EntityConfig = {
  entityType: 'sales.quotation',
  module: 'sales',
  path: 'quotations',
  names: { singular: 'Quotation', plural: 'Quotations' },
  table: quotation,
  schemas: { read: QuotationSchema, update: QuotationUpdate },
  permissions: {
    view: P.quotationsViewAll,
    viewOwn: P.quotationsViewOwn,
    create: P.quotationsCreate,
    update: P.quotationsUpdate,
    updateOwn: P.quotationsUpdateOwn,
  },
  tenant: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'ownerId',
  search: ['quotationNo'],
  // Also by the customer (name, bill-to, phone, email) and the lead (name, phone, PBO).
  searchExtra: (_p, q) => {
    const s = searchOf(q);
    return or(
      sql`${quotation.customerName} ilike ${s.text}`,
      sql`${quotation.billTo} ilike ${s.text}`,
      sql`${quotation.referredBy} ilike ${s.text}`,
      sql`${quotation.customerEmail} ilike ${s.text}`,
      phoneLike(quotation.customerMobile, s),
      leadMatches(quotation.leadId, s),
    )!;
  },
  filters: docFilters(quotation),
  sort: { default: '-createdAt', keys: ['createdAt', 'updatedAt', 'quotationNo', 'validUntil', 'totalAmount'] },
  hooks: {
    // Same price rules as the order (discount within the price and the discount policy); total recomputed.
    beforeUpdate: async (ctx, row, patch) => {
      // The customer is written on a quotation without a lead only (otherwise it is the lead's).
      if (row.leadId) for (const k of ['customerName', 'customerMobile', 'customerEmail']) delete patch[k];
      // A new quotation date moves the valid-until date with it (the same number of days), unless that was changed too.
      if (typeof patch.issuedOn === 'string') {
        const day = (d: unknown) => Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`);
        const was = (row.issuedOn as string | null) ?? new Date(row.createdAt as string | Date).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
        const unchangedValidity = patch.validUntil === undefined || String(patch.validUntil).slice(0, 10) === String(row.validUntil).slice(0, 10);
        if (unchangedValidity && day(patch.issuedOn) !== day(was)) patch.validUntil = new Date(day(row.validUntil) + (day(patch.issuedOn) - day(was))).toISOString().slice(0, 10);
      }
      const requestedModel = patch.modelId as number | undefined;
      if (requestedModel !== undefined && requestedModel !== row.modelId) await assertActiveModel(ctx, requestedModel);
      if (patch.variantCode !== undefined) {
        // As on create: a code, or a typed variant ("Other"), or none when the quoted model has no codes.
        // Removing a code needs a typed variant with it (the old text was the code's description).
        const typed = patch.variant !== undefined ? patch.variant : row.variantCode ? null : row.variant;
        if (!patch.variantCode && !typed) await assertVariantCodeGiven(ctx, row.dealershipId as number, null, (requestedModel ?? row.modelId) as number);
        const edited = patch.variantCode ? patch.variant : undefined;
        Object.assign(patch, await resolveVariant(ctx, row.dealershipId as number, patch.variantCode as string | null));
        // The salesperson may have edited the code's description: keep what they typed.
        // (An unchanged text sent along with a different code is just the old description: the new code's wins.)
        if (typeof edited === 'string' && edited.trim() && (edited !== row.variant || patch.variantCode === row.variantCode)) patch.variant = edited;
        // A picked code belongs to one model: it must be the model asked for.
        if (requestedModel !== undefined && patch.modelId !== undefined && patch.modelId !== requestedModel) {
          throw validationError([{ in: 'body', path: 'variantCode', message: 'This variant code belongs to another model: choose a code of the chosen model, or type the variant under "Other"' }]);
        }
      }
      return ['unitPrice', 'discount', 'quantity', 'freightInsurance', 'withholdingTax', 'nevLevy', 'cvt'].some((k) => patch[k] !== undefined) ? priceQuotation(patch, row) : patch;
    },
    // The lead's customer; a quotation without a lead: the customer written on it.
    decorate: async (ctx, rows) =>
      (await withNames(ctx.tx, rows, { ...docTrailNames, modelName: { key: 'modelId', source: MODEL_NAME } })).map((r, i) => ({
        ...r,
        customerName: r.customerName ?? ((rows[i]!.customerName as string | null) || null),
        // The date printed on it: the one set, or the day it was created (so the edit form shows it).
        issuedOn: (rows[i]!.issuedOn as string | null) ?? new Date(rows[i]!.createdAt as string | Date).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }),
      })),
  },
};

/** PPF total = amount - discount + anything charged above the price + add-ons; the advance cannot exceed it. */
export function pricePpf(data: Record<string, unknown>, before?: Row) {
  const amount = String(data.amount ?? before?.amount ?? '0');
  const discount = String(data.discount ?? before?.discount ?? '0');
  const advancePaid = String(data.advancePaid ?? before?.advancePaid ?? '0');
  const extra = String(data.extraAmount ?? before?.extraAmount ?? '0');
  if (cmpMoney(extra, '0') < 0) throw validationError([{ in: 'body', path: 'extraAmount', message: 'The extra amount cannot be negative' }]);
  if (cmpMoney(extra, '0') > 0 && cmpMoney(discount, '0') > 0) throw validationError([{ in: 'body', path: 'extraAmount', message: 'A voucher has either a discount or an extra amount, not both' }]);
  if (cmpMoney(discount, amount) > 0) throw validationError([{ in: 'body', path: 'discount', message: 'Discount cannot exceed the PPF amount' }]);
  const addOns = ((data.addOns ?? before?.addOns ?? []) as { name: string; amount: string }[]).map((a) => ({ name: a.name, amount: money2(a.amount)! }));
  const totalAmount = addOns.reduce((sum, a) => addMoney(sum, a.amount), addMoney(subMoney(amount, discount), extra));
  if (cmpMoney(advancePaid, totalAmount) > 0) throw validationError([{ in: 'body', path: 'advancePaid', message: 'Advance cannot exceed the total' }]);
  return { ...data, ...(data.addOns === undefined ? {} : { addOns }), totalAmount };
}

/** A listed package is sold at the list price: only the discount or the extra amount changes what is paid. */
export async function assertPpfListPrice(ctx: EntityCtx, f: Record<string, unknown>) {
  let modelId = (f.modelId as number | null | undefined) ?? null;
  if (modelId == null && f.leadId) {
    const l = await ctx.tx.lead.findUnique({ where: { id: f.leadId as number }, select: { interestedModelId: true, salesOrderId: true } });
    const o = l?.salesOrderId ? await ctx.tx.salesOrder.findUnique({ where: { id: l.salesOrderId }, select: { modelId: true } }) : null;
    modelId = Number(o?.modelId ?? l?.interestedModelId ?? 0) || null;
  }
  const model = modelId ? await ctx.tx.vehicleModel.findUnique({ where: { id: modelId }, select: { name: true } }) : null;
  const price = ppfListPrice(model?.name ?? (f.variant as string | null), String(f.coverage), f.protectionPackage as string | null, f.filmBrand as string | null, f.coverageDetails as string | null);
  if (price !== null && cmpMoney(String(f.amount), String(price)) !== 0) {
    throw validationError([{ in: 'body', path: 'amount', message: `The price of this package is fixed at PKR ${price.toLocaleString('en-US')}. Use Discount or Extra above price` }]);
  }
}

/** Which of these users are the PPF team's own login: it runs the bay and does no selling. */
/**
 * The voucher's Sales executive in SQL, as ppfSalesExecutives works it out: the executive it was referred as, the name the
 * PPF team typed (a voucher the PPF team made), else the name of whoever made it. In capitals; '' when unknown.
 */
export const ppfExecutiveSql = sql`upper(trim(case
    when ${ppfForm.referredAsExecutive} and ${ppfForm.referredBy} is not null then ${ppfForm.referredBy}
    when exists (select 1 from core.user_role ur join core.role_permission rp on rp.role_id = ur.role_id join core.permission p on p.id = rp.permission_id
                  where ur.user_id = coalesce(${ppfForm.createdById}, ${ppfForm.ownerId}) and p.code = ${P.ppfSlots})
     and not exists (select 1 from core.user_role ur join core.role_permission rp on rp.role_id = ur.role_id join core.permission p on p.id = rp.permission_id
                  where ur.user_id = coalesce(${ppfForm.createdById}, ${ppfForm.ownerId}) and p.code in (${P.leadsViewAll}, ${P.leadsViewOwn}))
      then coalesce(${ppfForm.salespersonName}, '')
    else coalesce((select u.full_name from core."user" u where u.id = coalesce(${ppfForm.createdById}, ${ppfForm.ownerId})), '')
  end))`;

async function ppfTeamIds(ctx: EntityCtx, userIds: number[]) {
  if (!userIds.length) return new Set<number>();
  const held = await ctx.tx.userRole.findMany({
    where: { userId: { in: userIds } },
    select: { userId: true, role: { select: { rolePermissions: { select: { permission: { select: { code: true } } } } } } },
  });
  const codes = new Map<number, Set<string>>();
  for (const r of held) {
    const set = codes.get(Number(r.userId)) ?? new Set<string>();
    for (const p of r.role.rolePermissions) set.add(p.permission.code);
    codes.set(Number(r.userId), set);
  }
  return new Set([...codes].filter(([, c]) => c.has(P.ppfSlots) && !c.has(P.leadsViewAll) && !c.has(P.leadsViewOwn)).map(([id]) => id));
}

/**
 * Who each PPF voucher names as Sales Executive: the "referred by" name when that is ticked; else whoever created the
 * voucher. A voucher the PPF team made names the salesperson they typed, never the team itself (blank if none).
 */
export async function ppfSalesExecutives(ctx: EntityCtx, vouchers: Row[]) {
  const creatorOf = (v: Row) => Number(v.createdById ?? v.ownerId);
  const ids = [...new Set(vouchers.map(creatorOf))];
  const team = await ppfTeamIds(ctx, ids);
  const users = ids.length ? await ctx.tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, phone: true } }) : [];
  const userOf = new Map(users.map((u) => [Number(u.id), u]));
  return vouchers.map((v) => {
    if (v.referredAsExecutive && v.referredBy) return { name: (v.referredBy as string).toUpperCase(), phone: null, userId: null };
    if (team.has(creatorOf(v))) return { name: ((v.salespersonName as string | null) ?? '').toUpperCase(), phone: null, userId: null };
    const u = userOf.get(creatorOf(v));
    return { name: (u?.fullName ?? '').toUpperCase(), phone: u?.phone ?? null, userId: u ? Number(u.id) : null };
  });
}

/** The names of those who sell PPF (the PPF team's own login does not). */
export async function ppfSalesStaff(ctx: EntityCtx) {
  const held = await ctx.tx.userRole.findMany({ where: { role: { rolePermissions: { some: { permission: { code: P.ppfCreate } } } } }, select: { userId: true } });
  const ids = [...new Set(held.map((r) => Number(r.userId)))];
  const team = await ppfTeamIds(ctx, ids);
  const users = await ctx.tx.user.findMany({ where: { id: { in: ids.filter((id) => !team.has(id)) }, isActive: true }, select: { fullName: true } });
  return [...new Set(users.map((u) => u.fullName.trim().replace(/\s+/g, ' ')))].sort((a, b) => a.localeCompare(b));
}

/** What was received on each voucher after what was paid with it. */
export async function ppfLaterPayments(ctx: EntityCtx, formIds: number[]) {
  const rows = formIds.length ? await ctx.tx.ppfPayment.findMany({ where: { ppfFormId: { in: formIds } }, select: { ppfFormId: true, amount: true } }) : [];
  const sum = new Map<number, string>();
  for (const r of rows) sum.set(Number(r.ppfFormId), addMoney(sum.get(Number(r.ppfFormId)) ?? '0', String(r.amount)));
  return sum;
}

export const ppfFormEntity: EntityConfig = {
  entityType: 'sales.ppf_form',
  module: 'sales',
  path: 'ppf-forms',
  names: { singular: 'PPF form', plural: 'PPF forms' },
  table: ppfForm,
  schemas: { read: PpfFormSchema, update: PpfFormUpdate },
  permissions: {
    view: P.ppfViewAll,
    viewOwn: P.ppfViewOwn,
    create: P.ppfCreate,
    update: P.ppfUpdate,
    updateOwn: P.ppfUpdateOwn,
    // Only the PPF portal (the PPF team; managers and admins hold the same right) deletes a voucher made by mistake.
    delete: P.ppfSlots,
  },
  tenant: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'ownerId',
  search: ['formNo', 'customerName', 'pboNo'],
  // Also by phone, chassis / engine number, and the lead (name, phone, PBO).
  searchExtra: (_p, q) => {
    const s = searchOf(q);
    return or(
      phoneLike(ppfForm.customerMobile, s),
      s.ident ? sql`${ppfForm.chassisNo} ilike ${s.ident} or ${ppfForm.engineNo} ilike ${s.ident}` : undefined,
      leadMatches(ppfForm.leadId, s),
    )!;
  },
  filters: {
    ...docFilters(ppfForm),
    // The Sales executive shown on the list (a login, or a name typed by the PPF team).
    executive: { key: 'salespersonName', schema: z.string().trim().min(1).max(120), where: (v: unknown) => sql`${ppfExecutiveSql} = upper(trim(${v}::text))` },
  },
  // In the order the cars come to the PPF bay (latest bay day first).
  sort: { default: '-startDate', keys: ['createdAt', 'updatedAt', 'formNo', 'startDate', 'installationDate', 'totalAmount'] },
  hooks: {
    // Deleting a voucher frees its PPF bay day (the booking is cancelled); its payments, photos and delivery go with it.
    beforeDelete: async (ctx, row) => {
      const { dropPpfCommission } = await import('./services/ppfCommission');
      await dropPpfCommission(ctx, Number(row.id));
      const slots = await ctx.tx.ppfSlot.findMany({ where: { ppfFormId: row.id as number, cancelledAt: null }, select: { id: true, slotDate: true, dealershipId: true } });
      if (!slots.length) return;
      await ctx.tx.ppfSlot.updateMany({ where: { id: { in: slots.map((s) => s.id) } }, data: { cancelledAt: new Date() } });
      for (const s of slots) {
        await ctx.audit({ entityType: 'sales.ppf_slot', entityId: Number(s.id), action: 'cancel', dealershipId: Number(s.dealershipId), branchId: null, changes: { slotDate: String(s.slotDate).slice(0, 10), reason: `PPF voucher ${row.formNo as string} deleted` } });
      }
    },
    beforeUpdate: async (ctx, row, patch) => {
      // A new bay day (the PPF team): the booking moves, the car's day and the estimated delivery date follow (unless
      // the delivery date was changed by hand in the same edit).
      if ('slotDate' in patch) {
        const asked = patch.slotDate as string | null | undefined;
        delete patch.slotDate;
        // Unchanged (the form sends the day it shows): nothing moves, and no PPF-team right is needed.
        if (asked && asked !== (row.startDate ? String(row.startDate).slice(0, 10) : '')) {
          const { movePpfFormDay } = await import('./services/ppfSlots');
          const moved = await movePpfFormDay(ctx, row, asked);
          if (moved) {
            patch.startDate = asked;
            patch.bayStatus = 'booked';
            const deliveryWas = row.installationDate ? String(row.installationDate).slice(0, 10) : '';
            if (patch.installationDate === undefined || String(patch.installationDate ?? '') === deliveryWas) patch.installationDate = moved.estimateDate;
          }
        }
      }
      // PBO, chassis and engine stay filled in once the lead has a sales order (before, they may be blank).
      const blank = (['pboNo', 'chassisNo', 'engineNo'] as const).filter((k) => k in patch && !patch[k]);
      const owning = blank.length && row.leadId ? await ctx.tx.lead.findUnique({ where: { id: row.leadId as number }, select: { salesOrderId: true } }) : null;
      if (blank.length && owning?.salesOrderId) {
        const names = { pboNo: 'PBO number', chassisNo: 'chassis number', engineNo: 'engine number' };
        throw validationError(blank.map((k) => ({ in: 'body' as const, path: k, message: `Enter the ${names[k]}` })));
      }
      if (patch.extraFields !== undefined) patch.extraFields = Object.fromEntries(Object.entries((patch.extraFields as Record<string, string>) ?? {}).filter(([k, v]) => k.trim() && String(v).trim()));
      if (patch.modelId) await assertActiveModel(ctx, patch.modelId as number);
      // Sales Executive names are kept in capitals.
      for (const k of ['salespersonName', 'referredBy'] as const) if (patch[k]) patch[k] = String(patch[k]).toUpperCase();
      // Checked only when the price or the package changes: an older voucher keeps its price while the rest is edited.
      const repriced =
        (patch.amount !== undefined && cmpMoney(String(patch.amount), String(row.amount)) !== 0) ||
        (['coverage', 'protectionPackage', 'filmBrand'] as const).some((k) => patch[k] !== undefined && String(patch[k] ?? '').toLowerCase() !== String(row[k] ?? '').toLowerCase()) ||
        (patch.coverageDetails !== undefined && ppfLeftOutKey(patch.coverageDetails) !== ppfLeftOutKey(row.coverageDetails));
      if (repriced) await assertPpfListPrice(ctx, { ...row, ...patch });
      if (patch.amount === undefined && patch.discount === undefined && patch.advancePaid === undefined && patch.extraAmount === undefined && patch.addOns === undefined) return patch;
      const priced = pricePpf(patch, row) as Record<string, unknown> & { totalAmount: string };
      // The price cannot drop below what has already been received.
      const later = (await ppfLaterPayments(ctx, [Number(row.id)])).get(Number(row.id)) ?? '0';
      const received = addMoney(String(priced.advancePaid ?? row.advancePaid ?? '0'), later);
      if (cmpMoney(received, priced.totalAmount) > 0) throw validationError([{ in: 'body', path: patch.advancePaid !== undefined ? 'advancePaid' : 'amount', message: `PKR ${Number(received).toLocaleString('en-US')} has already been received on this voucher` }]);
      return priced;
    },
    // A corrected discount or Sales Executive also corrects the commission of a delivered car, while it is unpaid.
    afterUpdate: async (ctx, row) => {
      const { syncPpfCommission } = await import('./services/ppfCommission');
      await syncPpfCommission(ctx, Number(row.id));
    },
    // The customer's name as written on the voucher; older vouchers: the lead's.
    decorate: async (ctx, rows) => {
      const executives = await ppfSalesExecutives(ctx, rows);
      const later = await ppfLaterPayments(ctx, rows.map((r) => Number(r.id)));
      const { ppfCommissionOf } = await import('./services/ppfCommission');
      const commissions = await ppfCommissionOf(ctx, rows);
      const leadIds = rows.flatMap((r) => (r.leadId ? [Number(r.leadId)] : []));
      const leads = leadIds.length ? await ctx.tx.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true, interestedModelId: true, variant: true, preferredColor: true, salesOrderId: true } }) : [];
      // The ordered car wins over the one first asked about, as on the printed voucher.
      const orderIds = leads.flatMap((l) => (l.salesOrderId ? [Number(l.salesOrderId)] : []));
      const orders = orderIds.length ? await ctx.tx.salesOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, modelId: true } }) : [];
      const orderModel = new Map(orders.map((o) => [Number(o.id), o.modelId]));
      const leadOf = new Map(leads.map((l) => [Number(l.id), l]));
      const carried = rows.map((r) => {
        const l = r.leadId ? leadOf.get(Number(r.leadId)) : undefined;
        const carModel = (l?.salesOrderId ? orderModel.get(Number(l.salesOrderId)) : null) ?? l?.interestedModelId;
        return {
          ...r,
          modelId: (r.modelId as number | null) ?? (carModel == null ? null : Number(carModel)),
          variant: (r.variant as string | null) || l?.variant || null,
          color: (r.color as string | null) || l?.preferredColor || null,
        };
      });
      return (await withNames(ctx.tx, carried, { ...docTrailNames, modelName: { key: 'modelId', source: MODEL_NAME } })).map((r, i) => ({
        ...r,
        customerName: (rows[i]!.customerName as string | null) || r.customerName,
        salesExecutiveName: executives[i]!.name || null,
        commissionAmount: commissions[i]!.status ? commissions[i]!.amount : null,
        commissionStatus: commissions[i]!.status,
        commissionEarnedOn: commissions[i]!.status ? commissions[i]!.deliveredOn : null,
        receivedAmount: addMoney(String(rows[i]!.advancePaid ?? '0'), later.get(Number(rows[i]!.id)) ?? '0'),
        balanceAmount: subMoney(String(rows[i]!.totalAmount ?? '0'), addMoney(String(rows[i]!.advancePaid ?? '0'), later.get(Number(rows[i]!.id)) ?? '0')),
      }));
    },
  },
};

// =============================================================================
// Variant codes (Hyundai): picked on quotations; maintained by the AM / Sales Manager
// =============================================================================
export const vehicleVariantEntity: EntityConfig = {
  entityType: 'sales.vehicle_variant',
  module: 'sales',
  path: 'variants',
  names: { singular: 'Variant code', plural: 'Variant codes' },
  table: vehicleVariant,
  schemas: { read: VehicleVariantSchema, create: VehicleVariantCreate, update: VehicleVariantUpdate },
  permissions: { view: P.variantsView, create: P.templatesManage, update: P.templatesManage },
  tenant: { dealershipKey: 'dealershipId' },
  search: ['code', 'description'],
  filters: {
    dealershipId: { key: 'dealershipId', schema: IdQuery },
    modelId: { key: 'modelId', schema: IdQuery },
    isActive: { key: 'isActive', schema: BoolQuery },
  },
  sort: { default: 'code', keys: ['code', 'description', 'updatedAt'] },
  hooks: {
    beforeCreate: async (ctx, data) => {
      await assertVariantCodeFree(ctx, data.dealershipId as number, data.code as string);
      return { ...data, modelId: data.modelId ?? (await detectModel(ctx.tx, await brandOf(ctx, data.dealershipId as number), data.description as string)) };
    },
    beforeUpdate: async (ctx, row, patch) => {
      if (patch.code !== undefined && patch.code !== row.code) await assertVariantCodeFree(ctx, row.dealershipId as number, patch.code as string);
      return patch;
    },
    decorate: (ctx, rows) => withNames(ctx.tx, rows, { modelName: { key: 'modelId', source: MODEL_NAME } }),
  },
};

async function assertVariantCodeFree(ctx: EntityCtx, dealershipId: number, code: string) {
  const dup = await ctx.tx.vehicleVariant.findFirst({ where: { dealershipId, code }, select: { id: true } });
  if (dup) throw conflict(`Variant code ${code} already exists`, { existingId: dup.id });
}
export async function brandOf(ctx: EntityCtx, dealershipId: number) {
  const d = await ctx.tx.dealership.findUnique({ where: { id: dealershipId }, select: { brand: true } });
  return d?.brand ?? '';
}

export const quotations = new EntityService(quotationEntity);
export const variants = new EntityService(vehicleVariantEntity);
export const ppfForms = new EntityService(ppfFormEntity);
