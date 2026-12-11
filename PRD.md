# Qalam Cast — PRD v0.2

**Status:** Decisions locked 10 Dec 2026 · **Owner:** Nabil · **Scope:** personal use (demo to Ustadh AbdelRahman Murphy later to see if Qalam/Roots want it to be official)

## 1. What it is
An installable, audio-first PWA that turns Roots Community and Qalam Institute lectures into "books" of ordered classes. You pick a speaker or series, see a numbered class list with your progress, and press play to pick up where you left off. The layout follows the Quran audiobook app (The Sacred Stream): collection, then track list, then player.

## 2. Decisions (v0.1 open questions → answered)
| # | Question | Decision |
|---|---|---|
| O1 | Outreach | Personal use for now; demo to Ust. Murphy before anything public |
| O2 | Name | **Qalam Cast** |
| O3 | Content scope | **Roots (4 shows) + Qalam main feed only.** No Sīrah feed and no other channels |
| O4 | Visual style | **Roots Instagram look** (see §8) |
| O5 | Catalog | **Committed to the repo** (`data/catalog.json`), so changes are diffable |
| O6 | Exploring the Quran for Women | **Shown by default** |

## 3. Goals / non-goals
**Goals**
- Every in-scope series is split into sub-series, ordered, and grouped by speaker.
- Background audio, lock-screen controls, speed, ±15/30s skip and a sleep timer.
- Automatic progress: resume, completed state, series %, Continue listening.
- New episodes appear within about 60 min without manual work (estimate).

**Non-goals (MVP)**
- Ripping or caching YouTube audio
- Accounts or cloud sync
- Notes (those belong to Majlis)
- Other channels
- Play Store listing

## 4. Content sources
**Audio comes from the official podcast RSS feeds.** YouTube is used only for the "Watch" link and for items that are video-only.

| Show | Feed |
|---|---|
| Heartwork (Murphy) | `https://feed.podbean.com/heartwork/feed.xml` |
| Thirty & Up (Murphy + guests) | `https://feed.podbean.com/thirtyup/feed.xml` |
| Soul Food for College Students (Safi Khan + guests) | `https://feed.podbean.com/soulfoodcollege/feed.xml` |
| Exploring the Quran for Women (Fatima Lette) | `https://feed.podbean.com/exploringthequran/feed.xml` |
| Qalam Institute Podcast (main) | `http://feeds.feedburner.com/qalaminstitute/podcast` |

YouTube channel IDs (used for change detection and the v1 matching step): Qalam `UCVp5Ze24V2iFiUY1y0WtRaA`, Roots `UCWv1QqcaD2yWVWj0468eAnw`.

**Why RSS and not YouTube audio:** YouTube's API policies ban audio-only extraction and background playback, so a YouTube-based player could only play while visible. These podcast feeds are already published for third-party players.

## 5. Splitting playlists and grouping by speaker
Classification runs in three layers, and each layer overrides the one before it:
1. **Regex rules** (`scripts/rules.ts`), one per program:
   - Heartwork: `Heartwork: {Sub} | {Speaker} | Class {N}`
   - Thirty & Up: `Thirty & Up | {Sub} | Class {N} | {Speakers}`
   - Soul Food: `Soul Food for College Students: {Sub} | Class {N} [| {Speaker}]`
   - Exploring: `Exploring the Quran for Women: {Sub} | {Speaker} | Class {N}`
   - Qalam feed: `{Series}: EP {N} – {Title}`
2. **`data/overrides.yaml`** handles renames, merges, misfiled items, duplicates (`hide: true`) and missing speakers.
3. **LLM suggestions** (v1, optional) for anything left unclassified. Suggestions go into a PR for review and are never written straight into the catalog.

**Speakers** are resolved through alias lists in `data/speakers.json`, so every spelling of Jangda maps to `abdulnasir-jangda`. Episodes link to speakers many-to-many, which means a guest class shows up both in its series and on the guest's speaker page.

**Expected splits (to verify in Sprint 0):**
- *Heartwork:* Surah Kahf · Being Anchored to Allah · Guided Steps to the Path of Allah · Reflecting on Reality (Surah Qaf) · Made By His Mercy · Finding Felicity · From Heaven to Earth · The Messenger (ongoing)
- *Thirty & Up:* Early Sessions · Treasury of Imam al-Ghazālī · Content of Character · The Secrets of Prayer (ongoing)
- *Qalam main:* The Tafsīr Podcast · Stories of the Companions · The Names · Khutbahs · Ramadan series

**Known traps:**
- A Soul Food episode is misfiled in the Heartwork feed, so classify by title and not by feed.
- Some classes are duplicated (e.g. Treasury Class 17).
- Speaker spellings vary.
- Don't use aggregator feeds such as Muslim Central.

**Fallbacks:**
- No class number → order by date
- No sub-series → `{Program} – {Year}`
- Unknown speaker → use the program's default speaker and flag the episode

## 6. Data model
```ts
Speaker { id, name, aliases[], photo? }
Program { id, channel: 'roots'|'qalam', title, schedule? }
Series  { id, programId, title, speakerIds[], status: 'ongoing'|'complete', firstDate, lastDate, episodeCount }
Episode { id (podcast GUID), seriesId, number?, title, publishedAt, durationSec,
          speakerIds[], audioUrl, ytVideoId?, classifiedBy: 'regex'|'override'|'llm' }
// IndexedDB (client)
Progress { episodeId, positionSec, durationSec, completed, updatedAt }
Settings { speed, skipBack: 15, skipFwd: 30, autoplayNext, lastSeenAt }
```

## 7. Keeping content updated
1. **Netlify scheduled function `check-new`** runs every 30 minutes. It fetches the 5 podcast feeds and the 2 YouTube channel RSS feeds (no quota cost) and compares the newest GUIDs against the last-seen values stored in Netlify Blobs. If anything changed, it POSTs to the build hook. Netlify caps scheduled functions at 30 seconds, so the fetches run in parallel with a 5-second timeout each.
2. **GitHub Action `sync.yml`**, triggered by the hook through `repository_dispatch` or by a daily cron:
   - Runs `npm run sync`, which parses the feeds, classifies episodes and writes `data/catalog.json` plus `data/unclassified.json`.
   - Commits the catalog to `main`. Netlify then redeploys automatically.
   - If more than 10% of new items fail to classify, it opens a PR instead of committing, so a bad catalog never ships.
   - In this setup the hook targets GitHub, not Netlify. That's a deviation from v0.1, made so the catalog can be committed per O5.
3. **Client:** the service worker fetches `catalog.json` NetworkFirst. Episodes published after `lastSeenAt` get a **New** dot, and an app-code update shows a "New version" toast.
4. **YouTube Data API** (v1 only, used to match video-only items) runs from the Action with the key stored in GitHub Secrets. Estimated cost is about 400 units per full sync against a 10k daily quota. Don't use `search.list`.

## 8. UI and style
**Style reference:** the Roots DFW Instagram flyers. The goal is to reuse their visual language in a clean, modern layout without copying the flyer layouts themselves.
- **Palette** (estimated from the screenshot; check against the brand): Ink navy `#16202E` (background), Deep slate `#22324A` (cards), Dusk rose `#C9A08F`, Ember `#E46B2E` (accent and progress), Plum `#4B1F5C` (kids/family tint), Cream `#F4EDE3` (text).
- **Type:** Editorial serif display that pairs upright and *italic* words, as in "Convert *Sisters*" (candidates: Instrument Serif or Fraunces). Small letter-spaced uppercase eyebrows such as "A SOUL FOOD SERIES". Inter for UI text. Amiri for Arabic accents.
- **Cards:** Series covers use a moody dusk or nature photo gradient with an eyebrow, a serif title, a round speaker avatar and a frosted pill, plus a breadcrumb footer such as "Roots / Heartwork".
- **Motion:** Soft fades and sheet slides only.

**Screens (4 tabs: Home · Browse · Library · Search; Settings sits behind the Home header):**
1. **Home:** Continue listening carousel, New this week, Your series (with progress rings), Ongoing (The Messenger, Secrets of Prayer, Tafsīr).
2. **Browse:** a Speakers / Series / Channels toggle. Speakers is an avatar grid. Series can be filtered by channel, speaker and status.
3. **Speaker detail:** header, then that speaker's series with rings, then Guest appearances.
4. **Series detail (the book):** cover, speaker chips, date range, a "14 / 29" ring, a big **Play next** button, and a numbered class list showing duration, progress bar or ✓, and the New dot.
5. **Mini-player:** sits above the tab bar with art, title, play/pause, +30 and a progress line.
6. **Now Playing sheet:** scrubber, −15 / ▶ / +30, previous/next class, speed from 0.75× to 2× (remembered per series), sleep timer, Watch on YouTube, Up Next.
7. **Library:** In progress / Completed / History.
8. **Search:** Fuse.js over episodes, series, speakers and surah names.
9. **Settings:** skip intervals, default speed, autoplay next, export/import, attribution and support links (rootsdfw.org/sustain, qalam.institute/support).

**Media Session:** title = class, artist = speaker, album = series, plus artwork. Handlers cover play, pause, seek ±, seekto, and previous/next class. Throttle `setPositionState` updates. Use a plain `<audio>` element and avoid Web Audio, because WebKit suspends it when the iPhone locks.

## 9. Progress tracking
- Save position to IndexedDB every 5 seconds and on pause, seek, `visibilitychange` and `pagehide`.
- On resume, start at `position − 5s`.
- An episode is complete at ≥95% or with less than 60 seconds left. Users can also mark a single episode or a whole series as played.
- Series % = completed ÷ visible episodes. **Next up** is the first incomplete episode.
- Continue listening shows the 5 most recent in-progress episodes plus the next-up episode of each series you've started.
- Export/import progress as JSON. Call `navigator.storage.persist()` after the first completed episode.

## 10. Stack, repo and deploy
- Vite + React + Zustand + vite-plugin-pwa (Workbox). Reuse Component Library blocks such as U5 ProgressRing and toastStore from the Sacred Stream app.
- **New private GitHub repo `qalam-cast`.** This PRD lives at `/PRD.md`, alongside `AGENTS.md`/`CLAUDE.md` with these rules: never fetch YouTube media, keep keys server-side, flag every deviation from this spec.
- Folders: `src/`, `scripts/{sync.ts,rules.ts}`, `data/{catalog.json,speakers.json,overrides.yaml,unclassified.json}`, `netlify/functions/check-new.mts`, `.github/workflows/sync.yml`.
- Netlify: `build = npm run build`, `publish = dist`, an SPA redirect, `no-cache` on `catalog.json` and `sw.js`, and the Netlify badge removed. Env: `GH_DISPATCH_TOKEN`. GitHub secrets: `YT_API_KEY` (v1).
- No password protection, since all content is public and progress never leaves the device.
- Offline: the app shell, catalog and progress all work offline. Audio is not cached in MVP.

## 11. Milestones (estimates)
- **Sprint 0, inventory (½ session):** pull all 5 feeds, write the regex rules and seed `speakers.json`/`overrides.yaml`, and commit the first `catalog.json`.
- **Sprint 1, MVP app (1–2 sessions):** all screens, the audio player with Media Session, progress, New badges, and the Roots style.
- **Sprint 2, pipeline and deploy (½ session):** the `check-new` function, the GitHub Action, the Netlify site, and a real README.
- **v1:** YouTube matching (Watch button and video-only items in a visible iframe), LLM suggestion PRs, Speaker guest pages.
- **Later (if official):** downloads, Web Push for followed series, sync code, a Google Play TWA, a deep link into Majlis.

## 12. Acceptance criteria
1. Heartwork shows separate series ordered by class, and the misfiled Soul Food item does not appear under it.
2. Thirty & Up shows Treasury, Content of Character and Secrets of Prayer. Class 5 lists Murphy and Shaykh Ahmed Billoo, and Class 40 appears on Ustadh Naeem Baig's speaker page.
3. Every speaker spelling resolves to a single record.
4. With the iPhone (installed PWA) and Android locked for 10 minutes, audio keeps playing and the lock-screen controls and metadata work.
5. Killing the app and reopening it restores position within ±5 seconds. Crossing 95% marks the episode complete and updates the series ring.
6. A new feed episode appears with a **New** dot within 60 minutes, with no manual deploy.
7. With the network off, Home, Browse, Series and Library render with correct progress.
8. Export → clear site data → import restores all progress.
9. If more than 10% of a sync fails to classify, a PR opens and the live site stays unchanged.

## 13. Risks
- **Feed URLs move:** `check-new` alerts on errors or empty feeds, and fallback URLs are kept in config.
- **Title formats drift:** handled by tolerant regexes, the unclassified PR and the build guard.
- **iOS standalone audio quirks:** test on each iOS release.
- **Permission:** the app stays personal until the demo with Ust. Murphy. It always shows attribution and support links, with no ads.
