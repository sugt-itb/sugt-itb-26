"use client";

import type { AssessmentSchool, SetAssessmentDatesResult } from "@sugt/db/queries";
import { type AssessmentKind, type Stream, STREAMS } from "@sugt/domain";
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
import { Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";

import {
  type DatesDraft,
  datesToSave,
  type DraftDate,
  draftOf,
  emptyRow,
  refusalOf,
  repeatedDates,
  type StreamDatesMap,
} from "./assessment-dates-draft";
import {
  ASSESSMENT_KIND_DISPLAY,
  type AssessmentDatesInput,
  STREAM_DISPLAY,
} from "./assessment-derive";

export type SetDates = (input: AssessmentDatesInput) => Promise<SetAssessmentDatesResult>;

/**
 * **Ubah tanggal** (#628): one School's dates for one test, both Streams at once. Nothing is saved
 * until Simpan, which sends the whole list. Closing any other way discards the edit, and opening
 * always starts from the saved dates. It cannot be closed while a save is running, so it never closes
 * on an edit whose outcome is not known yet.
 */
export function AssessmentDatesDialog({
  school,
  saved,
  kind,
  setDates,
}: {
  school: AssessmentSchool;
  saved: StreamDatesMap;
  kind: AssessmentKind;
  setDates: SetDates;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DatesDraft>(() => draftOf(saved));
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const body = useRef<HTMLDivElement>(null);

  const test = ASSESSMENT_KIND_DISPLAY[kind];
  const blocked = STREAMS.some((stream) => repeatedDates(draft[stream]).size > 0);

  function edit(stream: Stream, change: (rows: DraftDate[], draft: DatesDraft) => DraftDate[]) {
    setDraft((previous) => ({ ...previous, [stream]: change(previous[stream], previous) }));
    setRefusal(null);
  }

  function submit() {
    // A date with only some of its parts filled in reads as "", the same as an empty one. Leaving it out
    // of the save would delete a saved date somebody was halfway through changing, so it stops the save.
    const unfinished = [...(body.current?.querySelectorAll("input") ?? [])].find(
      (input) => input.validity.badInput,
    );
    if (unfinished) {
      setRefusal("Ada tanggal yang belum lengkap. Lengkapi atau hapus, lalu simpan lagi.");
      unfinished.focus();
      return;
    }
    startSaving(async () => {
      try {
        const refused = refusalOf(
          await setDates({ schoolId: school.id, dates: datesToSave(draft) }),
        );
        setRefusal(refused);
        if (refused === null) setOpen(false);
      } catch {
        setRefusal("Isian Anda masih ada di sini. Coba simpan lagi.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (saving) return;
        if (next) {
          setDraft(draftOf(saved));
          setRefusal(null);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={`Ubah tanggal ${test} ${school.name}`}
          >
            Ubah
          </Button>
        }
      />
      <DialogContent
        size="panel"
        closeDisabled={saving}
      >
        <DialogHeader>
          <DialogTitle>Ubah tanggal {test}</DialogTitle>
          <DialogDescription>{school.name}</DialogDescription>
        </DialogHeader>

        <DialogBody ref={body}>
          {refusal !== null && (
            <Alert variant="destructive">
              <AlertTitle>Tanggal gagal disimpan.</AlertTitle>
              <AlertDescription>{refusal}</AlertDescription>
            </Alert>
          )}
          {STREAMS.map((stream) => (
            <StreamDates
              key={stream}
              stream={stream}
              rows={draft[stream]}
              disabled={saving}
              onChange={(id, value) => {
                edit(stream, (rows) => rows.map((row) => (row.id === id ? { id, value } : row)));
              }}
              onAdd={() => {
                edit(stream, (rows, whole) => [...rows, emptyRow(whole)]);
              }}
              onRemove={(id) => {
                edit(stream, (rows) => rows.filter((row) => row.id !== id));
              }}
            />
          ))}
        </DialogBody>

        <DialogFooter>
          <Button
            variant="ghost"
            disabled={saving}
            onClick={() => {
              setOpen(false);
            }}
          >
            Batal
          </Button>
          <Button
            disabled={saving || blocked}
            onClick={submit}
          >
            {saving ? "Menyimpan…" : "Simpan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One Stream's dates: an input and a remove button each, then Tambah tanggal. */
export function StreamDates({
  stream,
  rows,
  disabled,
  onChange,
  onAdd,
  onRemove,
}: {
  stream: Stream;
  rows: DraftDate[];
  disabled: boolean;
  onChange: (id: number, value: string) => void;
  onAdd: () => void;
  onRemove: (id: number) => void;
}) {
  const headingId = useId();
  const add = useRef<HTMLButtonElement>(null);
  const name = STREAM_DISPLAY[stream];
  const repeated = repeatedDates(rows);

  return (
    <section
      aria-labelledby={headingId}
      className="grid justify-items-start gap-2.5"
    >
      <h3
        id={headingId}
        className="font-medium"
      >
        {name}
      </h3>
      {rows.length === 0 && <p className="text-muted-foreground">Belum ada tanggal.</p>}
      {rows.map((row, i) => {
        const errorId = `${headingId}-${row.id}-error`;
        return (
          <div
            key={row.id}
            className="flex flex-wrap items-center gap-2"
          >
            <Input
              type="date"
              // A row starts empty only when Tambah tanggal has just added it.
              autoFocus={row.value === ""}
              aria-label={`Tanggal ${name} ${i + 1}`}
              aria-invalid={repeated.has(row.id)}
              aria-describedby={repeated.has(row.id) ? errorId : undefined}
              className="w-44"
              disabled={disabled}
              value={row.value}
              onChange={(event) => {
                onChange(row.id, event.target.value);
              }}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Hapus tanggal ${name} ${i + 1}`}
              disabled={disabled}
              onClick={() => {
                onRemove(row.id);
                // The button that had focus is about to go.
                add.current?.focus();
              }}
            >
              <Trash2 />
            </Button>
            {repeated.has(row.id) && (
              <p
                id={errorId}
                className="text-sm text-destructive"
              >
                Tanggal ini sudah ada.
              </p>
            )}
          </div>
        );
      })}
      <Button
        ref={add}
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={onAdd}
      >
        <Plus data-icon="inline-start" />
        Tambah tanggal
      </Button>
    </section>
  );
}
