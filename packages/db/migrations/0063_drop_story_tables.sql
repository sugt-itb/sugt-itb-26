-- Drop the Stories (#616, ADR-0067). Nothing writes or publishes one any more, and production's were
-- backed up before this (#615). Apply this only once the #616 build is live: the build before it
-- still reads `story` for the Role lock whenever it loads `/orang`. The two tables reference each
-- other, so CASCADE is what lets either go first; it takes only the foreign key between them.
DROP TABLE "story" CASCADE;--> statement-breakpoint
DROP TABLE "story_photo" CASCADE;
