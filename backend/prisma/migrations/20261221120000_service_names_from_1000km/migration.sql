-- The 1,000 km visit is the 1st service (it was "Free check-up"), so every later service of those models moves up one:
-- 1st service (1,000 km), 2nd service (5,000 km), 3rd service (10,000 km) ... The cars' own schedules and the job cards
-- (all of them, so that a car's history reads the same everywhere) take the new names; issued invoices are not touched.
DO $$
DECLARE
  m RECORD;
  r RECORD;
  renamed TEXT;
  n INT;
BEGIN
  FOR m IN SELECT DISTINCT model_id AS id FROM service.schedule_item WHERE name = 'Free check-up (1,000 km)' LOOP
    FOR r IN
      SELECT id, name, due_km, (regexp_match(name, '^(\d+)(st|nd|rd|th) service \([\d,]+ km\)$'))[1]::int AS num
        FROM service.schedule_item
       WHERE model_id = m.id AND (name = 'Free check-up (1,000 km)' OR name ~ '^\d+(st|nd|rd|th) service \([\d,]+ km\)$')
    LOOP
      n := coalesce(r.num, 0) + 1;
      renamed := n || CASE WHEN n % 100 IN (11, 12, 13) THEN 'th' WHEN n % 10 = 1 THEN 'st' WHEN n % 10 = 2 THEN 'nd' WHEN n % 10 = 3 THEN 'rd' ELSE 'th' END
                   || ' service (' || trim(to_char(r.due_km, 'FM999,999,999')) || ' km)';

      UPDATE service.schedule_item SET name = renamed, updated_at = now() WHERE id = r.id;
      UPDATE service.vehicle_schedule SET name = renamed WHERE schedule_item_id = r.id AND due_km = r.due_km AND name <> renamed;
      UPDATE service.job_card_line l
         SET description = renamed
        FROM service.job_card j JOIN core.vehicle v ON v.id = j.vehicle_id
       WHERE j.id = l.job_card_id AND v.model_id = m.id AND l.source = 'schedule' AND l.description = r.name;
      -- The advisor's notes for a service start with its name.
      UPDATE service.job_card j
         SET notes = replace(j.notes, r.name || ': ', renamed || ': ')
        FROM core.vehicle v
       WHERE v.id = j.vehicle_id AND v.model_id = m.id AND position(r.name || ': ' IN j.notes) > 0;
    END LOOP;

    -- Job cards that already have such a service show the oil and filter too: the ones still open, and the finished ones
    -- that charged both an engine oil and an oil filter. It takes the status of its service line and comes first in the list.
    INSERT INTO service.job_card_line (dealership_id, job_card_id, kind, description, quantity, unit_price, amount, billable, source, status, done_by_id, done_at, created_at)
    SELECT DISTINCT ON (l.job_card_id) l.dealership_id, l.job_card_id, 'labour', 'Engine oil and filter replace', 1, 0, 0, false, 'schedule', l.status, l.done_by_id, l.done_at, l.created_at - interval '1 millisecond'
      FROM service.job_card_line l
      JOIN service.job_card j ON j.id = l.job_card_id
      JOIN service.schedule_item s ON s.id = l.schedule_item_id AND s.model_id = m.id
     WHERE l.source = 'schedule' AND j.status <> 'cancelled'
       AND EXISTS (SELECT 1 FROM service.schedule_item_line x WHERE x.schedule_item_id = s.id AND x.kind = 'part' AND (x.description ILIKE 'Engine oil: replace%' OR x.description ILIKE 'Oil filter: replace%'))
       AND (j.status IN ('open', 'in_progress') OR (
             EXISTS (SELECT 1 FROM service.job_card_line x WHERE x.job_card_id = j.id AND x.kind IN ('part', 'lubricant') AND x.description ILIKE 'engine oil%')
         AND EXISTS (SELECT 1 FROM service.job_card_line x WHERE x.job_card_id = j.id AND x.kind IN ('part', 'lubricant') AND x.description ILIKE 'oil filter%')))
       AND NOT EXISTS (SELECT 1 FROM service.job_card_line x WHERE x.job_card_id = j.id AND x.description = 'Engine oil and filter replace')
     ORDER BY l.job_card_id, l.id;
  END LOOP;
END $$;

-- Every service that replaces the engine oil or the oil filter says so in what it includes, first in the list.
INSERT INTO service.schedule_item_line (schedule_item_id, kind, description, part_no, quantity, sort_order)
SELECT DISTINCT l.schedule_item_id, 'check', 'Engine oil and filter replace', NULL::text, 1, 0
  FROM service.schedule_item_line l
 WHERE l.kind = 'part' AND (l.description ILIKE 'Engine oil: replace%' OR l.description ILIKE 'Oil filter: replace%')
   AND NOT EXISTS (SELECT 1 FROM service.schedule_item_line x WHERE x.schedule_item_id = l.schedule_item_id AND x.description = 'Engine oil and filter replace');
