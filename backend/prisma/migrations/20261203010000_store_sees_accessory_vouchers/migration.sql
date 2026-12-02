-- The Store Manager and the Storekeeper can look at the accessories vouchers (and who issued them).
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name IN ('Store Manager', 'Storekeeper') AND p.code = 'sales.accessories.view_all'
ON CONFLICT DO NOTHING;
