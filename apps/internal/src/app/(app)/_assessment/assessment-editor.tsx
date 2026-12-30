"use client";

import type {
  AssessmentDate,
  AssessmentEditorData,
  AssessmentSchool,
  SetAssessmentCompletionResult,
} from "@sugt/db/queries";
import { type AssessmentKind, STREAMS } from "@sugt/domain";
import { Checkbox } from "@sugt/ui/components/checkbox";
import { Input } from "@sugt/ui/components/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@sugt/ui/components/table";
import { Fragment, useMemo, useOptimistic, useState, useTransition } from "react";

import { AssessmentDatesDialog, type SetDates } from "./assessment-dates-dialog";
import { datesOf } from "./assessment-dates-draft";
import {
  columnKey,
  completionKey,
  completionKeySet,
  groupSchoolsByCluster,
  ASSESSMENT_COLUMNS,
  STREAM_DISPLAY,
  type AssessmentBoxInput,
  type AssessmentColumn,
} from "./assessment-derive";

/** The School, the four boxes and Tanggal: what a full-width row spans. */
const COLUMN_COUNT = ASSESSMENT_COLUMNS.length + 2;

/**
 * **The `/pretest` and `/posttest` editor grid** — one row per School under its Cluster heading, four
 * checkboxes each (STEM·Siswa, STEM·GTK-MS, Research·Siswa, Research·GTK-MS) and then the School's
 * dates for this test, a name-search box above. Each checkbox writes on its own through the
 * grant-gated Server Action, optimistically, with no bulk save — the same `useOptimistic` +
 * `useTransition` shape as `GrantToggles` on the roster: the box flips at once, and the action's
 * `revalidatePath` of its own route re-reads the true rows so the optimistic set falls back to them. Presence of a completion = ticked; un-ticking removes it.
 *
 * The dates are the opposite: they are edited in a dialog and saved together with its Simpan (#628).
 * Boxes and dates are independent.
 *
 * The page hands it one kind's rows and the route's own two Server Actions, which fix the kind they
 * write (#578). `kind` here only names the test on screen and is never sent.
 */
function AssessmentEditor({
  clusters,
  schools,
  completions,
  dates,
  kind,
  setCompletion,
  setDates,
}: AssessmentEditorData & {
  kind: AssessmentKind;
  setCompletion: (input: AssessmentBoxInput) => Promise<SetAssessmentCompletionResult>;
  setDates: SetDates;
}) {
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, startToggle] = useTransition();

  const base = useMemo(() => completionKeySet(completions), [completions]);
  const [done, setDone] = useOptimistic(base, (state, patch: { key: string; done: boolean }) => {
    const next = new Set(state);
    if (patch.done) next.add(patch.key);
    else next.delete(patch.key);
    return next;
  });

  const groups = useMemo(
    () => groupSchoolsByCluster(clusters, schools, search),
    [clusters, schools, search],
  );

  function toggle(school: AssessmentSchool, column: AssessmentColumn, next: boolean) {
    const key = completionKey(school.id, column.stream, column.participantType);
    startToggle(async () => {
      // Inside the transition so the flip and the pending state are one update, then the action —
      // its `revalidatePath` re-reads the real rows and `useOptimistic` falls back to them.
      setDone({ key, done: next });
      try {
        await setCompletion({
          schoolId: school.id,
          stream: column.stream,
          participantType: column.participantType,
          done: next,
        });
        setError(null);
      } catch {
        // The optimistic set reverts to the server truth when the transition ends without a
        // committed change; surface why nothing moved.
        setError("Gagal menyimpan perubahan. Muat ulang halaman lalu coba lagi.");
      }
    });
  }

  return (
    <div className="flex min-h-full flex-col gap-4 p-4 sm:p-7">
      <Input
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
        placeholder="Cari sekolah…"
        aria-label="Cari sekolah"
        className="h-9 w-full max-w-80"
      />

      {error !== null && <p className="text-sm text-destructive">{error}</p>}

      <Table className="border border-border">
        <TableHeader>
          <TableRow>
            <TableHead>Sekolah</TableHead>
            {ASSESSMENT_COLUMNS.map((column) => (
              <TableHead
                key={columnKey(column)}
                className="text-center whitespace-nowrap"
              >
                {column.stream} · {column.participantType}
              </TableHead>
            ))}
            <TableHead>Tanggal</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={COLUMN_COUNT}
                className="text-center text-sm text-muted-foreground"
              >
                Tidak ada sekolah yang cocok.
              </TableCell>
            </TableRow>
          ) : (
            groups.map((group) => (
              <ClusterGroup
                key={group.id}
                name={group.name}
                schools={group.schools}
                done={done}
                onToggle={toggle}
                dates={dates}
                kind={kind}
                setDates={setDates}
              />
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/** One Cluster's heading row followed by its School rows. */
function ClusterGroup({
  name,
  schools,
  done,
  onToggle,
  dates,
  kind,
  setDates,
}: {
  name: string;
  schools: AssessmentSchool[];
  done: Set<string>;
  onToggle: (school: AssessmentSchool, column: AssessmentColumn, next: boolean) => void;
  dates: AssessmentDate[];
  kind: AssessmentKind;
  setDates: SetDates;
}) {
  return (
    <>
      <TableRow className="bg-muted/50 hover:bg-muted/50">
        <TableCell
          colSpan={COLUMN_COUNT}
          className="font-medium text-muted-foreground"
        >
          {name}
        </TableCell>
      </TableRow>
      {schools.map((school) => (
        <TableRow key={school.id}>
          {/* Wraps, so that Tanggal is on screen beside the sidebar on a laptop. */}
          <TableCell className="min-w-40 font-medium whitespace-normal">{school.name}</TableCell>
          {ASSESSMENT_COLUMNS.map((column) => {
            const key = completionKey(school.id, column.stream, column.participantType);
            return (
              <TableCell
                key={key}
                className="text-center"
              >
                <Checkbox
                  checked={done.has(key)}
                  onCheckedChange={(checked) => {
                    onToggle(school, column, checked === true);
                  }}
                  aria-label={`${school.name} — ${column.stream} · ${column.participantType}`}
                />
              </TableCell>
            );
          })}
          <TableCell>
            <SchoolDates
              school={school}
              dates={dates}
              kind={kind}
              setDates={setDates}
            />
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

/** One School's dates for this test, a line per Stream, and the button that edits them. */
function SchoolDates({
  school,
  dates,
  kind,
  setDates,
}: {
  school: AssessmentSchool;
  dates: AssessmentDate[];
  kind: AssessmentKind;
  setDates: SetDates;
}) {
  const saved = datesOf(dates, school.id);
  return (
    <div className="flex items-center justify-between gap-3">
      <ul className="min-w-36 whitespace-normal tabular-nums">
        {STREAMS.map((stream) => (
          <li key={stream}>
            <span className="text-muted-foreground">{STREAM_DISPLAY[stream]}</span>{" "}
            {saved[stream].length === 0
              ? "—"
              : saved[stream].map((heldOn, i) => (
                  <Fragment key={heldOn}>
                    {i > 0 && ", "}
                    <span className="whitespace-nowrap">{heldOn}</span>
                  </Fragment>
                ))}
          </li>
        ))}
      </ul>
      <AssessmentDatesDialog
        school={school}
        saved={saved}
        kind={kind}
        setDates={setDates}
      />
    </div>
  );
}

export { AssessmentEditor };
