# Qalam Cast

A personal, audio-first PWA for classes from **Roots Community** and **Qalam Institute**. Weekly programs like Heartwork and Thirty & Up are split into proper series (*The Messenger*, *Content of Character*, *The Secrets of Prayer*…), grouped by speaker, and tracked class by class.

- **Series and speaker browsing.** Long-running programs are split into sub-series automatically from episode titles. Guest speakers show up on their own speaker pages.
- **Progress tracking.** Resume to the second, an episode counts as complete at 95%, series show a progress ring, plus Continue listening and New dots.
- **Player.** Background audio, lock-screen controls (Media Session), speed per series, ±15/30s skip, sleep timer and autoplay of the next class.
- **Always current.** The catalog is built live from the official feeds and cached for 30 minutes.
- **Offline.** The installable PWA shows your saved catalog and progress without a network connection.

## Where the content comes from
Audio streams **directly from the official podcast RSS feeds** that Roots and Qalam publish for podcast apps. Nothing is downloaded or re-hosted, and no YouTube media is used.

| Feed | Program |
|---|---|
| feed.podbean.com/heartwork | Heartwork (Ust. AbdelRahman Murphy) |
| feed.podbean.com/thirtyup | Thirty & Up |
| feed.podbean.com/soulfoodcollege | Soul Food for College Students |
| feed.podbean.com/exploringthequran | Exploring the Quran for Women (Ust. Fatima Lette) |
| feeds.feedburner.com/qalaminstitute/podcast | Qalam Institute Podcast (Tafsīr, Stories of the Companions, The Names…) |

Please support them: [Roots](https://rootsdfw.org/sustain) · [Qalam](https://supportqalam.com).

## How it works
```
5 RSS feeds ──► /api/catalog (Netlify function, CDN-cached 30 min)
                   └─ shared/classify.ts: title → program, series, class #, speakers
                       ▼
             React PWA ──► IndexedDB (catalog cache, progress, settings)
                       ▼
             <audio> + Media Session (lock screen)

Daily GitHub Action ──► data/catalog.json (diffable snapshot + bundled fallback)
```

## Fixing a bad split or speaker
All of this lives in `shared/config.ts`:
- **A speaker spelled a new way:** add the spelling to that speaker's `aliases` in `SPEAKERS`.
- **A series name to tidy:** add a normalized-title → display-name pair to `SERIES_RENAMES`.
- **A misfiled or duplicate episode:** add an entry to `OVERRIDES`, keyed by its normalized raw title, with `{ hide: true }` or `{ series: '…' }`.
- **A new feed:** add it to `FEEDS`, and add a program to `PROGRAMS` if its titles use a new prefix.

Add a case to `tests/classify.test.ts` for every fix, then push. Netlify redeploys automatically.

## Develop
```bash
npm install
npm run dev          # UI with a sample catalog (feeds aren't fetched by Vite)
npx netlify dev      # UI + the real /api/catalog function
npm test             # classifier + catalog tests
npm run build
node scripts/icons.mjs   # regenerate PWA icons from public/favicon.svg
```

## Deploy
Netlify builds from `main` using `netlify.toml` (`npm run build` → `dist`, functions in `netlify/functions`). No environment variables are required. To force a fresh catalog, clear the CDN cache from the Netlify UI. Otherwise it refreshes every 30 minutes on its own.

For the daily snapshot Action, set the repo variable `SITE_URL` to the live URL.

## Docs
[PRD.md](PRD.md) · [SPRINTS.md](SPRINTS.md) (plan, Definition of Done, deviations) · [AGENTS.md](AGENTS.md) (rules for AI agents)

---
Personal project. Not affiliated with Roots Community or Qalam Institute.
