-- An invoice given to the customer on credit: issued, to be paid later.
ALTER TABLE accounts.invoice ADD COLUMN IF NOT EXISTS on_credit boolean NOT NULL DEFAULT false;
