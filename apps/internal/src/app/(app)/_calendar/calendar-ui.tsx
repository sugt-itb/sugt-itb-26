import type { KalenderEntry } from "-/app/(app)/kalender/kalender-derive";
import Link from "next/link";

/**
 * **The `/kalender` day-events list** — one entry per activity on the selected date: the School's name
 * in bold, then what it is and, for a Session, when. A Session's entry is a link to its page; a test
 * has no page. It is the body of the detail panel — the desktop right-side aside and the mobile bottom
 * drawer render it identically. No hooks, no state.
 */
export function DayEventList({ events }: { events: readonly KalenderEntry[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {events.map((event) => (
        <li
          key={event.key}
          className="min-w-0"
        >
          {event.href === null ? (
            <EntryText event={event} />
          ) : (
            <Link
              href={event.href}
              className="group block rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <EntryText event={event} />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

function EntryText({ event }: { event: KalenderEntry }) {
  return (
    <>
      <p className="font-semibold underline-offset-4 group-hover:underline">{event.schoolName}</p>
      <p className="text-sm text-muted-foreground">{event.label}</p>
      {event.time !== null && (
        <p className="text-sm text-muted-foreground tabular-nums">{event.time}</p>
      )}
    </>
  );
}
