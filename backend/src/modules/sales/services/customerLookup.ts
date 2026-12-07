/** Customer lookup for the vouchers: leads and sales orders of the dealership, found by name, phone, CNIC, PBO, chassis… */
import type { EntityCtx } from '../../../entity/types';
import { forbidden } from '../../../lib/errors';
import type { z } from '../../../lib/zod';
import type { CustomerLookupQuery } from '../accessorySchemas';
import { SalesPerm as P } from '../permissions';

const USERS = [P.accessoriesViewOwn, P.accessoriesViewAll, P.accessoriesCreate, P.accessoriesManage, P.ppfCreate, P.ppfViewAll, P.ppfSlots];

export async function lookupCustomers(ctx: EntityCtx, q: z.output<typeof CustomerLookupQuery>) {
  const d = q.dealershipId;
  if (!USERS.some((c) => ctx.access.grantsFor(c).some((g) => g.dealershipId === null || g.dealershipId === d))) throw forbidden('You cannot look up customers here');
  const digits = q.q.replace(/\D/g, '');
  const like = { contains: q.q, mode: 'insensitive' as const };
  const dig = digits.length >= 3 ? { contains: digits } : null;
  const nz = <T>(x: T | false | null): x is T => !!x;

  const orders = await ctx.tx.salesOrder.findMany({
    where: {
      dealershipId: d,
      status: { not: 'cancelled' },
      OR: [
        { customer: { fullName: like } },
        { customer: { mobile: like } },
        dig && { customer: { mobileNormalized: dig } },
        dig && { customer: { cnic: dig } },
        { customer: { cnic: like } },
        { pboNo: like },
        { orderNo: like },
        { vehicle: { vin: like } },
        { vehicle: { engineNo: like } },
      ].filter(nz),
    },
    include: { customer: true, vehicleModel: { select: { name: true } }, vehicle: { select: { vin: true, engineNo: true, color: true } }, salesperson: { select: { fullName: true } }, lead: { select: { referredBy: true } } },
    orderBy: { id: 'desc' },
    take: 15,
  });
  const orderLeads = new Set(orders.map((o) => Number(o.leadId)).filter(Boolean));
  const leads = await ctx.tx.lead.findMany({
    where: {
      dealershipId: d,
      OR: [{ prospectName: like }, { prospectMobile: like }, dig && { prospectMobileNormalized: dig }, { leadNo: like }, { customer: { cnic: like } }, dig && { customer: { cnic: dig } }].filter(nz),
    },
    include: { customer: true, vehicleModel: { select: { name: true } }, owner: { select: { fullName: true } } },
    orderBy: { id: 'desc' },
    take: 25,
  });

  const items = [
    ...orders.map((o) => ({
      key: `order-${o.id}`,
      source: 'order' as const,
      ref: o.orderNo,
      name: o.customer.fullName,
      mobile: o.customer.mobile,
      email: o.customer.email,
      cnic: o.customer.cnic,
      ntn: o.customer.ntn,
      address: o.customer.address,
      pboNo: o.pboNo,
      chassisNo: o.vehicle?.vin ?? null,
      engineNo: o.vehicle?.engineNo ?? null,
      modelId: Number(o.modelId),
      modelName: o.vehicleModel.name,
      variant: o.variant,
      color: o.color ?? o.vehicle?.color ?? null,
      referredBy: o.referredBy ?? o.lead?.referredBy ?? null,
      salespersonName: o.salesperson.fullName,
      status: o.status,
    })),
    ...leads
      .filter((l) => !orderLeads.has(Number(l.id)))
      .map((l) => ({
        key: `lead-${l.id}`,
        source: 'lead' as const,
        ref: l.leadNo,
        name: l.prospectName,
        mobile: l.prospectMobile,
        email: l.email ?? l.customer?.email ?? null,
        cnic: l.customer?.cnic ?? null,
        ntn: l.customer?.ntn ?? null,
        address: l.customer?.address ?? null,
        pboNo: null,
        chassisNo: null,
        engineNo: null,
        modelId: l.interestedModelId === null ? null : Number(l.interestedModelId),
        modelName: l.vehicleModel?.name ?? null,
        variant: l.variant,
        color: l.preferredColor,
        referredBy: l.referredBy,
        salespersonName: l.owner.fullName,
        status: null,
      })),
  ];
  return { items: items.slice(0, 30) };
}
