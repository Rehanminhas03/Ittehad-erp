-- The booking date given when the lead is converted (default today; an earlier day for an old booking entered late).
-- The sales order raised from the lead is booked on this day.
ALTER TABLE "sales"."lead" ADD COLUMN IF NOT EXISTS "booked_on" DATE;
