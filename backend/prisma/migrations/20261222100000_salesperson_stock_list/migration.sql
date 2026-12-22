-- The salespeople see the stock too, read only: every car received and not delivered yet (who holds it, if anyone),
-- on the Open stock list and in the two stock sheets on the reports page. A permission of its own rather than
-- sales.stock.view, so that they do not get an alert for every car that comes in, and cannot change anything.
INSERT INTO "core"."permission" (code, module, description) VALUES
  ('sales.stock.list', 'sales', 'See the stock list and the stock sheets, read only (salespeople): no stock alerts, no changes')
ON CONFLICT (code) DO NOTHING;
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'Salesperson' AND p.code = 'sales.stock.list'
ON CONFLICT DO NOTHING;
