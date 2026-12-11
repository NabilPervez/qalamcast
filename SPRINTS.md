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
- **Status (10 Dec 2026):** ✅ Netlify site `qalamcast` is linked to `main` and serving the live catalog. ✅ Installed and in use on Android. ✅ Live classification reviewed: fixed the older Heartwork title formats ("The Messenger ﷺ - topic", "for Young Professionals", four Surah Taha spellings, "Surah al Kahf" vs "Surah Kahf", "Session Two") that had pushed ~34 Messenger classes into Standalone Sessions; tests added. ✅ Snapshot Action pointed at the right site (it was fetching the empty `qalam-cast` project). Still yours: repo is public (switch to private in GitHub if you want), delete the unused `qalam-cast` Netlify project.

## Sprint 3: YouTube data (docs/PRD-youtube.md)
- `shared/youtube.ts` (playlists → items → video details, live state, playlist exclusions), `/api/youtube` + scheduled `youtube-sync` storing results in Netlify Blobs
- `shared/merge.ts`: exact match (program + series + class #), then date ±10 days + title similarity ≥ 0.85; video-only episodes in the right series; Shorts filter; de-dupe; progress aliases
- Separate `useYouTube` store; `VITE_YT_ENABLED` flag plus server check for `YT_API_KEY`
- **DoD:** Merge tests pass ✅. Without the key nothing changes ✅ (function returns `{ disabled: true }`, merge returns the podcast catalog unchanged). With the key, video-only items appear in the right series: ⏳ verify on the live site after deploy.

## Sprint 4: Video playback
- Lazy `VideoSheet` (YouTube IFrame API, 16:9, no overlays), Watch/Listen switch with offset estimate + Sync ±10s nudge (saved per episode), video progress every 5s, mini-player video state, pause when hidden, "Open in YouTube" fallback when embedding is off
- "Prefer video" per program (default off)
- **DoD:** Switching keeps position (audio pos + offset ↔ video pos − offset) ✅ in a headless browser flow. Video pauses when hidden ✅ (visibilitychange). Progress survives a reload ✅ (same IndexedDB record; `restoreLast` restores video episodes). Real playback: ⏳ verify on device.

## Sprint 5: Live (removed 11 Dec 2026, see Sprint 7)
- `/api/live` (channel RSS + one `videos.list`), polled every 2 min while visible and on return to the app
- Home LIVE banner + Upcoming cards (countdown, Add to calendar .ics), same strip on series pages, LIVE/SOON pills in lists
- Replay → audio merge through series + class number, progress moved by alias
- **DoD:** Replay merges with the podcast episode without losing progress ✅ (test). A real stream shows LIVE within 2 minutes: ⏳ verify during the next Heartwork stream.

## Sprint 6 (follow-up, 10 Dec 2026): Audio/Video toggle and screen-off handoff
- Audio | Video toggle in Now Playing and the video sheet; per-series "Play as Audio/Video" toggle on series pages (overrides the per-program Prefer video setting)
- Screen off or app hidden while a video plays: the podcast audio takes over at the same point (offset applied) and keeps going on the lock screen. Audio is "primed" from the tap that opens the video so the browser allows it to start later without a tap. Video-only classes still pause (YouTube rules).
- Matching fix: exact matches run for every video before any fuzzy match, and fuzzy matches can't pair different class numbers (fixes Treasury Class 1/2 showing as video-only).
- **DoD:** 35 tests green, build green, toggle + handoff verified in a headless browser. ⏳ Verify on phone with the screen off.

## Sprint 7 (11 Dec 2026): Remove live + bug audit
- Removed `/api/live`, the 2-minute live poll, LIVE/Upcoming cards on Home and series pages, LIVE/SOON pills and the upcoming countdown in the video sheet. Live and upcoming videos are dropped at ingest (`toVideo`) and skipped in `merge` (covers older cached syncs on phones).
- Root cause of the false "Upcoming" card: `liveInfo` treated an upcoming item with no `scheduledStartTime` as upcoming forever. Fixed and tested.
- Standalone Sessions titles no longer get a stray class number or trailing punctuation ("…Feel Empty. 1" → "…Feel Empty").
- Previous in video mode now reads the video's time (it read the paused audio element).
- Export progress no longer revokes the download URL before Safari starts the download.
- **DoD:** 42 tests green, typecheck + build green. ⏳ Verify on phone that Home no longer shows the Upcoming card.

## Sprint 8 (11 Dec 2026): Responsive shell (phone / tablet / desktop)
- Phone (<768px): unchanged pattern, with bottom tabs and the mini player.
- Tablet (768–1199px): left icon rail (Home, Browse, Library, Search, Settings) and a full-width player bar with prev, −15, play, +30, next, a scrubber with times, speed and an expand button. Grids go to 3–4 columns.
- Desktop (≥1200px): 248px sidebar with the brand, nav and a "Your series" list with progress, the same player bar, and 4–5 column grids with content capped at 1080–1240px.
- Now Playing opens as a right-hand drawer at ≥768px (with a scrim, Esc or click to close) so browsing stays visible. Video stays full screen.
- Keyboard shortcuts: Space play/pause, ←/→ skip, Shift+←/→ previous/next class.
- Fixes: the large-cover CSS selector typo (`.cover-sm .cover-lg`), the page-header ⋯ button landing in the middle column, and the Play button stretching edge to edge on wide screens.
- **DoD:** typecheck, 42 tests and build all green. Screenshots checked at 375, 820 and 1440px. ⏳ Check on a real iPad and in an installed desktop PWA.

## Sprint 9: Journal (11 Dec 2026)
- Timestamped notes tied to a class, modeled on halaqa-notes / quran-reflection / hadith-reflection. Tap **Note** on Now Playing: the time is captured on tap, then type and optionally tag (reminder, action, question, du'a). The class's notes list under the controls; tap a timestamp to seek.
- **Journal** tab replaces Search: notes grouped series → class (most recent first), with text search and tag filters. Tapping a timestamp plays that class from that moment (`play(id, at)`).
- Search moved to an icon in the Browse header (`/search` still exists, now with a back button).
- Data: own IndexedDB key `notes` (`src/store/notes.ts`), separate from progress. Each note snapshots its episode and series titles so it still reads right after a catalog rename. Notes follow yt→podcast aliases like progress, and are included in Settings export/import.
- **DoD:** ✅ typecheck, 47 tests (3 new) and build green. ✅ Phone screenshots of Browse, Now Playing with a note, and Journal checked. ⏳ Check on your phone after deploy.

## Sprint 10 (11 Dec 2026): Keep playing when minimized, Library shelves, richer notes + Journal
- **Background playback.** Classes with podcast audio: while the video plays, the podcast audio runs *muted* in sync alongside it (`syncShadow`, re-synced every 5s and on every YouTube state change). Minimizing the app, turning the screen off, or tapping ⌄ on the video just unmutes that already-playing audio (`handoffToAudio`), so the browser doesn't block it. Root cause of the old stop: the handoff called a fresh `audio.play()` from a hidden page, which Android blocks, and YouTube's own pause then flipped the player state off.
- Video-only classes: ⌄ docks the YouTube player in a small window (≥200px tall, per YouTube rules) above the tabs so it keeps playing while you browse. Leaving the app still pauses these: no podcast audio exists and background YouTube playback isn't allowed (AGENTS.md).
- **Notes in video:** Note button + the class's notes in the video sheet. Timestamps are stored on the podcast timeline (offset applied) so they jump correctly in either mode.
- **Library:** In progress · To watch · Completed · Favorites (History removed). Favorites pinned in their own section at the top of every shelf. ⋯ on every class row: Favorite, Need to watch, Remove from In progress (comes back if you play it again), Mark finished/unfinished, Reset progress. Heart on series pages (favorite series show in Favorites). Roots/Qalam filter, per-shelf sort (last played, least time left, series, oldest, recently added), time-left total, Play top, Clear finished from To watch. Heart/bookmark marks on rows. Favorite + Need to watch pills in Now Playing and video.
- **Notes:** Moment vs Takeaway (whole-class summary, shown first), star, action items with a checkbox, ±10s / Now timestamp edit, custom tags (+ tag), more presets (ayah, hadith, quote), copy a note, delete with Undo, optional "Pause while writing a note" setting, auto-growing text box.
- **Journal:** stats (notes, classes, day streak, this week), 15-week activity heatmap, tag bars (tap to filter) and action progress, views By class / Timeline / Actions / Starred, series filter, collapsible series, + to add a note to any class from the Journal, edit/remove custom tags, Copy as text and Export .md.
- **Data:** new IndexedDB key `library` ({episodes: {id: {fav, later, dismissed, at}}, series: {id: {fav, at}}}), timestamps everywhere so imports merge newest-wins; follows yt→podcast aliases like progress and notes. Notes gain optional `kind`, `starred`, `done` (old notes read as moments); custom tags under `noteTags`. Backup export/import now includes library + custom tags.
- **DoD:** ✅ typecheck, 54 tests (7 new) and build green. ✅ Library, Now Playing notes and Journal checked at 375px. ⏳ On phone: start a video class, minimize the app → audio continues; ⌄ on a video-only class → docked window keeps playing. (YouTube is blocked in this build environment, so the real-video path is untested here.)

## Deviations from PRD v0.2
1. **Catalog freshness.** PRD: a scheduled function triggers a build hook, and a GitHub Action commits the catalog. Built: an on-demand `/api/catalog` function with a 30-minute CDN cache, plus a daily GitHub Action that commits `data/catalog.json` as a snapshot. Reason: this session can't reach the Netlify or GitHub APIs to create build hooks, and this design is simpler and always fresh. The committed snapshot keeps the diffable history from O5.
2. **Repo.** I used the existing empty repo `NabilPervez/qalamcast` instead of a new `qalam-cast` repo. Reason: I can't create repos from this session. Note that the repo is **public**, so switch it to private in GitHub settings if you want.
3. **Notion Component Library and Style Library.** Not consulted this session, to save tokens. Components were built inline.
4. **YouTube sync storage (Sprint 3).** PRD-youtube: `/api/youtube` fetches on demand behind a 6h CDN cache. Built: a scheduled `youtube-sync` function writes to Netlify Blobs every 6h, and `/api/youtube` serves the stored copy (syncing inline only if it's missing or stale). Reason: a full sync is ~400 API calls and can exceed a request's time limit; the scheduled run has more time and users never wait on it.
5. **Feature flag default (Sprint 3).** PRD-youtube: both `VITE_YT_ENABLED` and the key are required. Built: YouTube is on unless `VITE_YT_ENABLED=false`; the key alone decides. Reason: one less setting to manage, and the app is unchanged without the key.
6. **Mini-player during video (Sprint 4).** The YouTube player can't shrink below 200×200 or hide, so closing the video sheet pauses the video; the mini-player shows the thumbnail with "tap to resume" instead of playing on.
7. **Live streams removed (11 Dec 2026).** PRD-youtube Sprint 5 (LIVE banner, Upcoming cards, `/api/live`) was built, then removed at Nabil's request. Reason: a channel's standing "upcoming" placeholder stream (no scheduled time) showed as "Upcoming · starts Soon" every day, and live viewing isn't needed in the app. Finished replays still arrive through the 6-hourly sync and merge with podcast audio as before.
8. **Channel ids.** Not verified from this session (YouTube is blocked here). Roots is resolved from handles `@RootsDFW` / `@RootsCommunity`, Qalam from username `qalaminstitute`. If Settings → About shows "channel not found", set the id in `YT_CHANNELS`.
9. **Layout (Sprint 8).** PRD §8 describes a phone layout only (4 bottom tabs, Settings behind the Home header). Built: a sidebar/rail with Settings as a nav item at ≥768px, and the Home header hidden on desktop because the sidebar carries the brand. Reason: tablet and desktop support was requested on 11 Dec 2026.
10. **Journal replaces the Search tab (Sprint 9).** PRD §8 has 4 tabs with Search as one of them. Built: Journal takes that slot and Search moves to an icon in Browse. Reason: requested on 11 Dec 2026. The video sheet has no Note button yet; notes are added from the audio Now Playing sheet.


## Dec 11 2026: Donate page
- Heart icon top-right on Home and Browse (phone/tablet); Donate in sidebar on tablet/desktop. `/donate` page with CTAs to rootsdfw.org/sustain and qalam.institute/support.
- Deviation: Qalam support link changed from supportqalam.com to qalam.institute/support at Nabil's request (PRD updated).
11. **Mini-player during video (Sprint 10, supersedes 6).** Minimizing no longer pauses: classes with audio switch to the podcast audio, video-only classes dock in a ≥200px window. Reason: requested 11 Dec 2026.
12. **Shadow audio (Sprint 10).** For classes with both versions, the podcast audio streams muted while the video plays, so the background handoff is gap-free. Cost: roughly double data use while watching. Only podcast audio is used; no YouTube media is fetched or played in the background.
13. **Library History tab removed (Sprint 10).** Redundant with In progress + Completed, per Nabil.
