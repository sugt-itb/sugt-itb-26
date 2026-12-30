# What we're building

Two applications for the STEM & Research Track of SUGT: a public site that shows the
Programme to the world, and an internal tool that tracks its delivery and travel
administration.

This document describes their **surfaces** — what exists on screen and how it behaves.
It assumes the vocabulary in [`CONTEXT.md`](../CONTEXT.md) and does not repeat it. Why
any given decision was made is in [`docs/adr/`](./adr); this file links out rather than
re-arguing.

Where something here is proposed but not yet ratified, it says so.

---

## The public site

`@sugt/public`. Audience: the ministry, participating Schools, and anyone who goes
looking for the Programme. It doubles as DITSAMA ITB's portfolio, which is the reason
it exists at all.

**At launch it leads with scope, not delivery.** Schools committed, Clusters, Topics,
provinces covered, who is involved. Those are true on day one and impressive from the
start. Delivery figures — Sessions delivered, Schools reached — appear as they accrue.
Conflating the two means publishing "0 of 47 Schools reached" at launch, which is worse
than publishing nothing.

**Scope figures are reference data.** Schools are fixed, and Clusters and Topics are
fixed now they are allocated. They change rarely enough to be seeded by migration rather
than edited — but the database is still their single source of truth, not a static file
in this repository. Two authored copies of the same 47 Schools drift silently, and this
is the portfolio site.

**Both scope and delivery figures come from an aggregates endpoint** served by the
internal app, so the public site launches after the internal app rather than before it —
see the amendments to
[ADR-0008](./adr/0008-public-narrative-is-authored-in-the-internal-app.md). The public
app holds no database credentials and no Supabase client of its own; it reads the
endpoint and caches. That is what makes
[ADR-0001](./adr/0001-public-site-reads-aggregates-only.md) and
[ADR-0002](./adr/0002-two-apps-in-a-pnpm-workspace.md) constraints rather than
conventions.

**Not everything on the scope band is a figure from the database.** Four stats lead the
page, and only the first is fetched: 47 Schools across 16 provinces. Two Streams, three
Classes per School and eight Sessions per School are `@sugt/domain` constants both apps
already hold. Serving those over the endpoint would put the same fixed set in two places,
which is the duplication the ADR-0008 amendment exists to remove — just pointing the
other way.

**The delivery band is absent until there is delivery to report.** It renders only once at
least one Session has been delivered, so launch day is scope → Streams → Clusters with no
gap, and the band appears by itself after the first trip. "0 Sesi terlaksana · 0 Sekolah
terjangkau" under a caption promising the figures will grow is the screen
[ADR-0001](./adr/0001-public-site-reads-aggregates-only.md) names as worse than publishing
nothing.

**A failed fetch never degrades to zeros.** At build time it fails the deploy; at runtime
the last good payload keeps being served. The internal app being down is invisible to
visitors, and a zero on the page is always a real zero. That holds until the next deploy and no
further — caches do not survive one — and it is a measured property of one caching model rather
than a setting, which is why it has an ADR of its own:
[ADR-0014](./adr/0014-the-public-site-uses-the-pre-cache-components-caching-model.md).

**There is a search page, and it queries nothing.** Schools and Clusters are already on the page
in the scope payload the site fetched; searching them is a filter in the browser. Forty-seven
Schools and four Clusters is a browsable set, and a search box that reaches the database would be
the one hole in an app that deliberately holds no credentials.

**The site carries no narrative.** Stories are no longer written or published, Final Project
pieces included ([ADR-0067](./adr/0067-stories-are-no-longer-written-or-published.md)). Class
Records, Session Records and Perjadin Reports never reach a public page — not filtered, not
flagged, not summarised. An internal record is only worth keeping if its author is certain it
will never be public.

Content is in Indonesian.

---

## The internal tool

`@sugt/internal`. Two roles, and no third: **Staff** (DITSAMA employees, leadership
included) and **Pimpinan**, who sign in read-only
([ADR-0025](./adr/0025-pimpinan-is-a-second-signed-in-read-only-person-role.md)). Sign-in is an **ITB
account** (ITB's Microsoft tenant) **or Google**, restricted to an invite list either way: a
Person whose roster email is an ITB address may use either button, anyone else Google, and a
`person` row is required whichever is used. See
[ADR-0003](./adr/0003-google-sign-in-with-an-invite-list.md) and
[ADR-0062](./adr/0062-itb-microsoft-sign-in-beside-google.md).

**Masuk** (`/masuk`) shows two stacked buttons, the same size and full width, neither primary:
**Masuk dengan akun ITB** first, in Microsoft's dark sign-in style with its four-square logo, then
**Masuk dengan Google**, in Google's light style with its "G". While either sign-in is under way
both are disabled and the one pressed reads "Menghubungkan…". Under them: "Gunakan akun ITB atau
akun Google yang terdaftar." Every refusal — not on the list, revoked, or an address that is not
ITB's on the ITB button — shows the same one sentence.

**A deep link survives sign-in.** A signed-out Person who opens any page behind sign-in — most
often a **Lihat Detail** link on the company's Unified Dashboard, such as `/`, `/sesi-daring` or
`/feedback` — is sent to **Masuk** (`/masuk`) carrying that page's path and query string, and lands
on it after signing in. A Person already signed in who opens `/masuk` with a destination goes
straight to it. Only a path on this app is honoured; anything else is dropped. Without a
destination a Person lands where they always have: Staff on `/pendamping`, a Pimpinan on `/`.
Sign-in only decides where to go. A page the Person may not read still turns them away with its own
guard, exactly as it does when they follow a link while signed in. A refused sign-in returns to the
one rejection message and does not carry the destination.

**Nothing is approved.** There is no approver, no queue, no submitted-and-returned state on an
acquittal, and no lifecycle on a Perjadin beyond its dates. Whatever sign-off DITSAMA does happens
where it happens today; the tool records what a trip spent, with the evidence. This is said plainly because the shape is so common that its absence reads as an
omission, and because an early design drew it in full.

Access splits along one line: **delivery data is open, money is not.** Anyone signed in
can read every Session, every Class Record and Session Record, and every progress view — with
Groups assembled per
Perjadin and no standing team per Cluster, that openness _is_ the continuity mechanism.
Perjadin Reports and their financial detail are Staff-only. Writing stays with the
record's owner throughout.

**Popups that take data are a big fixed panel** (#417), because Staff work the tool mostly from
phones during a Perjadin. Catatan Sesi, Tambah/Ubah Sesi, Ubah Group,
Ubah Sesi daring and both Persiapan popups open as a panel about 900px wide and nearly the screen's
height on a laptop, and as the whole screen on a phone. It keeps that size however much is added —
twenty checklist items — with the title pinned at the top, the buttons at the
bottom, and only the fields between them scrolling. Confirmations and single-value edits stay small
popups.

**On a phone, pages keep 16px side margins** (28px from 640px up) (#418), so the content gets the
width; the top bar uses the same gutter, and so does `/pendamping`, whose cards also sit 12px
inside their border on a phone (#419). Tables still scroll sideways inside their own frame.
`/log`'s filters stack below 640px, and on the Laporan each transaction's receipts wrap under
it.

**An upload to Google Drive says that it is running** (#420). A line's Unggah bukti shows a spinner with "Mengunggah ke Google Drive…" — "Mengunggah 2 dari 3
berkas ke Google Drive…" when several files go at once — and "Jangan tutup halaman ini sampai
selesai." under it. Once the files are in Drive it reads "Menyimpan…" while the app records them.
There is no progress bar. In a popup it sits directly above the buttons; for Unggah bukti it sits
under the line's receipts. Until it is over, the popup cannot be closed (its close button is
disabled, and Esc and a click outside do nothing), its fields are disabled,
and reloading or closing the tab asks first. Then everything unlocks and the usual result shows.

### Tampilan Pimpinan — an Administrator sees the app as a Pimpinan

**Only an Administrator has the switch** (#624). It sits in the sidebar's footer, directly above Mode
Gelap, as a row labelled **Tampilan Pimpinan**; on the collapsed sidebar it is an icon button above the
theme button, filled while on; and on a phone it is in the drawer, with a small "Tampilan Pimpinan"
badge in the top bar while it is on. Everyone else sees nothing, not a disabled control.

**While it is on, the whole app treats them as a Pimpinan**: the sidebar, pages, exports and buttons,
and the server refuses the writes it refuses a Pimpinan. What a Pimpinan can do stays available, such as
issuing a feedback QR and opening Lihat arsip. They stay themselves: their own name shows, with
"Pimpinan" under it. Nothing is stored about it and the Log has no entry.

**Switching keeps the page**, filters included. Turning it on from a page a Pimpinan cannot open —
`/pendamping`, `/pretest`, `/posttest`, `/orang`, `/log`, `/pengaturan`, `/perjadin/baru`,
`/perjadin/pengaturan` or `/sesi-daring/baru` — lands on `/` instead. Opening one of those by its
address while it is on answers as it does for a Pimpinan, and the 403's "Kembali ke Dashboard" leads
back to the switch. Turning it off always stays on the page.

**It lasts until it is turned off, the Person signs out, or the browser session ends**, and covers every
tab of that browser. A tab opened before the switch keeps its old buttons until it reloads; saving from
it answers 403. A browser set to restore its last session may keep it on after it is closed.

### Coverage view — the landing screen

Every School with its delivered count, grouped by Cluster. Answers "where are we
overall" at a glance.

**Reading it needs a grant.** The Dashboard (`/`) is the overview surface for leadership and
for the Staff who steer the Programme: a **Pimpinan** reaches it by role, and a **Staff** Person
by holding **Dashboard Viewer** or **Dashboard Editor** (an **Administrator** implies both). Any
other Staff Person — a grant-less one, or one holding only **Perjadin Editor** or **Daring Editor** —
is sent to their own landing screen, `/pendamping`, instead — the mirror
of the redirect a Pimpinan gets from `/pendamping`. See
[ADR-0037](./adr/0037-dashboard-read-is-gated-by-a-grant.md).

It shows counts, and nothing else. No health indicator, no flagging, no colour. Nothing
is ever "overdue" either — no Session ever asserted a due date — so a School behind on
pace shows a low delivered count and noticing that is a human reading the number. See
[ADR-0006](./adr/0006-sessions-are-created-when-arranged.md).

**It is a read surface and nothing else.** It used to be where both kinds of arranging
started, by selecting Schools and acting on the selection. Neither starts here now: a trip
is planned around a **Sub-Cluster** rather than a hand-assembled set of Schools, and an
online Session is arranged one School at a time. Nothing is left for a multi-selection to
mean, so there is no selection.

What that costs is the thing the old design was proudest of — planning in front of the
delivered counts rather than from memory. It is a real loss and it is accepted: the counts
decide _which Sub-Cluster is next_, and that reading now happens before you leave this
screen instead of inside the form you launched from it. Since one Sub-Cluster may need several trips
([ADR-0043](./adr/0043-a-sub-cluster-may-be-covered-by-several-perjadins.md)), the reading is per
School: _which Schools are next_, and the trip is planned around the Sub-Cluster they share.

**The Dashboard has three tabs**, left to right: **Pelaksanaan** (delivery, the default),
**Persiapan Program** (the free-standing Preparation Cards, named Persiapan until #423) and
**Persiapan Luring**.

#### Pelaksanaan — the summary cards

Under the Kegiatan Terlaksana card sit four progress cards, two across on a phone and four on a wider
screen. Each shows a whole percent and, under it, a muted line with the count and denominator behind
it (#551):

| Card              | Percent and line                                                                 |
| ----------------- | -------------------------------------------------------------------------------- |
| Progress Pretest  | Schools with **all four** Pretest boxes ticked over all Schools: "12/47 sekolah" |
| Progress Daring   | delivered online Sessions over Schools × 6: "140/282 sesi"                       |
| Progress Luring   | delivered offline Sessions over Schools × 2: "47/94 sesi"                        |
| Progress Posttest | Schools with all four Posttest boxes ticked over all Schools                     |

- **Pretest and Posttest count Schools, not boxes.** A School counts only once all four of its boxes
  (2 streams × 2 participant types) are ticked; three of four adds nothing. It is the same rule
  Kegiatan terlaksana and `/sekolah` use.
- **Daring and Luring are measured against the full plan**, not the Sessions arranged so far, and a
  School that over-delivers is not capped.
- The per-Cluster Pretest Terlaksana and Posttest Terlaksana tables below still count each box apart:
  a cell is the Schools in that Cluster with that one box ticked.

#### Persiapan Program — two orders

**Urutkan** offers two orders, each combining date and progress (#466):

- **Tanggal: Terdekat**, the default: by start date, earliest first; on one date, the least-prepared
  card first.
- **Persiapan: Terendah**: the least-prepared card first; equally prepared ones by start date.

Progress is the share of a card's items ticked, an empty checklist counting as 0%. What is still tied
keeps the order the cards were made in. The date is the start date, not counted from today, so past
cards stay where they are. Neither order touches the Peringatan block.

#### Persiapan Luring — one week's Preparation Checklists

**Persiapan Luring** follows, week by week, how far each Perjadin's Preparation Checklist has got
(#423). It is open to everyone who can read the Dashboard and is **read-only for all of them**,
Staff included: nothing on it ticks or unticks a box.

- **A week is Monday to Saturday.** It opens on the current week by today in WIB; on a Sunday, on the
  week that starts the next day. The arrows step a week back or forward, **Minggu ini** returns to
  the current week, and a date field with **Lihat** (or Enter) jumps to the week of any date picked. The week is in the URL
  (`/?minggu=2026-10-12`), so it survives a reload and switching tabs; such a link opens on this tab.
- **A Perjadin belongs to the week its start date falls in**, and one starting on a Sunday to the
  week that follows: "Kelompok 12 · 11–14 Okt 2026" starts on Sunday 11 Okt and is in the week of
  12–17 Okt.

It shows three things, all worked out afresh on every load:

1. **A summary** titled "Persiapan Luring 12–17 Okt 2026" (or "28 Sep – 3 Okt 2026", "28 Des 2026 – 2
   Jan 2027"): the share of boxes ticked over all boxes, summed across the week's Perjadins each with
   its own list, as a whole percent, with "{ticked}/{all} item · {n} Perjadin" beside it. A week with
   none reads "Tidak ada Perjadin minggu ini".
2. **Per item**: one row for every item on at least one of the week's lists, under the item's own
   wording (a Cluster's or a Perjadin's rewording is the same item), with a bar, "{x}/{y} Perjadin" (y
   being the trips it is on) and the percent. The lowest percent comes first; equal ones keep the
   checklist's order. On a phone a long label wraps above its bar.
3. **One card per Perjadin**, by start date: its name, Schools, "PIC: …" and its own percent in the
   usual tones. Opened, it lists its checklist with every box disabled.

### Sekolah — every School and its progress

`/sekolah` lists every School with its Cluster and Kabupaten/Kota, and `/sekolah/[slug]` lists one
School's Sessions. Both measure the School by **Kegiatan terlaksana** (#540): its delivered Sessions
plus its completed assessment units, over 10, as the Dashboard does across the Programme.

- **Direktori Sekolah** shows it as a "Kegiatan terlaksana" column, "n / 10" and a meter, in every row.
- **Detail Sekolah** shows the same number, "n / 10 Kegiatan terlaksana". Since it lists only Sessions,
  one line under it explains the rest with box counts: **"Pretest 3/4 · Posttest 0/4"**.
- **A unit is all-or-nothing.** Three of four pretest boxes earns nothing, though the line still shows 3/4.
- **The figure is not capped**, as the Session limit is deliberately unenforced. A School that
  over-delivers can read above its true progress, or above 10.

### Kalender — what happens on which day

`/kalender` is a month view of the Programme's **Sessions** and its Schools' **Pretest** and
**Posttest** days (#627, [ADR-0068](./adr/0068-kalender-reads-the-apps-own-data.md)). It reads what the
app already stores and keeps nothing of its own, so a Session moved or cancelled elsewhere is right on
the next visit. Everyone signed in can open it.

Each day shows neutral pills with the School's name, then "(+N)" for the rest; a phone shows only the
"(+N)". Choosing a day lists its activities in a panel, on the right on a laptop and in a drawer from
the bottom on a phone:

| Activity          | Day                 | Label                                                                         | Time                                                            |
| ----------------- | ------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Offline Session   | its date            | `Sesi luring`                                                                 | `09:00 WIB`, or `09:00 WIT · 07:00 WIB` at a School outside WIB |
| Online Session    | its date            | `Sesi daring`                                                                 | `20:00–22:15 WIB`, or `20:00 WIB` when it has no end time       |
| Pretest, Posttest | the Assessment Date | `Pretest STEM dan Riset`, `Pretest STEM` or `Pretest Riset`; `Posttest` alike | none                                                            |

- **A Session links to its page.** A test has no page, so it has no link.
- **STEM and Riset on one day are one entry** per School and test. Otherwise a School with two
  activities on a day has two entries, and both count towards the pills and "(+N)".
- **A day reads Pretest, Posttest, then Sessions by when they actually start**, whatever their zones.
- **Cancelled Sessions are hidden.** A test's day shows whether or not its boxes are ticked.
- **Upcoming Sesi daring do not appear**, because an online Session is recorded only after it happened.

### Pretest and Posttest — which Schools have had each test, and when

`/pretest` and `/posttest` are where a Daring Editor records that a School's Pretest or Posttest was
administered (#247, #578), and keeps the days it is on (#628). The two screens are the same grid, and each shows and changes only its own
test. They are separate pages because the tests fall at different points in the Programme: the Pretest
before teaching, the Posttest after it.

- **Only a Daring Editor or an Administrator sees them.** Their sidebar links sit together, Posttest
  right after Pretest. Anyone else, Pimpinan included, has no link and gets a 403 at the address.
- **One row per School, under its Cluster's heading**, with four checkboxes: STEM · Siswa, STEM ·
  GTK-MS, Research · Siswa and Research · GTK-MS. **Cari sekolah** narrows the rows by School name, and
  a Cluster with no match disappears.
- **Every tick saves at once**, with no Simpan button. Un-ticking removes the record. If a save
  fails the box goes back and the page says so.
- **A tick means the test was held, never how anyone did.** No score is asked for or stored.
- **Neither test waits for anything.** A Posttest box can be ticked with no Pretest ticked and no
  Session delivered, on any date.
- **A Tanggal column** follows the boxes: the School's dates for this test, one line per Stream, earliest
  first — `STEM 2026-09-18, 2026-09-19`, or "—" for none — and an **Ubah** button.
- **Ubah opens "Ubah tanggal Pretest"** (or Posttest) with a **STEM** and a **Riset** list, each with date
  inputs, a remove button per date and **Tambah tanggal**. Nothing is saved until **Simpan**, and closing
  any other way discards the changes. An empty input is ignored, but a half-filled
  one stops the save. The same date twice in one Stream
  blocks Simpan. Removing every date is allowed. If a save fails, the dialog stays open with what was
  typed.
- **Dates and boxes are independent.** Any date is allowed, past or future. Saving one ticks nothing,
  ticking needs none, and dates change no progress figure.

The Dashboard, `/sekolah` and Detail Sekolah read the same boxes. The dates appear on `/kalender`.

### Pendamping — your own trips

`/pendamping` is a Staff member's own trips and nothing else. A Pimpinan is sent to the Dashboard
instead. A grant-less Staff member lands here, and so does every Staff member right after
signing in.

**A Perjadin Editor or an Administrator gets two tabs here, "Anda" and "Pendamping Lain"** (#440,
#539), because showing a Staff member how to use `/pendamping` means a screenshot of _their_ page:

- **Anda** is the page described below, greeting included.
- **Pendamping Lain** has a searchable picker, "Pilih pendamping…", over every Staff Person
  but the viewer, deactivated ones included, matching name and email, though only names are displayed. Choosing one shows that Person's **Perjalanan Dinas
  Anda** and **Perjalanan Dinas Sebelumnya** exactly as they see them — the same titles,
  descriptions and empty state ("Anda belum tergabung dalam Perjalanan Dinas.") — with **no
  greeting**. An id that names no Staff Person reads "Pendamping tidak ditemukan." under the picker.
- The tab and the Person are in the URL, `/pendamping?tab=lain&pendamping=<id>`, so a refresh or a
  pasted link keeps the view.
- **Every control there works, as the viewer**, not as the other Person. A Persiapan tick records the
  viewer, a Tandai is the viewer's call, and an upload or a transaction is logged under the viewer's
  name. Viewing writes nothing.

For anyone else, any other Grant included, those URL parameters are ignored on the server: they get
their own page, with no tabs, and nothing of the other Person is loaded or sent.

It opens with one small line, **"Selamat datang kembali, {nama}"**. Below it are two sections, each listing the trips the person is in the
Group of:

- **Perjalanan Dinas Anda**: the trips not yet over (ending today or later, in WIB), soonest
  first.
- **Perjalanan Dinas Sebelumnya**: the trips that are over, the most recently ended first, with
  every action still on them. It reads "Perjalanan yang sudah selesai, yang terbaru di atas."

**Every collapsed card looks the same** (#419), in both sections, whether the trip is past, current
or future and whether or not the person is its PIC:

```
Kelompok 12 · 11–14 Okt 2026                                  PIC: Aziz Satrio   [Persiapan 0/14]   ⌄
SMA Pradita Dirgantara, SMA Trensains Muhammadiyah Sragen
```

- **Left:** the name, which already carries the dates, with the trip's Schools as a muted line
  beneath it.
- **Right:** "PIC: {nama}", the Persiapan pill (it opens the checklist, which can be ticked there),
  and the chevron.
- **Nothing else.** The card has no Laporan line. The Laporan is reached through **Edit**, on
  `/perjadin/[id]`.
- The two sides share a line whenever they fit, and the name never wraps to make room for the
  right side. On a phone, PIC and Persiapan wrap onto their own line under the Schools.

A card opens to show **Uang Perjalanan Terpakai** — every transaction on the trip, all categories,
the same figure as the trip's screen and its Laporan, and left out on a trip with none (#541) — then
**Evaluasi Perjadin** and **Edit**, then the timeline of Sessions and who is on the trip.
On a phone those two buttons are a full-width two-column grid, an odd last one across the whole
row, and the money row and each Session's buttons wrap rather than
spill sideways. Each section shows three cards with **Tampilkan lebih banyak** for the rest, and is
left out when it has none. With neither, the page says "Anda belum tergabung dalam Perjalanan
Dinas."

**Who is on the trip** lists Pendamping and Pimpinan by name, as plain lists — the Pimpinan being
everyone recorded on one of the trip's Sessions that was not cancelled (#492) — and folds the
Narasumber away by School (#447) — a trip done PP over several Schools often carries a different
six or so at each, full names with titles, which listed flat crowd the card:

```
Narasumber (11)
› Tampilkan Narasumber SMAN 1 Bontang (6)
› Tampilkan Narasumber SMAN 2 Bontang (6)
  Narasumber SMAN 3 Bontang: belum ditugaskan
› Tampilkan Narasumber belum ditugaskan (1)
```

- **The heading counts the trip's Narasumber once each**, the unassigned included. A trip with none
  reads `Narasumber (0)` and nothing beneath it.
- **A Narasumber belongs to a School** when they are in the "Diajar oleh" of one of its live
  Sessions on this trip. Each School's list stands alone: someone who taught at two Schools is under
  both, and someone who taught two of one School's Sessions is there once.
- **A School with nobody in "Diajar oleh"** says "Narasumber {School}: belum ditugaskan", with
  nothing to open. Whoever is in no live Session's "Diajar oleh" — someone whose only Session was
  cancelled included — is under a last toggle, "Narasumber belum ditugaskan", shown only when there
  is someone.
- **Schools go by their earliest live Session**, then by name — the timeline's order. Names inside
  a list go A–Z, one per line.
- **Each toggle opens on its own** to "Sembunyikan Narasumber {School} (n)", and every one starts
  closed on each page load. The height animates, and snaps under reduced motion. On a phone each
  toggle is a full-width tap target, and a long School name wraps.

This is how the trip is usually staffed, shown, not a rule: nothing about entering Narasumber or
"Diajar oleh" changes, and `/perjadin/[id]` still names them per Session (see
[Perjadin](#perjadin)).

**Each Session row of the timeline has its own buttons**: **Tandai** while it is still arranged,
**Feedback**, **Foto & Video** and **Lihat arsip** (#425, #561) — in both sections, since footage is
often added after the trip. A cancelled Session is not in the timeline, so it has none. There are no
Foto & Video buttons on the card's own row: footage belongs to a Session, not to the trip.

**Both open one of the Session's two folders in the company Google Drive, in a new tab** (#561,
[ADR-0063](./adr/0063-session-footage-is-uploaded-to-a-drive-folder-and-copied-into-the-company-archive.md)). The app uploads, lists and checks nothing.

- **Foto & Video** opens the Session's **upload folder** (_Folder Unggah_), and only the trip's
  writers see it: its Group, every Perjadin Editor and every Administrator. Staff put photos and videos
  there through Drive's web page or app; the files stay theirs. Under the timeline, once per card, a
  note says: _"Unggah langsung di Google Drive. Berkas disalin ke arsip perusahaan sekali sehari;
  setelah itu berkas asli boleh Anda hapus."_
- **Lihat arsip** opens the Session's **archive** (_Arsip_): the company-owned copies, which anyone
  with the link can view.
- **The first click makes the folders** — the Session's and the trip's around it, named as in
  [Pengaturan](#pengaturan--the-company-google-drive); Foto & Video makes the archive's too. Later
  clicks open the same folders.
- **Who may add to the upload folder is Drive's sharing**: the trip's writers can edit it, by sign-in
  email, and nobody can open it by link. The list is re-applied right after the trip's Group or PIC
  changes and right after a Person is deactivated (#563), so a Person who leaves the Group loses edit
  access at once; on each click of Foto & Video; and by Periksa koneksi, which is also how a Perjadin
  Editor or Administrator Grant change reaches every trip. An editor someone added by hand in Drive is
  removed each time too.
- **When a folder cannot be opened**, the new tab comes back to this page with a red notice: "Google
  Drive belum tersedia — coba lagi nanti." while Drive is down and the folder does not exist yet, or a
  sentence asking an Administrator to restore the folder from the Google Drive trash when it is there.
  A folder that already exists opens even while Drive is down.

**The card has no Dokumen** (#559,
[ADR-0061](./adr/0061-trip-paperwork-is-not-filed-in-the-app.md)): a trip's attendance sheets and
SPPDs are no longer uploaded or deleted in the tool, by anyone, an Administrator included. The ones
already uploaded are listed on the trip's screen.

### Concerns list

A plain list of **Aspects Rated 7 or below**, across all Schools and all trips, newest first,
each linking to what it came from — and naming the Class where the Rating had one.

**Any single low Rating surfaces an Aspect — never an average.** Nothing is required, so a
Class may carry one Rating or four; and where several people did file, a lone 2 among three 9s
is the most informative number in the set, which is exactly what an average destroys.

Because the score is against an Aspect of a named Class, the list says _which cohort_ and _what
about it_ — "SMAN 8 · Student Class · Comprehension 4" is a different instruction from "SMAN 8 ·
Facilities 3". Internal entries always carry prose, because a Rating that low cannot be filed
without an explanation; Participant entries may not, since they are held to no such rule.

It draws on four sources — Class Records, Session Records, Participant Feedback and Perjadin
Evaluations — and **shows which kind each came from**. A professor scoring Delivery 3 and a
student scoring Instructor 3 are not the same claim, and a screen that flattens them invites
the wrong response. The rubrics do not collide: Comprehension only ever comes from a professor,
Instructor only from the room, Turnout only from the PIC.

This is the only place Ratings are aggregated, and the only reason they are worth collecting
at all. Deliberately a separate screen rather than a column on the coverage view: pace and
health are different questions and get different surfaces.

Seven is a wide net — roughly the bottom two-thirds of the scale — and it is a guess. It is
also what makes prose mandatory on internal records, so it costs writing as well as screen
space, and it lives in four index predicates, so moving it is a migration. Read the first month
of this list before settling it.

### Sessions

A School receives **eight**: two offline, six online. Each teaches all three of its
Classes.

**A Session has a date and a start time, and an offline one's time is the School's.** 09:00 at a School in
Papua is not 09:00 to the professor reading the screen in Bandung, so a time is only
meaningful with its zone attached and is always shown that way — "09:00 WIT". Which zone comes
from the School's Province, since no Indonesian province straddles a boundary. Screens read
from Bandung show the WIB equivalent alongside it. **An online Session is the exception: its times
are always WIB**, wherever the School is (#283), because one Zoom host in WIB runs them all.

A Session comes into existence **when it is written**, never before. The full eight are not laid
out in advance with target dates, because those dates would be invented and a schedule nobody
maintains displays confident wrong information. Progress reads "3 of 8 delivered" without any
planned rows existing.

**An offline Session is arranged, then delivered or cancelled.** It is written when a Perjadin is
planned. A cancelled Session persists, flagged with a reason. It counts for nothing, but a School
that was planned for and missed looks different from one nobody has reached yet — which is the
actionable difference.

**An online Session is recorded after it happened.** A third-party LMS runs online delivery, so the
tool does not schedule one and confirm it later — it **logs a Session that already took place**,
written straight to _delivered_ (ADR-0036). The form is titled "Catat Sesi daring" and its button
reads "Tandai Terlaksana"; the date cannot be in the future.

**Recording, editing and deleting an online Session need the Daring Editor Grant** (ADR-0047, ADR-0052); an
Administrator has it implicitly. **Catat Sesi Daring** on `/sesi-daring` and the form on
`/sekolah/[slug]` are shown only to them, `/sesi-daring/baru` answers 403 to anyone else, and the edit
and delete controls on `/sesi-daring/[id]` are theirs alone. Everyone signed in still reads every
online Session.

**An offline Session's own page, `/sesi/[id]`, has a Foto & Video section** (#425, #561), so a
Pimpinan — who has no `/pendamping` — reaches its photos and videos too. It has the same two buttons:
**Lihat arsip** for everyone signed in, and **Foto & Video**, with its note under it, for the trip's
writers. A cancelled Session shows a button only if its folder was made before it was cancelled, and
says it has none when neither was. An online Session has no section. Whoever writes the
Session's trip — its Group, a Perjadin Editor or an Administrator (ADR-0048) — also gets the Session's
own writes (Tandai terlaksana, Batalkan Sesi, the date edit).

**Only an offline Session has a PIC** — its Perjadin's. An online Session has none: a third-party
LMS runs delivery, so DITSAMA staffs no PIC and an online Session files no Session Record
(ADR-0035). It carries no Stream either (ADR-0034), and no single-cohort "Peserta" — both cohorts
are always taught.

**Online Sessions are recorded one School at a time.** Each happened at a moment of its own — its
own date, its own start and end time — so there is nothing for a batch to share. The screen stands
on its own with a **searchable School combobox** (type a name or a Kabupaten/Kota), and the same
action appears on a School's own page, which is where you already are when you are thinking about one
School. Six of every eight Sessions are online, so this is not a secondary path.

**It names two Narasumber, one per cohort.** One professor taught the Siswa cohort and one taught
GTK-MS, so the form asks for exactly those two names, both required — not a variable list (ADR-0036).
There is no separate "mark delivered" step and no who-taught prompt: the Session is recorded
delivered with its two Narasumber in one act.

**It may say what was taught: its Materi** ([#593](https://github.com/sugt-itb/sugt-itb-26/issues/593)).
The **Session Material**, shown as _Materi_, is optional and picked from one list shared by every
School. The record form and the Ubah Sesi dialog have the same searchable dropdown:

- With nothing picked it reads **Tanpa materi**, and the clear button returns it there.
- It lists every Materi by name. Typing narrows the list.
- When the typed text matches no Materi (ignoring case and surrounding spaces), the last item is
  **Tambah materi "…"**. Picking it adds that Materi and selects it straight away. If it turns out to
  exist already, in another case or because a colleague added it first, the existing one is selected
  and no second one is made.
- A Materi added this way stays in the list even if the form is then cancelled. Removing unused
  ones is an Administrator's job on `/pengaturan`
  ([#594](https://github.com/sugt-itb/sugt-itb-26/issues/594)).

Only a Daring Editor or an Administrator sees the dropdown. Everyone signed in, a Pimpinan included,
sees the **Materi** row on the detail page, with "—" when none is set.

**Correcting an online Session is an edit; removing one is a delete.** Its fields — School, date,
times, the two Narasumber and the Materi — are editable from its detail page, and a Session recorded in error is
**hard-deleted** behind a confirm dialog rather than cancelled. (Cancellation, with a required
reason, remains for offline Sessions, and only while one is still arranged — a Session that was
delivered and then went wrong is a correction, not a cancellation.)

**The Sesi daring list is a table** ([#344](https://github.com/sugt-itb/sugt-itb-26/issues/344)),
built from the same pieces as the Perjadin list: Sekolah, Tanggal, Jam Mulai (WIB), Jam Selesai
(WIB) — "—" when none was recorded — Materi ("—" when none is set) and Status. Only Tanggal sorts, newest first; same-day Sessions
follow their start time the same way. The header stays in view, a row opens its Session, and the
search box above narrows it by School.

#### Impor feedback kertas — paper Participant Feedback on an offline Session

Some Participants fill in a paper form instead of the link. **An offline Session's `/sesi/[id]` has a
section, Impor feedback kertas, that brings those forms in as Participant Feedback** (#584,
ADR-0065). It is **rendered only for a Perjadin Editor or an Administrator**; everyone else, a
Pimpinan included, sees nothing, not a disabled section. The Server Actions and the queries refuse
anyone else again. Online Sessions have no section.

At the top are two helpers. **Unduh templat** downloads the empty `templat-impor-feedback.xlsx`.
**Salin prompt AI** copies the prompt that tells an AI how to transcribe the scanned forms into it,
and says _Prompt disalin_. The prompt tells the AI to leave a double-ticked score exactly as
written ("6 & 7") rather than pick one, so the import refuses that row and a person checks the scan.

**Impor file** opens the dialog, and the flow is upload, preview, commit:

1. **Tipe Peserta**, Siswa or GTK-MS. Required and with no default, because a wrong pick would
   mislabel every row. A GTK-MS file must leave the RBL columns empty.
2. **One `.xlsx`, at most 1 MB.** A real file is about 30 KB for 130 rows.
3. **Periksa** reads the file on the server. It writes nothing. If the file has problems, every one
   is listed, each with its Excel row, its column and the value as read ("Baris 5 · skor-materi:
   "6 & 7" bukan bilangan bulat 1–10"), and there is no import button: fix the file outside the
   app and choose it again. If it is clean, the dialog shows the rows as they will be stored —
   name, the scores with "—" for a blank, the comments clamped — and **Impor N tanggapan**.
4. **Impor N tanggapan sends the same file again**, and the server checks it again from scratch
   before writing; nothing the preview showed is trusted. Then the dialog closes and says
   _N tanggapan diimpor_.

The file is **all or nothing**: there is no skipping a bad row and no editing a row in the app.
The refusals, each its own sentence:

- **the file is over 1 MB;**
- **this exact file is already imported to this Session** — _File ini sudah pernah diimpor ke sesi
  ini_ — checked at Periksa and again at import, whatever the file is named;
- **the Session is not delivered.** While it is still arranged, Impor file is disabled with the
  reason _Tandai sesi terlaksana dulu_. A cancelled Session offers no upload.

**Below the buttons, the Session's imports**, newest first: the file's name, its Tipe Peserta,
"N tanggapan", who imported it and when (WIB). **Hapus** asks _Hapus impor ini? N tanggapan dari
file ini akan dihapus dari Feedback._ and removes the import and every row it brought in. **Deleting
is the only correction**: delete, fix the file, import again — the same file is accepted once its
import is gone. A cancelled Session still lists its imports and still allows deleting them. An
import and a delete each show on `/feedback` straight away, and each is written to `/log`.

### Perjadin

Created inside the tool, because the Group rule is enforced at creation: **one PIC, and
at least one Teaching Team member assigned to each Stream.** Roles are exclusive, so a
valid Group is always at least three people, around four in practice. Two professors
genuinely cover all six teaching threads, because each covers their Stream across all
three Classes.

Creation is a plain validated form — pick a **Sub-Cluster**, dates and people. It is not a
planning aid: no ranking, no suggestions, no coverage data inside the form itself.

**The dates are two typed fields, Tanggal mulai and Tanggal selesai**, both required, the same day
allowed and an end before the start refused. The form asks nothing about getting there — no
Keberangkatan, no Kepulangan, no time, no transport mode — because many trips are done PP, out to a
nearby Sub-Cluster and back, sometimes daily
([ADR-0041](./adr/0041-a-perjadin-carries-no-travel-legs-and-its-dates-are-typed.md)). Each
Session's date picker is bounded by the two dates. On the trip's own screen whoever writes the trip
corrects them with **Ubah tanggal** beside the range; the edit moves no Session, and is refused whole
if a Session still to be delivered would fall outside the new range. Everyone else sees the dates
read-only.

**The form asks for no money.** The tool does not track how much Uang Perjalanan a trip received
([ADR-0051](./adr/0051-the-advance-is-not-tracked.md), #464): the figure is usually unknown unless
someone asks the trip's members. A trip with at least one transaction carries a **Pengeluaran** strip
— a link to the Laporan and one figure, **Uang Perjalanan Terpakai**: the sum of every transaction on
the trip, all categories. A trip with none has no strip, no figure and no link (#541), because "Rp0"
would read as nothing spent. It shows no due date: the Laporan is neither filed nor due (ADR-0055, #489). The
Laporan, its export and the `/pendamping` card show that same number. Nothing shows an amount
received, a remainder or a progress bar.

**A trip goes to one Sub-Cluster.** A Sub-Cluster is a set of Schools near enough that any of
them can share a journey. Choosing it is what decides which Schools may appear on the trip at
all, so the form no longer asks anyone to assemble that set by hand — which was the old
design asking a planner to remember geography the tool could have held.

**One Kelompok may need several trips**
([ADR-0043](./adr/0043-a-sub-cluster-may-be-covered-by-several-perjadins.md)). Two of a Sub-Cluster's
three Schools can be visited on Monday and Tuesday and the third only the following Monday: that is
two Perjadins on one Sub-Cluster, each keeping only the Schools it visits.

**A trip is named `{Sub-Cluster} · {dates}`** — `Kelompok 10 · 12–13 Okt 2026`, or
`Kelompok 10 · 12 Okt 2026` for a one-day trip — on every screen
([ADR-0044](./adr/0044-a-perjadin-is-named-by-its-kelompok-and-dates.md)). The name is read live, so
renaming a Sub-Cluster relabels its trips, past ones included. Where trips are listed — the
Perjadin list, the `/pendamping` cards, `/log` and the Evaluasi Perjadin form — **the trip's
Schools** (those with a Session that was not cancelled, alphabetically) sit as a muted second line
under the name, because two trips of one Kelompok on the same dates share a name. The trip's own
screen is headed by the name and its tab reads `Perjadin — {name}`; the Laporan's reads
`Laporan — {name}`.

**Its Schools default to all of the Sub-Cluster's, and any of them can be dropped.** The
Sub-Cluster says which Schools are eligible; the plan says which are visited this time. A
School sitting exams that week is a School left off the trip, not a reason to abandon it.

**Each School gets its own date and its own start time**, inside the trip's range. The Group
travels once and teaches across several days, so one date for the whole Perjadin was never
the right shape. Two Schools may share a date — morning at one, afternoon at another — but
not a date _and_ a time, because the Group cannot be in two places.

**Creating a Perjadin is what brings its Sessions into existence** — one per School kept on
the trip. This form is the arranging.

**Each Session on the form carries its own "Diajar oleh" and Pimpinan** (#492): a **Pimpinan**
multi-select from the Pimpinan roster sits right after "Diajar oleh" on every Session row. There is
no trip-level Pimpinan list on the form; while the roster is empty, one line above the Schools says
to ask an Administrator to add Pimpinan on /orang.

**Each School shows what it already has on other trips**
([#409](https://github.com/sugt-itb/sugt-itb-26/issues/409)), because a Kelompok split across
several trips is otherwise planned one School at a time from memory. Under each School row of the
plan form, one muted line per offline Session it has on another Perjadin that was not cancelled —
`Sesi 1 · 12 Okt 2026, 08:00 WITA · Kelompok 10 · 12–13 Okt 2026`, the Sesi being the School's
ADR-0027 rank and the trip's name opening it in a new tab — or "Belum ada Sesi luring". On the
trip's own screen the Tambah/Ubah Sesi dialog still offers the whole Sub-Cluster, so a School can be
added to a trip later, and shows the same lines under the Sekolah picker once a School is chosen,
leaving out this trip's own Sessions, which the screen already lists ("Belum ada Sesi luring di
Perjadin lain" when there are none). **The note is read-only and never blocks**: the cap of two
offline Sessions per School is still not enforced, and a School with Sessions elsewhere can be
planned like any other — only the same School at the same date and time is refused.

**The trip's screen lists its Sessions, each with its Narasumber one per line** (#491): a row of
date, time, School and status badge — plus Ubah and Batalkan, for whoever writes the trip, while the
Session is still arranged — then that Session's "Diajar oleh" beneath it, indented, A–Z, one name to
a line, on every viewport. A Session with no Narasumber has nothing under its row.

**A Pimpinan is recorded on the Sessions they attended**, not on the trip (#492,
[ADR-0056](./adr/0056-a-pimpinan-is-recorded-per-session.md)): a Pimpinan on a trip across several
Schools and days is often at only some of them. Under each Session's Narasumber its Pimpinan follow,
one per line, as "Pimpinan: {name}". The Tambah/Ubah Sesi dialog has a **Pimpinan** multi-select
right after "Diajar oleh", offering the Pimpinan roster — with a hint naming /orang while it is
empty — and moving a Session to another School or date keeps them. A delivered Session, whose
School, date and time are settled, has **Ubah Pimpinan** on its row instead, for the same people:
who attended is often written down after the trip. A cancelled Session has neither.

**The trip's Pimpinan section is read-only**: everyone recorded on at least one of its Sessions that
was not cancelled, each followed by the Schools they were recorded at — "Prof. X — SMAN 1, SMAN 3" —
or "Tidak ada.". A Pimpinan recorded only on a Session later cancelled stays on that Session's row
but leaves this list. The Laporan's "Pimpinan yang turut serta", its CSV and the `/pendamping` card
read the same list.

Offline Sessions happen during a Perjadin. **Online Sessions have no Perjadin at all** —
which is why counting trips never tells you how much teaching has happened, and why six
of every eight Sessions are invisible to anything trip-shaped.

**A Perjadin's screen carries a Preparation Checklist** — a private, hand-ticked list of
pre-departure to-dos, shown under `Persiapan`. It is an internal-monitoring aid and nothing more:
no money, no deadline, not a record, and **nothing ever ticks a box automatically**. Whoever writes
the trip may tick any box; the boxes flip optimistically. The checklist's state also shows off the
trip's own screen, as an `x/N` pill that greys at zero, ambers part-way and greens when everything is
done: in the Persiapan column of the Perjadin list, and on the trip cards on `/pendamping`. On a trip
the viewer writes, the pill opens the checklist in a dialog, toggleable there; on any other row it is
static. The
Dashboard's [Persiapan Luring](#persiapan-luring--one-weeks-preparation-checklists) tab follows the
checklists week by week, read-only.

**Which boxes a trip has** is set by an Administrator at three levels: every Perjadin, one Cluster,
or one Perjadin ([ADR-0045](./adr/0045-the-preparation-checklist-is-stored-per-level-and-frozen-for-finished-perjadins.md)).
`N` is each trip's own. The list reads every-Perjadin items first, then the Cluster's, then the
trip's own.

- **Every trip that had not ended when the company's 14 came in has them**, in this order:
  1. Pembagian keberangkatan/Pendamping
  2. Fiksasi Dosen/Narasumber oleh PIC Dosen
  3. Pembuatan grup koordinasi keberangkatan
  4. Fiksasi itinerary oleh Ibu Direktur
  5. Komunikasi dengan pihak sekolah oleh Pak Rahmat/Fandy di antaranya terkait kesiapan sekolah,
     fasilitas, dan lainnya
  6. Menginformasikan kepada Ketua Rombongan (Dosen) oleh Pak Rahmat/Fandy
  7. Itinerary disebarkan kepada dosen kelompok melalui Grup Keberangkatan
  8. Pemesanan Hotel
  9. Pemesanan Tiket Pesawat/Kereta/Travel
  10. Barang bawaan sudah aman (RBL/Modul)
  11. Kelengkapan dokumen sudah aman (SPPD dan Daftar Hadir Peserta/Pendamping/Narasumber)
  12. Uang pegangan konsumsi sudah diterima
  13. Kirim CV Narasumber ke pihak sekolah
  14. Drive dokumentasi kegiatan dan laporan keuangan harian berupa spreadsheet/lainnya beserta
      dengan drive upload bukti pembelian
- **A trip that had already ended by then keeps the old six**, with its ticks: SK Perjalanan, "Tiket /
  transportasi PP", lodging, local transport, "confirmed with the Pendamping" and "Narasumber
  sudah lengkap".
- **A finished trip's list does not change.** Adding, removing or hiding a box for every Perjadin or
  for a Cluster reaches only the trips ending that day or later. Moving a trip's dates re-decides
  this against its new end date. A change made for one Perjadin
  always reaches it. A box's wording, once changed, shows everywhere, finished trips included.
- **"Fiksasi Dosen/Narasumber oleh PIC Dosen" unticks itself** whenever the trip's Narasumber change
  (a name added, renamed or removed), so each change has to be confirmed again by hand. It can be
  reworded but never removed or hidden.

The levels are edited on [Pengaturan Perjadin](#pengaturan-perjadin--the-preparation-checklist).

**A Perjadin's screen ends with its Dokumen**, on a trip with at least one: the attendance sheets and
SPPDs uploaded before uploads stopped (#559,
[ADR-0061](./adr/0061-trip-paperwork-is-not-filed-in-the-app.md)), under four headings — Daftar
Hadir Peserta, Daftar Hadir Narasumber, Daftar Hadir Pendamping and SPPD — with the
"SPPD: x/y sekolah" summary, how many of the trip's Schools have their SPPD. A Peserta sheet reads
`2026-10-14 · SMA Y · Siswa · 08.00–11.30 WITA`, the Narasumber and Pendamping sheets their date, an
SPPD its School; an empty heading says "Belum ada". Each has a **Buka** link that opens the PDF in
Drive in a new tab, and "belum tersinkron" while it is not yet in place there. It is read-only and
shown to everyone signed in, a Pimpinan included; nothing uploads or deletes one. A trip with no
document has no Dokumen section: an empty one would read as nothing filed, when the app has simply
stopped tracking it.

**The Perjadin list is a table** ([#343](https://github.com/sugt-itb/sugt-itb-26/issues/343)):
Perjadin, Sekolah (Schools with a Session that was not cancelled), Mulai, Selesai, PIC,
Persiapan and Terlaksana — delivered over not-cancelled Sessions, as an `x/N` badge in the same three
tones, `0/0` grey. It opens newest Mulai first; every column sorts, a new column descending
first — Perjadin by name, Kelompok 2 before Kelompok 10, and two trips of one Kelompok by their
dates. The header stays in view while the list scrolls, a row opens its trip, and the search box
above narrows it by the trip's Kelompok, its Schools, its PIC, its Narasumber and its Group.

**The list's header holds two buttons**: **Rencanakan Perjadin**, for a Perjadin Editor (ADR-0047, ADR-0052
— an Administrator has it implicitly), and beside it **Pengaturan Perjadin**, for an Administrator only.
Anyone else is not shown them; neither is in the sidebar. `/perjadin/baru` answers 403 to a Staff
member without the Perjadin Editor Grant, who still runs any trip they are on but cannot plan a new one.

**A trip is written by its Group** — its PIC and its Staff members — **or by a Perjadin Editor or an
Administrator** ([ADR-0048](./adr/0048-a-perjadin-is-written-by-its-group.md), #439). Everyone signed
in reads every trip. On `/perjadin/[id]`, `/perjadin/[id]/laporan` and `/sesi/[id]`, anyone else sees
everything with every write control absent — Ubah tanggal, Ubah Group, the
Narasumber edits, Tambah/Ubah/Batalkan Sesi (a Session's Pimpinan with it), Ubah Pimpinan, Tandai,
the Persiapan boxes, Unggah bukti, each line's Hapus, Foto & Video — and a forced request answers 403
(Foto & Video's route answers 404). Lihat arsip is a link for everyone; who may add footage is the
upload folder's sharing in Drive (ADR-0063).
Only **Evaluasi Perjadin**'s link stays open to everyone signed in. A Staff member added to a Group
writes that trip from then on; one who leaves it stops at once. `/pendamping` lists only a person's own
trips, so every control on its cards stays theirs.

### The acquittal — the most important screen

**Nothing records a new transaction** (ADR-0060, #541): Finance now records and evidences trip spending
outside the app, and PICs are told so outside it too. What stays is every line already recorded, kept
correct and exported, because the external audit uses that record. Nothing is reconciled against an
amount received, which the tool does not track (ADR-0051): the Laporan is every transaction, each with
its receipts, totalled as **Uang Perjalanan Terpakai** and split into **Total Siswa** and **Total
GTK-MS**.

**A trip with no transactions has no Pengeluaran block** on its Laporan: no figures and no Ekspor
rincian, only "Belum ada transaksi pada Perjadin ini." The URL keeps working on any trip, and deleting a
trip's last line moves it to this display.

**A transaction carries one to five receipts, image or PDF** (ADR-0039). More can be added from the
line's own "Unggah bukti", up to five in total. A line entered before this rule may have none; it is
marked on the screen and fixed the same way.

**Receipts open in Google Drive** (ADR-0040). Each line's own "Unggah bukti" uploads
to the company Google Drive, and the app never shows a receipt itself — every receipt, including
those recorded before the move, is a link to Drive. "Unggah bukti" adds to a
line already recorded, up to five receipts in total. A file that is not a real receipt is reported
as failed, and the rest are kept.

- Each line shows **Bukti 1…n**, links that open each receipt in Drive in a new tab.
- A line also shows **Buka folder**, a link to its own Drive folder that anyone holding it can
  view — the link the external audit will use.
- Beside each **Bukti n** sits a small **Hapus** (#462,
  [ADR-0050](./adr/0050-transactions-and-receipts-may-be-deleted-and-the-log-keeps-the-copy.md)), for
  a receipt uploaded by mistake. It asks _"Hapus bukti ini? File akan dipindahkan ke Sampah Google
  Drive."_, then moves the file to the Drive trash and takes the receipt off the line, freeing its
  slot for Unggah bukti. **A line's only receipt cannot be deleted**: its Hapus says _"Satu-satunya
  bukti tidak bisa dihapus. Unggah bukti yang benar dulu, atau hapus transaksinya."_ — so a single
  wrong receipt is replaced by uploading the right one first. Hapus is the trip writer's alone, like
  Unggah bukti, and is disabled with the reason while Drive is not connected or broken. Each one is
  a **Bukti dihapus** entry on `/log`, under the Unggah bukti filter.
- Each line carries its own **Hapus** (#463), for a line entered by mistake — against the wrong
  trip, or twice. It asks _"Hapus transaksi ini? Folder buktinya akan dipindahkan ke Sampah Google
  Drive."_, then moves the line's folder and receipts to the Drive trash and takes the line off the
  Laporan. The totals, the Siswa and GTK-MS subtotals and the export no longer count it. Any line can be deleted, with or without receipts. Like Hapus bukti, it is the trip writer's
  alone, and is disabled with the reason while Drive is not connected or broken. Each one is a
  **Transaksi dihapus** entry on `/log`, under the "Catat transaksi" filter; the line's earlier entries
  stay, without their Buka folder link.

What Unggah bukti takes:

- JPG, PNG, WebP or PDF; anything else is refused before it uploads. An iPhone photo arrives as a
  JPG.
- At most 50 MB per file.
- Every photo is shrunk before it uploads — longest side 2400 px — which also strips its location
  and camera data, since the link is public.

**While Drive is not connected, or its connection has broken**, every "Unggah bukti" is disabled, and
the screen says why and that an Administrator fixes it on Pengaturan. If Drive stops answering after a
receipt is recorded, the receipt still stands; the screen says it is not yet in place in Drive, and that
is finished later.

**Each transaction carries a category**, from a closed list of eleven plus _Lainnya_ —
_Tiket Pesawat/Kereta PP_, _Uang Harian_, _Honorarium Narasumber_, _Akomodasi_,
_Transport Bandara/Stasiun_, _Transport Lokal Dalam Provinsi_, _Konsumsi_, _Modul_, _ATK_,
_Alat dan Bahan Research Project_, _Seminar kit_. They are the line items the Programme's
approved budget repeats across every travel group, so they are what DITSAMA already itemises
rather than a scheme invented here, and they are in Indonesian because that is what goes on the
paperwork. Each transaction also carries a **participant type** — _Siswa_ or _GTK-MS_ — an axis
orthogonal to the category that records which cohort the spend served, so the acquittal can split
how much of the trip's spend went to the Student cohort versus the GTK and MS cohorts (#182).

**The export is generic until the real paperwork exists.** Nobody has filed an acquittal
for this Programme yet and no prior trip's completed set is available to borrow, so the
first version exports a plain itemisation the PIC attaches rather than the real SPJ. It
**invents no fields beyond those** — no cost-centre, no account code, no payee — so it is
replaced rather than corrected when a filled example arrives. Until then a PIC still retypes the figures into
the real form, which is the one thing this screen exists to stop; see the amendment to
[ADR-0007](./adr/0007-the-tool-generates-the-acquittal.md) for why that means the bet is
not yet placed.

**The Laporan is neither filed nor due**
([ADR-0055](./adr/0055-the-perjadin-report-is-neither-filed-nor-due.md), #489). There is no
Laporkan, no "Dilaporkan" line and no deadline, on the Laporan or on the trip's screen: it is the
trip's running acquittal, the same before, during and after the trip, and the export is whatever it
holds when it is taken. Filing froze nothing and the deadline gated nothing, so both were noise —
the tool is never stricter than the process it serves. Past filings stay on `/log` as **Laporan
dikirim**, with their totals.

This screen is load-bearing in a way the others are not. Nothing structurally compels a
PIC to use this tool: the paperwork is accepted in any format. So it has to be plainly better
than a spreadsheet, a calculator and a folder of WhatsApp photos — evidence attached to
the line it belongs to, arithmetic done for you, nothing retyped to produce the document.
See [ADR-0007](./adr/0007-the-tool-generates-the-acquittal.md), including what to do if
that bet does not land.

### Session Record — the PIC's

**The PIC files one per Session**, about the visit rather than the teaching. They organised it
and taught none of it, so they are asked only what an organiser can see from the back of the
room:

| Aspect             | What a low score means                            |
| ------------------ | ------------------------------------------------- |
| **Facilities**     | The room, equipment or — online — the connection. |
| **Turnout**        | The people expected did not come.                 |
| **School support** | The School hosted badly.                          |
| **Timing**         | The day did not run to schedule.                  |
| **Coordination**   | The logistics on the day did not work.            |

Then **Problems** and **Suggestions**. No Covered field — they taught nothing.

Coordination is the PIC rating their own planning, which people do generously. It stays because
a low one is then very informative, and nobody else was in a position to judge it.

### Class Record — the Teaching Team's

**One per Class, per professor.** Both Stream professors teach all three Classes, so a Session
expects **six**: 2 × 3. Each carries seven Ratings.

| Aspect            | What a low score means                  |
| ----------------- | --------------------------------------- |
| **Comprehension** | They did not follow it.                 |
| **Participation** | They did not take part.                 |
| **Readiness**     | They arrived unprepared.                |
| **Materials**     | The material was wrong for this cohort. |
| **Delivery**      | How it was taught did not land.         |
| **Facilities**    | The room or equipment for this Class.   |
| **Timing**        | This Class's slot did not run to plan.  |

The first three are judgements only the person at the front can make — which is exactly why the
Participant form does not ask them.

Then **Covered** (what was taught), **Problems** and **Suggestions**. With no standing team per
Cluster, Suggestions _is_ the institutional memory.

**Stream is not a field.** It follows from who filed. Two Class Records on the same Class from
different professors is not duplication — STEM saying 8 and Research saying 4 about the same
cohort is the most useful thing on the screen.

**A Rating of 7 or below cannot be filed without saying what went wrong.** Prose is otherwise
optional, so a Class that went well costs seven taps.

That is twenty-one Ratings per professor per Session. It is the largest ask in the system and
it was chosen rather than stumbled into — see
[ADR-0009](./adr/0009-the-tool-tracks-delivery-not-outcomes.md), which is where to look first
if Records stop arriving.

### Who still owes what

**Nothing is required and nothing is blocked.** No deadlines, no gating. What the tool does is
name who has not filed, so they can be chased in the group chat.

For a Session that is a simple subtraction: `session_teacher` names the two professors, the
three Class kinds are a constant, so six Class Records are expected and whatever is missing is
listed with the name of whoever owes it. The PIC's Session Record is one more row on the same
list.

**Participants cannot be listed.** Nobody knows who was in the room, so "4 of ? responded" is a
count with no denominator — which is precisely the half-figure
[ADR-0009](./adr/0009-the-tool-tracks-delivery-not-outcomes.md) warns reads as a system of
record and is not one. Their form is chased in the room, not by the tool.

### Participant feedback

Separate from every internal record, deliberately and permanently — see
[ADR-0012](./adr/0012-participants-write-through-a-short-lived-session-token.md).

At the end of a Session a link or QR code is shown. **It never expires and is never replaced**
([ADR-0049](./adr/0049-feedback-links-never-expire-and-are-never-replaced.md)): staff print the QR
the day before and shorten the link, so "Tampilkan QR" shows the Session's one link to whoever
presses it — a colleague, another device, after a reload — and makes one only the first time.
There is no "Terbitkan QR baru". A cancelled Session offers no QR, and its link opens on "Tautan
sudah tidak berlaku", as an unknown link does. Anyone taught there
can open it without signing in — almost always on a phone, so the form is laid out for ~360px —
say which Class they sat in, type their name, then answer, in this order (#446):

| Label on the form                                                                  | Description under it                                | Input                                     |
| ---------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------- |
| **Pengalaman hands-on RBL** — Siswa only                                           | Apakah modul RBL yang dibuat mudah dilakukan?       | Rating 1–10, required + optional Komentar |
| **Materi**                                                                         | Apakah materi yang diberikan mudah dipahami?        | Rating 1–10, required + optional Komentar |
| **Narasumber**                                                                     | Apakah narasumber menyampaikan materi dengan jelas? | Rating 1–10, required + optional Komentar |
| **Relevansi**                                                                      | Apakah materi yang diberikan relevan?               | Rating 1–10, required + optional Komentar |
| **Melalui kegiatan kelas ini apakah meningkatkan atau menambah pengetahuan Anda?** | —                                                   | Free text, optional                       |
| **Saran dan masukan untuk kegiatan kelas**                                         | —                                                   | Free text, optional                       |

- **Hands-on RBL** (Research-Based Learning) appears, first, once the Participant picks **Siswa**,
  and disappears for GTK and MS. Rating it and then switching to GTK or MS drops that Rating and
  its Komentar; nothing about it is sent. Before a Class is picked the form shows the three every
  Class is asked.
- It is a full Aspect: a Rating of 7 or below puts it on the concerns list like the others.
- The two written questions are **not Aspects**: no Rating, never counted, never averaged, never
  on the concerns list.
- The descriptions are on the form only. Everywhere else the Aspects keep their short names —
  Hands-on RBL, Materi, Narasumber, Relevansi.
- The instruction above the first Aspect says which end of the scale is good: _"Skala 1–10: 1 =
  paling rendah, 10 = paling tinggi."_ (#480). A Participant may otherwise read 1 as "best". The
  Perjadin Evaluation form and the Session Record dialog carry the same sentence in their own
  instruction. It is said once, not as captions at the two ends of every control: those repeat on
  every row and are cramped on a phone.

**On `/feedback`'s Peserta tab**, Hands-on RBL has its own average card and its own filter beside
Narasumber, Materi and Relevansi. Its average is over the rows that have one — GTK, MS and Siswa
rows filed before it existed never count as 0 — and reads "—" while none do; a Siswa card filed
before it reads "—" for it too, and a GTK or MS card has no such line. A row's average is the mean
of the Ratings it has. Each card shows the two written answers under **"Peningkatan
pengetahuan"** and **"Saran dan masukan"**, clamped like the comments ("selengkapnya" /
"sembunyikan"); an empty one shows no heading.

**The Peserta tab narrows by School, then by Session, and by Tipe Peserta** (#466, #487):

- **Sekolah** is a searchable picker, "Semua Sekolah" until one is chosen. It lists only the Schools
  with at least one response, by name, so a pick never reads empty.
- **Sesi** is disabled until a School is picked, then reads "Semua Sesi". It lists that School's
  Sessions with responses, offline and online, by date, each as
  `Sesi 1 · Luring · 12 Okt 2026 · 09.00 WITA`. The number is the Session's Sesi
  ([ADR-0027](./adr/0027-a-sessions-sesi-is-its-per-school-date-rank.md)), the number the Dashboard
  matrix and the planning note give it. An online Session's time is in WIB. Picking another School resets it to "Semua Sesi".
- **Tipe Peserta** reads "Semua Tipe Peserta", then **Siswa** or **GTK-MS**: Siswa keeps the
  Student Class's responses, GTK-MS the GTK and MS Classes' together — the same split as the Daftar
  Hadir Peserta sheets. A Participant still picks GTK, MS or Siswa on the form.
  Picking a School leaves it as it is.
- **Each response card carries the same line**, linking to the Session.
- All three AND with each other and with the score filters, each change goes back to the first
  page, and sorting and "Tampilkan lebih banyak" work as before.
- **The four averages follow the School, Session and Tipe Peserta, never the score filters**, and
  their titles say what they cover: `Nilai rata-rata · Narasumber · SMAN 1 Bontang`, or
  `… · SMAN 1 Bontang · Sesi 1 Luring · GTK-MS`. With none picked they are programme-wide. Under
  GTK-MS the Hands-on RBL card reads "—", since only Siswa are asked it.
- The choice lives in the browser, not the URL, like the other filters; switching tabs resets it.
- **`42 tanggapan` sits at the left of the row above the list** (#519), with Lihat Grafik and
  Ekspor CSV at the right. It counts every response the School, Sesi and Tipe Peserta **and** the
  score filters keep: the full total, the rows the CSV holds, not the cards loaded, so "Tampilkan
  lebih banyak" never moves it and nor does sorting. Unlike the averages it follows the filters
  too, so it is plain muted text, not a card, and never reads as a score. While a change is
  loading the old number stays, dimmed, until the new first page lands. With nothing matching it
  reads `0 tanggapan` beside the empty-list text.

**A Perjadin Editor or an Administrator can tell paper feedback from link feedback** (#585,
ADR-0065). Paper rows are transcribed by AI and imported on Detail Sesi, which is weaker evidence
than a Rating the Participant entered themselves, so the people who import them see where each row
came from:

- **A Kertas badge** on a Peserta card marks a paper row. A link row has no badge.
- **Their Ekspor CSV has a `Sumber` column**, `Tautan` or `Kertas`, after Tipe Peserta.

Nobody else is shown this, a Pimpinan included: the query withholds a row's source from them, their
cards carry no badge, and their CSV is exactly as before. There is no Sumber filter and no separate
count. The averages, Lihat Grafik, the `N tanggapan` count, the Unified Dashboard and the public
aggregates count a paper row like any other and break nothing down by source.

**Lihat Grafik** (#510) sits beside **Ekspor CSV** above the Peserta list, for anyone who can read
the page, and is enabled even when the scope has no responses. The Perjadin tab has none. It opens
a wide dialog of donut charts (#514, #516, #518), one donut per Aspect:

- **One figure per Tipe Peserta in scope**: Siswa, then GTK-MS. With a Tipe Peserta picked, only
  that one shows. With no School picked the figures are programme-wide.
- **The dialog has no pickers of its own.** It shows the tab's Sekolah, Sesi and Tipe Peserta as
  they were when it opened, and fetches its figures then, a skeleton standing in while they load.
  To change the scope, close it, change the pickers and reopen.
- **A donut is the mean Rating of one Aspect** over that Tipe Peserta's responses in scope, the
  same number its average card shows with that Tipe Peserta picked. Like the cards, the figures
  follow the scope and **never the score filters**. Donuts run in one row in the cards' order —
  Narasumber, Materi, Relevansi, Hands-on RBL — so a Siswa figure has four and a GTK-MS figure
  three. Every donut is the same size in both figures, so two figures compare by eye. Each Aspect
  has one colour in every figure.
- **A donut is a ring with an empty hole.** Its whole ring is always drawn as a grey track,
  outlined thinly on both its outer and inner edges; on top, an arc in the Aspect's colour covers
  mean ÷ 10 of the ring, starting at 12 o'clock and running counter-clockwise, with flat ends.
  10.0 fills the whole ring, 0.0 leaves the bare track.
- **An Aspect with no Rating in scope** keeps its donut: the bare track ring with "—" in the
  middle, never "0.0" — Hands-on RBL when every Siswa response in scope was filed before it
  existed. **A Tipe Peserta with no responses in scope** shows its frame with "Belum ada
  tanggapan" in place of the donuts.
- **Each Aspect's name always sits under its donut** (#523), in a pill filled with that Aspect's
  colour, its text in a colour readable on all four Aspect colours in both themes. There is no
  legend, so a donut without its name would name nothing.
- **The title block** is three centred lines, with no blank line after it:
  1. `Feedback Peserta ·` and the Tipe Peserta, `Siswa` or `GTK-MS`, in a highlight pill: a
     filled rounded rect in the brand colour, the word in its foreground colour, so the Tipe Peserta
     stands out at a glance. It is never an Aspect's colour, and it is the larger of the two kinds
     of pill.
  2. The School's name, wrapping when long, or `Semua Sekolah` programme-wide.
  3. The Sesi, only when one is picked, as the average cards write it: `Sesi 1 Luring`, or the dated
     form for a cancelled Session. With no Sesi picked the line is left out, so with no School there
     are two lines.

  For example `Feedback Peserta · [Siswa]` / `SMAN 1 Bontang` / `Sesi 1 Luring`. The figure states
  no response count; #519 puts it on the page.

- **Two checkboxes**, both on to start, apply to every figure at once: **Judul** (the whole title
  block, pill included) and **Nilai** (each donut's mean in its middle, in bold, as the cards
  format it — `7.8` — or "—"; with it off, the hole is empty). Hiding the title makes the figure
  shorter, and never changes a donut's size; hiding the scores never changes its height.
  Closing and reopening the dialog keeps the choice; switching tabs or reloading resets it.
- Figures sit side by side when there is room and stack when there is not; the dialog's body
  scrolls, and it works at ~360px and in Mode Gelap. Each figure is one self-contained SVG, title
  block included, so it can be exported as an image.
- **A figure is as tall as its content** (#522), with no margin above or below: the pill (or, with
  Judul off, the donuts' rings) touches its top edge and the Aspects' names its bottom, with a small
  fixed gap between the title block and the donuts. A "Belum ada
  tanggapan" figure is exactly as tall as a full one with the same title and checkboxes, so two
  figures side by side line up, and the dialog's loading placeholders take the same shape.
- **Unduh PNG** (#511) sits under every figure that has responses — a "Belum ada tanggapan" figure
  has none — and downloads that figure alone. There is no "Unduh semua" and no SVG download.
  - **What you see is what you get**: the two checkboxes decide what is in the image, exactly as
    on screen.
  - **Always light on white**, even in Mode Gelap, so the image sits cleanly on a white report
    page; the screen keeps its own theme.
  - **2400 px wide** from a phone or a desktop alike, and as tall as the figure's content at 2×:
    the figure is laid out 1200 wide and drawn at 2×, with no margin above or below. The left and
    right margins stay.
  - **The font is Montserrat where the machine has it installed, else Helvetica or Arial.** An
    image cannot reach the app's web font, and the fallbacks are narrower, so nothing overflows.
  - **Named** `grafik-peserta-<scope>-<siswa|gtk-ms>-<today>.png`. The scope is the School and
    Sesi, slugified as the Ekspor CSV file names are, or `semua` with neither; then the figure's own
    Tipe Peserta. Example: `grafik-peserta-sman-1-bontang-siswa-2026-10-20.png`. There is no
    `tersaring`, because figures never follow the score filters.

**Nothing asks them to rate themselves.** Comprehension, Participation and Readiness sit on the
Class Record precisely because they are judgements about the room, and a room grading its own
readiness is not evidence. Materials and Instructor overlap with the Class Record on purpose —
that overlap is what lets the professor's view be set against the room's on the same cohort.

No elaboration rule applies. A Participant owes nothing and is not signed in; refusing their 3
because they did not justify it would simply lose the 3.

It is **indicative, not a census**. Nothing stops one person submitting twice or the link being
forwarded, and the names are self-reported. Anything stricter needs an attendee list, which
ADR-0009 decided against building.

Internal records are written frankly because only colleagues read them. That is why these never
share a table, a screen or a query.

### Perjadin evaluation

How the trip went, as against how the teaching went. **Only the Group that travelled can file
one**, and each of them files at most one.

It is filed through the trip's link (`/ep/{token}`), shared from **Evaluasi Perjadin** as a QR or a
copyable URL. Like the Participant Feedback link it **never expires and is never replaced**
([ADR-0049](./adr/0049-feedback-links-never-expire-and-are-never-replaced.md)): "Tampilkan QR" shows
the trip's one link, and there is no "Terbitkan tautan baru".

Four Aspects, same 1–10 scale, same rule that 7 or below needs an explanation:
**Lodging**, **Transport**, **Meals** and **Punctuality**. Transport is the ground transport
generally rather than the shuttle specifically; Punctuality is whether the schedule held.
They are separate because they fail independently — a good car an hour late is a different
complaint from a bad car that was prompt, and one is the vendor's fault while the other is
the plan's.

A fifth, last on the form, once the filer picks Peran **Narasumber** or **Pimpinan**: **Pendamping
Support**, asked as _"Pendamping membantu selama keberjalanan kegiatan."_ with a Rating and an
optional Komentar like the others, and required (#481). A **Pendamping** is not shown it — they would
be Rating themselves — and switching Peran to Pendamping clears a Rating and Komentar already given,
as _Tidak menginap_ clears lodging. Nothing shows it before a Peran is picked. Its short name
elsewhere is **Bantuan Pendamping**
([ADR-0054](./adr/0054-pendamping-support-is-rated-only-by-narasumber-and-pimpinan.md)).

Each Aspect reads top to bottom, at every width, as the Participant Feedback form's questions do
(#486): the question, then its 1–10 selector on a row of its own and as wide as it, then its
**Komentar (opsional)**. Lodging's _Tidak menginap (perjalanan pulang-hari)_ box sits between its
selector and its Komentar. At 360px the selector's cells shrink to fit, and nothing scrolls
sideways.

Then **Problems** and **Suggestions**. There is no Covered field; nothing was taught on a
journey.

**It is not Staff-only.** A Perjadin Evaluation carries no money, so it follows the
open-delivery rule rather than the Perjadin Report's — anyone signed in can read one. Worth
saying plainly because it hangs off a Perjadin, and Teaching Team members are the ones who
slept in the hotel.

Which means **the Perjadin screens have a money-free variant**, and Teaching Team see it: the
same trip, its dates, its Group, its Schools, with the transactions and the Report
absent rather than disabled. They need it to find the trip they are filing about, and a greyed
box saying they may not look is worse than no box.

**Lodging is the one Aspect a Group may leave blank**, because not every Perjadin involves a
night away — a School close enough for a day trip has no hotel to rate, and asking for a Rating
anyway would produce an invented one.

**On `/feedback`'s Perjadin tab, the list narrows by trip and by Peran pengisi** (#466):

- **Perjadin** is a searchable picker, "Semua Perjadin" until one is chosen. It lists only the trips
  with at least one evaluation, earliest first, by name (`Kelompok 10 · 12–13 Okt 2026`) with the
  trip's Schools beneath. Typing a School's or a Kelompok's name finds the trip.
- **Peran pengisi** is Semua Peran, Narasumber, Pendamping or Pimpinan: the role the filer declared.
- There is no School filter; the Perjadin picker finds a trip by its Schools.
- As on the Peserta tab, both AND with the score filters, and the five averages follow them — never
  the score filters — with titles naming the trip and the Peran.
- **`15 tanggapan` sits at the left of the row above the list** (#519), with Ekspor CSV at the
  right, as on the Peserta tab: every evaluation the trip, the Peran pengisi **and** the six score
  filters keep, not the cards loaded, unmoved by sorting and "Tampilkan lebih banyak". Plain muted
  text, not a card, since it is a count and not an average; dimmed while a change loads, and
  `0 tanggapan` beside the empty-list text.

**Bantuan Pendamping has its own average card and its own filter** on the Perjadin tab (#482), after
Ketepatan Waktu. As with Hands-on RBL on the Peserta tab, its average is over the rows that have
one. A Pendamping's evaluation and one filed before the Aspect existed never count as 0, and the
card reads "—" while none in scope does, so with Peran pengisi on Pendamping it always reads "—".
Such a row is in neither arm of its filter, and its card has no Bantuan Pendamping line, as a day
trip's has no Penginapan line. A row's average is the mean of the Ratings it has: three, four or
five.

The form deliberately matches the Session Record's shape. Two evaluation forms that behaved
differently would be two things to learn.

**Each `/feedback` tab has an Ekspor CSV button** (#490), above its list, for anyone who can read
the page. It downloads that tab's own file:

- **Every row the tab's choices match**, across all pages, not just those loaded: the scope (Sekolah,
  Sesi and Tipe Peserta; Perjadin and Peran pengisi) and every score filter. Rows come **in the
  tab's current sort**, lowest average first by default, so the file reads as the screen does.
- **Peserta:** Tanggal (the day it was filed), Sekolah, Sesi (the card's line), Tipe Peserta (GTK, MS
  or Siswa), Nama, then Materi, Narasumber, Relevansi and Hands-on RBL each with its Komentar, the two
  written answers, and Rata-rata. **Perjadin:** Tanggal, Perjadin (its name), Peran, Nama, then
  Penginapan, Transportasi, Konsumsi, Ketepatan Waktu and Bantuan Pendamping each with its Komentar,
  and Rata-rata.
- **A Rating that was not given is an empty cell, never 0**; Rata-rata is the row's average over the
  Ratings present, to one decimal, as on its card. The file is written as the Laporan's is — a BOM,
  every field quoted — so comments with commas, quotes or line breaks open intact in Excel. A text
  cell starting with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'`, so a spreadsheet
  shows it as text rather than running it.
- Named `feedback-peserta-<filter>-<today>.csv` or `feedback-perjadin-<filter>-<today>.csv`: what the
  scope covers, then `tersaring` when a score filter is on, or `semua` with neither.
- The screen keeps its choices in the browser, so the button's link carries them as query
  parameters; a bad or missing one falls back to the default.

### Sub-Clusters — which Schools can share a journey

Staff group a Cluster's Schools into **Sub-Clusters**: sets close enough that any of them can share
a trip. A trip goes to one Sub-Cluster, and one Sub-Cluster may be covered by one trip or by several
([ADR-0043](./adr/0043-a-sub-cluster-may-be-covered-by-several-perjadins.md)). This is what offline
planning is built on, so it is the one piece of reference data the
tool lets anyone edit — create a Sub-Cluster, rename one, move Schools between them.

**Every School is in exactly one, always.** There is no unassigned state to represent, because
an unassigned School would be a School no trip could be planned for and nothing on any screen
would say so. The initial grouping is seeded for that reason; the screen is for correcting it.

**It exists because the grouping is a guess until somebody has made the journey.** Clusters and
Topics were allocated to DITSAMA and the tool only reflects them. Nobody allocated the
Sub-Clusters — they are DITSAMA's own reading of roads, flights and distances, and the first
Perjadin is what teaches you two Schools are not as close as the map suggested. Behind a deploy,
that lesson does not get recorded. See
[ADR-0016](./adr/0016-sub-clusters-are-editable-because-nobody-allocated-them.md).

Two things the screen refuses, both saying why rather than failing quietly:

- **Deleting a Sub-Cluster that still holds Schools.** Empty it first — there is nowhere for
  the Schools to go.
- **Moving a School that a planned trip is still going to visit**, naming the Perjadins in the
  way — each by its name, `Kelompok 10 · 12–13 Okt 2026` — so somebody can re-plan or cancel them. Only trips that have not happened block a move:
  Sessions already delivered record where the Programme went, and a grouping that could not be
  corrected after the first trip would be a grouping nobody could fix.

### People — the invite list

An Administrator adds and revokes People here (#470). This is the invite list from
[ADR-0003](./adr/0003-google-sign-in-with-an-invite-list.md): a `person` row **is** an
invitation, and nobody whose email has no row can sign in at all.

**Only an Administrator sees Orang** (#488), in the sidebar and at `/orang`, to read as well as to
write. Anyone else, Pimpinan included, gets the 403, as on Log and Pengaturan. Nothing else links
here: each Session's Pimpinan picker, on the Perjadin form and the trip's Session dialog, reads its
own list, so whoever plans or runs a Perjadin still picks from it. Schools, Clusters and Topics
have no admin screen because they are fixed reference data — People are not, so they do. The header
says only an Administrator reads the roster, adds people and deactivates them.

- **Tambah orang** and each row's **Nonaktifkan**: anyone but an Administrator calling either write
  gets a 403, and nothing is written.
- **An Administrator cannot Nonaktifkan themselves**: their own row has no button, and the write
  refuses it. Deactivating another Administrator is allowed.
- **Akses** is a column of Grants. Each active Staff row has a searchable multi-select of the six
  Grants, held ones as chips; adding or removing a chip assigns or revokes at once. Each option carries a line saying what it gates — Administrator "semua akses", Perjadin Editor "merencanakan dan menulis setiap Perjadin, serta membuka Pendamping Lain", Daring Editor "Sesi
  daring, Pretest dan Posttest", Dashboard Editor "termasuk Dashboard Viewer", Dashboard Viewer "membaca
  Dashboard", Keuangan "membaca LPJ di Keuangan". Only Grants actually held are chips: choosing Dashboard Editor shows Dashboard Editor
  alone. A Pimpinan or deactivated row shows "—".
- **After a Perjadin Editor or Administrator Grant is assigned or revoked**, the row says once:
  "Akses edit folder unggah Foto & Video diperbarui lewat Periksa koneksi, atau saat Foto & Video
  dibuka berikutnya." Such a Grant reaches every trip's upload folder, so Drive learns it on the next
  Periksa koneksi press or the trip's next Foto & Video click, not at once (#563).
- **An Administrator cannot revoke their own Administrator Grant**: that chip is locked on their
  row, and the write refuses it. With the rule above, no Administrator can remove their own
  access.

**A Person's role cannot be changed once they have been used.** The database refuses it,
and correcting a wrong one means revoking that Person and adding a new one, which keeps
every historical reference truthful. The screen says so rather than offering an edit that
will be rejected.

**Revoking is one write.** `active = false` is the whole of it. The invite list on its own
gates _signup_ — it stops an email that has never signed in from creating an account — and
somebody who has already signed in holds a session it cannot see, so `active` is read on every
request as well. A revoked Person is refused the next thing they do, mid-session, and there is
no second switch to throw. Nothing here can half-succeed, so the screen never has to show a
revocation that partly landed.

The founding Staff rows are seeded, because nothing else can be: without a Person, nobody
can sign in to reach this screen. See
[ADR-0013](./adr/0013-people-are-added-in-the-tool-and-their-role-is-write-once.md).

### Keuangan — Finance's LPJ workbook

`/keuangan` ([#550](https://github.com/sugt-itb/sugt-itb-26/issues/550),
[#600](https://github.com/sugt-itb/sugt-itb-26/issues/600),
[ADR-0066](./adr/0066-keuangan-reads-finances-lpj-workbook-as-xlsx.md)) shows Finance's **LPJ
workbook**, read live from a link-shared copy of it: its Rekap tab and one tab per **Blok** (A–F) of
the programme budget. **It is read-only**: no forms, no export, no link to the spreadsheet, and
nothing on it is entered in the app. Finance keeps working in their sheet. Its figures are not a
trip's Uang Perjalanan Terpakai, and the two can differ.

**Who sees it:** a Staff Person holding **Keuangan**, an **Administrator**, or a **Pimpinan**, in the
sidebar right after Pendamping and at `/keuangan`. Anyone else gets the 403, and neither the stored
source nor the workbook is read for them.

The page is titled **Keuangan**, with one line under it saying the figures come from Finance's LPJ
workbook, are read-only, are not a trip's Uang Perjalanan Terpakai, and when the source was set
(`Sumber diatur 4 Nov 2026`), since each copy is a snapshot. It does not say who set it.

- **The tab strip** is **Rekap · Blok A · Blok B · Blok C · Blok D · Blok E · Blok F**. The tab is in
  the URL (`?tab=blok-a` …), so a tab can be linked; Rekap is the default, and any value the page
  does not know opens Rekap. On a phone the strip scrolls sideways.
- **Rekap** shows the tab's as-of line (`Realisasi 18 Nov 2026`), then its two tables, each under its
  title: the first, with a row per Blok, Blok B's Klaster rows, `TOTAL` and the remainder row, and
  then **Milestones 100%**. Both have the columns **Blok**, **Uraian**, **Pagu RAB**, **Realisasi**,
  **Sisa**, **Serapan** and **Sumber**, and every row is shown as written, in sheet order, blank cells
  blank.
- **Each Blok tab is one flat table, laid out as the sheet's own**
  ([#601](https://github.com/sugt-itb/sugt-itb-26/issues/601),
  [#602](https://github.com/sugt-itb/sugt-itb-26/issues/602),
  [#608](https://github.com/sugt-itb/sugt-itb-26/issues/608)): every row, whatever its level, is a row
  of it with every column, in sheet order, the **Blok row** first. A cell empty in the sheet is empty
  here, an Expenditure's missing Kode included.
  - **The headings are the tab's own header row**, in its words and order: **Kode**, **Uraian**,
    **Tanggal**, **Sifat**, **Nilai transaksi**, **Pagu RAB**, **Realisasi**, **Sisa**, **Status**,
    **Nama file bukti** and **Keterangan** in Blok A and E. The other four head the Sifat column
    `Link Bukti` and the evidence column `Link / nama file bukti`, and so does the page. Any other
    spelling of a heading fails the tab.
  - **Levels are told apart by weight and shade, not position**: the Blok row, Kelompok rows, Budget
    Lines, Luring rows and the grand total stand out from Expenditures and transport subtotals. The page
    adds no indentation; the spaces Finance indents with (`   · Kereta api (KAI)`, Rekap's `   B · K1`)
    are kept.
  - **One level collapses**, the outermost: a **Budget Line** in Blok A, C, E and F, a **Kelompok** in
    Blok B and D, and there also a line directly under the Blok (`D.Expo`). Opening one shows
    everything under it, with no toggle inside and nothing further to load. All start closed, and
    **Buka semua** and **Tutup semua** above the table open and close every one. A row with nothing
    under it has no toggle, and a tab with nothing to open has neither button. The Blok row, the grand
    total and Expenditures directly under the Blok (Blok C's `C.13`) are always shown.
  - **The Kode column stays in place** while the rest of the table scrolls sideways.
  - **The evidence column** links to the cell's Drive file, opening in a new tab, labelled with the
    cell's text; text with no link is plain.
  - **Status** is a badge with Finance's text: `⚠…` in the destructive colour, `Belum ada…` muted, `OK`
    and anything else neutral.

- **What belongs to what**, on every Blok tab
  ([#607](https://github.com/sugt-itb/sugt-itb-26/issues/607)):
  - **A Budget Line** is a row with a Pagu RAB, Realisasi, Sisa or Status, and **an Expenditure** one
    with a Nilai transaksi and none of those. Two other rows carry a line's figures without being one:
  - **A transport subtotal** — a row with only a Realisasi, its Uraian blank or starting `·`. It belongs
    to the line above it; with no line above it in its Kelompok, its tab fails.
  - **A grand total** — no Kode, an Uraian starting `TOTAL`, and a line's figures. It stands directly
    under the Blok, never in the last Kelompok, and nothing after it belongs to it.
  - **A cell merged over several rows** shows its text, and its link, on every row it covers, so one
    evidence file for several Expenditures is on each of them. This holds for Kode, Uraian, Tanggal,
    Sifat, evidence and Keterangan only: a merged figure or Status stays on its first row, since
    repeating it would read as money counted twice. A repeated value never changes what a row is or
    belongs to.

  A row that is none of these fails its tab.

- **Blok B and D** add a **Kelompok** level — the workbook's word for a Sub-Cluster, shown as written
  and linking nowhere. A Kelompok row (`K1-G03`) shows the first line of its Uraian, the Kelompok's
  name, while closed, and all of it, with its Schools, while open. One with nothing under it does not
  open, and shows all of it.
  - **Blok B** has its **Klaster table** above the detail table, under the sheet's own title
    (`A. REKAP PER KLASTER`): **Klaster**, **Wilayah**, **Kelompok**, **Sekolah**, **Pagu RAB**,
    **Realisasi**, **Sisa**, **Serapan** and **Kelompok ⚠**, a row per Klaster and `TOTAL`, as
    written. Its Kelompoks hold Budget Lines (`1.1` …, and shared-account `AB.1` …), and those hold
    **Luring sub-rows** (`Luring 1 — Oktober 2026`, with their own figures and Status), transport
    subtotals and Expenditures, in sheet order, so the Expenditures of Luring 1 come before Luring 2.
    An Expenditure inside a Kelompok belongs to the line above it whatever its Kode — one extending
    the line's, repeating it, or carrying a sibling's number all stay with that line.
  - **Blok D** has no Klaster table. Its lines may be coded (`D.G1.2`) or uncoded, and some carry only a
    Status and a Keterangan. A **line coded for the Blok itself** — `D.<name>` where the name is not a
    Kelompok's `G<n>`, like `D.Expo` after the last Kelompok — ends the Kelompok above it and stands
    directly under the Blok, in its sheet position, with its own Expenditures.
  - Blok B runs to about two thousand rows, so a Kelompok's rows are drawn only while it is open.

  A missing Klaster header fails Blok B alone, as does anything but a section title between the
  Klaster table and the detail header. So does, in either tab, a Luring row or an Expenditure with no
  Budget Line above it in its Kelompok.

- **Shown as written, never checked.** The workbook does not reconcile with itself, and the page
  does not try: no total is recomputed or compared, and labels and Finance's own text appear exactly
  as in the sheet. A money, percentage or date cell holding text — an error value such as `#REF!`, a
  formula written as text, a note — shows that text.
- **Money** is shown to the rupiah. A **negative Sisa** is in the destructive colour.
- **Serapan** is a percentage with one decimal, the Indonesian way: `80,4%`.
- **A date cell** is `18 Nov 2026`; a date written as text is shown as written.
- **A cell with a hyperlink** opens it in a new tab.
- **On every tab** headers are centred, text is left, figures are right and dates are centred. A Kode
  is always left, even one the sheet holds as a number.
- On a phone each table scrolls sideways in its own box, not the page.

**With no source set**, the page says `Sumber data keuangan belum diatur.` and shows no tabs. An
Administrator also gets a link to `/pengaturan`; nobody else does.

**When the workbook cannot be read** — the copy is no longer link-shared, the export fails, the file
does not open — the page shows `Gagal memuat data keuangan dari spreadsheet` once, and no tabs.
**When one tab has drifted** — it is missing, a header it needs is missing or written twice, or a row fits no kind — that
tab shows the same sentence and nothing of it, never part of it, while the other tabs still open.
The specific reason is shown on `/pengaturan`, not here.

**The source is set on `/pengaturan`** ([#571](https://github.com/sugt-itb/sugt-itb-26/issues/571)):
an Administrator pastes the LPJ workbook's address. A `gid` in it is ignored, since tabs are found by
name. It is saved only if the workbook opens and every tab the page reads reads cleanly; otherwise
the card says why, naming the tab and the row or column, and the previous source stays. After saving,
the card lists each tab it read and its rows (`Tersimpan. Tab terbaca: Rekap Blok A-B-E (7 baris), Blok A (40 baris), …`): Rekap and Blok A to F.
The address and who set it are shown there only. Setting the LPJ copy is
[#603](https://github.com/sugt-itb/sugt-itb-26/issues/603).

### Pengaturan — the company Google Drive

**Only an Administrator sees Pengaturan**, in the sidebar and at `/pengaturan`. Anyone else,
Pimpinan included, gets the 403. It holds three cards: **Google Drive**, below; under it
**Sumber data Keuangan**, the LPJ workbook `/keuangan` reads (#571, #600; see
[Keuangan](#keuangan--finances-lpj-workbook)); and last
**Materi Sesi Daring**, the online Sessions' Materi list (#594; see
[Materi Sesi Daring](#materi-sesi-daring--renaming-and-deleting-materi)).

The **Google Drive** card is the company Google Drive that holds transaction evidence, Dokumen and Foto & Video, and serves Unggah bukti and the Foto & Video
folders — Dokumen no longer uploads (ADR-0061), but the documents already recorded stay there and
still finish syncing
([ADR-0040](./adr/0040-transaction-evidence-is-stored-in-the-company-google-drive.md)).

The Google Drive card is in one of four states:

- **Belum terhubung** — a short explanation and **Hubungkan Google Drive**.
- **Terhubung** — the account, a link that opens the root folder in Drive, who connected it and
  when, when it was last used, and **Hubungkan ulang**. A connection made before the daily Foto &
  Video copy (#562) carries only the narrower Drive permission: everything else works, but the card
  says "Akses Drive perlu diperluas untuk menyalin Foto & Video — hubungkan ulang." until an
  Administrator reconnects.
- **Terputus sejak {tanggal}** — Google stopped accepting the stored token. Receipts cannot be
  uploaded until an Administrator presses **Hubungkan ulang**.
- **Folder bermasalah** — the token works, but the main folder or `_staging` is in the Drive trash
  or gone, or Drive failed while the folders were being set up. It says which, and offers
  **Hubungkan ulang**.

**Connecting** goes to Google's consent screen for the company account and back. It asks for access
to the whole company Drive (#562), so Google first warns that the app is not verified; the
Administrator clicks through it. If the wrong
account was picked, the Drive permission was unticked, or Google sent no long-lived token, the card
says so in its own words and stores nothing. A first connect creates the app's folders in the
company Drive: the main folder, **SUGT ITB 2026 Internal App Object Storage**, and beside it, never
inside it, **SUGT ITB 2026 \_staging — jangan dibagikan**. A reconnect reuses them. The app knows
them by id, not by name, so renaming either by hand in Drive breaks nothing and is never undone. If
it finds the main folder or `_staging` in the Drive trash or gone, the card shows Folder bermasalah;
it does not recreate them. There is no disconnect button. A successful reconnect also finishes what
was recorded while the connection was down, as Periksa koneksi does below.

**Periksa koneksi**, on the Terhubung card, checks the connection and reports each step:

- whether Google still accepts the token — if not, the card turns to Terputus;
- whether the main folder, `_staging`, Bukti Transaksi and Pelaksanaan Offline are still there, in
  the Drive trash, or gone;
- whether a "anyone with the link" share reaches the main folder or `_staging`. That happens when
  someone moves the main folder into a shared company folder. It is warned about prominently: "Folder
  utama dapat dibuka siapa saja yang punya link — pindahkan keluar dari folder yang dibagikan."
- whether `Dokumen/` and its `Pelaksanaan Offline/` are there, making them if not: "Folder Dokumen:
  ada." or "Folder Dokumen: dibuat." A connection made before Dokumen existed gets them here,
  without reconnecting. Then the same for `Foto & Video/`: "Folder Foto & Video: ada." or "…dibuat.",
  and for `Foto & Video — Unggahan/`: "Folder Foto & Video — Unggahan: ada." or "…dibuat.";
- a **sweep** of the transactions whose receipts are not yet in place in Drive, oldest first, up to
  25 per press: "{n} transaksi disinkronkan, {m} masih menunggu", with the reason for any that could
  not be finished, such as a folder in the Drive trash, which is never recreated. Then the same for
  Perjadin Documents: "{n} dokumen disinkronkan, {m} masih menunggu", and for Foto & Video: "{n}
  foto/video disinkronkan, {m} masih menunggu";
- **every Perjadin folder's name**, receipts, Dokumen, Foto & Video and its upload folder, brought to
  the trip's name (`Kelompok 10 · 12–13 Okt 2026 · SMAN 1 Bontang · P-1a2b3c4d`), and every Session's
  Foto & Video folder and files, then its upload folder (never the files in it), brought to the
  Session's date, time and School: "{n} nama folder dan berkas
  diganti, {m} folder tersisa". It stops after 25 renamed folders, or when the press's time is up,
  even part-way through one Session's files; a folder already right is only read, and a Session
  folder already right means its files are too, so they are not read at all. A
  folder in the Drive trash or gone is listed with the reason and left alone. Folders made before
  the name changed, or whose Sub-Cluster was renamed since, take the new name here — press again
  until nothing is left;
- **every trip's Foto & Video upload folder shared to who writes it now** (#563) — its Group, every
  Perjadin Editor and every Administrator — so a Grant assigned or revoked reaches Drive: "{n} folder
  unggah Foto & Video: akses diperbarui, {m} tersisa", with the reason for a folder in the trash or gone,
  which is left alone. It stops after 25 changed folders, or after half of what is left of the press's
  time, so the copy below always gets the rest; press again until nothing is left. It runs before the
  copy because edit access left on a folder after someone lost it is the more urgent of the two, and
  the copy also runs every night on its own. Only edit access on upload folders is touched: the
  owner, and every archive folder and its link share, never are;
- the **daily Foto & Video copy** (below), run now within what is left of the press's time: "{n}
  berkas Foto & Video disalin ke arsip, {m} gagal, {k} sesi belum diperiksa", with each failure's
  Session, file name, uploader and reason, such as "Penyimpanan Google Drive pengunggah penuh". Without
  the wider Drive permission it says "Akses Drive perlu diperluas untuk menyalin Foto & Video —
  hubungkan ulang." and copies nothing.

A trip's folders are also renamed by themselves, right after the change is saved, when either of
its dates changes or its Schools do: a Session added at a new School, moved to another School, or a
School's last Session cancelled. A Session's Foto & Video folder and files, and its upload folder,
are renamed the same way when its date or start time changes. If Drive fails then, the next Periksa koneksi catches it.

**The whole tree in the company Drive** — private except what is marked shared, which since #561
includes each Session's archive folder and each trip's upload folder:

```
SUGT ITB 2026 _staging — jangan dibagikan/          every upload lands here first, then is moved
SUGT ITB 2026 Internal App Object Storage/
├── README
├── Bukti Transaksi/Pelaksanaan Offline/
│   └── Kelompok 12 · 11–14 Okt 2026 · SMA Pradita …, SMA Trensains … · P-1a2b3c4d/
│       └── 2026-10-12 · Konsumsi · T-9f8e7d6c/          shared by link (the whole folder)
├── Dokumen/Pelaksanaan Offline/
│   └── Kelompok 12 · 11–14 Okt 2026 · … · P-1a2b3c4d/
│       ├── Daftar Hadir Peserta/
│       │   └── 2026-10-12 · SMA Pradita Dirgantara · Siswa · Daftar Hadir Peserta · D-5c6d7e8f.pdf   shared
│       └── SPPD/
│           └── SMA Pradita Dirgantara · SPPD · D-1a2b3c4d.pdf   shared
├── Foto & Video/Pelaksanaan Offline/                      the archive: company-owned
│   └── Kelompok 12 · 11–14 Okt 2026 · … · P-1a2b3c4d/      private
│       └── 2026-10-12 · 08.00 · SMA Pradita Dirgantara · S-3e4f5a6b/   viewable by link — Lihat arsip
│           ├── IMG_2041.HEIC                                         copied from the upload folder (#562)
│           └── 2026-10-12 · SMA Pradita Dirgantara · Foto · M-7c8d9e0f.jpg    uploaded before #561, shared
└── Foto & Video — Unggahan/Pelaksanaan Offline/           the upload tree: Staff-owned files
    └── Kelompok 12 · 11–14 Okt 2026 · … · P-1a2b3c4d/      editable by the trip's writers, by email
        └── 2026-10-12 · 08.00 · SMA Pradita Dirgantara · S-3e4f5a6b/   Foto & Video
            └── IMG_2041.HEIC                                         added in Drive, its own name
```

**Foto & Video** ([ADR-0046](./adr/0046-session-footage-is-stored-in-the-company-google-drive.md),
[ADR-0063](./adr/0063-session-footage-is-uploaded-to-a-drive-folder-and-copied-into-the-company-archive.md)) holds the photos and videos of each offline Session, in **two trees with the same
folder names**. The trip's writers add footage to the **upload tree** directly, through Drive, from
each Session's **Foto & Video** on `/pendamping` and `/sesi/[id]`; those files are owned by, and use the
storage of, whoever uploaded them. Each trip's upload folder is editable by its Group, every Perjadin
Editor and every Administrator, by sign-in email, and never shared by link. Once a day the company
account copies new uploads into the **archive** (#562), whose Session folders anyone with the link
can view. The copy runs once a night, around 01.00 WIB, and whenever an Administrator presses
Periksa koneksi. It keeps each file's own name and subfolder, copies every file whatever its type or
size, skips shortcuts and anything in the trash, and copies a file only once: renaming or editing
the original later changes nothing in the archive. It never changes, moves or deletes a Staff
member's file. A file Google refuses — the uploader's storage full, say — is listed on Periksa
koneksi and tried again next time; the trip's archive folder and everything above it stay private. Anyone signed in opens the
archive from **Lihat arsip**. The app sees none of the files, so it checks no type or size, and a photo
keeps its location data. A file deleted from the upload folder before that day's copy is lost. Files
uploaded through the app before #561 stay in the archive, each shared on its own.

**A badge on Pengaturan** in the sidebar tells an Administrator that Drive needs them: not
connected, broken, or its folders unresolved — the states in which nobody can upload a receipt, and a
Foto & Video folder not made yet cannot be made.

**On the acquittal**, a line whose receipts are recorded but not yet in place in Drive shows a small
"belum tersinkron" mark. Its tooltip reads "Bukti belum tersinkron ke Google Drive — Administrator
dapat menyelesaikannya lewat Periksa koneksi." A line with no receipt never shows it.

### Materi Sesi Daring — renaming and deleting Materi

Daring Editors add a **Materi** from the online Session forms, so the list collects typos and Materi
nobody ended up using. **The Materi Sesi Daring card on `/pengaturan` is where an Administrator
cleans it up** ([#594](https://github.com/sugt-itb/sugt-itb-26/issues/594)). A Daring Editor can add
a Materi but not rename or delete one.

- **One row per Materi**, in name order, with how many Sessions use it: _Dipakai 3 Sesi daring_, or
  _Belum dipakai_. With no Materi at all, the card says so.
- **Ubah** opens a small dialog with the name. A rename changes the name on every Session that uses
  the Materi, past ones included: it is a correction, not a new version. The new name is trimmed and
  cannot be empty. A name another Materi already has, in any case, is refused with a sentence naming
  that Materi. There is no merge.
- **Hapus** is disabled while any Session uses the Materi, and the row's usage line says why. An
  unused Materi is deleted permanently behind a confirm dialog. If a Session takes it while the
  dialog is open, the delete is refused with the new count.

Nothing here is written to the Log.

### Log — Administrator only

**Only an Administrator sees Log**, in the sidebar just above Pengaturan and at `/log`. Anyone else,
Pimpinan included, gets the 403. It is the Activity Log: who did what to a Perjadin's money,
receipts, documents and report, and to its Sessions' paper feedback, and when.

A table, newest first, 50 rows a page:

| Waktu (WIB)        | Oleh   | Perjadin                                                                               | Aksi                   | Rincian                                                                     |
| ------------------ | ------ | -------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------- |
| 14 Okt 2026, 08.05 | rina@… | Kelompok 18 · 12–15 Okt 2026 — PIC: Rina Setiawati<br>SMAN 1 Bontang, SMAN 2 Samarinda | Unggah bukti           | Konsumsi · Rp1.250.000 · tgl 2026-10-12 · +1 bukti (kini 3/5) · Buka folder |
| 8 Okt 2026, 16.02  | budi@… | (the same)                                                                             | Uang Perjalanan diubah | Rp15.000.000 → Rp18.500.000                                                 |

- **Waktu** is when the act happened in the app, in WIB. "tgl" in Rincian is the date the money
  was spent, and the two differ.
- **Oleh** is the email the person had at that moment.
- **Perjadin** links to the trip by its name (`Kelompok 18 · 12–15 Okt 2026`), with its current PIC
  and, as a second line, the trip's Schools.
- **Aksi** is one of Uang Perjalanan ditetapkan, Uang Perjalanan diubah, Catat transaksi, Unggah
  bukti, Laporan dikirim, Dokumen diunggah, Dokumen dihapus, Foto/Video diunggah, Foto/Video
  dihapus, Feedback kertas diimpor and Impor feedback dihapus. Entries derived from data recorded
  before the Log existed read "(dari data lama)" after it. The two Uang Perjalanan actions are
  history only: nothing writes them since the Advance stopped being tracked (ADR-0051), and past
  entries still read as they did. Laporan dikirim is history only the same way: nothing writes it
  since the Laporan stopped being filed (ADR-0055). So is Catat transaksi, since nothing records a new
  line (ADR-0060); its filter still finds past entries and Transaksi dihapus. Dokumen diunggah and
  Dokumen dihapus are history only too, since nothing uploads or deletes a document (ADR-0061); the
  Dokumen filter still finds them.
- **Rincian** says what changed. A transaction's row links to its folder in Drive, when it has one;
  a document's or a Foto & Video file's row links to that file while it stands. A Feedback Import's
  row reads `SMA Contoh 1 · Sesi 2 Luring · Siswa · 24 tanggapan · rekap.xlsx` — the School, the
  Session's Sesi, the Tipe Peserta, how many responses and the file — and still reads so after the
  import is deleted (#582). Its Perjadin is the Session's.

**Above the table**, a search box, an Aksi filter and a Rentang tanggal:

- the search matches, ignoring case, the email, the trip's Kelompok (its Sub-Cluster's name), its
  Schools, its PIC's name, and the Aksi and Rincian text;
- Aksi is Semua, Uang Perjalanan, Catat transaksi, Unggah bukti, Dokumen, Foto & Video, Feedback
  kertas or Laporan dikirim; Uang Perjalanan and Laporan dikirim now find history only, and Feedback
  kertas finds both a Feedback Import and its deletion;
- Rentang tanggal is two WIB dates, dari and sampai, both included.

They combine, and **all of them are in the URL**, with the page number, so a view can be bookmarked.
Below the table are the number of entries that match and the page links. The page does not update
itself: new entries appear on the next load or filter change.

### Pengaturan Perjadin — the Preparation Checklist

**Only an Administrator opens Pengaturan Perjadin**, at `/perjadin/pengaturan`, from its button on
the Perjadin list. Anyone else, Pimpinan included, gets the 403. For now it does one thing: decide
which boxes the Preparation Checklist has, at its three levels
([ADR-0045](./adr/0045-the-preparation-checklist-is-stored-per-level-and-frozen-for-finished-perjadins.md)).
Its changes are not written to the Log.

**First, choose the level**: **Semua Perjadin**; **Cluster**, then one of the four from a list; or
**Perjadin**, then one trip from a search box that lists every Perjadin newest first, by its name with
its Schools as a second line. The level is in the URL, so it survives a reload. The page then shows
the checklist as it applies there:

- **Semua Perjadin** — the boxes every trip gets.
- **A Cluster** — what a trip of that Cluster that has not ended gets: the Semua boxes it has not
  hidden, in its wording, then its own.
- **A Perjadin** — that trip's own list. A finished trip shows the list it was frozen with, and says
  so: boxes added, removed or shown again for every Perjadin or its Cluster no longer reach it, but
  a wording or an order changed there still does, and changes made for it always do.

**Each box shows where it comes from** — "Semua", the Cluster's name or "Perjadin ini" — and
"Diubah di sini" when its wording was changed at this level, with the wording beneath it as "Teks
asal". Each box has:

- **Ubah**, which edits the wording in place, with Simpan and Batal; Simpan with the wording
  unchanged changes nothing. A box from this level is
  reworded itself; a box from a wider level gets a wording for this level only, which **Kembalikan
  teks asal** takes away again.
- **Hapus**, which always asks first and says what it will do: "Item ini akan hilang dari 7 Perjadin
  yang belum selesai. Perjadin yang sudah selesai tidak berubah.", counted from the trips at the
  time, or "Item ini akan hilang dari Perjadin ini." A box from this level is removed; a box from a
  wider level is hidden here, and is listed under **Disembunyikan di sini** with **Tampilkan lagi**.
- **Up and down arrows**, on this level's own boxes only, which move it within them at once. Like a
  wording, the order is not dated: it shows on finished trips too.

**"Fiksasi Dosen/Narasumber oleh PIC Dosen" has no Hapus** at any level, with a line saying why: its
tick is cleared, and must be given again, whenever the trip's Narasumber change.

**Tambah item adds nothing by itself.** It opens an empty row with Simpan and Batal; the box is
created, at the end of this level's own boxes, only on Simpan, and Batal throws the row away. An
empty wording is refused, as is one longer than 200 characters, or one another box on this list
already has (ignoring case and spacing). Ubah refuses the same. The check is against this list only:
a Semua box may share its wording with one Cluster's own box.

On a phone the Cluster and Perjadin pickers take the full width, the three level buttons wrap if
they must, each box's buttons wrap under its wording, and nothing scrolls sideways.

---

## What it deliberately does not do

Absences look like oversights unless they are written down. These are decisions.

- **No stages** between a School's first and last Session. Progress is Kegiatan terlaksana,
  delivered Sessions plus pretest and posttest units out of ten, and nothing else. The public
  site still counts delivered Sessions out of eight.
- **No Project Teams and no Final Projects.** Several hundred exist across the Programme;
  none are tracked, and none reach the public site.
- **No approvals.** No approver role, no queue, no submitted/returned/approved states, no
  Perjadin lifecycle. Nothing in this tool waits on a decision by somebody else, and the two
  roles are the only two. An early design drew the whole apparatus and it is not being built.
- **No search inside the internal tool.** Coverage groups every School by Cluster and the
  directory filters; a third way to find a School is a screen to maintain and nothing more.
- **No outcome tracking beyond the Ratings.** Every further outcome field
  competes with the six that already exist, and data that will not be entered is worse
  than data that is absent — a half-filled field looks like a system of record and is not
  one.
- **No admin screens for Schools, Clusters or Topics.** They are fixed reference data,
  seeded by migration. **This does not extend to People** — the roster grows and
  revocations happen, so there is a People screen; see
  [ADR-0013](./adr/0013-people-are-added-in-the-tool-and-their-role-is-write-once.md).
  **Nor to Sub-Clusters**, which do have one. The three nouns above were allocated to
  DITSAMA by somebody else and the tool's job is to reflect them; a Sub-Cluster is
  DITSAMA's own judgement about which Schools are one journey, and the first trip is what
  teaches you it was wrong. See
  [ADR-0016](./adr/0016-sub-clusters-are-editable-because-nobody-allocated-them.md).
- **No scheduling, no overdue, no alerts.**

The consequence, stated plainly so nobody builds against the opposite: _"has this School
had all its Sessions?"_ is answerable. _"Is this School finished?"_ is not. See
[ADR-0009](./adr/0009-the-tool-tracks-delivery-not-outcomes.md).

---

## Still undecided

- When a Final Project is due.
