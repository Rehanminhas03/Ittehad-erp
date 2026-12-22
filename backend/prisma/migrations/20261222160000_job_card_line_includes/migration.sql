-- A periodic service on a job card: what it includes (parts replaced, work, checks), changed for this car only.
-- Empty: the service's own list (Service schedules).
ALTER TABLE service.job_card_line ADD COLUMN IF NOT EXISTS includes jsonb;
