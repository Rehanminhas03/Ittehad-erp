import { useMemo, useState } from 'react';
import { useGetDealershipQuery } from '@/features/admin/adminApi';
import { useGetCustomerQuery, useGetVehicleQuery } from '@/features/crm/crmApi';
import { PdfDialog, usePdf } from '@/features/sales/documents/DocumentPreview';
import { mobileNo, regNo, shortDate, workshopBrand } from '@/features/sales/documents/workshopPdf';
import { Button } from '@/shared/components/ui';
import { usePermission } from '@/shared/hooks';
import { formatNumber } from '@/shared/lib';
import { P } from '../../permissions';
import { type JobCard, useGetVisitQuery, usePreviewCheckInQuery } from '../../serviceApi';
import { buildCsiFormPdf } from './csiFormPdf';

/**
 * "CSI Form" above the Edit button of a job card: the customer satisfaction form (documents/CSI.xlsx) with the customer
 * and the car filled in, to view and print. It is Jetour Ittehad's form, so only its job cards have it.
 */
export function CsiFormButton({ jobCard }: { jobCard: JobCard }) {
  const [open, setOpen] = useState(false);
  // The job card number starts with the dealership's code.
  if (!workshopBrand(jobCard.jobCardNo) || jobCard.status === 'cancelled') return null;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        CSI Form
      </Button>
      {open && <CsiFormViewer jobCard={jobCard} onClose={() => setOpen(false)} />}
    </>
  );
}

function CsiFormViewer({ jobCard, onClose }: { jobCard: JobCard; onClose: () => void }) {
  const perm = usePermission();
  const { data: visit, isLoading: visitLoading } = useGetVisitQuery({ id: jobCard.visitId });
  const { data: customer, isLoading: customerLoading } = useGetCustomerQuery({ id: visit?.customerId ?? 0 }, { skip: !visit });
  const { data: car, isLoading: carLoading } = useGetVehicleQuery({ id: jobCard.vehicleId });
  const { data: dealership, isLoading: dealershipLoading } = useGetDealershipQuery({ id: jobCard.dealershipId });
  // The sales record of the car: the PBO number, the delivery date and who sold it.
  const { data: record, isLoading: recordLoading } = usePreviewCheckInQuery({ vehicleId: jobCard.vehicleId, dealershipId: jobCard.dealershipId }, { skip: !perm.canIn(P.visitsCreate, jobCard.dealershipId) });
  const ready = !visitLoading && !customerLoading && !carLoading && !dealershipLoading && !recordLoading;
  const build = useMemo(() => {
    if (!ready) return null;
    const sale = record?.delivered;
    const bought = sale?.on ?? car?.activatedOn;
    return () =>
      buildCsiFormPdf({
        jobCardNo: jobCard.jobCardNo,
        customerName: customer?.fullName ?? visit?.customerName ?? jobCard.customerName ?? '',
        address: [customer?.address, customer?.city].filter(Boolean).join(', '),
        phone: mobileNo(customer?.altPhone),
        mobile: mobileNo(customer?.mobile),
        email: customer?.email ?? '',
        city: dealership?.city ?? '',
        regNo: regNo(car?.registrationNo ?? jobCard.registrationNo) || (sale?.pboNo ?? ''),
        car: [car?.modelName, car?.variant].filter(Boolean).join(' '),
        modelYear: car?.modelYear ? String(car.modelYear) : '',
        mileage: visit ? `${formatNumber(visit.odometerKm)} km` : '',
        sellingDealer: sale?.soldBy ?? car?.dealerships?.find((x) => x.id === car.soldByDealershipId)?.name ?? '',
        purchaseDate: bought ? shortDate(bought) : '',
      });
  }, [ready, jobCard, visit, customer, car, dealership, record]);
  const pdf = usePdf(build);
  return <PdfDialog open onClose={onClose} title={`CSI form · ${jobCard.jobCardNo}`} pdf={pdf} loading={!pdf} />;
}
