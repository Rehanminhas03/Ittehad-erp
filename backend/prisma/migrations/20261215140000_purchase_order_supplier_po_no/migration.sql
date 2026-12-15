-- The supplier's own PO number on a purchase order (e.g. United Motors' PO no.).
ALTER TABLE "parts"."purchase_order" ADD COLUMN IF NOT EXISTS "supplier_po_no" TEXT;
