-- The workshop's own names for the checks on every scheduled service (all models). Safe to run twice.
UPDATE service.schedule_item_line SET description = 'Engine tuning'          WHERE kind = 'check' AND description = 'Spark plugs: clean';
UPDATE service.schedule_item_line SET description = 'Brake service'          WHERE kind = 'check' AND description IN ('Brakes: inspect', 'Brakes: service');
UPDATE service.schedule_item_line SET description = 'Electrical checkup'     WHERE kind = 'check' AND description = 'Diagnostic inspection';
UPDATE service.schedule_item_line SET description = 'Throttle body clean'    WHERE kind = 'check' AND description = 'Throttle valve: clean';
DELETE FROM service.schedule_item_line WHERE kind = 'check' AND description LIKE 'Leakage check%';

-- A general checkup on every service that has the electrical checkup.
INSERT INTO service.schedule_item_line (schedule_item_id, kind, description, part_no, quantity, sort_order)
SELECT l.schedule_item_id, 'check', 'General checkup', NULL, 1, l.sort_order + 1
  FROM service.schedule_item_line l
 WHERE l.kind = 'check' AND l.description = 'Electrical checkup'
   AND NOT EXISTS (SELECT 1 FROM service.schedule_item_line g WHERE g.schedule_item_id = l.schedule_item_id AND g.description = 'General checkup');
