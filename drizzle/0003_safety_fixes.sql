DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM tenants WHERE bed_id IS NOT NULL AND status IN ('onboarding','active','notice') GROUP BY bed_id HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Two current tenants share a bed. Move one of them in the app, then run the update again.';
  END IF;
END $$;--> statement-breakpoint
UPDATE payments p SET status = 'rejected' WHERE status = 'verifying' AND invoice_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM payments q WHERE q.invoice_id = p.invoice_id AND q.status = 'verifying' AND (q.paid_at, q.id) < (p.paid_at, p.id));--> statement-breakpoint
UPDATE tenants SET id_number = 'XXXX XXXX ' || right(regexp_replace(id_number, '\D', '', 'g'), 4)
WHERE id_number IS NOT NULL AND btrim(id_number) <> '' AND (id_type ~* 'aadha?ar' OR (coalesce(btrim(id_type), '') = '' AND btrim(id_number) ~ '^\d{4}[ -]?\d{4}[ -]?\d{4}$'));--> statement-breakpoint
CREATE UNIQUE INDEX "payments_one_pending_idx" ON "payments" USING btree ("invoice_id") WHERE status = 'verifying';--> statement-breakpoint
CREATE UNIQUE INDEX "tenants_bed_occupied_idx" ON "tenants" USING btree ("bed_id") WHERE status in ('onboarding', 'active', 'notice');