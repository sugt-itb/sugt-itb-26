/**
 * **The Feedback Import template** (#583, ADR-0065): the columns the AI fills from scanned paper
 * Participant Feedback, and the prompt that tells it how. No server import here, so the Detail Sesi
 * dialog (#584) can offer the prompt from the browser; the parser is `./parse.ts`.
 *
 * `apps/internal/public/templat-impor-feedback.xlsx` is these headers in row 1 and nothing else. It
 * was generated once with `write-excel-file` (`writeExcelFile([[...FEEDBACK_IMPORT_HEADERS]])`), and
 * `tests/feedback-import-parse.test.ts` checks its headers still equal this list.
 */

/**
 * The template's 11 headers, in its order. A file may order them freely and add others (a
 * `catatan` column, say), which are ignored; every one of these must be present, the RBL pair too,
 * so one template serves both Tipe Peserta. Matched exactly after trimming, case and all.
 */
export const FEEDBACK_IMPORT_HEADERS = [
  "nama",
  "skor-rbl",
  "komentar-rbl",
  "skor-materi",
  "komentar-materi",
  "skor-narasumber",
  "komentar-narasumber",
  "skor-relevansi",
  "komentar-relevansi",
  "pengetahuan",
  "saran",
] as const;
export type FeedbackImportHeader = (typeof FEEDBACK_IMPORT_HEADERS)[number];

/** Where the template is served from: it holds no data, so a static file. */
export const FEEDBACK_IMPORT_TEMPLATE_PATH = "/templat-impor-feedback.xlsx";

/**
 * **The largest file the import accepts: 1 MB, decimal.** A real file is about 30 KB for 130 rows.
 * Checked in the browser before sending and again by each Server Action.
 *
 * Decimal on purpose: Next's default Server Action body limit is `1mb`, which it reads as 1,048,576
 * bytes, and that limit covers the whole multipart request — the file plus the Session id, the Tipe
 * Peserta and the boundaries. A cap of 1,048,576 would let a file just under it pass the browser's
 * check and then be refused by Next with a 413 before the action runs. 1,000,000 leaves ~48 KB for
 * the rest, so a file the browser accepts always reaches the action, and the limit stays as it is.
 */
export const MAX_FEEDBACK_IMPORT_BYTES = 1_000_000;

/**
 * **The prompt for "Salin prompt AI"**. Rules 3 and 5 are deliberate: a missing name and an
 * ambiguous score must refuse the import so a person checks the scan, rather than silently become
 * an anonymous row or a blank Rating.
 */
export const FEEDBACK_IMPORT_AI_PROMPT = `Baca hasil pindaian lembar feedback peserta (PDF) dan isi ke templat Excel "templat-impor-feedback.xlsx".

Aturan:
1. Isi hanya sheet pertama. Baris 1 adalah judul kolom; jangan ubah, hapus, atau tambah judul kolom berikut: ${FEEDBACK_IMPORT_HEADERS.join(", ")}.
2. Satu lembar feedback = satu baris, mulai dari baris 2. Jangan tambahkan baris rata-rata, total, keterangan, atau catatan kaki.
3. nama: tulis nama persis seperti di lembar. Jika tidak ada nama sama sekali, kosongkan sel — jangan tulis "-", "Tanpa nama", atau sejenisnya.
4. skor-*: tulis satu bilangan bulat 1–10 sesuai kotak yang dicentang. Jika tidak ada yang dicentang, kosongkan sel.
5. Jika jawaban skor meragukan (dua kotak dicentang, coretan, tidak terbaca), tulis apa yang terlihat apa adanya, misalnya "6 & 7", dan jelaskan di kolom "catatan". Jangan menebak.
6. skor-rbl dan komentar-rbl hanya untuk lembar Siswa (pertanyaan "hands-on RBL" atau "pengolahan data RBL"). Untuk lembar GTK/MS, kosongkan.
7. komentar-*, pengetahuan, saran: salin tulisan apa adanya. Kosongkan jika tidak diisi.
8. Boleh menambah kolom "catatan" di paling kanan untuk hal yang perlu dicek manual; kolom ini tidak ikut diimpor.`;
