import { useState } from 'react';
import { karachiToday } from '@/shared/components';
import { Button, Dialog, Field, Input, Select } from '@/shared/components/ui';
import { useToast } from '@/shared/hooks';
import { formatMoney } from '@/shared/lib';
import { PAYMENT_INSTRUMENTS } from '../permissions';
import { type PpfCommissionPayRequest, usePayPpfCommissionMutation } from '../salesApi';
import type { CommissionVoucher } from './ppfCommissionView';

/** Marks one or several commissions of a salesperson as paid: the date, how, and the reference. */
export function PayCommissionDialog({ name, vouchers, onClose, onPaid }: { name: string; vouchers: CommissionVoucher[]; onClose: () => void; onPaid: () => void }) {
  const toast = useToast();
  const [pay, { isLoading }] = usePayPpfCommissionMutation();
  const [f, setF] = useState({ paidOn: karachiToday(), method: 'cash', reference: '' });
  const total = formatMoney(String(vouchers.reduce((n, v) => n + Number(v.commission), 0)));
  // It cannot be paid before the last of these cars was delivered.
  const from = vouchers.map((v) => v.deliveredOn ?? '').sort().at(-1) || undefined;
  const save = async () => {
    try {
      await pay({ ppfCommissionPayRequest: { ids: vouchers.map((v) => v.commissionId!), paidOn: f.paidOn, method: f.method as PpfCommissionPayRequest['method'], reference: f.reference.trim() || null } }).unwrap();
      toast.success(`${total} commission marked paid to ${name}`);
      onPaid();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Mark commission paid — ${name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!f.paidOn} onClick={() => void save()}>
            Mark {total} paid
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto text-sm">
          {vouchers.map((v) => (
            <li key={v.id} className="flex justify-between gap-3 py-1.5">
              <span>
                {v.formNo} <span className="text-slate-500">· {v.customer ?? '—'}</span>
              </span>
              <b className="tabular-nums">{formatMoney(v.commission)}</b>
            </li>
          ))}
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Paid on" htmlFor="pay-commission-on">
            <Input id="pay-commission-on" type="date" min={from} max={karachiToday()} value={f.paidOn} onChange={(e) => setF((s) => ({ ...s, paidOn: e.target.value }))} />
          </Field>
          <Field label="How it was paid" htmlFor="pay-commission-method">
            <Select id="pay-commission-method" value={f.method} onChange={(e) => setF((s) => ({ ...s, method: e.target.value }))}>
              {PAYMENT_INSTRUMENTS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Reference" htmlFor="pay-commission-ref" hint="Cheque or transfer number (optional)">
          <Input id="pay-commission-ref" maxLength={80} value={f.reference} onChange={(e) => setF((s) => ({ ...s, reference: e.target.value }))} />
        </Field>
        <p className="text-xs text-slate-500">Once marked paid, only the System Admin can take it back.</p>
      </div>
    </Dialog>
  );
}
