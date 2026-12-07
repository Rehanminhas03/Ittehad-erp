-- Commission is tracked from November 2026: the earlier months are settled (received) and not shown.
UPDATE "sales"."commission"
   SET status = 'received', received_on = due_on, received_amount = amount, reference = 'Before tracking started', updated_at = now()
 WHERE earned_on < DATE '2026-11-01' AND status = 'pending';
