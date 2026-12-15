import { useState } from 'react';
import { Button, Input } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { type PurchaseOrder, useUpdatePurchaseOrderMutation } from '../../partsApi';
import { P } from '../../permissions';

/** "United Motors PO no." from the supplier's name, e.g. "United motors (MAIN-SUPPLIER)" gives "United motors PO no.". */
export const supplierPoLabel = (supplierName: string | null | undefined) => `${(supplierName ?? '').split('(')[0]!.trim() || 'Supplier'} PO no.`;

/** The supplier's own PO number on an order: shown, and added or corrected at any stage (it often comes after the order is sent). */
export function SupplierPoNo({ po }: { po: PurchaseOrder }) {
  const perm = usePermission();
  const toast = useToast();
  const [update, { isLoading }] = useUpdatePurchaseOrderMutation();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(po.supplierPoNo ?? '');
  const canEdit = perm.canIn(P.purchaseOrdersUpdate, po.dealershipId, po.branchId) && po.status !== 'cancelled';
  if (!editing)
    return (
      <span className="inline-flex items-center gap-2">
        <span className="font-mono">{po.supplierPoNo ?? '—'}</span>
        {canEdit && (
          <Button size="sm" variant="secondary" onClick={() => { setValue(po.supplierPoNo ?? ''); setEditing(true); }}>
            {po.supplierPoNo ? 'Change' : 'Add'}
          </Button>
        )}
      </span>
    );
  const save = async () => {
    try {
      await update({ id: po.id, purchaseOrderUpdate: { supplierPoNo: value.trim() || null } }).unwrap();
      toast.success(`${supplierPoLabel(po.supplierName)} saved`);
      setEditing(false);
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <Input aria-label={supplierPoLabel(po.supplierName)} value={value} maxLength={60} onChange={(e) => setValue(e.target.value)} className="w-48" />
      <Button size="sm" loading={isLoading} onClick={() => void save()}>
        Save
      </Button>
      <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
        Cancel
      </Button>
    </span>
  );
}
