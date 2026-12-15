-- The Store Manager creates and edits estimates but does not submit them for approval.
DELETE FROM "core"."role_permission" rp
 USING "core"."role" r, "core"."permission" p
 WHERE rp.role_id = r.id AND rp.permission_id = p.id
   AND r.name = 'Store Manager' AND p.code = 'service.estimates.submit';
