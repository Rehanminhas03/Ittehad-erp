-- The PPF team picks the variant from the dealership's codes on a voucher or a bay booking.
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'PPF Team' AND p.code = 'sales.variants.view'
ON CONFLICT DO NOTHING;
