-- The PPF team opens a booked day for one more car: a placeholder booking the next voucher for that day takes.
ALTER TABLE "sales"."ppf_slot" ADD COLUMN IF NOT EXISTS "opening" BOOLEAN NOT NULL DEFAULT false;
