-- Paper Participant Feedback comes in through a Feedback Import (#582, ADR-0065). This creates the
-- batch table, adds `source` and `import_id` to participant_feedback, lets a paper row miss a
-- Rating, and widens the Activity Log's CHECK for the two new actions. Every existing row becomes
-- `source = 'link'` through the default and keeps all three Ratings, so the new CHECKs hold on it.
-- Run this before deploying the code: old code reads no NULL Rating until an import has run.
CREATE TABLE "participant_feedback_import" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"participant_type" text NOT NULL,
	"file_name" text NOT NULL,
	"file_sha256" text NOT NULL,
	"row_count" integer NOT NULL,
	"imported_by_person_id" uuid NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "participant_feedback_import_one_per_file" UNIQUE("session_id","file_sha256"),
	CONSTRAINT "participant_feedback_import_participant_type_check" CHECK ("participant_feedback_import"."participant_type" in ('Siswa', 'GTK-MS')),
	CONSTRAINT "participant_feedback_import_row_count_check" CHECK ("participant_feedback_import"."row_count" > 0)
);
--> statement-breakpoint
ALTER TABLE "activity_log" DROP CONSTRAINT "activity_log_action_check";--> statement-breakpoint
ALTER TABLE "participant_feedback" ALTER COLUMN "materials" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "participant_feedback" ALTER COLUMN "instructor" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "participant_feedback" ALTER COLUMN "relevance" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "participant_feedback" ADD COLUMN "source" text DEFAULT 'link' NOT NULL;--> statement-breakpoint
ALTER TABLE "participant_feedback" ADD COLUMN "import_id" uuid;--> statement-breakpoint
ALTER TABLE "participant_feedback_import" ADD CONSTRAINT "participant_feedback_import_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_feedback_import" ADD CONSTRAINT "participant_feedback_import_imported_by_person_id_person_id_fk" FOREIGN KEY ("imported_by_person_id") REFERENCES "public"."person"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_feedback" ADD CONSTRAINT "participant_feedback_import_id_participant_feedback_import_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."participant_feedback_import"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "participant_feedback_import_id_idx" ON "participant_feedback" USING btree ("import_id");--> statement-breakpoint
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_action_check" CHECK ("activity_log"."action" in ('advance_set', 'advance_changed', 'transaction_recorded', 'evidence_uploaded', 'report_filed', 'document_uploaded', 'document_deleted', 'footage_uploaded', 'footage_deleted', 'evidence_deleted', 'transaction_deleted', 'feedback_imported', 'feedback_import_deleted'));--> statement-breakpoint
ALTER TABLE "participant_feedback" ADD CONSTRAINT "participant_feedback_source_check" CHECK ("participant_feedback"."source" in ('link', 'paper'));--> statement-breakpoint
ALTER TABLE "participant_feedback" ADD CONSTRAINT "participant_feedback_import_iff_paper_check" CHECK (("participant_feedback"."source" = 'link') = ("participant_feedback"."import_id" is null));--> statement-breakpoint
ALTER TABLE "participant_feedback" ADD CONSTRAINT "participant_feedback_link_rates_all_check" CHECK ("participant_feedback"."source" = 'paper' or ("participant_feedback"."materials" is not null and "participant_feedback"."instructor" is not null and "participant_feedback"."relevance" is not null));--> statement-breakpoint
ALTER TABLE "participant_feedback" ADD CONSTRAINT "participant_feedback_paper_rates_one_check" CHECK ("participant_feedback"."source" = 'link' or coalesce("participant_feedback"."hands_on_rbl", "participant_feedback"."materials", "participant_feedback"."instructor", "participant_feedback"."relevance") is not null);