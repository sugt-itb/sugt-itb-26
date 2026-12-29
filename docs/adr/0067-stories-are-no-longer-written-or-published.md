# Stories are no longer written or published

**Cerita** (the **Story**) goes from both apps, Final Project pieces included, in the four steps
below. The public site shows the Programme's figures and its own fixed pages, and **carries no
narrative at all**. This supersedes
[ADR-0015](./0015-story-bodies-are-markdown-and-the-editor-schema-is-the-allowlist.md) and the
narrative half of [ADR-0008](./0008-public-narrative-is-authored-in-the-internal-app.md).

## Why

Nobody writes them. The editor, the public pages, a shared package, two tables, a storage bucket and
four environment variables serve a feature with no authors. ADR-0008 built the authoring path so that
publishing would not wait on the developer; the path was never the bottleneck.

## What was decided

- **Everything goes, Final Project pages included.** They are the same Story table filtered on `kind`,
  so keeping them would keep all of it.
- **The removal is permanent.** The code is deleted, not hidden behind a flag. Git history is the way
  back.
- **Old links show the normal 404**: `/cerita`, `/cerita/[slug]` and `/final-project`, with no
  redirect. No other page holds what they held.
- **`/pencarian` stays**, searching Schools and Clusters only.
- **The two tables and the `public-media` bucket go too**, once whatever they hold is backed up.
- **The public site stops asking before the internal app stops answering.** Its build fetches every
  payload it uses and fails when one is refused
  ([ADR-0014](./0014-the-public-site-uses-the-pre-cache-components-caching-model.md)), so removing the
  Stories routes first would break its next deploy.

## In what order

1. **The public site** — its pages, its two Story fetches and its refresh route
   ([#613](https://github.com/sugt-itb/sugt-itb-26/issues/613)). Done with this ADR.
2. **The internal app** — the editor, the Stories routes and `@sugt/story-format`
   ([#614](https://github.com/sugt-itb/sugt-itb-26/issues/614)). Done: the app opens no Storage
   bucket.
3. **The backup, the bucket and the environment variables**, by hand
   ([#615](https://github.com/sugt-itb/sugt-itb-26/issues/615)). Done on 2026-12-29.
4. **The `story` and `story_photo` tables**
   ([#616](https://github.com/sugt-itb/sugt-itb-26/issues/616)). Done: migration `0063` drops both, and
   the check that locks a Person's Role no longer reads `story`. It came last so that nothing was
   dropped before it was backed up. In each environment the code is deployed before the migration
   runs, because the build before it still reads `story` on `/orang`.

## Consequences

- **Step 2 must not reach an environment before step 1.** Between them, publishing in the internal
  editor reported a failed refresh, because the route it called was gone. Accepted: nobody used the
  editor.
- **The public app has no write-shaped route left.** The refresh route was the only one.
- **[ADR-0001](./0001-public-site-reads-aggregates-only.md) is unchanged.** Class Records, Session
  Records and Perjadin Reports still never reach a public page. The absence of Stories is not a reason
  to publish an internal record in their place.
- **Final Projects no longer reach the public** through this product. They were never tracked
  ([ADR-0009](./0009-the-tool-tracks-delivery-not-outcomes.md)), and still are not.
