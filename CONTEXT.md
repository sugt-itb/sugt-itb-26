# SUGT — STEM & Research Track

Sekolah Unggul Garuda Transformasi, as delivered by DITSAMA ITB for the STEM & Research Track. Public-facing showcase of the Programme, plus internal tracking of delivery and travel administration.

## Language

Domain terms are English, because the codebase is English. Where a concept is specifically Indonesian and has no English equivalent that means the same thing, the Indonesian word is kept — see **Perjadin**. Website copy is Indonesian; that is a presentation concern and does not change the terms below.

### The programme

**SUGT**:
Sekolah Unggul Garuda Transformasi — the Programme commissioned by Kementerian Pendidikan Tinggi.
_Avoid_: "the event" (SUGT contains many events; it is not one)

**Programme**:
The whole of SUGT across all Tracks, Clusters and Schools, for its full duration.
_Avoid_: event, project, campaign

**Track**:
A subject-matter remit within the Programme, assigned to one organiser. DITSAMA ITB holds exactly one: STEM & Research.
_Avoid_: domain (reserved for web addresses), stream (a Track contains Streams), field, area

**Stream**:
One of the two subject-matter divisions inside the STEM & Research Track: **STEM** and **Research**.
_Avoid_: domain, track, subject, Riset (Indonesian for Research; the codebase is English)

**Kementerian Pendidikan Tinggi**:
The ministry that commissioned the Programme and appointed the organisers.

**DITSAMA ITB**:
Direktorat Persiapan Bersama ITB — the organiser appointed to deliver the STEM & Research Track.

### Delivery

**School**:
A participating school receiving teaching under the Programme. Around 47, and the set is fixed.

**Province**:
The Indonesian province a School sits in. Nothing is organised by Province — it is not a Cluster and does not group anything — but the number of them the Programme reaches is one of the figures the public site leads with, and it is what says which Time Zone a School keeps.
_Avoid_: region, area, location

**Time Zone**:
Which of Indonesia's three — **WIB**, **WITA** or **WIT** — a School keeps. A Province sits wholly in one, so a School's is its Province's and is never stated separately. It is what makes a Session's start time mean something: 09:00 at a Papua School is not 09:00 to the professor reading the screen in Bandung.
_Avoid_: timezone (one word), offset, UTC offset, region

**Kabupaten/Kota**:
The regency or city a School sits in, one level below the Province. Kept in Indonesian because the level covers both a _kabupaten_ and a _kota_ and no single English word means the same thing.
_Avoid_: city (a Kabupaten is not one), regency (a Kota is not one), district, municipality

**Cluster**:
A group of Schools sharing one Topic. Broadly regional, but not tightly so — one Cluster reaches from Kalimantan to Papua Barat Daya, so a Cluster is never a plausible single journey. There are four, and they are allocated and fixed.
_Avoid_: region (the Cluster is the unit; the island groups a spreadsheet may show are not a level the Programme is organised by)

**Sub-Cluster**:
A set of Schools inside one Cluster close enough to each other that any of them can share a journey. It bounds which Schools one Perjadin may combine. A Sub-Cluster may be covered by one Perjadin or by several, on the same dates or different ones ([ADR-0043](./docs/adr/0043-a-sub-cluster-may-be-covered-by-several-perjadins.md)) — a Cluster is never a plausible single journey, and a Sub-Cluster is the most one journey can combine. Unlike the Cluster, it is not allocated to DITSAMA by anyone — it is DITSAMA's own judgement about what is near what, and so it is the one piece of reference data the tool lets Staff correct. The team says _Kelompok Sekolah_; "Sub-Cluster" says the same thing and says its relationship to the Cluster as it does so.
_Avoid_: Group (reserved for the travelling party — a Sub-Cluster is Schools, a Group is people), cluster (unqualified — it names the level above), region, area, zone (reserved against time)

**Topic**:
The subject matter assigned to a Cluster. Each Cluster carries a different one. Allocated, and fixed.

**Problem**:
The specific challenge a Cluster is directed to solve, drawn from its Topic. Both Streams work the same Problem from their own angle.
_Avoid_: challenge, case, brief

**Class**:
A cohort at one School receiving teaching under the Programme. Each School has three, and each is taught in both Streams.
_Avoid_: group (reserved for the travelling party), cohort, batch

**GTK Class**:
The School's teachers and education personnel — Guru dan Tenaga Kependidikan.
_Avoid_: teacher class, staff class (Staff means DITSAMA ITB employees)

**MS Class**:
The School's management — Manajemen Sekolah.
_Avoid_: leadership class, principal class

**Student Class**:
The School's participating students. One per School — the cohort is never divided by Stream; like the others, it receives both.

**Project Team**:
A small set of students within the Student Class who produce one Final Project together. Divided arbitrarily; a School may have anywhere from ten to thirty.
_Avoid_: group (reserved for the travelling party), sub-group, team, squad

**Session**:
A single teaching occasion at one School — one date, one start time, one mode. Its start time is local to the School, in the School's Time Zone for an **offline** Session; an **online** Session is always **WIB** nationally ([#283](https://github.com/mafiefa02/sugt/issues/283)), since a third-party LMS with a WIB Zoom host runs online delivery. Comes into existence when it is arranged, not before. The team says _Sesi_; it translates cleanly. **No Session carries a Stream** — the material taught is a combination of both **Streams**, not one ([ADR-0038](./docs/adr/0038-offline-sessions-carry-no-stream-and-parallel-rooms-are-one-session.md) for offline, [ADR-0034](./docs/adr/0034-online-sessions-are-no-longer-single-stream.md) for online). An **offline** Session may come several to one Perjadin, each on its own date and time ([ADR-0019](./docs/adr/0019-offline-sessions-carry-a-stream-and-a-school-gets-many-per-trip.md)), taught by a set of that Perjadin's Teaching Team in parallel rooms — the rooms are **one** Session, never one each — and records the **Pimpinan** who attended it ([ADR-0056](./docs/adr/0056-a-pimpinan-is-recorded-per-session.md)). An **online** Session (a School still has six) carries **no Stream and no PIC** ([ADR-0034](./docs/adr/0034-online-sessions-are-no-longer-single-stream.md), [ADR-0035](./docs/adr/0035-online-sessions-track-no-pic-and-file-no-session-record.md)) — a School may hold **several on one day**, even at one start time ([ADR-0058](./docs/adr/0058-a-school-may-hold-several-online-sessions-on-one-day.md)) — and produces **no Session Record**. An online Session is **recorded after it happened** — logged `delivered` in one step, not arranged then marked ([ADR-0036](./docs/adr/0036-online-sessions-carry-two-cohort-named-pengajar-and-are-recorded-delivered.md)), since a third-party LMS runs delivery — carries **no Peserta**, and names **two cohort-named Narasumber**, one for the Siswa cohort and one for GTK-MS. A School receives **two** offline Sessions and six online — **eight** in all ([#195](https://github.com/mafiefa02/sugt/issues/195), down from four offline). The **"Sesi 1/2/…"** a Session shows is not cosmetic and not a stored ordinal: it is the Session's **per-School, per-mode date rank** — order a School's live Sessions of one mode by `(held_on, starts_at)` and the earliest is Sesi 1 — computed on the fly, cancelled Sessions skipped, independent of any calendar window ([ADR-0027](./docs/adr/0027-a-sessions-sesi-is-its-per-school-date-rank.md)). **An offline Session lasts 2h15m** ([#582](https://github.com/sugt-itb/sugt-itb-26/issues/582)); it records no end time, so the length is a programme fact rather than a stored one.
_Avoid_: visit, teaching, meeting, class (a Session is an occurrence; a Class is people)

**Session Material**:
What an **online Session** taught, shown as _Materi_ ([#592](https://github.com/sugt-itb/sugt-itb-26/issues/592)). It is picked from **one shared list** for every School and Cluster, not one list per Cluster: a third-party LMS runs online delivery and teaches the same material everywhere. An online Session has **at most one** Materi and may have none; an offline Session never carries one. Names are unique regardless of case. A Session points at its Materi rather than copying the name, so renaming one renames it on every Session that uses it, and one in use cannot be deleted.
_Avoid_: Topic, Topik (the **Topic** is the Cluster's fixed subject), subject, module

**Pretest**:
An assessment **administered** to a cohort at a School before the Programme's teaching — tracked per **(School × Stream × participant-type)** as a yes/no about whether it happened, never the scores or how the cohort did ([ADR-0031](./docs/adr/0031-pretest-posttest-completion-is-tracked-as-delivery-not-outcomes.md)). It is **delivery, not outcome** ([ADR-0009](./docs/adr/0009-the-tool-tracks-delivery-not-outcomes.md)): the tool records that the Pretest was given, and stores no result. The `Siswa`/`GTK-MS` participant-types it is tracked against are a **column-value set, not glossary terms** — the same footing as the transaction participant types.
_Avoid_: score, result, mark (a Pretest completion is that it happened, not how it went)

**Posttest**:
The counterpart to a **Pretest**, administered after the teaching, on the same grain and the same delivery-not-outcome footing. Its completions share the `assessment_completion` table (`kind = 'posttest'`), and a **Daring Editor** enters them on `/posttest` (ADR-0031).

**Kegiatan terlaksana**:
How much of the Programme a **School** has done: its delivered **Sessions**, plus one unit each for its **Pretest** and **Posttest**, out of 10 ([ADR-0031](./docs/adr/0031-pretest-posttest-completion-is-tracked-as-delivery-not-outcomes.md)). A unit is all-or-nothing: it counts only once all four of that kind's boxes are ticked. The internal tool measures progress by it, per School and across the Programme, and the School figures add up to the Programme's ([#540](https://github.com/sugt-itb/sugt-itb-26/issues/540)). The public site does not use it: it counts delivered **Sessions** out of eight.
_Avoid_: Sesi terlaksana for this figure (tests aren't Sessions)

**Jadwal**:
The Programme's **activity schedule** — which School has which activity, and on which date, across the term. It is authored and kept by DITSAMA **outside the tool**, and the **Kalender** month view reads it rather than the tool owning it: the Jadwal is that calendar's single source of truth, not a record the tool creates ([ADR-0033](./docs/adr/0033-kalender-schedule-is-a-link-shared-google-sheet.md)).
_Avoid_: Kalender (that is the on-screen month view; the Jadwal is the schedule it renders)

### People and travel

**Person**:
A named human the Programme's records refer to. **A Person is Staff or Pimpinan** — the `Teaching Team` role was retired in T3 ([#153](https://github.com/mafiefa02/sugt/issues/153)), because the professors who teach are free-text names who never sign in (see **Teaching Team**), and for a while Staff stood alone; **Pimpinan** is the second signed-in role, read-only, added in [#179](https://github.com/mafiefa02/sugt/issues/179) (see **Pimpinan**). A Person is named before they ever sign in, because a Group can be formed around someone who has not.
_Avoid_: user (a sign-in identity, which a Person may or may not yet have), member, participant, resource

**Staff**:
A DITSAMA ITB employee working on the Programme. Leadership now have a signed-in role of their own — **Pimpinan** ([#179](https://github.com/mafiefa02/sugt/issues/179)) — rather than being folded into Staff, so "Staff" is the working delivery-and-money role, not a catch-all for everyone at DITSAMA.
The internal UI labels this role by context: **DITSAMA** on surfaces away from a **Perjadin**, and **Pendamping** on a Perjadin's own surfaces (see **Pendamping**). The domain term is still **Staff** (a presentation concern — the stored value stays `Staff`).
_Avoid_: admin, organiser (Staff is a working role; leadership are **Pimpinan** now, a separate signed-in role — #179)

**Pendamping**:
The on-**Perjadin** label for the **Staff** role — the DITSAMA people who **accompany** the Teaching Team on the journey. One role, two context-dependent labels: **Staff** reads **DITSAMA** away from a Perjadin and **Pendamping** on one (its Group list, the acquittal receipts, the "confirmed with the Pendamping" **Preparation Item**). Presentation only — the stored value stays `Staff`, and the **PIC** tag is orthogonal (a PIC is a Pendamping too, but is marked by the more specific fact). See [#141](https://github.com/mafiefa02/sugt/issues/141).
_Avoid_: companion, escort, chaperone; a second role (it is the Staff role seen from the trip)

**Teaching Team**:
The professors and instructors who deliver Sessions. They are **plain names**, not People — never invited, never signed in, carrying no Stream and no Group membership. On a **Perjadin** they are **trip-scoped**, entered on the trip, up to twenty (see [ADR-0020](./docs/adr/0020-teaching-team-members-on-a-perjadin-are-trip-scoped-names.md)), and an offline **Session** records the set of them who taught it in parallel. On an online **Session** they are **exactly two cohort-named Narasumber** — one for the **Siswa** cohort and one for **GTK-MS**, one name each, both required — stored as two columns on the Session, not a list ([ADR-0036](./docs/adr/0036-online-sessions-carry-two-cohort-named-pengajar-and-are-recorded-delivered.md), superseding the session-scoped name list of [ADR-0022](./docs/adr/0022-online-sessions-carry-a-stream-and-name-teachers-as-session-scoped-names.md)). **The `Person` role `Teaching Team` is gone** (T3, [#153](https://github.com/mafiefa02/sugt/issues/153)): it was the one place professors were modelled as People, and once online Sessions named them as free-text names it had no purpose, so the role and the old `session_teacher` table were both dropped. The concept persists — but only ever as these trip-scoped / cohort-named **names**. **The internal UI labels them _Narasumber_** on every screen ([#393](https://github.com/sugt-itb/sugt-itb-26/issues/393)) — a presentation concern, the same way a Staff member reads as _Pendamping_ on a trip; the glossary term stays **Teaching Team**, and code identifiers (`pengajar_siswa_name`, `pengajar_lengkap`, `perjadin_teacher`, `instructor`) keep their names.
_Avoid_: lecturers, trainers, facilitators; roster (the Perjadin list is per-trip, not maintained); _Pengajar_, _Dosen_ (retired UI labels — say Narasumber)

**Perjadin**:
An authorised duty travel — one Group, one date range, one Sub-Cluster — that must be accounted for administratively afterwards. The date range is **typed** — a _Tanggal mulai_ and a _Tanggal selesai_ — and a Perjadin carries **no travel legs**: no departure or return date, time, time zone or transport mode, because many trips are done _PP_ (pulang-pergi), out to a nearby Sub-Cluster and back, sometimes daily ([ADR-0041](./docs/adr/0041-a-perjadin-carries-no-travel-legs-and-its-dates-are-typed.md), superseding [ADR-0021](./docs/adr/0021-perjadin-date-range-is-departure-and-return.md)). The Sub-Cluster is what the Group goes to; the Schools it teaches at are that Sub-Cluster's — all of them or only some, since one Sub-Cluster may need several trips — each with one or more offline **Sessions** on their own dates and times inside the range. A Perjadin is **named** `{Sub-Cluster} · {dates}` — _Kelompok 10 · 12–13 Okt 2026_ — read live and never stored, with **the trip's Schools** (those with a non-cancelled Session on it) as a second line where trips are listed ([ADR-0044](./docs/adr/0044-a-perjadin-is-named-by-its-kelompok-and-dates.md)). Its **Pimpinan** are likewise derived from its Sessions, never recorded on the trip itself ([ADR-0056](./docs/adr/0056-a-pimpinan-is-recorded-per-session.md)).
_Avoid_: trip, visit, travel, duty travel (a Perjadin is the authorisation and its accounting, not the journey; the English translations name something vaguer)

**Group**:
The **Staff** who travel on one Perjadin — the **PIC** plus up to ten other DITSAMA Staff, for that Perjadin alone. Groups are not standing teams and are not tied to a Cluster. **Teaching Team no longer belong to the Group** — they are trip-scoped names ([ADR-0020](./docs/adr/0020-teaching-team-members-on-a-perjadin-are-trip-scoped-names.md)), recorded on the Perjadin but not `group_member` rows — so a Group is now Staff and only Staff. **Pimpinan** who join a trip are recorded on the Sessions they attended but are not working Group members. **The Group writes its Perjadin** — its dates, Group and Narasumber, its offline Sessions (with their Pimpinan) and their Session Records, its Persiapan, the transactions already on it and their receipts, and its Foto & Video — and, besides a **Perjadin Editor** or an **Administrator**, nobody else does; a member who leaves the Group stops writing it at once ([ADR-0048](./docs/adr/0048-a-perjadin-is-written-by-its-group.md)). Everyone signed in still reads it. The team calls the travelling party _Kelompok Perjalanan_.
_Avoid_: team, squad, class

**Pimpinan**:
DITSAMA ITB's leadership, and — since [#179](https://github.com/mafiefa02/sugt/issues/179) — a **signed-in, read-only Person role** beside **Staff**. A Pimpinan is added open-endedly from **/orang** like any other Person, signs in through the ordinary invite gate, reads every delivery surface — and, since [#180](https://github.com/mafiefa02/sugt/issues/180)/[ADR-0026](./docs/adr/0026-money-is-open-to-read-and-staff-only-to-write.md), **all money** too (the acquittal, its export, the trip money strip) — writes nothing, and lands on the **Dashboard** (`/`) ([ADR-0025](./docs/adr/0025-pimpinan-is-a-second-signed-in-read-only-person-role.md)). The boundary is **read (any signed-in Person) vs write (Staff — and, on a Perjadin, its **Group**, a **Perjadin Editor** or an **Administrator**, [ADR-0048](./docs/adr/0048-a-perjadin-is-written-by-its-group.md))**: they are kept out of every working position — **Group** member, **PIC**, **Session Record** filer, **Story** author — and every money **write** by the composite `(id, role)` foreign keys and `requireStaff` that still pin `Staff`, which is what makes the role read-only.
**Record-only on a trip** is the older, separate sense: a Pimpinan who joins a Perjadin's **Kelompok Perjalanan** to monitor the offline Sessions is _recorded on the Sessions they attended_ and named on the **Laporan Perjadin**, but is **not a working Group member** and adds nothing to the **Preparation Checklist** ([ADR-0020](./docs/adr/0020-teaching-team-members-on-a-perjadin-are-trip-scoped-names.md)). The record is **chosen from the Pimpinan roster** — real `person` rows of role Pimpinan ([#181](https://github.com/mafiefa02/sugt/issues/181)): a `session_pimpinan` row references a Person via a composite `(person_id, 'Pimpinan')` foreign key, and that FK guarantees only a Pimpinan-Person can be recorded. **The trip's Pimpinan are derived**: everyone recorded on at least one of its non-cancelled Sessions — so a trip covering several Schools and days says which a Pimpinan was at ([#492](https://github.com/sugt-itb/sugt-itb-26/issues/492), [ADR-0056](./docs/adr/0056-a-pimpinan-is-recorded-per-session.md)). It stays **record-only** — still not a working Group member. A Pimpinan **may also file a Perjadin Evaluation** — through an unauthenticated token link with a self-declared Role, `Pimpinan` being one of the three (ADR-0024) — but that is an untrusted self-declared string, unrelated to this Person role.
_Avoid_: leadership (that is the general sense; the Staff role no longer includes it), chairman, director

**PIC**:
The Staff member accountable for one piece of work being filed. A **Perjadin** has one, answerable for its administrative reporting, though they no longer enter its spending: Finance records that outside the tool ([ADR-0060](./docs/adr/0060-trip-spending-is-recorded-outside-the-app.md)). An **offline** Session takes its PIC from its Perjadin. An **online** Session has **no PIC** ([ADR-0035](./docs/adr/0035-online-sessions-track-no-pic-and-file-no-session-record.md)): a third-party LMS runs online delivery, so DITSAMA staffs none. The PIC files the offline Session Record — the account of the visit — and no Class Records, because they organised the Session rather than taught it.
_Avoid_: lead, owner, manager

**Preparation Checklist**:
A Perjadin's private, hand-ticked list of pre-departure to-dos — an internal-monitoring aid for Staff, ticked on the Perjadin's own screen, the Perjadin list and `/pendamping`. It is also followed, read-only, week by week on the **Dashboard**'s Persiapan Luring tab. It carries no money, no deadline and no record. Its **Preparation Items** are set by an **Administrator** at three levels — **Semua Perjadin**, one **Cluster**, or one **Perjadin** — and the most specific level wins: a Cluster or a Perjadin may hide or reword a wider item. **A finished Perjadin's checklist is frozen**: adding, removing or hiding an item for every Perjadin or for a Cluster reaches only the Perjadins that have not yet ended (judged by the Perjadin's end date as it stands), while a rewording reaches every Perjadin the item is on. Its completion shows as a `Persiapan: x/N` count, `N` being that Perjadin's own (see [ADR-0045](./docs/adr/0045-the-preparation-checklist-is-stored-per-level-and-frozen-for-finished-perjadins.md)).
**Not the same thing as a Preparation Card** (see **Preparation Cards**), though both read "Persiapan" in the UI: this is a Perjadin's own boxes, tied to one trip; a Preparation Card is a _standalone_ **Dashboard** artefact with a _variable_ checklist and no Perjadin behind it. They share no table and no code.
_Avoid_: preparation status, readiness, onboarding, workflow (it tracks nothing but hand-ticked boxes and blocks nothing); Preparation Cards (a different concept)

**Preparation Item**:
One line of a **Preparation Checklist**, defined for every Perjadin, for one Cluster or for one Perjadin. Rewording an item keeps it the same item, ticks and all. Every box is ticked by hand, and stays ticked until a hand un-ticks it — **except the one system item**, "Fiksasi Dosen/Narasumber oleh PIC Dosen" when the company's 14 came in, which the tool un-ticks by itself whenever the Teaching Team changes (a name added, removed or renamed), so that each change forces a fresh manual confirmation. It may be reworded but never removed or hidden (see [ADR-0045](./docs/adr/0045-the-preparation-checklist-is-stored-per-level-and-frozen-for-finished-perjadins.md) and the amendment to [ADR-0018](./docs/adr/0018-the-preparation-checklist-stores-ticks-and-derives-the-list.md)).
_Avoid_: task, step, todo (it is neither assigned nor sequenced)

**Preparation Cards**:
The free-standing cards on the **Dashboard** (`/`) **Persiapan Program** tab (named Persiapan until #423) — a monitoring aid distinct from a Perjadin's **Preparation Checklist** despite both reading "Persiapan". Each is a standalone card (a title, a date or date-range, a variable **Checklist Item** list) with nothing behind it — no Perjadin, School, Cluster or Session. **Reading is gated with the rest of the Dashboard** (`/`): only a **Pimpinan** (by Role) or a Staff Person holding **Dashboard Viewer** or **Dashboard Editor** reaches it at all (#322, [ADR-0037](./docs/adr/0037-dashboard-read-is-gated-by-a-grant.md)); **writing is gated by the Dashboard Editor Grant** (see **Grant**), and an **Administrator** may write it too. Each **Checklist Item** carries a **Jenis** — Teknis, Kurikulum, LAPI, Pimpinan — a category label; the **Pimpinan** Jenis is unrelated to the **Pimpinan** Role.
_Avoid_: Monitoring Preparation (the retired name), Preparation Checklist (a Perjadin's own boxes — a different concept), readiness, onboarding

**Preparation Card**:
One of the **Preparation Cards**: a title, a `starts_on` and an optional `ends_on` (null ⇒ a single date), and an ordered **Checklist Item** list. Standalone — it references no domain row. It carries no Jenis of its own — that lives on each **Checklist Item**. Its completion shows as a percentage — checked ÷ total items, **0 items ⇒ 0%**.
_Avoid_: Perjadin, Preparation Checklist, task board

**Checklist Item**:
One line of a **Preparation Card**'s checklist — a label, a **Jenis** (Teknis, Kurikulum, LAPI, Pimpinan — the category, moved here from the Card), a position, and a checked flag that toggles **both ways** (a ticked item can be unticked). A Card holds at most twenty. Not to be confused with a **Preparation Item**, which is one box of a Perjadin's Preparation Checklist.
_Avoid_: Preparation Item (the Perjadin one), task, todo

### Access

**Grant**:
An optional, revocable, **Staff-only** capability a **Person** may hold — a **second, additive access axis** beside the write-once **Role** ([ADR-0028](./docs/adr/0028-grants-are-a-second-additive-access-axis.md)). A Role is exactly one and write-once (a Person is **Staff** or **Pimpinan**); a Grant is none, one or several, and can be taken away. Grants never touch a Person's Role, and being Staff-only they never let a **Pimpinan** — who writes nothing — write anything. Grants are mostly **additive**, but planning a **Perjadin** and recording, editing or deleting an online **Session** moved from the Staff Role to a Grant ([ADR-0047](./docs/adr/0047-planning-a-perjadin-and-online-sessions-need-the-editor-grant.md)), so for those the Role alone no longer suffices. Six Grants exist: **Administrator**, **Perjadin Editor**, **Daring Editor**, **Dashboard Editor**, **Dashboard Viewer** and **Keuangan** ([ADR-0052](./docs/adr/0052-editor-splits-into-perjadin-daring-and-dashboard-editor.md), [ADR-0064](./docs/adr/0064-keuangan-displays-the-block-b-tab-of-finances-spreadsheet.md)). **No Grant implies another**, except that an **Administrator** implies all of them and a **Dashboard Editor** implies **Dashboard Viewer**. Granted and revoked by an **Administrator** from **/orang**.
_Avoid_: role (a Role is the one write-once axis; a Grant is the second, additive one), permission, scope, claim

**Administrator**:
The **Grant** that administers Grants and People — an Administrator assigns and revokes any Grant on any **Staff** Person, including making another Administrator, and is the only one who adds and deactivates People ([#470](https://github.com/sugt-itb/sugt-itb-26/issues/470)), or reads the roster at **/orang** ([#488](https://github.com/sugt-itb/sugt-itb-26/issues/488)) — and that **implies every other Grant**, **Keuangan** included, so an Administrator can do anything a Grant gates and reads `/keuangan`. It is one of only two Grants that imply another; **Dashboard Editor** is the other ([ADR-0052](./docs/adr/0052-editor-splits-into-perjadin-daring-and-dashboard-editor.md)). **An Administrator cannot lock themselves out**: they cannot revoke their own Administrator Grant or deactivate themselves. The first Administrator is seeded outside the tool (the founding-Staff seed grants it), because there is otherwise no one who could grant it. Held only by Staff, like every Grant.
_Avoid_: admin, superuser, owner (it is a Grant a Staff Person holds, not a Role or an account tier)

**Perjadin Editor**:
The **Grant** that lets a **Staff** Person **plan a Perjadin** ([ADR-0047](./docs/adr/0047-planning-a-perjadin-and-online-sessions-need-the-editor-grant.md)) and **write every Perjadin**, not only those whose **Group** they are in ([ADR-0048](./docs/adr/0048-a-perjadin-is-written-by-its-group.md)), and opens the Pendamping Lain tab on `/pendamping`, to see another Staff Person's page and show them how to use it ([#539](https://github.com/sugt-itb/sugt-itb-26/issues/539)). It does not reach Pengaturan Perjadin, which stays an **Administrator**'s, nor the Dashboard. One of the three Grants the Editor Grant split into ([ADR-0052](./docs/adr/0052-editor-splits-into-perjadin-daring-and-dashboard-editor.md)).
_Avoid_: Editor (the Grant split in three; say which)

**Daring Editor**:
The **Grant** that lets a **Staff** Person **record, edit and delete online Sessions**, and mark one delivered or cancel it ([ADR-0047](./docs/adr/0047-planning-a-perjadin-and-online-sessions-need-the-editor-grant.md)), and keep **Pretest** and **Posttest** completion on `/pretest` and `/posttest`. It does not read the Dashboard ([ADR-0052](./docs/adr/0052-editor-splits-into-perjadin-daring-and-dashboard-editor.md)).
_Avoid_: Editor (the Grant split in three; say which)

**Dashboard Editor**:
The **Grant** that lets a **Staff** Person **write Preparation Cards** on the Dashboard's Persiapan Program tab. It **implies Dashboard Viewer**, so a Dashboard Editor reads the Dashboard it writes — the one Grant besides **Administrator** that implies another ([ADR-0052](./docs/adr/0052-editor-splits-into-perjadin-daring-and-dashboard-editor.md)).
_Avoid_: Editor, Monitoring Editor (its names before ADR-0052)

**Dashboard Viewer**:
The **Grant** that lets a **Staff** Person **read the Dashboard** (`/`), and nothing more — the read-only Dashboard capability. Reading the Dashboard **needs a grant** (#322, [ADR-0037](./docs/adr/0037-dashboard-read-is-gated-by-a-grant.md)): this Grant, or **Dashboard Editor** or **Administrator**, which imply it, admits a Staff Person; any other Staff Person — a **Perjadin Editor** or a **Daring Editor** included — is **redirected to `/pendamping`** rather than reading it (the mirror of the `/pendamping → /` redirect a Pimpinan gets). Like every Grant it is **Staff-only** and an **Administrator** holds it implicitly; a **Pimpinan** never holds it, their Dashboard access coming from their Role, not this Grant.
_Avoid_: monitor, reviewer, Cerita "editor" (the Story-editing surface, unrelated)

**Keuangan**:
The **Grant** that lets a **Staff** Person **read `/keuangan`**, the read-only view of Finance's **LPJ workbook** — its Rekap tab and one tab per **Blok**, with each Blok's **Budget Lines** and **Expenditures** as Finance wrote them ([ADR-0064](./docs/adr/0064-keuangan-displays-the-block-b-tab-of-finances-spreadsheet.md), [ADR-0066](./docs/adr/0066-keuangan-reads-finances-lpj-workbook-as-xlsx.md)). It is **an exception to money being open to read**: the view shows Finance's workbook, with names and evidence links, not the app's own records. A **Pimpinan** reads it by Role, as the Dashboard, and an **Administrator** implies it; it implies nothing. It writes nothing, and nothing on the page is entered in the app. The name was first a Grant gating a programme-wide transaction table, retired with that page in #533; the holders it had then were not restored.
_Avoid_: Bendahara, finance (unqualified)

### Reporting

**Uang Perjalanan Terpakai**:
What a Perjadin's recorded transactions come to: their sum, **all categories**. A derived figure, never a stored amount, and the same number on every screen that shows it — the trip page, the **Perjadin Report** and its export, and the trip's card on `/pendamping`. A trip with no transactions shows no figure rather than zero, since nothing records new ones and zero would read as nothing spent ([ADR-0060](./docs/adr/0060-trip-spending-is-recorded-outside-the-app.md)). The tool does not record how much money the trip received, so nothing is subtracted from it ([ADR-0051](./docs/adr/0051-the-advance-is-not-tracked.md)).
_Avoid_: Advance, uang muka, Sisa (there is no amount received to reconcile against, and so no remainder)

**Blok**:
One of the programme budget's blocks, **A** to **F**, as Finance's LPJ workbook names them — one tab each, and a row each on its Rekap tab ([ADR-0066](./docs/adr/0066-keuangan-reads-finances-lpj-workbook-as-xlsx.md)). Blok B (_Pembelajaran Luring_) is divided by **Cluster**, which the workbook calls _Klaster_ (`B · K1`). A Blok's figures are Finance's, read and never stored.
_Avoid_: block, Sub Blok Anggaran (the retired Block B tab's column)

**Budget Line**:
One coded line of a **Blok**'s budget in Finance's LPJ workbook — `A.1.1`, `1.1`, `E.5` — as `/keuangan` shows it ([ADR-0066](./docs/adr/0066-keuangan-reads-finances-lpj-workbook-as-xlsx.md)). It carries a **Pagu RAB**, a **Realisasi**, a **Sisa** and a **Status**, all Finance's: read from the workbook, never stored, never recomputed, and unrelated to any **Perjadin**'s **Uang Perjalanan Terpakai**. Its **Expenditures** sit beneath it.
_Avoid_: Kegiatan (collides with **Kegiatan terlaksana**), Alokasi (the retired Block B tab's word), transaction category (the eleven line items a transaction was categorised by are a different list)

**Expenditure**:
One spending row beneath a **Budget Line** or a **Blok** in Finance's LPJ workbook — the workbook's _Pengeluaran_ — with its **Tanggal**, **Sifat**, **Nilai** and evidence file, a hyperlink to a Drive file ([ADR-0066](./docs/adr/0066-keuangan-reads-finances-lpj-workbook-as-xlsx.md)). Read, never stored, and never entered in the app.
_Avoid_: transaksi, Transaction (the app's own Perjadin transaction, a different thing)

**Perjadin Report**:
The acquittal of one Perjadin — every transaction already recorded on the trip, each evidenced by one to five receipts, or none on a line from before that rule ([ADR-0039](./docs/adr/0039-every-transaction-is-recorded-with-its-evidence.md)), totalled as **Uang Perjalanan Terpakai** and reconciled against nothing ([ADR-0051](./docs/adr/0051-the-advance-is-not-tracked.md)) — covering the whole Group. It is the trip's running acquittal, **neither filed nor due**: nothing is submitted and no deadline is kept ([ADR-0055](./docs/adr/0055-the-perjadin-report-is-neither-filed-nor-due.md)). **Nothing records a new transaction**: Finance now handles trip spending outside the tool, and what stays is keeping existing lines and their receipts correct ([ADR-0060](./docs/adr/0060-trip-spending-is-recorded-outside-the-app.md)).
_Avoid_: report (unqualified), expense report, reimbursement (nothing is claimed back; the money was transferred upfront)

**Activity Log**:
The append-only record of who changed money, evidence, documents or **Session Footage** on a **Perjadin**, and when — one entry per act, written with the act itself. Read only by an **Administrator**. The UI says _Log_. Some acts are no longer done in the tool — setting the Advance, filing the Report, recording a transaction, uploading or deleting a **Perjadin Document** — so their past entries stay in the Log, still readable and searchable, and no new ones are written ([ADR-0051](./docs/adr/0051-the-advance-is-not-tracked.md), [ADR-0055](./docs/adr/0055-the-perjadin-report-is-neither-filed-nor-due.md), [ADR-0060](./docs/adr/0060-trip-spending-is-recorded-outside-the-app.md), [ADR-0061](./docs/adr/0061-trip-paperwork-is-not-filed-in-the-app.md)).
_Avoid_: audit log ("audit" means the external auditor of ADR-0040), history, journal

**Perjadin Document**:
A piece of a **Perjadin**'s paperwork, uploaded as one PDF — one of four types. Three are attendance sheets: **Daftar Hadir Peserta** (one School's attendance at one session, for one cohort, `Siswa` or `GTK-MS`), **Daftar Hadir Narasumber** (the Teaching Team's attendance for one day) and **Daftar Hadir Pendamping** (the Group's attendance for one day). The fourth is **SPPD** (Surat Perintah Perjalanan Dinas): one School's SPPD for one Perjadin, recording only the School — at most one per School on each Perjadin, while the same School on another Perjadin has its own. The UI says _Dokumen_. The type names stay Indonesian because they are names of paperwork, the same footing as the transaction categories. **No longer uploaded or deleted through the tool**: the paperwork is not filed here any more ([ADR-0061](./docs/adr/0061-trip-paperwork-is-not-filed-in-the-app.md)). The ones already uploaded ([ADR-0042](./docs/adr/0042-perjadin-documents-are-stored-in-the-company-google-drive.md)) stay, read-only, and anyone signed in reads them.
_Avoid_: file, attachment, evidence (that is a transaction's receipt), Narsum

**Session Footage**:
The company-owned photos and videos documenting one **offline Session**, under _Foto & Video_ in the UI: what is in that **Session**'s archive in the company Google Drive, opened from _Lihat arsip_. Anyone signed in, a **Pimpinan** included, can open the archive, and anyone with its link can view it. The app never edits it, and nothing about it is written to the **Activity Log** any more; footage uploaded through the app before that stays, and its old Log entries stay readable ([ADR-0063](./docs/adr/0063-session-footage-is-uploaded-to-a-drive-folder-and-copied-into-the-company-archive.md), superseding part of [ADR-0046](./docs/adr/0046-session-footage-is-stored-in-the-company-google-drive.md)). It reaches the archive by being copied from the Session's **Footage Upload Folder**. A **Session** cancelled before its archive was made gets none.
_Avoid_: Dokumen / Perjadin Document (the trip's paperwork, a different thing), attachment, evidence (that is a transaction's receipt)

**Footage Upload Folder**:
Where the **Group** of a Session's Perjadin, a **Perjadin Editor** or an **Administrator** puts photos and videos for one offline **Session**, through Google Drive; the UI calls it _Folder Unggah_. The files stay the uploader's own until they are copied into the **Session Footage** archive; a file there that has not been copied yet is not yet **Session Footage** ([ADR-0063](./docs/adr/0063-session-footage-is-uploaded-to-a-drive-folder-and-copied-into-the-company-archive.md)).
_Avoid_: inbox, staging (`_staging` is the app's own upload area)

**Session Record**:
What the PIC says about one **offline** Session as a whole — the visit rather than the teaching. Rates five Aspects: **Facilities**, **Turnout**, **School support**, **Timing** and **Coordination**. Filed by Staff, who organised the Session and taught none of it, so it asks nothing about how a cohort got on. **Only offline Sessions produce one** ([ADR-0035](./docs/adr/0035-online-sessions-track-no-pic-and-file-no-session-record.md)): an online Session has no PIC and files none — a third-party LMS runs online delivery.
_Avoid_: report (unqualified), notes, minutes, evaluation (unqualified — it names none of the four)

**Class Record**:
What a Teaching Team member says about one **Class** they taught at one Session. Rates seven Aspects: **Comprehension**, **Participation**, **Readiness**, **Materials**, **Delivery**, **Facilities** and **Timing**, plus what was covered, what went wrong and what to do differently. **Deferred for both modes** (T3, [#153](https://github.com/mafiefa02/sugt/issues/153)): the filer was a signed-in `Teaching Team` **Person**, but that role is gone and teachers are free-text names now, on both sides, who cannot sign in and file — so nobody files one. The old "six per Session, two professors one per Stream" no longer describes anything; no Session expects any. The `class_record` table stands unused, and how name-taught teaching is evaluated is a later decision (see **Open questions**).
_Avoid_: Session Record (that is the PIC's, and covers the visit), part (the old six-part structure is gone), class evaluation

**Aspect**:
One of the named things an evaluation scores. Each of the four evaluations has its own list, because each asks a question only that filer can answer — the PIC never saw comprehension, a Participant cannot grade their own readiness, and nobody but the Group slept in the hotel. Two lists also depend on who is filing: Participant Feedback's on the Class (the Student Class is asked one Aspect the others are not), and a Perjadin Evaluation's on the self-declared Role (a Pendamping is not asked **Pendamping Support**).
_Avoid_: category, criterion, dimension, metric, section

**Rating**:
The score one person gives one Aspect, from 1 to 10. Ratings are the only thing in the system anything counts. An Aspect reaches the concerns list when any single Rating of it is 7 or below — one low score is enough and is never averaged away — and on a Class Record, a Session Record or a Perjadin Evaluation, a Rating that low cannot be filed without saying why. On a Perjadin Evaluation that "why" is per-Aspect: the explanation goes on that Aspect's own Komentar, not a shared box.
_Avoid_: grade, mark, health, RAG, status

**Perjadin Evaluation**:
How the trip went, as against how the teaching went: a Rating for each of **Lodging**, **Transport**, **Meals** and **Punctuality**, and — from a filer who declares themselves **Narasumber** or **Pimpinan** only — **Pendamping Support** (_Bantuan Pendamping_): whether the **Pendamping** helped while the activity was under way. A Pendamping is not asked it, because they would be Rating themselves; evaluations filed before it existed hold none either ([ADR-0054](./docs/adr/0054-pendamping-support-is-rated-only-by-narasumber-and-pimpinan.md)). Each Aspect carries an optional comment, required only when that Aspect's own Rating is low (#163, ADR-0023). Filed **without signing in**, through a token link shared from the trip's page — one that never expires and is never replaced ([ADR-0049](./docs/adr/0049-feedback-links-never-expire-and-are-never-replaced.md)) — by a filer who self-declares a Role (**Narasumber**, **Pendamping** or **Pimpinan**) and a Name — the same untrusted-identity pattern as **Participant Feedback** (ADR-0012, ADR-0024). No dedup: anyone with the link may file, as many times as they like. Any signed-in Person may issue the link — it carries no money.
_Avoid_: travel evaluation ("travel" is reserved against **Perjadin**), trip report, Perjadin Report (that is the acquittal — any signed-in Person may **read** it since #180/ADR-0026, and only **writing** it is Staff-only)

**Participant**:
Someone taught at a Session — a member of a GTK, MS or Student Class. The Programme's records never name Participants, except where one names themselves in Participant Feedback.
_Avoid_: attendee, student (only one of the three Classes is students), user, respondent

**Participant Feedback**:
What one Participant says about the Class they sat in: a Rating of **Materials**, **Instructor** and **Relevance** from every Class, plus **Hands-on RBL** from the Student Class only — how the hands-on **RBL** (Research-Based Learning) module went; an optional comment on each Aspect they Rate; two optional written answers that are not Aspects and are never counted (whether the class added to what they know, and their suggestions); and a name they type themselves. Left without signing in, through the Session's link — one that never expires and is never replaced, so a QR printed the day before still works ([ADR-0049](./docs/adr/0049-feedback-links-never-expire-and-are-never-replaced.md)). Nothing asks them to rate themselves — Comprehension, Participation and Readiness are on the Class Record precisely because they are judgements about the room. Deliberately not part of any internal record; the two are filed by different people who expect different readers. It arrives **through the link or from paper**: a Participant who can't use the link fills in a paper form, and a **Feedback Import** brings the transcribed forms in. Which way a row came is stored as its source, `link` or `paper` — values a column holds, not terms this glossary defines. A paper row may miss a Rating — the Participant ticked nothing — but must carry a name, and its submitted time is the end of its Session ([ADR-0065](./docs/adr/0065-paper-participant-feedback-is-imported-by-a-perjadin-editor-or-administrator.md)).
_Avoid_: review, survey, evaluation (unqualified), Class Record, Session Record

**Feedback Import**:
One uploaded file of paper **Participant Feedback**, transcribed by AI from scanned forms, for **one delivered offline Session** and one Tipe Peserta (`Siswa` or `GTK-MS`). Only a **Perjadin Editor** or an **Administrator** may import or delete one, and only they are shown which feedback came from paper; everyone else reads it like any other. The file is taken whole or refused whole, and the same file can't be imported twice onto one Session. There is no editing: a mistake is corrected by deleting the import, which removes its feedback, and importing a corrected file ([ADR-0065](./docs/adr/0065-paper-participant-feedback-is-imported-by-a-perjadin-editor-or-administrator.md)). The UI says _Impor Feedback Kertas_.
_Avoid_: hardcopy feedback, offline feedback ("offline" already names a Session mode)

**Unified Dashboard**:
The company-wide dashboard **outside this tool** that shows company leadership a summary of this Programme, among others. It reads one machine-to-machine route, `/api/unified-dashboard/summary`, with a short-lived token its backend signs. The route returns aggregate figures only, each the same number the **Dashboard** shows, with a _Lihat Detail_ link per figure back into this tool ([ADR-0057](./docs/adr/0057-the-unified-dashboard-is-a-third-reader.md)). It is a third reader, alongside a signed-in Person and the public site, and it reads no money, no narrative and no name.
_Avoid_: Dashboard (that is `/`, inside this tool), the aggregates (that is what the public site reads)

**Final Project**:
The artefact one Project Team produces against its Cluster's Problem, worked on across the closing stretch of the Programme.
_Avoid_: output, deliverable, capstone

### Publishing

**Story**:
A piece of narrative written by Staff for publication on the public site — prose and photographs about one **School**, written by someone who knows it is public as they write it. A Story is authored, never derived: no **Session Record**, **Class Record**, **Participant Feedback** or **Perjadin Report** is ever a source for one. The team says _Cerita_; it translates cleanly.
_Avoid_: post (imports blog assumptions — a feed, comments, an author byline — none of which apply), article, publication (that is the act), content, Session Record

**Field Story** / **Final Project Story**:
The two kinds a **Story** may be. A Field Story is an account of teaching at a **School**; a Final Project Story is a curated piece about what a **Project Team** produced. They differ in where the public site lists them and in nothing else — same author, same photographs, same rule that neither is derived from a record. A Final Project Story is how a **Final Project** reaches the public without becoming a tracked record.
On screen a Field Story is labelled _Cerita_ — the same word as **Story** itself, deliberately — and a Final Project Story _Final Project_. A Story that names no **Stream** is about both, and reads _STEM & Research_ — deliberately the **Track**'s own name.
_Avoid_: showcase (that is the section, not the piece), case study, portfolio item

## Relationships

- The **Programme** is divided into **Tracks**; DITSAMA ITB holds the STEM & Research **Track**
- The **Track** has exactly two **Streams**: STEM and Research
- The **Track** covers four **Clusters**
- A **Cluster** contains many **Schools** — between six and seventeen; a **School** belongs to exactly one **Cluster**
- A **Cluster** divides into **Sub-Clusters**; a **Sub-Cluster** sits in exactly one **Cluster** and a **School** belongs to exactly one **Sub-Cluster**, so the **Sub-Clusters** of a **Cluster** partition its **Schools** with none left over
- A **Sub-Cluster** of one **School** is legal — a School far from every other must still be reachable, and pairing it with a distant one to avoid a **Sub-Cluster** of one would be a lie about the journey
- A **School** sits in exactly one **Kabupaten/Kota**, which sits in exactly one **Province**
- A **Cluster** spans several **Provinces**, and a **Province** never spans **Clusters**
- A **Province** keeps exactly one **Time Zone**, and a **School**'s is its **Province**'s
- A **Cluster** has exactly one **Topic** and exactly one **Problem**; both **Streams** work that same **Problem**
- A **School** runs three **Classes**: **GTK**, **MS** and **Student**
- Each **Class** is taught in both **Streams** — six teaching threads per **School**
- The **Student Class** divides into ten to thirty **Project Teams**; each produces exactly one **Final Project**
- A **School** therefore ends the Programme with many **Final Projects**, not one
- A **Session** is held at exactly one **School** and carries **no Stream**, offline ([ADR-0038](./docs/adr/0038-offline-sessions-carry-no-stream-and-parallel-rooms-are-one-session.md), superseding the Stream half of [ADR-0019](./docs/adr/0019-offline-sessions-carry-a-stream-and-a-school-gets-many-per-trip.md)) or online ([ADR-0034](./docs/adr/0034-online-sessions-are-no-longer-single-stream.md), superseding [ADR-0022](./docs/adr/0022-online-sessions-carry-a-stream-and-name-teachers-as-session-scoped-names.md))
- A **School** receives **six online Sessions**, the same for every **School** — several may fall on one day ([ADR-0058](./docs/adr/0058-a-school-may-hold-several-online-sessions-on-one-day.md)), and they are no longer split by **Stream** ([ADR-0034](./docs/adr/0034-online-sessions-are-no-longer-single-stream.md)). It also receives **two offline Sessions** — the two Luring Sesi ([#195](https://github.com/mafiefa02/sugt/issues/195), down from four) — though a **Perjadin** may hold several at one **School** in a single trip (capped at ten per **School** per trip as a safety ceiling, never reached in practice)
- A **Session** exists only once arranged, and is then either delivered or cancelled
- A **School**'s Session progress is delivered **Sessions** against that fixed number, and its **Kegiatan terlaksana** adds its **Pretest** and **Posttest** units; a cancelled **Session** counts for nothing but stays visible as an attempt that failed
- A **Perjadin** carries exactly one **Group** and has exactly one **PIC**
- A **Group** exists for one **Perjadin** only — no **Cluster** has a standing team
- A **Group** contains one **PIC** and up to ten other **Staff**, and nothing else; its minimum is just the **PIC**. **Teaching Team** are trip-scoped names recorded on the **Perjadin**, not **Group** members, and **Pimpinan** who join are recorded on the **Sessions** they attended but do not travel as working members
- **A Person is Staff or Pimpinan** — the `Teaching Team` **Person** role was retired in T3 ([#153](https://github.com/mafiefa02/sugt/issues/153)) once both modes named their teachers as plain names (dropping the old online `session_teacher` table), leaving Staff alone; **[#179](https://github.com/mafiefa02/sugt/issues/179)** then added **Pimpinan**, one signed-in read-only leadership role. **Pimpinan** who join a trip are recorded but do not travel as working members
- A **Session** records who taught it as **names**, filing nothing: an **online Session** carries **two cohort-named Narasumber** — one Siswa, one GTK-MS, one name each ([ADR-0036](./docs/adr/0036-online-sessions-carry-two-cohort-named-pengajar-and-are-recorded-delivered.md), superseding [ADR-0022](./docs/adr/0022-online-sessions-carry-a-stream-and-name-teachers-as-session-scoped-names.md)); an **offline Session** records the set of the **Perjadin**'s trip-scoped **Teaching Team** names who taught it in parallel
- Offline **Sessions** happen during a **Perjadin**; online **Sessions** have no **Perjadin** at all
- An offline **Session** may carry **Session Footage**; an online **Session** carries none
- An online **Session** carries at most one **Session Material**, picked from one list shared by every **School** and **Cluster**; an offline **Session** carries none
- A **Perjadin** goes to exactly one **Sub-Cluster**, and every **School** it teaches at belongs to that **Sub-Cluster**
- A **Perjadin** need not reach every **School** in its **Sub-Cluster** — the **Sub-Cluster** says which **Schools** are eligible, the plan says which are visited this time
- A **Sub-Cluster** may be covered by several **Perjadins**
- A **School** may appear on several **Perjadins**, but never at the same date and start time twice — on one **Perjadin** or across several ([ADR-0043](./docs/adr/0043-a-sub-cluster-may-be-covered-by-several-perjadins.md), #408)
- Each of those **Schools** gets one or more offline **Sessions**, each on its own date and start time inside the **Perjadin**'s range — the **Group** travels once and teaches on several days
- Two offline **Sessions** at **different Schools** on one **Perjadin** cannot share a date _and_ a start time; the **Group** cannot be at two **Schools** at once — two **Groups** can. Two live ones at the **same School** and the same moment are **not** allowed either: parallel rooms are recorded as **one Session** whose **Teaching Team** lists everyone who taught ([ADR-0038](./docs/adr/0038-offline-sessions-carry-no-stream-and-parallel-rooms-are-one-session.md), reversing [ADR-0019](./docs/adr/0019-offline-sessions-carry-a-stream-and-a-school-gets-many-per-trip.md)). A cancelled **Session** never blocks its slot
- Online **Sessions** are arranged one **School** at a time, because each is held at a moment of its own — there is nothing a batch of them would share
- A **Perjadin** yields exactly one **Perjadin Report** covering the whole **Group**, itemising every transaction recorded on it; their sum is its **Uang Perjalanan Terpakai**. On a trip with none the Report is empty, and nothing records a new one ([ADR-0060](./docs/adr/0060-trip-spending-is-recorded-outside-the-app.md)). It is never filed and has no deadline ([ADR-0055](./docs/adr/0055-the-perjadin-report-is-neither-filed-nor-due.md))
- An offline **Session**'s **PIC** is its **Perjadin**'s; an online **Session** has **no PIC** — a third-party LMS runs online delivery ([ADR-0035](./docs/adr/0035-online-sessions-track-no-pic-and-file-no-session-record.md))
- A **Session** is judged from the **PIC**'s vantage point — one **Session Record** about the visit — and from the **Participants**', who leave **Participant Feedback** on the **Class** they sat in. The third vantage point, the teacher's **Class Record**, is **deferred** (below)
- **Class Records are deferred for both modes** (T3, [#153](https://github.com/mafiefa02/sugt/issues/153)): the filer was a signed-in **Person**, and both modes now teach as names who cannot sign in and file — so nobody files one and no **Session** expects any. The old "two professors, one per **Stream**, six per online Session" no longer describes anything. How name-taught teaching is evaluated is a later decision (see Open questions)
- A **Rating** of 7 or below cannot be filed on a **Class Record** or a **Session Record** without saying what went wrong. A **Participant** owes nothing and is held to no such rule
- Nothing is required and nothing is blocked. The tool names who has not filed so they can be chased; **Participants** cannot be named, because nobody knows who was in the room
- **Participant Feedback** is never part of a **Session Record**, and neither is derived from the other
- A **Perjadin Evaluation** is filed through an unauthenticated token link shared from the **Perjadin**, by a filer who self-declares a Role (**Narasumber**, **Pendamping** or **Pimpinan**) and a Name — no sign-in, no Group-membership gate, and no limit on how many are filed (ADR-0024)
- One **Perjadin** may cover several **Schools**, so it sits behind many **Session Records**
- A **Story** is written by **Staff** about exactly one **School**, and is the only Programme narrative a public page ever carries — nothing filed after a **Session** or a trip is ever a source for one
- A **Story** may name a **Stream**, since a piece is usually about one; its **Cluster** is the **School**'s and is never stated separately
- A **Story** is never about a **Perjadin**. Public narrative and the trip that carries the money stay apart

## Example dialogue

> **Dev:** "School 17 had a **Session** last week — can I tick it off?"
> **Domain expert:** "Tick off the **Session**, yes — all three **Classes** get taught every time. But read the **Class Records**: the **Student Class** scored 4 on **Comprehension** from both professors."
> **Dev:** "Both? So there are two records for one **Class**."
> **Domain expert:** "Six for the **Session**. Two professors, three **Classes** each. If STEM says 8 and Research says 4 on the same cohort, that is the most useful thing on the screen."
> **Dev:** "And the **PIC** files one of those six?"
> **Domain expert:** "None of them. The **PIC** did not teach — they file a **Session Record**, about the visit: was the room usable, did people turn up, did the School help. Different questions, because they were standing at the back."
> **Dev:** "So which **Class** is in trouble at School 17?"
> **Domain expert:** "Now you can ask that. It is on the concerns list by **Class** and by **Aspect** — and a 4 always comes with an explanation, because nobody can file one without."
> **Dev:** "And the **Participant Feedback** goes in the same place?"
> **Domain expert:** "No. Never put those together. A **Class Record** gets written frankly because only colleagues read it."
> **Dev:** "So to know how much teaching has happened overall, I count **Perjadins**?"
> **Domain expert:** "No — count **Sessions**. Six of a School's ten are online and never had a **Perjadin** at all."

## Flagged ambiguities

- "domain" was used both for the STEM & Research **Track** and for the web address the site is served from (the public site versus the internal tool on its own subdomain) — resolved: **Track** for the former, "domain" only ever means the web address.
- "event" was used for the whole of SUGT — resolved: the whole is the **Programme**; "event" is free for individual occurrences.
- "the STEM and Research domain" (one thing) and "2 domains (STEM and Riset)" (two things) were both used — resolved: one **Track** containing two **Streams**.
- The team says "Riset", "Perjadin" and "Sesi"; the codebase is English — resolved: **Research** and **Session** translate cleanly and are used; **Perjadin**, **PIC**, **GTK** and **MS** do not and are kept.
- **Classes** were first described as two, split by **Stream** ("2 classes since we're handling 2 domains"), and later as three, split by audience (GTK, MS, students) — resolved: the division is by audience. **Stream** is subject matter that every **Class** receives, never a way of dividing cohorts.
- **Teaching Team** was open between "a fixed named body" and "whoever teaches" — resolved: a maintained roster. A **Group** names its **Teaching Team** members when the **Perjadin** is planned, before anyone has taught anything, so they have to be nameable in advance.
- "user" and **Person** were used interchangeably — resolved: a **Person** is a human the records name; a user is a sign-in identity that a **Person** may not have yet. A **Group** can contain a **Person** who has never signed in.
- A **Session Record** was once six parts split by **Class** and **Stream**, each owed by whoever taught that **Stream** — resolved: the unit is the person filing, not the teaching thread, and **Stream** does not divide it at all.
- What a **Rating** is attached to moved twice: first to each **Class**, then to each **Aspect** — resolved: **Aspects**. A score against a cohort said only _that_ a **Session** went badly; a score against an **Aspect** says _what_ did. Nothing counts **Classes** any more.
- "evaluation" was used for three different things — the internal **Session** form, the **Participant** one, and the travel one — resolved: they produce a **Session Record**, **Participant Feedback** and a **Perjadin Evaluation** respectively. Unqualified "evaluation" names none of them.
- The team says "evaluation form" for both the internal one and the **Participant** one — resolved: the internal form produces a **Session Record**; the **Participant** one produces **Participant Feedback**. "Evaluation" unqualified names neither, because the whole point is that they are different documents.
- The public narrative had three names and no term — "stories and photographs" in product.md, "published items" in ADR-0008, _Cerita_ in the design — while every internal record had a precise one. Resolved: one authored piece is a **Story**. "Publishing" remains the act, and names no document.
- The unit an offline **Session**'s travel is planned around was the **School** — a **Perjadin** was planned by picking Schools one by one and its destination was free text — while the thing actually being travelled to was a handful of Schools near each other. Resolved: the **Sub-Cluster** is that thing and is now named. A **Perjadin** goes to one, and the Schools follow from it rather than being assembled by hand each time.
- "A **Sub-Cluster** is one journey" was the glossary's reading until a Sub-Cluster's Schools could not all be visited in one go — two on Monday and Tuesday, the third only the following Monday. Resolved by [ADR-0043](./docs/adr/0043-a-sub-cluster-may-be-covered-by-several-perjadins.md): a **Sub-Cluster** bounds which **Schools** one **Perjadin** may combine, and may be covered by several **Perjadins**. A **Perjadin** still goes to exactly one.
- **Sub-Cluster** was very nearly called a "school group", which is unusable: **Group** is the travelling party, so "the group goes to the school group" names two different kinds of thing with one word in one sentence. _Kelompok Sekolah_ — what the team says — was the other candidate and was rejected on the rule stated at the top of this file: Indonesian is kept only where no English term means the same thing, and unlike **Perjadin** or **GTK**, this concept translates. "Sub-Cluster" also carries its relationship to the **Cluster**, which "Kelompok Sekolah" does not.
- A **Session** was a calendar day and nothing finer, on the ground that Indonesia spans three time zones and a date needs no zone to be unambiguous. Resolved: a **Session** now carries a start time as well, and the reasoning is preserved rather than overturned — the time is local to the **School**, and the **Time Zone** that makes it meaningful comes from the **Province**, which is a fact the Programme already held. What was rejected is storing a Session as an _instant_, which would have made every reader convert before they could read it.
- The source spreadsheet groups **Schools** by island (Sumatera, Jawa, Kalimantan, Sulawesi/Maluku/Papua) and separately by numbered **Cluster**, and the two do not agree — Jawa splits across two **Clusters** and Kalimantan merges with Sulawesi into one — resolved: only the **Cluster** is a level the Programme is organised by. The island grouping is a way of reading a spreadsheet and has no term here.
- **Stream** was a property of the **Teaching Team** — a professor was assigned to STEM or Research when a **Group** formed — and a **Session** taught both at once. Resolved: for **offline Sessions**, **Stream** is now a property of the **Session** itself, and one occasion is one Stream; the same people may teach a Research Session then a STEM one. Online Sessions are unchanged. See [ADR-0019](./docs/adr/0019-offline-sessions-carry-a-stream-and-a-school-gets-many-per-trip.md).
- An **offline Session** carried one **Stream**, and two at the same **School** and moment were allowed as parallel **Streams** (ADR-0019). Resolved: the material taught in a **Session** is not specific to STEM or Research but a combination of both, so **no Session carries a Stream**; parallel rooms are **one Session**, and a **School** holds at most one live offline **Session** per date and start time on a trip. **Stream** remains a **Programme** concept — every **Class** is taught in both — just not a property of a **Session**. See [ADR-0038](./docs/adr/0038-offline-sessions-carry-no-stream-and-parallel-rooms-are-one-session.md).
- **Teaching Team** was "a maintained roster of named People". Resolved: they are **names**, never People and never invited, because the professors who teach will not sign in — trip-scoped on a **Perjadin** ([ADR-0020](./docs/adr/0020-teaching-team-members-on-a-perjadin-are-trip-scoped-names.md)) and session-scoped on an online **Session** ([ADR-0022](./docs/adr/0022-online-sessions-carry-a-stream-and-name-teachers-as-session-scoped-names.md)). The **Person** role `Teaching Team`, which had survived only for online Sessions, was **retired in T3** ([#153](https://github.com/mafiefa02/sugt/issues/153)) — so "Teaching Team" now names one thing, a set of names, and every **Person** is **Staff**.
- A **Perjadin**'s date range was a **hand-typed pair of fields** ("Mulai"/"Selesai"), entered separately from the departure and return dates the trip also carried — two sources of truth for the same span. Resolved: the range **is** the departure→return dates now and is derived from them, never typed; correcting a leg date resizes the range (and is refused if that would strand a still-scheduled **Session**). See [ADR-0021](./docs/adr/0021-perjadin-date-range-is-departure-and-return.md). Resolved again by [ADR-0041](./docs/adr/0041-a-perjadin-carries-no-travel-legs-and-its-dates-are-typed.md): the legs are gone — many trips are PP, so one departure and one return describe nothing — and the range is two typed dates once more, with the same resize-and-clamp rule on the **Ubah tanggal** edit.
- **Staff** vs **DITSAMA** vs **Pendamping**: previously only the **role label** rendered as "DITSAMA" (the stored value staying `Staff`, #116). Resolved ([#141](https://github.com/mafiefa02/sugt/issues/141)): the role now reads **by context** — **DITSAMA** on surfaces away from a **Perjadin**, and **Pendamping** on a Perjadin's own surfaces (its **Group** list, the acquittal receipts, the "confirmed with the Pendamping" **Preparation Item**). One role, two context-dependent labels. No user-visible "Staff"/"Staf" remains in the internal app; the **stored** value is still `Staff` and no data migrates.
- Finance's workbook groups its budget by **Kelompok** ("Kelompok 7"), and that Kelompok is a **Sub-Cluster** — the same _Kelompok Sekolah_ this glossary already maps — not a **Group**, the _Kelompok Perjalanan_. Its **Klaster** is likewise a **Cluster**. Some of its other words are ambiguous or inconsistent between rows and tabs, and some labels are wrong. `/keuangan` shows them exactly as written and they are not glossary terms; only **Blok**, **Budget Line** and **Expenditure** are ([ADR-0064](./docs/adr/0064-keuangan-displays-the-block-b-tab-of-finances-spreadsheet.md), [ADR-0066](./docs/adr/0066-keuangan-reads-finances-lpj-workbook-as-xlsx.md)). The Block B tab's **Alokasi** — new money told from a carried balance by a helper column — is retired with that tab.

## Open questions

- **What replaces Class Records for a Session whose teachers are names, not signed-in People?** Making both modes name-taught ([ADR-0019](./docs/adr/0019-offline-sessions-carry-a-stream-and-a-school-gets-many-per-trip.md), [ADR-0020](./docs/adr/0020-teaching-team-members-on-a-perjadin-are-trip-scoped-names.md), [ADR-0022](./docs/adr/0022-online-sessions-carry-a-stream-and-name-teachers-as-session-scoped-names.md); neither mode carries a **Stream** now, per [ADR-0034](./docs/adr/0034-online-sessions-are-no-longer-single-stream.md) and [ADR-0038](./docs/adr/0038-offline-sessions-carry-no-stream-and-parallel-rooms-are-one-session.md)) leaves this **deliberately deferred** on both sides. Offline **Sessions** produce no **Class Records** (their teachers cannot sign in to file), and `delivered / 10` no longer describes a School whose offline count is variable. Online is now the same shape: an online **Session**'s teachers are names too, so the old "six Class Records per online Session, two professors one per Stream" no longer holds, and how online Class Records are counted and filed follows the same later decision. The **six online Sessions per School** and online progress (`delivered / TOTAL_SESSIONS_PER_SCHOOL`) are untouched. How name-taught delivery is evaluated and counted is a later decision, not an oversight.
- When is a **Final Project** due? Still unset.
- Each **Cluster**'s **Problem** — the specific challenge drawn from its **Topic**. The four **Topics** are set (Mitigasi Bencana, Smart City, Ketahanan Pangan, Waste Management). The **Problems** currently in the seed are **invented placeholders**, plausible for each **Cluster**'s geography but not DITSAMA's. They exist so screens have something real-shaped to render; treat any of them appearing in a design or a document as unconfirmed.
- No stages are defined between a **School**'s first and last **Session**, and **Final Projects** are not tracked at all. Progress is therefore **Kegiatan terlaksana** in the internal tool and delivered **Sessions** out of eight on the public site, and nothing else — this is the deliberate position, not an oversight.
- The ITB documents a **Perjadin Report** produces have no terms here yet, except **SPPD**, now a kind of **Perjadin Document** ([#441](https://github.com/sugt-itb/sugt-itb-26/issues/441)). The others' real names — Surat Tugas, SPJ or otherwise — need confirming against actual paperwork before they enter the glossary or the code. **No completed example exists to confirm them against**: nobody has filed one for this Programme, and no prior trip's set is available to borrow. The first real Perjadin is what produces one, so these terms stay out of the glossary until then — see the amendment to [ADR-0007](./docs/adr/0007-the-tool-generates-the-acquittal.md).

  **What a transaction is spent on is no longer open.** The Programme's approved budget names eleven recurring line items across all twenty-three travel groups, and those are what a transaction is categorised by. They are Indonesian because they are what goes on the paperwork, and they live in `packages/domain` rather than here: a category is a value a column may hold, not a term this glossary defines. Each transaction also carries a **`participant_type`** — likewise a column value, not a glossary term — recording which cohort the spend served: **Siswa** (the Student Class) or **GTK-MS** (the GTK and MS Classes together). The document those categories will eventually be typed onto is still the open question above.

- **`/monitoring` renders illustrative mock figures, not the domain.** The overview page ships (#178) as a presentational scaffold: every number on it is invented. Its domain gaps are now **settled** ([#195](https://github.com/mafiefa02/sugt/issues/195)): a Session's Sesi is its per-School date **rank** ([ADR-0027](./docs/adr/0027-a-sessions-sesi-is-its-per-school-date-rank.md), no longer cosmetic), and the two Luring Sesi windows are `LURING_SESI_WINDOWS`. What remains open is only the **wiring**: replacing the mock with real queries — the ranked Session numbering, the timeline/overdue warnings against the windows, and the activity metric — deferred to [#196](https://github.com/mafiefa02/sugt/issues/196). Treat any of its rendered values as unconfirmed until then.
