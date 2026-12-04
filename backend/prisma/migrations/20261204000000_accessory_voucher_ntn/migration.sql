-- Accessories voucher: the customer's NTN (7 or 8 digits). A voucher carries a CNIC, an NTN, or both.
ALTER TABLE "sales"."accessory_voucher"
  ADD COLUMN IF NOT EXISTS "customer_ntn" TEXT;
