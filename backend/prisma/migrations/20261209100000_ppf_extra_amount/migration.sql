-- PPF sold above the list price: what the customer pays on top, kept for our record (the voucher prints the total).
ALTER TABLE "sales"."ppf_form" ADD COLUMN "extra_amount" DECIMAL(14,2) NOT NULL DEFAULT 0;
ALTER TABLE "sales"."ppf_form" ADD CONSTRAINT "ppf_extra_amount" CHECK ("extra_amount" >= 0);
