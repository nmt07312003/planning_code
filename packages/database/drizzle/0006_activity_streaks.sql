ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "activity_id" varchar(64);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_user_activity_date_idx" ON "tasks" USING btree ("user_id","activity_id","scheduled_date");
