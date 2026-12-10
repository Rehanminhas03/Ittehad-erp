-- The day a car was received at the dealership (typed when it is marked received; empty means the day it was registered).
ALTER TABLE core.vehicle ADD COLUMN IF NOT EXISTS received_on date;
