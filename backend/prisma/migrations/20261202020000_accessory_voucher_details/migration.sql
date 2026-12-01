-- Accessories voucher: the customer's CNIC and email, the car's numbers, who referred; window visors installation.
ALTER TABLE "sales"."accessory_voucher"
  ADD COLUMN IF NOT EXISTS "customer_email" TEXT,
  ADD COLUMN IF NOT EXISTS "customer_cnic" TEXT,
  ADD COLUMN IF NOT EXISTS "chassis_no" TEXT,
  ADD COLUMN IF NOT EXISTS "engine_no" TEXT,
  ADD COLUMN IF NOT EXISTS "referred_by" TEXT;
UPDATE "sales"."accessory" SET installation = 2000, updated_at = now() WHERE name ILIKE 'Window Visors%';
