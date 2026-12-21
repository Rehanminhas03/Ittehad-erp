-- The System Admin has full access, but the EMI migration granted sales.emi.manage only to the sales roles:
-- the System Admin now sees the EMI orders menu, the customer list and each order's EMI details too.
INSERT INTO "core"."role_permission" (role_id, permission_id)
SELECT r.id, p.id FROM "core"."role" r CROSS JOIN "core"."permission" p
 WHERE r.name = 'System Admin' AND p.code = 'sales.emi.manage'
ON CONFLICT DO NOTHING;
