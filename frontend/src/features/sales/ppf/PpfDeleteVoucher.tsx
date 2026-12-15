import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Dialog } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { P } from '../permissions';
import { type PpfForm, useDeletePpfFormMutation } from '../salesApi';

/**
 * "Delete voucher": the PPF portal (the PPF team, who hold the bay right) removes a voucher made by mistake. Its bay day is
 * freed and its payments and photos go with it. Asked once more before it is done; the deletion stays in the activity log.
 */
export function PpfDeleteVoucher({ form }: { form: PpfForm }) {
  const perm = usePermission();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [remove, { isLoading }] = useDeletePpfFormMutation();
  if (!perm.canIn(P.ppfSlots, form.dealershipId)) return null;

  const confirm = async () => {
    try {
      await remove({ id: form.id }).unwrap();
      toast.success(`PPF voucher ${form.formNo} deleted`);
      setOpen(false);
      navigate('/sales/ppf-forms', { replace: true });
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <>
      <Button size="sm" variant="danger" onClick={() => setOpen(true)}>
        Delete voucher
      </Button>
      {open && (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title={`Delete PPF voucher ${form.formNo}?`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Keep it
              </Button>
              <Button variant="danger" loading={isLoading} onClick={() => void confirm()}>
                Delete the voucher
              </Button>
            </>
          }
        >
          <div className="space-y-2 text-sm text-slate-700">
            <p>
              The voucher of <b>{form.customerName}</b> is deleted for good. Its PPF bay day is freed, and the payments and photos recorded on it are deleted with it.
            </p>
            <p className="text-slate-500">This cannot be undone. The deletion is kept in the activity log.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}
