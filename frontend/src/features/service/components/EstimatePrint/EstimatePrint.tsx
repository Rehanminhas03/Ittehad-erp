import { useMemo, useState } from 'react';
import { useGetDealershipQuery } from '@/features/admin/adminApi';
import { PdfDialog, usePdf } from '@/features/sales/documents/DocumentPreview';
import { workshopBrand, type WorkshopBrand } from '@/features/sales/documents/workshopPdf';
import { Button } from '@/shared/components/ui';
import { type Estimate, useListEstimateLinesQuery } from '../../serviceApi';
import { buildEstimatePdf } from './estimatePdf';

/** "View and print estimate": the Repair Estimate as the customer gets it, previewed before it is saved or printed. */
export function EstimatePrint({ estimate, compact }: { estimate: Estimate; /** A small printer icon (in the quotations list). */ compact?: boolean }) {
  const [viewing, setViewing] = useState(false);
  const { data: lines } = useListEstimateLinesQuery({ id: estimate.id }, { skip: !viewing });
  const { data: dealership } = useGetDealershipQuery({ id: estimate.dealershipId }, { skip: !viewing });
  // The dealership's own workshop layout, or the group's plain one.
  const brand: WorkshopBrand = workshopBrand(dealership?.code) ?? {
    name: dealership?.name ?? 'Ittehad Automotive',
    logo: '/logo/Ittehad-logo.png',
    addressLines: [dealership?.address, dealership?.phone && `Tel: ${dealership.phone}`].filter(Boolean) as string[],
    appointmentLine: dealership?.phone ?? '',
  };
  // Memoised: the PDF is drawn again whenever this function changes.
  const build = useMemo(
    () => (viewing && lines && dealership ? () => buildEstimatePdf({ estimate, lines, brand }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewing, lines, dealership, estimate],
  );
  const pdf = usePdf(build);
  const dialog = <PdfDialog open={viewing} onClose={() => setViewing(false)} title={`Quotation ${estimate.estimateNo}`} pdf={pdf} loading={viewing && !pdf} />;
  if (compact)
    return (
      // In a clickable list row: clicks here (and in the preview) do not open the quotation.
      <span onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => setViewing(true)}
          title={`Print the repair estimate ${estimate.estimateNo}`}
          aria-label={`Print the repair estimate ${estimate.estimateNo}`}
          className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-brand-50 hover:text-brand-700"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
            <path d="M6 9V3h12v6" />
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <path d="M6 14h12v7H6z" />
          </svg>
        </button>
        {dialog}
      </span>
    );
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setViewing(true)}>
        View and print quotation
      </Button>
      {dialog}
    </>
  );
}
