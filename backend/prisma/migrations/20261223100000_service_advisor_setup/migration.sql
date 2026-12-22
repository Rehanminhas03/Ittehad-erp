-- The Service Advisor edits everything predefined in the service portal too: the service schedules (each periodic
-- service, its charges, the parts it replaces, its work and checks) and the inspection checklist. Until now only
-- the Service Manager could; the advisor could only see them.
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'Service Advisor' AND p.code = 'service.setup.manage'
ON CONFLICT DO NOTHING;
