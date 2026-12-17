import {
  feedbackImportsForSession,
  hasGrant,
  type FeedbackImportSummary,
  type Person,
  type SessionDetail,
} from "@sugt/db/queries";

/**
 * **Who sees Impor feedback kertas on Detail Sesi** (#584, ADR-0065), and the batches they see: a
 * Perjadin Editor or an Administrator, on an offline Session. Anyone else gets `null` and the page
 * draws nothing, a Pimpinan included — absent, not disabled. This is the courtesy; the Server Actions
 * and the queries are the enforcement.
 *
 * A function the page awaits rather than an async component, so the page stays one render.
 */
export async function feedbackImportsShownTo(
  person: Person,
  session: Pick<SessionDetail, "id" | "mode">,
): Promise<FeedbackImportSummary[] | null> {
  if (session.mode === "online" || !hasGrant(person, "Perjadin Editor")) return null;
  return feedbackImportsForSession(person, session.id);
}
