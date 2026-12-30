import type {
  AssessmentCompletion,
  AssessmentCluster,
  AssessmentSchool,
  SetAssessmentDatesInput,
} from "@sugt/db/queries";
import { PRETEST_PARTICIPANT_TYPES, STREAMS } from "@sugt/domain";
import type { AssessmentKind, PretestParticipantType, Stream } from "@sugt/domain";

/**
 * **The `/pretest` and `/posttest` grid's pure seam** (tickets #247, #578). Grouping the
 * forty-seven Schools under their Clusters, the name-search filter, and the completion-key helpers
 * — all folded here so the client component (`assessment-editor.tsx`) stays a thin optimistic shell
 * and this logic is unit-testable without a DOM, the same split `dashboard-derive.ts` follows.
 */

/**
 * The four checkbox columns, in render order: STEM·Siswa, STEM·GTK-MS, Research·Siswa,
 * Research·GTK-MS. Derived from the domain consts (`STREAMS × PRETEST_PARTICIPANT_TYPES`) rather
 * than written out, so the grid cannot drift from the vocabulary the CHECK constraints mirror.
 */
export type AssessmentColumn = { stream: Stream; participantType: PretestParticipantType };

export const ASSESSMENT_COLUMNS: readonly AssessmentColumn[] = STREAMS.flatMap((stream) =>
  PRETEST_PARTICIPANT_TYPES.map((participantType) => ({ stream, participantType })),
);

/** The stream's on-screen label — English in code (`Stream`), Indonesian on screen: `Research` → "Riset". */
export const STREAM_DISPLAY = { STEM: "STEM", Research: "Riset" } as const satisfies Record<
  Stream,
  string
>;

/** An assessment kind's on-screen name. */
export const ASSESSMENT_KIND_DISPLAY = {
  pretest: "Pretest",
  posttest: "Posttest",
} as const satisfies Record<AssessmentKind, string>;

/** A column's stable React key — `stream|participantType`, independent of any School. */
export function columnKey(column: AssessmentColumn): string {
  return `${column.stream}|${column.participantType}`;
}

/**
 * One box's key — `schoolId|stream|participantType`. The stable identity a completion is looked up
 * and toggled by; `kind` is not part of it because each screen loads and writes one kind only.
 */
export function completionKey(
  schoolId: string,
  stream: Stream,
  participantType: PretestParticipantType,
): string {
  return `${schoolId}|${stream}|${participantType}`;
}

/** The set of ticked box keys from the completion rows — the client's optimistic base. */
export function completionKeySet(completions: AssessmentCompletion[]): Set<string> {
  return new Set(completions.map((c) => completionKey(c.schoolId, c.stream, c.participantType)));
}

/**
 * What the grid sends when a box is toggled. No `kind`: each route's Server Action fixes its own, so
 * the browser cannot choose which assessment it writes (#578).
 */
export type AssessmentBoxInput = {
  schoolId: string;
  stream: Stream;
  participantType: PretestParticipantType;
  done: boolean;
};

/**
 * What the Ubah tanggal dialog sends: one School's whole list for the page's test. No `kind`, for the
 * same reason.
 */
export type AssessmentDatesInput = Omit<SetAssessmentDatesInput, "kind">;

/** One Cluster with the Schools that survived the search filter, in name order. */
export type AssessmentClusterGroup = {
  id: string;
  name: string;
  schools: AssessmentSchool[];
};

/**
 * Group Schools under their Clusters for rendering, honouring a case-insensitive name-search
 * filter. Clusters keep the order they arrive in (the query sorts them by name); Schools likewise.
 * A Cluster with no matching School after filtering is **dropped**, so the grid collapses to just
 * the Clusters that still have a row — the graceful-collapse the ticket asks for.
 */
export function groupSchoolsByCluster(
  clusters: AssessmentCluster[],
  schools: AssessmentSchool[],
  search: string,
): AssessmentClusterGroup[] {
  const needle = search.trim().toLowerCase();
  const matching = needle ? schools.filter((s) => s.name.toLowerCase().includes(needle)) : schools;

  const byCluster = new Map<string, AssessmentSchool[]>();
  for (const school of matching) {
    const list = byCluster.get(school.clusterId);
    if (list) list.push(school);
    else byCluster.set(school.clusterId, [school]);
  }

  return clusters
    .map((cluster) => ({
      id: cluster.id,
      name: cluster.name,
      schools: byCluster.get(cluster.id) ?? [],
    }))
    .filter((group) => group.schools.length > 0);
}
