-- A discount in rupees on an accessories voucher (besides the percentages).
ALTER TABLE "sales"."accessory_voucher" ADD COLUMN "discount_amount" NUMERIC(14,2) NOT NULL DEFAULT 0;
