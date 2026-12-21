-- The 1st service (1,000 km) lists what it covers: a general inspection and tightening all nuts and bolts.
DO $$
DECLARE
  s RECORD;
BEGIN
  FOR s IN
    SELECT i.id FROM service.schedule_item i
     WHERE i.name = '1st service (1,000 km)'
       AND NOT EXISTS (SELECT 1 FROM service.schedule_item_line x WHERE x.schedule_item_id = i.id AND x.description = 'All nut bolt tightening')
  LOOP
    INSERT INTO service.schedule_item_line (schedule_item_id, kind, description, quantity, sort_order)
    VALUES (s.id, 'check', 'General inspection', 1, 1), (s.id, 'check', 'All nut bolt tightening', 1, 2);

    -- Job cards that already have this service show it too: the open ones, and the finished ones whose notes record the work.
    INSERT INTO service.job_card_line (dealership_id, job_card_id, kind, description, quantity, unit_price, amount, billable, source, status, done_by_id, done_at, created_at)
    SELECT l.dealership_id, l.job_card_id, 'labour', t.description, 1, 0, 0, false, 'schedule', l.status, l.done_by_id, l.done_at, l.created_at + t.n * interval '1 millisecond'
      FROM service.job_card_line l
      JOIN service.job_card j ON j.id = l.job_card_id
     CROSS JOIN (VALUES (1, 'General inspection'), (2, 'All nut bolt tightening')) AS t(n, description)
     WHERE l.schedule_item_id = s.id AND l.source = 'schedule'
       AND (j.status IN ('open', 'in_progress') OR (j.status = 'completed' AND j.notes ILIKE '%nut bolt%'))
       AND NOT EXISTS (SELECT 1 FROM service.job_card_line x WHERE x.job_card_id = j.id AND x.description = t.description);
  END LOOP;
END $$;
