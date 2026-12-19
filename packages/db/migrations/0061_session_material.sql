CREATE TABLE "session_material" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_material_name_check" CHECK ("session_material"."name" = btrim("session_material"."name") and "session_material"."name" <> '')
);
--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "material_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "session_material_name_lower_unique" ON "session_material" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_material_fk" FOREIGN KEY ("material_id") REFERENCES "public"."session_material"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_material_id_idx" ON "session" USING btree ("material_id");--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_material_online_only" CHECK ("session"."mode" = 'online' or "session"."material_id" is null);