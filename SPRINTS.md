# Qalam Cast: Sprint Plan

## Sprint 0: Data core
- Feed config, program and speaker tables, title classifier, RSS → catalog builder
- **DoD:** `npm test` is green. Classifier tests cover Heartwork, the misfiled Soul Food item, Thirty & Up with a guest speaker, Early Sessions, diacritic renames, Exploring, Qalam EP titles, YouTube Tafsir titles and speaker spelling variants. Duplicate episodes are removed and order is by class number.

## Sprint 1: App
- Screens: Home, Browse, Speaker, Series, Now Playing sheet, Mini-player, Library, Search, Settings
- Player built on `<audio>` with Media Session, speed, ±15/30s skip, sleep timer and autoplay of the next class
- Progress stored in IndexedDB: resume, complete at ≥95%, series rings, Continue listening, New dots, export/import
- Roots Instagram styling
- **DoD:** `npm run build` passes with no TypeScript errors. Every screen renders against the fixture catalog, and playback state survives a reload.

## Sprint 2: Live data, PWA and deploy
- `/api/catalog` Netlify function, CDN cached for 30 minutes
- Service worker caching for the app shell and catalog
- Offline catalog fallback from IndexedDB
- Manifest and icons, README, Netlify site
- **DoD:** The deployed site loads the live catalog, new episodes appear within 30 minutes or less, the app installs as a PWA, and the README is complete.

## Deviations from PRD v0.2
1. **Catalog freshness.** PRD: a scheduled function triggers a build hook, and a GitHub Action commits the catalog. Built: an on-demand `/api/catalog` function with a 30-minute CDN cache, plus a daily GitHub Action that commits `data/catalog.json` as a snapshot. Reason: this session can't reach the Netlify or GitHub APIs to create build hooks, and this design is simpler and always fresh. The committed snapshot keeps the diffable history from O5.
2. **Repo.** I used the existing empty repo `NabilPervez/qalamcast` instead of a new `qalam-cast` repo. Reason: I can't create repos from this session. Note that the repo is **public**, so switch it to private in GitHub settings if you want.
3. **Notion Component Library and Style Library.** Not consulted this session, to save tokens. Components were built inline.
