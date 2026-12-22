-- CPR (computerized payment receipt): the day the tax was paid at the bank. received_on stays the day the CPR was received.
ALTER TABLE sales.order_payment ADD COLUMN IF NOT EXISTS paid_on date;
