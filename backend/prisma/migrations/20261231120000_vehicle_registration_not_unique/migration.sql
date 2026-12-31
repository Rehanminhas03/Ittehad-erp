-- Registration numbers are no longer unique: unregistered cars carry "applied for" numbers such as APF26
-- on many cars, and the service portal may record the same number on more than one car.
DROP INDEX IF EXISTS core.vehicle_registration_uq;
CREATE INDEX IF NOT EXISTS vehicle_registration_no_index ON core.vehicle USING btree (registration_no);
