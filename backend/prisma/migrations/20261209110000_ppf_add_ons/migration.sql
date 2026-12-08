-- Add-ons sold with a PPF: [{ "name": "...", "amount": "3000.00" }], added to the voucher's total.
ALTER TABLE "sales"."ppf_form" ADD COLUMN "add_ons" JSONB NOT NULL DEFAULT '[]';
