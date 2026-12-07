-- PPF voucher: ticked when the "referred by" name is to be shown and printed as the Sales Executive.
ALTER TABLE "sales"."ppf_form" ADD COLUMN IF NOT EXISTS "referred_as_executive" BOOLEAN NOT NULL DEFAULT false;
