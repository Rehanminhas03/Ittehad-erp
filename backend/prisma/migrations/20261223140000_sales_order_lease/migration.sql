-- A sales order's car can be put "On lease" by the Sales Admin, with the lease holder's name.
ALTER TABLE sales.sales_order ADD COLUMN IF NOT EXISTS on_lease boolean NOT NULL DEFAULT false;
ALTER TABLE sales.sales_order ADD COLUMN IF NOT EXISTS lease_holder text;
