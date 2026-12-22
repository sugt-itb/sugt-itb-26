-- /keuangan reads Finance's LPJ workbook instead of the Block B tab of the Pelaporan SSPT spreadsheet
-- (#600, ADR-0066). Tabs are found by name, so the gid goes. The stored row pointed at the old Block B
-- copy, which the new reader cannot read, so it goes too: until an Administrator sets the LPJ copy on
-- /pengaturan, /keuangan says "Sumber data keuangan belum diatur." rather than failing to parse.
-- Run it with the code's deploy: until both are in, the old code selects a gid that is gone, or the new
-- code inserts a row without the gid the old column still requires.
DELETE FROM "keuangan_source";--> statement-breakpoint
ALTER TABLE "keuangan_source" DROP COLUMN "gid";
