"use client";

import {
  commitFeedbackImportAction,
  deleteFeedbackImportAction,
  previewFeedbackImportAction,
  type CommitFeedbackImportResult,
  type PreviewFeedbackImportResult,
} from "-/app/(app)/sesi/[id]/feedback-import-actions";
import type { FeedbackImportError } from "-/lib/feedback-import/parse";
import {
  FEEDBACK_IMPORT_AI_PROMPT,
  FEEDBACK_IMPORT_TEMPLATE_PATH,
  MAX_FEEDBACK_IMPORT_BYTES,
} from "-/lib/feedback-import/template";
import { formatWib } from "-/lib/format-wib";
import type {
  FeedbackImportRow,
  FeedbackImportSummary,
  FeedbackParticipantType,
  SessionDetail,
} from "@sugt/db/queries";
import { PERJADIN_DOCUMENT_PARTICIPANT_TYPES } from "@sugt/domain";
import { Alert, AlertDescription, AlertTitle } from "@sugt/ui/components/alert";
import { Button } from "@sugt/ui/components/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@sugt/ui/components/dialog";
import { Input } from "@sugt/ui/components/input";
import { Label } from "@sugt/ui/components/label";
import { LinkButton } from "@sugt/ui/components/link-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sugt/ui/components/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@sugt/ui/components/table";
import { toast } from "@sugt/ui/components/toast";
import { useId, useState, useTransition } from "react";

/**
 * **Impor feedback kertas** (#584, ADR-0065) — what a Perjadin Editor or Administrator sees on an
 * offline Detail Sesi; `feedbackImportsShownTo` decides whether anyone sees it at all.
 *
 * Upload, preview, commit. The file is all or nothing: there is no skipping a bad row and no editing
 * in the app — the uploader fixes the file and chooses it again, and the only correction to an import
 * is deleting it.
 */
export function FeedbackImportPanel({
  sessionId,
  status,
  imports,
}: {
  sessionId: string;
  status: SessionDetail["status"];
  imports: FeedbackImportSummary[];
}) {
  const reasonId = useId();

  async function copyPrompt() {
    await navigator.clipboard.writeText(FEEDBACK_IMPORT_AI_PROMPT);
    toast.add({ title: "Prompt disalin" });
  }

  return (
    <section
      aria-labelledby={`${reasonId}-title`}
      className="flex flex-col gap-3 border-t border-border px-4 py-5 sm:px-7"
    >
      <div>
        <h2
          id={`${reasonId}-title`}
          className="font-heading text-base font-medium"
        >
          Impor feedback kertas
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Feedback peserta dari lembar kertas, disalin AI ke templat Excel lalu diimpor ke sesi ini.
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <LinkButton
          variant="outline"
          href={FEEDBACK_IMPORT_TEMPLATE_PATH}
          download
        >
          Unduh templat
        </LinkButton>
        <Button
          variant="outline"
          onClick={() => {
            void copyPrompt();
          }}
        >
          Salin prompt AI
        </Button>
        {status === "delivered" && <ImportDialog sessionId={sessionId} />}
        {status === "arranged" && (
          <Button
            disabled
            aria-describedby={reasonId}
          >
            Impor file
          </Button>
        )}
      </div>
      {status === "arranged" && (
        <p
          id={reasonId}
          className="text-sm text-muted-foreground"
        >
          Tandai sesi terlaksana dulu.
        </p>
      )}

      {imports.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
          {imports.map((batch) => (
            <li
              key={batch.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{batch.fileName}</p>
                <p className="text-sm text-muted-foreground">
                  {batch.participantType} · {batch.rowCount} tanggapan · {batch.importedByName} ·{" "}
                  <span className="tabular-nums">{formatWib(batch.importedAt)}</span>
                </p>
              </div>
              <DeleteImportDialog
                sessionId={sessionId}
                batch={batch}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** What a refusal from either action reads as. `errors` and `clean` are drawn, not worded. */
const REFUSALS: Record<
  Exclude<
    PreviewFeedbackImportResult["outcome"] | CommitFeedbackImportResult["outcome"],
    "clean" | "errors" | "imported"
  >,
  string
> = {
  "too-large": "File lebih dari 1 MB. File hasil templat biasanya hanya puluhan KB.",
  "duplicate-file": "File ini sudah pernah diimpor ke sesi ini.",
  "session-not-delivered":
    "Sesi ini belum terlaksana atau sudah dibatalkan. Muat ulang halaman untuk melihat keadaannya.",
  "session-online": "Sesi daring tidak punya feedback kertas.",
  "no-rows": "Berkas tidak berisi baris feedback.",
};

type Checked =
  | { state: "none" }
  | { state: "refused"; message: string }
  | { state: "errors"; errors: FeedbackImportError[] }
  | { state: "clean"; rows: FeedbackImportRow[] };

function ImportDialog({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const [participantType, setParticipantType] = useState<FeedbackParticipantType | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState<Checked>({ state: "none" });
  const [pending, startPending] = useTransition();
  const typeId = useId();
  const fileId = useId();

  function reset() {
    setParticipantType(null);
    setFile(null);
    setChecked({ state: "none" });
  }

  function form(): FormData | null {
    if (participantType === null || file === null) return null;
    if (file.size > MAX_FEEDBACK_IMPORT_BYTES) {
      setChecked({ state: "refused", message: REFUSALS["too-large"] });
      return null;
    }
    const data = new FormData();
    data.set("sessionId", sessionId);
    data.set("participantType", participantType);
    data.set("file", file);
    return data;
  }

  function check() {
    const data = form();
    if (data === null) return;
    startPending(async () => {
      const result = await previewFeedbackImportAction(data);
      if (result.outcome === "clean") setChecked({ state: "clean", rows: result.rows });
      else if (result.outcome === "errors") setChecked({ state: "errors", errors: result.errors });
      else setChecked({ state: "refused", message: REFUSALS[result.outcome] });
    });
  }

  function commit() {
    const data = form();
    if (data === null) return;
    startPending(async () => {
      const result = await commitFeedbackImportAction(data);
      if (result.outcome === "imported") {
        setOpen(false);
        reset();
        toast.add({ title: `${result.rowCount} tanggapan diimpor` });
      } else if (result.outcome === "errors") {
        setChecked({ state: "errors", errors: result.errors });
      } else {
        setChecked({ state: "refused", message: REFUSALS[result.outcome] });
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button>Impor file</Button>} />
      <DialogContent
        size="panel"
        closeDisabled={pending}
      >
        <DialogHeader>
          <DialogTitle>Impor feedback kertas</DialogTitle>
          <DialogDescription>
            Pilih Tipe Peserta dan file .xlsx hasil templat, lalu periksa. Kalau ada kesalahan,
            perbaiki filenya di luar aplikasi lalu pilih lagi.
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor={typeId}>Tipe Peserta</Label>
              <Select
                items={Object.fromEntries(PERJADIN_DOCUMENT_PARTICIPANT_TYPES.map((t) => [t, t]))}
                value={participantType}
                onValueChange={(value) => {
                  setParticipantType(value as FeedbackParticipantType | null);
                  setChecked({ state: "none" });
                }}
                disabled={pending}
              >
                <SelectTrigger
                  id={typeId}
                  aria-label="Tipe Peserta"
                  className="w-full"
                >
                  <SelectValue placeholder="Pilih Tipe Peserta" />
                </SelectTrigger>
                <SelectContent>
                  {PERJADIN_DOCUMENT_PARTICIPANT_TYPES.map((type) => (
                    <SelectItem
                      key={type}
                      value={type}
                    >
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={fileId}>File .xlsx (maks. 1 MB)</Label>
              <Input
                id={fileId}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={pending}
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setChecked({ state: "none" });
                }}
              />
            </div>
          </div>

          {checked.state === "refused" && (
            <Alert variant="destructive">
              <AlertTitle>Tidak bisa diimpor</AlertTitle>
              <AlertDescription>{checked.message}</AlertDescription>
            </Alert>
          )}

          {checked.state === "errors" && (
            <Alert variant="destructive">
              <AlertTitle>
                {checked.errors.length} kesalahan — perbaiki file lalu pilih lagi
              </AlertTitle>
              <AlertDescription>
                <ul className="flex flex-col gap-1">
                  {checked.errors.map((error, index) => (
                    <li key={index}>{error.message}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {checked.state === "clean" && (
            <PreviewTable
              rows={checked.rows}
              participantType={participantType}
            />
          )}
        </DialogBody>

        <DialogFooter>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setOpen(false);
              reset();
            }}
          >
            Batal
          </Button>
          {checked.state === "clean" ? (
            <Button
              disabled={pending}
              onClick={commit}
            >
              {pending ? "Mengimpor…" : `Impor ${checked.rows.length} tanggapan`}
            </Button>
          ) : (
            <Button
              disabled={pending || participantType === null || file === null}
              onClick={check}
            >
              {pending ? "Memeriksa…" : "Periksa"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const ASPECT_SHORT = {
  hands_on_rbl: "RBL",
  materials: "Materi",
  instructor: "Narasumber",
  relevance: "Relevansi",
} as const;

/** The rows as they will be stored: blank scores as "—", the written answers clamped. */
function PreviewTable({
  rows,
  participantType,
}: {
  rows: FeedbackImportRow[];
  participantType: FeedbackParticipantType | null;
}) {
  const aspects = (Object.keys(ASPECT_SHORT) as (keyof typeof ASPECT_SHORT)[]).filter(
    (aspect) => aspect !== "hands_on_rbl" || participantType === "Siswa",
  );

  return (
    <div className="grid gap-2">
      <p className="text-sm">
        <span className="font-medium">{rows.length} tanggapan</span> siap diimpor.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nama</TableHead>
            {aspects.map((aspect) => (
              <TableHead
                key={aspect}
                className="text-right"
              >
                {ASPECT_SHORT[aspect]}
              </TableHead>
            ))}
            <TableHead>Komentar</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => {
            const written = [
              ...aspects.map((aspect) => row.comments[aspect]),
              row.answers.knowledgeGain,
              row.answers.suggestions,
            ].filter((text): text is string => text !== null && text !== "");
            return (
              <TableRow key={index}>
                <TableCell className="font-medium">{row.name}</TableCell>
                {aspects.map((aspect) => (
                  <TableCell
                    key={aspect}
                    className="text-right tabular-nums"
                  >
                    {row.ratings[aspect] ?? "—"}
                  </TableCell>
                ))}
                <TableCell className="max-w-64 min-w-40 whitespace-normal">
                  <span className="line-clamp-2 text-muted-foreground">
                    {written.length > 0 ? written.join(" · ") : "—"}
                  </span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function DeleteImportDialog({
  sessionId,
  batch,
}: {
  sessionId: string;
  batch: FeedbackImportSummary;
}) {
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(false);
  const [pending, startPending] = useTransition();

  function remove() {
    startPending(async () => {
      const result = await deleteFeedbackImportAction(sessionId, batch.id);
      if (result.outcome === "deleted") setOpen(false);
      else setGone(true);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) setGone(false);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={`Hapus impor ${batch.fileName}`}
          >
            Hapus
          </Button>
        }
      />
      <DialogContent closeDisabled={pending}>
        <DialogHeader>
          <DialogTitle>Hapus impor ini?</DialogTitle>
          <DialogDescription>
            {batch.rowCount} tanggapan dari file ini akan dihapus dari Feedback.
          </DialogDescription>
        </DialogHeader>
        {gone && (
          <Alert variant="destructive">
            <AlertDescription>
              Impor ini sudah dihapus. Muat ulang halaman untuk melihat keadaannya.
            </AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setOpen(false);
            }}
          >
            Batal
          </Button>
          <Button
            variant="destructive"
            disabled={pending || gone}
            onClick={remove}
          >
            {pending ? "Menghapus…" : "Hapus"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
