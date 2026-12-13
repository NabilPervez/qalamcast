# Qalam Cast

A personal, audio-first PWA for classes from **Roots Community** and **Qalam Institute**. Weekly programs like Heartwork and Thirty & Up are split into proper series (*The Messenger*, *Content of Character*, *The Secrets of Prayer*…), grouped by speaker, and tracked class by class.

- **Series and speaker browsing.** Long-running programs are split into sub-series automatically from episode titles. Guest speakers show up on their own speaker pages.
- **Progress tracking.** Resume to the second, an episode counts as complete at 95%, series show a progress ring, plus Continue listening and New dots.
- **Player.** Background audio, lock-screen controls (Media Session), speed per series, ±15/30s skip, sleep timer and autoplay of the next class.
- **Always current.** The catalog is built live from the official feeds and cached for 30 minutes.
- **Offline.** The installable PWA shows your saved catalog and progress without a network connection.

## Install, offline and sharing
- **Install:** Chrome/Edge show an install prompt with screenshots; on iPhone use Share → Add to Home Screen. Long-press the icon for Library, Journal and Browse shortcuts.
- **Offline:** the app shell, fonts and your catalog cache are precached; your progress, notes and library live in IndexedDB.
- **Link previews and SEO:** canonical, Open Graph/X tags, JSON-LD, `robots.txt` and a generated `sitemap.xml` (every series and speaker). Set `VITE_SITE_URL` if the site moves to a custom domain. Regenerate the share card from `scripts/og.html` and the icons with `node scripts/icons.mjs`.

## Where the content comes from
Audio streams **directly from the official podcast RSS feeds** that Roots and Qalam publish for podcast apps. Nothing is downloaded or re-hosted.

**YouTube (v1):** YouTube-only classes and finished stream replays come from the YouTube Data API (metadata only) and play in YouTube's own embedded player, visible on screen and never in the background. Podcast audio stays the default whenever an episode has it.

| Feed | Program |
|---|---|
| feed.podbean.com/heartwork | Heartwork (Ust. AbdelRahman Murphy) |
| feed.podbean.com/thirtyup | Thirty & Up |
| feed.podbean.com/soulfoodcollege | Soul Food for College Students |
| feed.podbean.com/exploringthequran | Exploring the Quran for Women (Ust. Fatima Lette) |
| feeds.feedburner.com/qalaminstitute/podcast | Qalam Institute Podcast (Tafsīr, Stories of the Companions, The Names…) |

Please support them: [Roots](https://www.rootsdfw.org/sustain) · [Qalam](https://www.qalam.institute/support).

## How it works
```
5 RSS feeds ──► /api/catalog (Netlify function, CDN-cached 30 min)
                   └─ shared/classify.ts: title → program, series, class #, speakers
                       ▼
             React PWA ──► IndexedDB (catalog cache, progress, settings)
                       ▼
             <audio> + Media Session (lock screen)

Daily GitHub Action ──► data/catalog.json (diffable snapshot + bundled fallback)

YouTube Data API ──► youtube-sync (scheduled, every 6h) ──► Netlify Blobs ──► /api/youtube (CDN 6h)
             shared/merge.ts (client): match video ↔ podcast episode → one item, shared progress
             VideoSheet: YouTube IFrame player (lazy-loaded) + Watch/Listen switch
```

Quota is about 2,300 of the 10,000 daily units (`search.list` is never used, and a test enforces this).

## Library

Four shelves: **In progress**, **To watch**, **Completed**, **Favorites**. Favorites are pinned in their own section at the top of every shelf. Every class row has a ⋯ menu (Favorite, Need to watch, Remove from In progress, Mark finished, Reset progress); series pages have a heart. Filter by Roots/Qalam and sort per shelf. Marks live in IndexedDB under `library` (`src/store/library.ts`).

## Playback when minimized

Classes with podcast audio keep playing when you minimize the app or turn the screen off: the podcast audio runs muted in sync with the video and is unmuted on the way out. Video-only classes dock in a small window when you tap ⌄, and pause if you leave the app (YouTube doesn't allow background play).

## Journal

Tap **Note** in Now Playing or the video to save a thought at the current moment, or switch to **Takeaway** for a whole-class summary. Star notes, tag them (presets or your own), tick off action items, nudge the time, copy, or delete with Undo. The Journal tab shows stats, a 15-week activity heatmap and tag bars, with By class / Timeline / Actions / Starred views, search, series and tag filters, and Markdown export. Notes stay on this device in IndexedDB (`src/store/notes.ts`); Settings → Export backup includes progress, notes, tags and library.

## Fixing a bad split or speaker
All of this lives in `shared/config.ts`:
- **A speaker spelled a new way:** add the spelling to that speaker's `aliases` in `SPEAKERS`.
- **A series name to tidy:** add a normalized-title → display-name pair to `SERIES_RENAMES`.
- **A misfiled or duplicate episode:** add an entry to `OVERRIDES`, keyed by its normalized raw title, with `{ hide: true }` or `{ series: '…' }`.
- **A new feed:** add it to `FEEDS`, and add a program to `PROGRAMS` if its titles use a new prefix.
- **A YouTube playlist to skip** (kids, promos): add a keyword to `YT_EXCLUDE.keywords` or its id to `YT_EXCLUDE.playlistIds`.
- **A YouTube channel that won't resolve:** set its `id` (UC…) in `YT_CHANNELS`.

Add a case to `tests/classify.test.ts` for every fix, then push. Netlify redeploys automatically.

## Develop
```bash
npm install
npm run dev          # UI with sample podcast + YouTube data (live stream, upcoming, video-only)
npx netlify dev      # UI + the real /api/catalog function
npm test             # classifier, catalog, YouTube merge + quota tests
npm run build
node scripts/icons.mjs   # regenerate PWA icons from public/favicon.svg
```

## Deploy
Netlify builds from `main` using `netlify.toml` (`npm run build` → `dist`, functions in `netlify/functions`). Environment variables (Site configuration → Environment variables):

| Name | Scope | Purpose |
|---|---|---|
| `YT_API_KEY` | Functions | YouTube Data API v3 key. Without it, every YouTube feature is off and the app is podcast-only. |
| `YT_REFERER` | Functions (optional) | Referer sent with API calls, for a key restricted to websites. Defaults to the site URL. |
| `VITE_YT_ENABLED` | Builds (optional) | Set to `false` to hide all YouTube features. |
 To force a fresh catalog, clear the CDN cache from the Netlify UI. Otherwise it refreshes every 30 minutes on its own.

The daily snapshot Action reads from https://qalamcast.netlify.app (override with the repo variable `SITE_URL`). Run it once from the Actions tab to seed `data/catalog.json`.

## Docs
[PRD.md](PRD.md) · [SPRINTS.md](SPRINTS.md) (plan, Definition of Done, deviations) · [AGENTS.md](AGENTS.md) (rules for AI agents)

---
Personal project. Not affiliated with Roots Community or Qalam Institute.
