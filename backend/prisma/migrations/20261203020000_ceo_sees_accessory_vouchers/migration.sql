-- The CEO and Management (read-only, all dealerships) can see the Jetour accessories vouchers.
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE (r.name = 'CEO' AND p.code IN ('sales.accessories.view_all', 'sales.accessories.view_own'))
    OR (r.name = 'Management' AND p.code = 'sales.accessories.view_all')
ON CONFLICT DO NOTHING;
