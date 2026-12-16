-- The Sales Admin converts any open lead of the dealership for its salesperson (who stays the owner), as the Sales Manager does.
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'Sales Admin' AND p.code = 'sales.leads.convert_any'
ON CONFLICT DO NOTHING;
