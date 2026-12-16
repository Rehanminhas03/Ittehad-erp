-- The Sales Admin sees every lead of the dealership (as the Sales Manager does), not only converted ones.
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'Sales Admin' AND p.code = 'sales.leads.view_all'
ON CONFLICT DO NOTHING;
