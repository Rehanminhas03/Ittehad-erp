-- The Sales Admin can mark a car delivered (the hand-over records who did it).
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'Sales Admin' AND p.code = 'sales.deliveries.complete'
ON CONFLICT DO NOTHING;
