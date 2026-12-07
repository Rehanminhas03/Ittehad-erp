-- PPF voucher: who referred the customer (for the record only; the salesperson stays the one whose voucher it is).
ALTER TABLE "sales"."ppf_form" ADD COLUMN IF NOT EXISTS "referred_by" TEXT;
