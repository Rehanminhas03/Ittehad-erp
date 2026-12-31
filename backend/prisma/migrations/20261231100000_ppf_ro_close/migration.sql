-- The PPF team closes the RO once the PPF is done: the salesperson's commission is earned then (no longer at delivery).
ALTER TABLE sales.ppf_form ADD COLUMN IF NOT EXISTS ro_closed_on date;
ALTER TABLE sales.ppf_form ADD COLUMN IF NOT EXISTS ro_closed_at timestamptz;
ALTER TABLE sales.ppf_form ADD COLUMN IF NOT EXISTS ro_closed_by_id bigint;
