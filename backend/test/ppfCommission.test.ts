import { describe, expect, it } from 'vitest';
import { transaction } from '../src/db/client';
import { writeAudit } from '../src/modules/core/audit';
import { ppfCommissionOn } from '../src/modules/sales/ppfCommissionRules';
import { reconcilePpfCommission } from '../src/modules/sales/services/ppfCommission';
import { api, bearer, createDealership, createUser, owner, PPF_CUSTOMER, roleByName, useTestDb } from './helpers';

useTestDb();

type Login = Awaited<ReturnType<typeof createUser>>;
async function staff(roleName: string, dealershipId: number | null): Promise<Login> {
  const u = await createUser();
  await owner.db.userRole.create({ data: { userId: u.user.id, roleId: await roleByName(roleName), dealershipId } });
  return u;
}
async function setup(code = 'JET-ITH') {
  const d = await createDealership(code);
  return {
    d,
    sales: await staff('Salesperson', d.id),
    sales2: await staff('Salesperson', d.id),
    manager: await staff('Sales Manager', d.id),
    dm: await staff('Dealership Manager', d.id),
    accountant: await staff('Accountant', d.id),
    team: await staff('PPF Team', d.id),
    admin: await staff('System Admin', null),
  };
}
type Setup = Awaited<ReturnType<typeof setup>>;

let seq = 0;
/** A voucher issued through the API, paid in full unless said otherwise, its car already received at the bay. */
async function voucher(s: Setup, body: Record<string, unknown> = {}, opts: { by?: Login; paid?: boolean; createdOn?: string } = {}) {
  seq += 1;
  const priced = { amount: '300000', discount: '0', extraAmount: '0', addOns: [], ...body } as { amount: string; discount: string; extraAmount: string; addOns: { amount: string }[] };
  const total = Number(priced.amount) - Number(priced.discount) + Number(priced.extraAmount) + priced.addOns.reduce((n, a) => n + Number(a.amount), 0);
  const res = await api
    .post('/api/sales/ppf-forms/standalone')
    .set(bearer((opts.by ?? s.sales).token))
    .send({ ...PPF_CUSTOMER, dealershipId: s.d.id, customerMobile: `0300${String(1000000 + seq)}`, customerCnic: String(3520100000000 + seq), modelName: 'Test Car', variant: 'Base', color: 'White', pboNo: `PBO-${seq}`, chassisNo: `CHASSIS${seq}`, engineNo: `ENGINE${seq}`, coverage: 'partial', coverageDetails: 'Bonnet', ...priced, advancePaid: opts.paid === false ? '100000' : String(total) });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const created = opts.createdOn ?? '2026-11-05';
  await owner.raw('update sales.ppf_form set created_at = $2::timestamptz, received_on = $3::date where id = $1', [res.body.id, `${created}T10:00:00+05:00`, created]);
  return res.body as { id: number; formNo: string; totalAmount: string };
}
const deliver = (s: Setup, id: number, deliveredOn: string, who = s.team) => api.post('/api/sales/ppf-slots/deliveries').set(bearer(who.token)).send({ ppfFormId: id, deliveredOn });
const list = async (who: Login, month: string) => (await api.get(`/api/sales/ppf-commission?month=${month}`).set(bearer(who.token)).expect(200)).body;
const pay = (who: Login, ids: number[], extra: Record<string, unknown> = {}) => api.post('/api/sales/ppf-commission/pay').set(bearer(who.token)).send({ ids, paidOn: '2026-12-20', method: 'online_transfer', reference: 'TRX-1', ...extra });
const reverse = (who: Login, id: number, reason: string | undefined = 'Paid by mistake') => api.post(`/api/sales/ppf-commission/${id}/reverse`).set(bearer(who.token)).send({ reason });
const record = async (formId: number) => (await owner.db.ppfCommission.findUnique({ where: { ppfFormId: formId } }))!;
const audits = async (id: number) => (await owner.raw<{ action: string; actor_id: number | null; changes: Record<string, unknown> }>(`select action, actor_id, changes from audit.audit_log where entity_type = 'sales.ppf_commission' and entity_id = $1 order by id`, [String(id)])).rows;
/** A delivered voucher with its commission. */
async function earned(s: Setup, deliveredOn = '2026-12-10', body: Record<string, unknown> = {}, opts: { by?: Login } = {}) {
  const v = await voucher(s, body, opts);
  await deliver(s, v.id, deliveredOn).expect(201);
  return { v, c: await record(v.id) };
}
const reconcile = (confirmed: string[] = []) => transaction(owner.db, (tx) => reconcilePpfCommission({ tx, audit: (e) => writeAudit(tx, { actorId: null }, e) }, confirmed));
/** A delivery that predates the commission records: only the delivery itself is on file, as on the live system. */
async function oldDelivery(s: Setup, deliveredOn: string, opts: { logged?: boolean; paid?: boolean; body?: Record<string, unknown> } = {}) {
  const v = await voucher(s, opts.body, { paid: opts.paid });
  await owner.db.ppfDelivery.create({ data: { dealershipId: s.d.id, ppfFormId: v.id, deliveredOn: new Date(`${deliveredOn}T00:00:00Z`), createdById: s.team.user.id } });
  if (opts.logged !== false) await transaction(owner.db, (tx) => writeAudit(tx, { actorId: s.team.user.id }, { entityType: 'sales.ppf_form', entityId: v.id, action: 'car_delivered', dealershipId: s.d.id, branchId: null, changes: { deliveredOn } } as never));
  return v;
}

describe('PPF commission rates', () => {
  const v = (discount: string, extraAmount = '0', addOns: { amount: string }[] = [], amount = '300000') => ({ amount, discount, extraAmount, addOns, totalAmount: String(Number(amount) - Number(discount) + Number(extraAmount) + addOns.reduce((n, a) => n + Number(a.amount), 0)) });
  it('from 1 December 2026: 10,000 without a discount, 8,000 up to 30,000, 6,000 above', () => {
    for (const [discount, amount] of [['0', '10000'], ['1', '8000'], ['20000', '8000'], ['30000', '8000'], ['30000.01', '6000'], ['35000', '6000']] as const) expect(ppfCommissionOn('2026-12-01', v(discount))).toBe(amount);
    expect(ppfCommissionOn('2027-01-15', v('0'))).toBe('10000');
    // Given free: nothing.
    expect(Number(ppfCommissionOn('2026-12-01', v('300000')))).toBe(0);
  });
  it('the extra amount and the add-ons change nothing in December, and still count in November', () => {
    const extras = v('20000', '50000', [{ amount: '15000' }]);
    expect(ppfCommissionOn('2026-12-31', extras)).toBe(ppfCommissionOn('2026-12-31', v('20000')));
    expect(ppfCommissionOn('2026-11-30', extras)).not.toBe(ppfCommissionOn('2026-11-30', v('20000')));
    // The old structure, as before.
    expect(Number(ppfCommissionOn('2026-11-30', v('40000')))).toBe(4000);
  });
});

describe('delivery to the customer', () => {
  it('is refused while the voucher has a balance, and allowed once it is paid in full', async () => {
    const s = await setup();
    const v = await voucher(s, {}, { paid: false });
    const refused = await deliver(s, v.id, '2026-12-10');
    expect(refused.status).toBe(409);
    expect(refused.body.error.message).toBe('Total amount is not paid. PKR 200,000 is still due');
    expect(refused.body.error.details).toMatchObject({ balance: 200000 });
    expect(await owner.db.ppfDelivery.count()).toBe(0);
    expect(await owner.db.ppfCommission.count()).toBe(0);

    await api.post(`/api/sales/ppf-forms/${v.id}/payments`).set(bearer(s.team.token)).send({ amount: 199999, method: 'cash', receivedOn: '2026-12-09' });
    expect((await deliver(s, v.id, '2026-12-10')).status).toBe(409);
    await api.post(`/api/sales/ppf-forms/${v.id}/payments`).set(bearer(s.team.token)).send({ amount: 1, method: 'cash', receivedOn: '2026-12-09' });
    await deliver(s, v.id, '2026-12-10').expect(201);
    const c = await record(v.id);
    expect(c).toMatchObject({ status: 'unpaid', structure: 'new', salespersonId: s.sales.user.id });
    expect(String(c.deliveredOn).slice(0, 10)).toBe('2026-12-10');
    expect((await deliver(s, v.id, '2026-12-11')).status).toBe(409);
    expect(await owner.db.ppfCommission.count()).toBe(1);
  });

  it('decides the month and the rates, whenever the voucher was made', async () => {
    const s = await setup();
    const nov = await earned(s, '2026-11-30', { discount: '40000' });
    const dec = await earned(s, '2026-12-01', { discount: '35000', addOns: [{ name: 'Glass coating', amount: '15000' }] });
    const extra = await earned(s, '2026-12-01', { extraAmount: '25000' });
    expect(Number(extra.c.amount)).toBe(10000);
    expect(Number(nov.c.amount)).toBe(4000);
    expect(Number(dec.c.amount)).toBe(6000);
    expect(Number(dec.v.totalAmount)).toBe(280000); // the voucher's own total still counts the add-ons
    expect(Number(extra.v.totalAmount)).toBe(325000);
    const november = await list(s.accountant, '2026-11');
    expect(november).toMatchObject({ structure: 'old', count: 1 });
    expect(november.people[0].vouchers.map((x: { formNo: string }) => x.formNo)).toEqual([nov.v.formNo]);
    const december = await list(s.accountant, '2026-12');
    expect(december).toMatchObject({ structure: 'new', count: 2, rates: [{ upTo: 0, amount: '10000' }, { upTo: 30000, amount: '8000' }, { upTo: null, amount: '6000' }] });
    expect(december.people[0].vouchers.map((x: { formNo: string }) => x.formNo).sort()).toEqual([dec.v.formNo, extra.v.formNo].sort());
  });
});

describe('marking commission paid', () => {
  it('Accounts, the Sales Manager and the System Admin can; the others cannot', async () => {
    const s = await setup();
    for (const who of [s.accountant, s.manager, s.admin]) {
      const { v, c } = await earned(s);
      await pay(who, [Number(c.id)]).expect(200);
      expect(await record(v.id)).toMatchObject({ status: 'paid', paidMethod: 'online_transfer', paidReference: 'TRX-1', paidById: who.user.id, paidSource: 'individual' });
      expect((await pay(who, [Number(c.id)])).status).toBe(409); // never twice
      expect(await owner.db.ppfCommissionPayment.count({ where: { ppfCommissionId: c.id } })).toBe(1);
    }
    const { v, c } = await earned(s);
    for (const who of [s.sales, s.team, s.dm]) expect((await pay(who, [Number(c.id)])).status).toBe(403);
    expect((await record(v.id)).status).toBe('unpaid');
  });

  it('pays several of a salesperson together: all or none', async () => {
    const s = await setup();
    const a = await earned(s);
    const b = await earned(s, '2026-12-11', { discount: '20000' });
    const other = await earned(s, '2026-12-11', {}, { by: s.sales2 });
    expect((await pay(s.accountant, [a, b, other].map((x) => Number(x.c.id)))).body.error.message).toBe('Pay one salesperson at a time');
    expect((await pay(s.accountant, [Number(a.c.id), 999999])).status).toBe(404);
    expect((await pay(s.accountant, [Number(a.c.id)], { paidOn: '2026-12-09' })).status).toBe(422);
    expect((await pay(s.accountant, [Number(a.c.id)], { paidOn: '2999-01-01' })).status).toBe(422);
    expect(await owner.db.ppfCommissionPayment.count()).toBe(0);

    const done = await pay(s.accountant, [Number(a.c.id), Number(b.c.id)]).expect(200);
    expect(done.body).toMatchObject({ count: 2, total: '18000.00' });
    const rows = await owner.db.ppfCommissionPayment.findMany();
    expect(rows.map((r) => [r.source, r.batchId])).toEqual([['bulk', done.body.batchId], ['bulk', done.body.batchId]]);
    expect((await audits(Number(a.c.id))).map((x) => x.action)).toEqual(['create', 'bulk_paid']);
    const month = await list(s.sales, '2026-12');
    expect(month).toMatchObject({ canPay: false, paidTotal: '18000.00', count: 2 });
    expect(month.people[0].vouchers.every((x: { status: string; canPay: boolean }) => x.status === 'paid' && !x.canPay)).toBe(true);
    // One already paid stops the whole batch.
    const c = await earned(s);
    expect((await pay(s.accountant, [Number(a.c.id), Number(c.c.id)])).status).toBe(409);
    expect((await record(c.v.id)).status).toBe('unpaid');
  });

  it('tells only the salesperson and those who pay', async () => {
    const s = await setup();
    const { c } = await earned(s);
    await owner.raw('delete from core.notification');
    await pay(s.accountant, [Number(c.id)]).expect(200);
    const told = (await owner.raw<{ user_id: number }>('select user_id from core.notification')).rows.map((r) => Number(r.user_id)).sort();
    expect(told).toEqual([s.sales.user.id, s.manager.user.id, s.admin.user.id].map(Number).sort());
  });

  it('two people paying at the same moment record one payment', async () => {
    const s = await setup();
    const { c } = await earned(s);
    const both = await Promise.all([pay(s.accountant, [Number(c.id)]), pay(s.manager, [Number(c.id)])]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await owner.db.ppfCommissionPayment.count()).toBe(1);
  });

  it('is refused while the customer owes money on a car delivered before the rule', async () => {
    const s = await setup();
    const v = await oldDelivery(s, '2026-12-03', { paid: false });
    await reconcile();
    const c = await record(v.id);
    expect(c.status).toBe('unpaid');
    expect((await pay(s.accountant, [Number(c.id)])).body.error.message).toContain('The customer has not paid the full amount');
    const line = (await list(s.accountant, '2026-12')).people[0].vouchers[0];
    expect(line).toMatchObject({ canPay: false, blocked: 'The customer has not paid the full amount' });
  });
});

describe('taking a payment back', () => {
  it('only the System Admin, with a reason; the history keeps both entries', async () => {
    const s = await setup();
    const { v, c } = await earned(s);
    const id = Number(c.id);
    expect((await reverse(s.admin, id)).status).toBe(409); // not paid yet
    await pay(s.accountant, [id]).expect(200);
    for (const who of [s.accountant, s.manager, s.dm, s.sales, s.team]) expect((await reverse(who, id)).status).toBe(403);
    expect((await reverse(s.admin, id, '')).status).toBe(422);
    // The System Admin role given for one dealership only is not the System Admin.
    expect((await reverse(await staff('System Admin', s.d.id), id)).status).toBe(403);
    expect((await record(v.id)).status).toBe('paid');

    await reverse(s.admin, id).expect(200);
    expect(await record(v.id)).toMatchObject({ status: 'unpaid', paidOn: null, paidById: null, paidMethod: null });
    await pay(s.manager, [id], { reference: 'TRX-2' }).expect(200);
    const history = (await api.get(`/api/sales/ppf-commission/${id}/history`).set(bearer(s.accountant.token)).expect(200)).body;
    expect(history.entries.map((e: { action: string; byName: string; reference: string; reason: string | null }) => [e.action, e.byName, e.reference, e.reason])).toEqual([
      ['paid', s.accountant.user.fullName, 'TRX-1', null],
      ['reversed', s.admin.user.fullName, 'TRX-1', 'Paid by mistake'],
      ['paid', s.manager.user.fullName, 'TRX-2', null],
    ]);
    const log = await audits(id);
    expect(log.map((x) => [x.action, x.actor_id])).toEqual([['create', s.team.user.id], ['paid', s.accountant.user.id], ['reversed', s.admin.user.id], ['paid', s.manager.user.id]]);
    expect(log[2]!.changes).toMatchObject({ reason: 'Paid by mistake', formNo: v.formNo });
    // Not even the database owner's normal statements change the history.
    await expect(owner.raw('update sales.ppf_commission_payment set amount = 1')).rejects.toThrow();
    await expect(owner.raw('delete from sales.ppf_commission_payment')).rejects.toThrow();
  });
});

describe('a voucher corrected or deleted after the delivery', () => {
  const patch = (who: Login, id: number, body: Record<string, unknown>) => api.patch(`/api/sales/ppf-forms/${id}`).set(bearer(who.token)).send(body);
  it('changes an unpaid commission, never a paid one', async () => {
    const s = await setup();
    const { v, c } = await earned(s, '2026-12-10', {});
    expect(Number(c.amount)).toBe(10000);
    await patch(s.team, v.id, { discount: '20000', addOns: [{ name: 'Glass coating', amount: '20000' }] }).expect(200);
    expect(Number((await record(v.id)).amount)).toBe(8000);
    await pay(s.accountant, [Number(c.id)]).expect(200);
    await patch(s.team, v.id, { discount: '40000', addOns: [{ name: 'Glass coating', amount: '40000' }] }).expect(200);
    expect(await record(v.id)).toMatchObject({ status: 'paid' });
    expect(Number((await record(v.id)).amount)).toBe(8000);
    expect((await audits(Number(c.id))).map((x) => x.action)).toEqual(['create', 'recalculate', 'paid']);
  });
  it('cannot be deleted once a commission payment was recorded', async () => {
    const s = await setup();
    const free = await earned(s);
    await api.delete(`/api/sales/ppf-forms/${free.v.id}`).set(bearer(s.team.token)).expect((r) => expect(r.status).toBeLessThan(300));
    expect(await owner.db.ppfCommission.count()).toBe(0);
    const { v, c } = await earned(s);
    await pay(s.accountant, [Number(c.id)]).expect(200);
    await reverse(s.admin, Number(c.id)).expect(200);
    expect((await api.delete(`/api/sales/ppf-forms/${v.id}`).set(bearer(s.team.token))).status).toBe(409);
    expect(await owner.db.ppfForm.count()).toBe(1);
  });
});

describe('reconciliation of November 2026', () => {
  it('marks genuine November deliveries paid at the old amount, flags the rest, and repeats without duplicates', async () => {
    const s = await setup();
    const nov = await oldDelivery(s, '2026-11-20', { body: { discount: '40000' } });
    const unlogged = await oldDelivery(s, '2026-11-23', { logged: false, body: { discount: '40000' } });
    const owing = await oldDelivery(s, '2026-11-25', { paid: false });
    const dec = await oldDelivery(s, '2026-12-05');
    const lastYear = await oldDelivery(s, '2025-11-20');
    const undelivered = await voucher(s);
    const waiting = await voucher(s, {}, { paid: false });

    const first = await reconcile();
    expect(first.created).toHaveLength(5);
    expect(first.paid.map((p) => p.formNo)).toEqual([nov.formNo]);
    expect(first.review.map((r) => r.formNo).sort()).toEqual([unlogged.formNo, owing.formNo, undelivered.formNo].sort());
    expect(first.review.map((r) => r.formNo)).not.toContain(waiting.formNo);
    const paid = await record(nov.id);
    expect(paid).toMatchObject({ status: 'paid', structure: 'old', paidSource: 'reconciliation', paidOn: null, paidById: null });
    expect(Number(paid.amount)).toBe(4000);
    for (const v of [unlogged, owing, dec, lastYear]) expect((await record(v.id)).status).toBe('unpaid');
    expect((await record(unlogged.id)).reviewNote).toContain('confirm it');

    const again = await reconcile();
    expect(again).toMatchObject({ created: [], paid: [] });
    expect(await owner.db.ppfCommission.count()).toBe(5);
    expect(await owner.db.ppfCommissionPayment.count()).toBe(1);

    // The owner confirms one; naming a December or undelivered voucher never pays it.
    const named = await reconcile([unlogged.formNo, dec.formNo, undelivered.formNo]);
    expect(named.paid.map((p) => p.formNo)).toEqual([unlogged.formNo]);
    expect(named.review.map((r) => r.formNo)).toEqual(expect.arrayContaining([dec.formNo, undelivered.formNo]));
    expect((await record(dec.id)).status).toBe('unpaid');
    expect((await record(unlogged.id)).reviewNote).toBeNull();

    // Taken back by the System Admin: running it again does not pay it again.
    await reverse(s.admin, Number(paid.id)).expect(200);
    expect((await reconcile([nov.formNo])).paid).toEqual([]);
    expect((await record(nov.id)).status).toBe('unpaid');
  });
});

describe('who sees what', () => {
  it('works for the three dealerships, each kept to its own; salespeople see only theirs', async () => {
    const jet = await setup('JET-ITH');
    const hyd = await setup('HYD-ISB');
    const csm = await setup('CSM-ITH');
    for (const s of [jet, hyd, csm]) {
      const a = await earned(s);
      await earned(s, '2026-12-12', {}, { by: s.sales2 });
      expect(await list(s.accountant, '2026-12')).toMatchObject({ all: true, canPay: true, count: 2, total: '20000.00', unpaidTotal: '20000.00' });
      const own = await list(s.sales, '2026-12');
      expect(own).toMatchObject({ all: false, canPay: false, count: 1 });
      expect(own.people[0].vouchers[0]).toMatchObject({ formNo: a.v.formNo, status: 'unpaid', canPay: false });
      expect((await api.get(`/api/sales/ppf-commission/${(await record(a.v.id)).id}/history`).set(bearer(s.sales2.token))).status).toBe(404);
      await pay(s.accountant, [Number(a.c.id)]).expect(200);
    }
    expect(await list(jet.admin, '2026-12')).toMatchObject({ count: 6, paidTotal: '30000.00', unpaidTotal: '30000.00', owedCount: 3 });
    // Another dealership's Accounts cannot pay it.
    const theirs = await owner.db.ppfCommission.findFirstOrThrow({ where: { dealershipId: hyd.d.id, status: 'unpaid' } });
    expect([403, 404]).toContain((await pay(jet.accountant, [Number(theirs.id)])).status);
    expect((await owner.db.ppfCommission.findUniqueOrThrow({ where: { id: theirs.id } })).status).toBe('unpaid');
  });
});
