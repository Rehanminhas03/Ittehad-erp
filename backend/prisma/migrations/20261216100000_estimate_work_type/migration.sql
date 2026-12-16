-- What an estimate is for: General repair, Periodic maintenance, Body shop, or a type the staff typed in.
ALTER TABLE "service"."estimate" ADD COLUMN IF NOT EXISTS "work_type" text;

-- The Store Manager creates estimates: it needs the car models, the variants and the registered cars to fill in the car.
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'Store Manager' AND p.code IN ('master.models.view', 'master.vehicles.view', 'sales.variants.view')
ON CONFLICT DO NOTHING;
