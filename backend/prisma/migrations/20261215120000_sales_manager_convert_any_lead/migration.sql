-- The Sales Manager converts any open lead of the dealership for its salesperson (who stays the owner).
INSERT INTO "core"."permission" (code, module, description) VALUES
  ('sales.leads.convert_any', 'sales', 'Convert any open lead of the dealership on its salesperson''s behalf (Sales Manager); the lead stays with its salesperson')
ON CONFLICT (code) DO NOTHING;
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'Sales Manager' AND p.code = 'sales.leads.convert_any'
ON CONFLICT DO NOTHING;
