# Qalam Cast: YouTube and Live PRD (v1 addendum)

**Status:** Draft, 10 Dec 2026 · **Builds on:** PRD.md v0.2 · **Goal:** bring in YouTube-only content and live streams without breaking the podcast experience that already works.

## 1. Principles
1. **Podcast audio stays the default.** If an episode exists in the feed, it plays exactly as it does today: background play, lock screen, speed control.
2. **YouTube is added on top and can fail safely.** YouTube data comes from a separate function and is stored separately. If it fails or the API key is missing, the app behaves exactly as v0.2 does.
3. **One episode, many sources.** A podcast episode and its matching YouTube video are the same item. They share one progress record and appear once in a list.
4. **Follow YouTube's rules strictly.** Video plays only in a visible YouTube player at least 200×200 px, with no overlays. It never plays in the background or as audio only, and it is never downloaded. This also keeps a future Google Play release possible.

## 2. How it works
```
              ┌─ /api/catalog  (existing, unchanged) ── 5 podcast RSS feeds
Client ───────┼─ /api/youtube  (new, CDN 6h) ────────── YouTube Data API v3: playlists → items → video details
              └─ /api/live     (new, CDN 2 min) ─────── channel RSS (free) + videos.list on the newest 15 IDs
                      │
              merge() on the client: match YouTube videos to podcast episodes
                      ▼
              Unified catalog → existing screens (same Series/Speaker/Library UI)
```
- **`/api/youtube`** fetches every playlist on both channels, then each playlist's items, then video details (duration, live status, thumbnails). It classifies titles with the existing `shared/classify.ts`, so YouTube titles land in the same programs, series and speakers. It needs `YT_API_KEY` set in Netlify. Without it, the function returns `{ disabled: true }`.
- **`/api/live`** is a cheap, frequent check: it reads the channel RSS feed (no API cost) and makes one `videos.list` call to see whether anything is upcoming or live.
- **`merge()`** runs on the client in `shared/merge.ts`, a pure function covered by tests. The podcast catalog is the base, and YouTube data adds to it.

### Quota estimate (default limit is 10,000 units/day)
| Call | Frequency | Units/day (estimate) |
|---|---|---|
| Full YouTube sync (~150 playlists, ~3,000 videos) | Every 6h, cached on the CDN | about 400 × 4 = **1,600** |
| Live check | Every 2 min, cached on the CDN | **720** |
| `search.list` | Never | 0 |

## 3. Matching YouTube to podcast episodes
A YouTube video matches a podcast episode when, in this order of preference:
1. **Program, series key and class number** are the same. For example, `heartwork / the messenger / 29` matches on both sources.
2. Otherwise, the **publish dates fall within 10 days** of each other and the normalized titles are at least 85% similar.

When there is a match, the episode gets `video: { id, durationSec }` alongside its audio. When there isn't, the video becomes its own **video-only episode** inside the right series, or in that program's Standalone Sessions.

**Filters:**
- Hide Shorts and clips under 3 minutes by default; a setting shows them.
- Hide duplicate re-uploads, using the same de-dupe key as the podcast feed.
- Ignore playlists that only repeat another playlist, such as an "All uploads" playlist.

### Data model changes (additions only)
```ts
Episode {
  ...existing,
  audio?: { url, durationSec }          // today's audioUrl moves here (kept as an alias for compatibility)
  video?: { id, durationSec, thumb }
  kind: 'audio' | 'video' | 'both'
  live?: { state: 'upcoming' | 'live' | 'replay', startsAt?: string }
}
```
Progress stays keyed by episode id. Video-only episodes use the id `yt:<videoId>`. When a podcast episode later matches a video-only one, progress moves to the podcast id: the client keeps an `aliases` map and moves the record on load.

## 4. Playback with both sources
| Episode | Default | Option | Background / lock screen |
|---|---|---|---|
| Audio only | `<audio>` (as today) | n/a | Yes |
| Both | `<audio>` | **Watch** button switches to video | Audio: yes. Video: no |
| Video only | Visible YouTube player | n/a | **No.** Pauses when the app is hidden |

**Switching between audio and video on the same class:**
- **Listen to Watch:** pause the audio, open the video sheet and call `loadVideoById({ id, startSeconds: audioPos + offset })`.
- **Watch to Listen:** read `getCurrentTime()`, pause the video and resume the audio at `videoPos - offset`.
- **Offset (estimate):** YouTube versions often have a longer intro. Use `offset = clamp(videoDur - audioDur, 0, 300)`. A "Sync ±10s" nudge is available, and the corrected offset is saved for that episode.

**Video-only episodes:**
- They open a **video sheet**: a 16:9 player at the top, with the title, series and Up Next underneath.
- The mini-player shows the thumbnail and "Video: keep app open".
- Progress is read from `getCurrentTime()` every 5 seconds, and resume uses `startSeconds`. The rules are the same as for audio: complete at 95%, with series rings and Continue listening.
- When a video-only episode ends, autoplay moves to the next class whatever its type: audio goes back to the `<audio>` player, and video stays in the sheet.

**Speed:** the YouTube player supports `setPlaybackRate` (0.25–2×), so the speed saved for each series applies to video too.

## 5. Live streams
**Detection:** `/api/live` returns items with `liveBroadcastContent` set to `upcoming` or `live`, plus `scheduledStartTime` and `actualStartTime`. The client checks it every 2 minutes while the app is open, and each time the app comes back to the foreground.

**What the app shows:**
- **Upcoming:** a Home card reading *"Heartwork · starts Mon 8:00 PM"*, with a countdown and a button to add it to the calendar. Notifications for upcoming streams would come later through Web Push.
- **Live now:** a red **LIVE** banner pinned to the top of Home, also shown on the series page. Tapping it opens the video sheet with the embedded live player. There's no scrubbing and no progress tracking during a live stream.
- **After the stream:** the video becomes a normal video-only episode marked "Replay", and progress tracking starts.
- **When the podcast audio arrives**, usually a few days later: it matches the replay through the series and class number. The episode becomes `both`, keeps its progress, and audio becomes its default.

**Edge cases:**
- Untitled or generic live titles such as "Live" or "Heartwork Live" get classified by the program prefix and the class number from the description where possible. Otherwise they go to the program's Standalone Sessions until the podcast episode matches them.
- Live streams that were cancelled or never started (upcoming for more than 24 hours past their scheduled time) are hidden.

## 6. Keeping the current app safe
- **Feature flag:** `VITE_YT_ENABLED` plus a server check for the key. If either is off, nothing changes for the user.
- **Separate store:** the YouTube catalog lives in `useYouTube`, and the merged result is calculated in memory. The podcast catalog and its IndexedDB cache are untouched.
- **Additive schema:** `audioUrl` stays, `kind` defaults to `'audio'`, and old progress records keep working.
- **Tests first:** fixtures for `merge()` cover a match, a near-match, a video-only item, a live stream turning into a replay and then gaining audio, and a progress alias move. Existing tests must stay green.
- **Code boundaries:** the YouTube player is lazy-loaded in its own `components/VideoSheet.tsx`, so it adds nothing for audio-only sessions. The `<audio>` player code is not changed.

## 7. Settings
- **Sources:** "Include YouTube-only videos" (on), "Show Shorts" (off), "Prefer video when available" (off).
- **Updates:** separate timestamps for when episodes and videos were last updated.

## 8. Sprints (estimates)
| Sprint | Scope | Definition of Done |
|---|---|---|
| 3: YouTube data | `/api/youtube`, `shared/merge.ts`, flag, tests | Merge tests pass. With the key set, the catalog shows video-only items in the right series. Without the key, nothing changes. |
| 4: Video playback | VideoSheet, Watch/Listen switch with offset, video progress, mini-player state | Switching keeps your position within ±10s. Video pauses when the app is hidden. Progress survives a reload. |
| 5: Live | `/api/live`, Upcoming and Live cards, replay to audio merge | A test stream shows LIVE within 2 minutes, and its replay merges with the podcast episode without losing progress. |

## 9. What Nabil needs to do (done 10 Dec 2026: key set as `YT_API_KEY` on Netlify site `qalamcast`)
1. In Google Cloud Console, create a project, enable **YouTube Data API v3** and create an **API key** restricted to that API.
2. In Netlify, under qalam-cast → Environment variables, add `YT_API_KEY` scoped to **Functions**. Never put it in the client.

## 10. Risks
- **Title drift between YouTube and podcast**, which causes missed matches. Mitigation: date and similarity fallback, plus overrides in `config.ts`.
- **iOS** pauses the YouTube player when the screen locks. This is expected, and the UI says so.
- **Quota spikes** if CDN caching is set up wrong. Mitigation: hard rate limit and cache headers on the functions, and the build fails if `search.list` appears in the code.
- **Permission:** embedding is allowed under YouTube's terms. If Roots or Qalam disable embedding on a video, the app falls back to an "Open in YouTube" link.

## 11. Decisions (10 Dec 2026)
1. **Skip non-lecture playlists.** Kids and teen programs (e.g. Bloom, Legacy / Heroes of Islam, Teen Talk / GOAT), event promos, trailers, fundraisers and announcements are excluded. This lives in `YT_EXCLUDE` in `shared/config.ts` as playlist-title keywords plus a playlist-ID denylist, so a missed playlist takes one line to add. Videos that appear only in excluded playlists never show up.
2. **Live notifications: yes, later.** They ship with Web Push after Sprint 5. The plan: send a push when a stream becomes `upcoming` (one hour before) and again when it goes `live`, only for series you follow. On iOS this requires the app to be installed to the home screen.
3. **"Prefer video" works for any program.** It's a per-program toggle in Settings → Sources, so you can turn it on for any program. The default is **off** everywhere so background audio keeps working. *My reading of "Any": you choose per program, and nothing is forced on.*
