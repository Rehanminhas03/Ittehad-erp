-- Which salesperson gave the car for PPF (typed on the voucher).
ALTER TABLE "sales"."ppf_form" ADD COLUMN IF NOT EXISTS "salesperson_name" TEXT;
