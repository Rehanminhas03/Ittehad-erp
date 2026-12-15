-- The Store Manager creates estimates (with all their details), edits and submits them, issues Jetour accessories
-- vouchers and keeps the accessories price list (adds accessories, changes prices).
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'Store Manager'
   AND p.code IN ('service.estimates.create', 'service.estimates.update', 'service.estimates.submit',
                  'sales.accessories.view_all', 'sales.accessories.create', 'sales.accessories.manage_prices')
ON CONFLICT DO NOTHING;
