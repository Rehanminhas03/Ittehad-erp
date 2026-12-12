import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { type Customer, type Vehicle, useGetCustomerQuery, useGetVehicleQuery, useUpdateCustomerMutation, useUpdateVehicleMutation } from '@/features/crm/crmApi';
import { P as CRM } from '@/features/crm/permissions';
import { Button, Dialog, Field, Input, Spinner, Textarea } from '@/shared/components/ui';
import { usePermission, useToast } from '@/shared/hooks';
import { apiErrorMessage } from '@/shared/lib';
import { type JobCard, serviceApi, useGetVisitQuery } from '../../serviceApi';

type Form = Record<'fullName' | 'mobile' | 'altPhone' | 'cnic' | 'email' | 'address' | 'city' | 'registrationNo' | 'engineNo' | 'color' | 'modelYear', string>;

const formOf = (c?: Customer, v?: Vehicle): Form => ({
  fullName: c?.fullName ?? '',
  mobile: c?.mobile ?? '',
  altPhone: c?.altPhone ?? '',
  cnic: c?.cnic ?? '',
  email: c?.email ?? '',
  address: c?.address ?? '',
  city: c?.city ?? '',
  registrationNo: v?.registrationNo ?? '',
  engineNo: v?.engineNo ?? '',
  color: v?.color ?? '',
  modelYear: v?.modelYear ? String(v.modelYear) : '',
});

const orNull = (s: string) => s.trim() || null;

/**
 * "Edit customer details" on a job card: the advisor or the service manager corrects or completes the customer's
 * details (name, phone, CNIC, address) and the car's (registration number, engine number, colour, model year) without
 * leaving the job card. Only what changed is saved.
 */
export function EditCustomerDetails({ jobCard }: { jobCard: JobCard }) {
  const perm = usePermission();
  const [open, setOpen] = useState(false);
  const canCustomer = perm.canIn(CRM.customersUpdate, jobCard.dealershipId);
  const canVehicle = perm.canIn(CRM.vehiclesUpdate, jobCard.dealershipId);
  if (jobCard.status === 'cancelled' || (!canCustomer && !canVehicle)) return null;
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Edit customer details
      </Button>
      {open && <EditDialog jobCard={jobCard} canCustomer={canCustomer} canVehicle={canVehicle} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditDialog({ jobCard, canCustomer, canVehicle, onClose }: { jobCard: JobCard; canCustomer: boolean; canVehicle: boolean; onClose: () => void }) {
  const toast = useToast();
  const dispatch = useDispatch();
  const { data: visit } = useGetVisitQuery({ id: jobCard.visitId });
  const { data: customer, isLoading: loadingCustomer } = useGetCustomerQuery({ id: visit?.customerId ?? 0 }, { skip: !visit?.customerId });
  const { data: vehicle, isLoading: loadingVehicle } = useGetVehicleQuery({ id: jobCard.vehicleId });
  const [updateCustomer, { isLoading: savingCustomer }] = useUpdateCustomerMutation();
  const [updateVehicle, { isLoading: savingVehicle }] = useUpdateVehicleMutation();
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = !!visit && !loadingCustomer && !loadingVehicle;
  // The form starts from the records once they are loaded.
  const f = form ?? (ready ? formOf(customer, vehicle) : null);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm({ ...(f as Form), [k]: e.target.value });

  const save = async () => {
    if (!f) return;
    if (canCustomer && customer && (!f.fullName.trim() || !f.mobile.trim())) return setError("Enter the customer's name and mobile number");
    if (f.modelYear && !/^\d{4}$/.test(f.modelYear.trim())) return setError('Model year is 4 digits, like 2025');
    setError(null);
    const was = formOf(customer, vehicle);
    const changed = (k: keyof Form) => f[k].trim() !== was[k].trim();
    try {
      if (canCustomer && customer) {
        const body = Object.fromEntries(
          (['fullName', 'mobile', 'altPhone', 'cnic', 'email', 'address', 'city'] as const).filter(changed).map((k) => [k, k === 'fullName' || k === 'mobile' ? f[k].trim() : orNull(f[k])]),
        );
        if (Object.keys(body).length) await updateCustomer({ id: customer.id, customerUpdate: body }).unwrap();
      }
      if (canVehicle && vehicle) {
        const body = Object.fromEntries(
          (['registrationNo', 'engineNo', 'color', 'modelYear'] as const).filter(changed).map((k) => [k, k === 'modelYear' ? (f.modelYear.trim() ? Number(f.modelYear) : null) : orNull(f[k])]),
        );
        if (Object.keys(body).length) await updateVehicle({ id: vehicle.id, vehicleUpdate: body }).unwrap();
      }
      // The job card and its visit show the customer's name and the car's registration.
      dispatch(serviceApi.util.invalidateTags(['JobCard', 'Visit']));
      toast.success('Customer details saved');
      onClose();
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="Edit customer details"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={savingCustomer || savingVehicle} disabled={!f} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      {!f ? (
        <Spinner className="size-5 text-slate-400" />
      ) : (
        <div className="space-y-5">
          {canCustomer && customer && (
            <fieldset className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-semibold text-slate-900">Customer</legend>
              <Field label="Name" htmlFor="ecd-name" required>
                <Input id="ecd-name" value={f.fullName} onChange={set('fullName')} maxLength={150} />
              </Field>
              <Field label="Mobile" htmlFor="ecd-mobile" required>
                <Input id="ecd-mobile" inputMode="tel" value={f.mobile} onChange={set('mobile')} maxLength={20} />
              </Field>
              <Field label="Other phone" htmlFor="ecd-alt">
                <Input id="ecd-alt" inputMode="tel" value={f.altPhone} onChange={set('altPhone')} maxLength={20} />
              </Field>
              <Field label="CNIC" htmlFor="ecd-cnic" hint="13 digits, like 61101-1234567-1">
                <Input id="ecd-cnic" value={f.cnic} onChange={set('cnic')} maxLength={15} />
              </Field>
              <Field label="Email" htmlFor="ecd-email">
                <Input id="ecd-email" type="email" value={f.email} onChange={set('email')} maxLength={150} />
              </Field>
              <Field label="City" htmlFor="ecd-city">
                <Input id="ecd-city" value={f.city} onChange={set('city')} maxLength={80} />
              </Field>
              <Field label="Address" htmlFor="ecd-address" className="sm:col-span-2">
                <Textarea id="ecd-address" rows={2} value={f.address} onChange={set('address')} maxLength={500} />
              </Field>
            </fieldset>
          )}
          {canVehicle && vehicle && (
            <fieldset className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-semibold text-slate-900">
                Car <span className="font-normal text-slate-500">{vehicle.vin}</span>
              </legend>
              <Field label="Registration no." htmlFor="ecd-reg">
                <Input id="ecd-reg" value={f.registrationNo} onChange={set('registrationNo')} maxLength={20} placeholder="e.g. ABC-123" />
              </Field>
              <Field label="Engine no." htmlFor="ecd-engine">
                <Input id="ecd-engine" value={f.engineNo} onChange={set('engineNo')} maxLength={40} />
              </Field>
              <Field label="Colour" htmlFor="ecd-color">
                <Input id="ecd-color" value={f.color} onChange={set('color')} maxLength={40} />
              </Field>
              <Field label="Model year" htmlFor="ecd-year">
                <Input id="ecd-year" inputMode="numeric" value={f.modelYear} onChange={(e) => setForm({ ...f, modelYear: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
              </Field>
            </fieldset>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      )}
    </Dialog>
  );
}
