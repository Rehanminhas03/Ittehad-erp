-- The "Dealership observation" the advisor writes on the job card, printed on the repair order.
-- Empty: the standard note (periodic maintenance as per the manual / warranty book is mandatory for a warranty claim).
ALTER TABLE service.job_card ADD COLUMN IF NOT EXISTS dealership_observation text;
