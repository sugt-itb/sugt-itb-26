import type { TimeZone } from "@sugt/domain";
import { sql } from "drizzle-orm";

import { session } from "../schema/delivery";
import { province } from "../schema/reference";

/**
 * A Session's zone as the screen shows it: an **online** Session is always WIB (CONTEXT.md, Session;
 * #283), an offline one is in its School's Province's zone. Reads `session` and `province`, so the
 * enclosing query joins both.
 */
export const sessionTimeZoneExpr = sql<TimeZone>`case when ${session.mode} = 'online' then 'WIB' else ${province.timeZone} end`;
