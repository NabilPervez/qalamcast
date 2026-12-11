// Merge the YouTube catalog into the podcast catalog (pure; runs on the client).
// Podcast audio is the base. YouTube adds `video` to matched episodes and adds video-only episodes.
import { MIN_VIDEO_SEC, ONGOING_DAYS, PROGRAMS, YT_DEFAULT_PROGRAM, YT_PROGRAMS } from './config'
import { classify, decode, fixTypos, normalize, resolveSpeaker, seriesKey, slugify } from './classify'
import { hash } from './build'
import type { Catalog, Episode, Series, YtCatalog, YtVideo } from './types'

export interface MergeOptions { includeVideoOnly: boolean; showShorts: boolean; now?: number }
export interface MergeResult { catalog: Catalog; aliases: Record<string, string>; matched: number; videoOnly: number }

export const DEFAULT_MERGE: MergeOptions = { includeVideoOnly: true, showShorts: false }

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'to', 'with', 'for', 'class', 'session', 'part', 'ep', 'episode', 'ustadh', 'shaykh', 'imam', 'mufti', 'ustadha', 'live'])
function tokens(s: string): Set<string> {
  return new Set(normalize(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t && !STOP.has(t)))
}
/** Dice similarity of title word sets, 0..1. */
export function similarity(a: string, b: string): number {
  const A = tokens(a), B = tokens(b)
  if (!A.size || !B.size) return 0
  let n = 0
  for (const t of A) if (B.has(t)) n++
  return (2 * n) / (A.size + B.size)
}

const ALL_PROGRAMS = [...PROGRAMS, ...YT_PROGRAMS]
const NUM = /(?:class|session|lesson|part|ep\.?|episode|#)\s*#?\s*(\d{1,3})\b/i

interface Classified { programId: string; seriesTitle: string; number?: number; title: string; speakers: string[]; byRule: boolean }

/** Classify a YouTube video with the shared title classifier, using its playlist as a series hint. */
export function classifyVideo(v: YtVideo): Classified {
  const def = YT_DEFAULT_PROGRAM[v.channel]
  const feed = { id: `yt-${v.channel}`, url: '', channel: v.channel, defaultProgram: def }
  const c = classify(v.title, feed, v.publishedAt)
  const res: Classified = { programId: c.programId, seriesTitle: c.seriesTitle, number: c.number, title: c.title, speakers: c.speakerNames, byRule: c.byRule }
  const weak = !c.byRule || c.seriesTitle === 'Early Sessions' || (c.programId === def && c.number === undefined)
  if (weak && v.playlists[0]) {
    const pc = classify(v.playlists[0], feed, v.publishedAt)
    const playlistSeries = pc.byRule && pc.seriesTitle !== 'Early Sessions' ? pc.seriesTitle : decode(v.playlists[0])
    if (pc.programId !== def || c.programId === def) res.programId = pc.programId
    res.seriesTitle = playlistSeries
    if (res.number === undefined) { const m = v.title.match(NUM); if (m) res.number = Number(m[1]) }
    res.title = res.number !== undefined ? `Class ${res.number}` : c.title
    res.byRule = true
  }
  return res
}

const keyOf = (programId: string, seriesTitle: string, n?: number) => (n !== undefined ? `${programId}|${seriesKey(seriesTitle)}|${n}` : undefined)

export function merge(podcast: Catalog, yt: YtCatalog | null | undefined, live: YtCatalog | null | undefined, opts: MergeOptions = DEFAULT_MERGE): MergeResult {
  const now = opts.now ?? Date.now()
  const videos = new Map<string, YtVideo>()
  for (const v of yt?.videos ?? []) videos.set(v.id, v)
  for (const v of live?.videos ?? []) videos.set(v.id, { ...videos.get(v.id), ...v, playlists: videos.get(v.id)?.playlists ?? v.playlists })
  if (!videos.size) return { catalog: podcast, aliases: {}, matched: 0, videoOnly: 0 }

  const episodes: Episode[] = podcast.episodes.map((e) => ({ ...e, kind: e.kind ?? 'audio' }))
  const series = new Map<string, Series>(podcast.series.map((s) => [s.id, { ...s, speakerIds: [...s.speakerIds] }]))
  const speakers = new Map(podcast.speakers.map((s) => [s.id, s]))
  const byKey = new Map<string, Episode>()
  for (const e of episodes) if (e.key) byKey.set(e.key, e)
  const taken = new Set<string>()
  const aliases: Record<string, string> = {}
  const seen = new Set<string>()
  let matched = 0, videoOnly = 0
  const programChannel = new Map(ALL_PROGRAMS.map((p) => [p.id, p.channel]))

  // Oldest first so re-uploads lose to originals.
  const list = [...videos.values()].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
  const items: { v: YtVideo; c: Classified; key?: string; isLive: boolean }[] = []
  for (const v of list) {
    const isLive = v.live?.state === 'live' || v.live?.state === 'upcoming'
    if (!isLive && !opts.showShorts && v.durationSec < MIN_VIDEO_SEC) continue
    const c = classifyVideo(v)
    const key = keyOf(c.programId, c.seriesTitle, c.number)
    const dedupe = key ?? `${c.programId}|${normalize(v.title)}`
    if (seen.has(dedupe)) continue
    seen.add(dedupe)
    items.push({ v, c, key, isLive })
  }
  const attach = (hit: Episode, v: YtVideo) => {
    taken.add(hit.id)
    hit.video = { id: v.id, durationSec: v.durationSec, thumb: v.thumb }
    hit.kind = 'both'
    if (v.live) hit.live = v.live
    aliases[`yt:${v.id}`] = hit.id
    matched++
  }
  const done = new Set<string>()
  // Pass 1, for every video: exact program + series + class number.
  for (const { v, key } of items) {
    const hit = key ? byKey.get(key) : undefined
    if (hit && !taken.has(hit.id)) { attach(hit, v); done.add(v.id) }
  }
  // Pass 2: published within 10 days and titles ≥ 85% similar (same channel). Class numbers must not
  // disagree, so "Class 2" can never claim the podcast's "Class 1" (their titles are ~86% similar).
  const nums = (t: string) => (normalize(t).match(/\d+/g) ?? []).join(',')
  for (const { v, c } of items) {
    if (done.has(v.id)) continue
    const t = new Date(v.publishedAt).getTime()
    let best = 0
    let hit: Episode | undefined
    for (const e of episodes) {
      if (e.kind === 'video' || taken.has(e.id) || programChannel.get(e.programId) !== v.channel) continue
      if (Math.abs(new Date(e.publishedAt).getTime() - t) > 10 * 864e5) continue
      if (c.number !== undefined && e.number !== undefined && c.number !== e.number) continue
      if (nums(e.rawTitle) !== nums(v.title)) continue
      const s = similarity(e.rawTitle, v.title)
      if (s >= 0.85 && s > best) { best = s; hit = e }
    }
    if (hit) { attach(hit, v); done.add(v.id) }
  }

  for (const { v, c, key, isLive } of items) {
    if (done.has(v.id)) continue
    if (!opts.includeVideoOnly && !isLive) continue
    const video = { id: v.id, durationSec: v.durationSec, thumb: v.thumb }

    // 3. Video-only episode in the right series.
    const program = ALL_PROGRAMS.find((p) => p.id === c.programId) ?? ALL_PROGRAMS.find((p) => p.id === YT_DEFAULT_PROGRAM[v.channel])!
    const display = fixTypos(c.seriesTitle.split(':')[0].trim())
    const sid = `${program.id}--${slugify(seriesKey(c.seriesTitle))}`
    let s = series.get(sid)
    if (!s) {
      s = { id: sid, programId: program.id, channel: program.channel, title: display, speakerIds: [], status: 'complete', firstDate: v.publishedAt, lastDate: v.publishedAt, episodeCount: 0, hue: parseInt(hash(sid), 36) % 360 }
      series.set(sid, s)
    }
    const spk = c.speakers.map(resolveSpeaker)
    if (!spk.length) {
      const def = PROGRAMS.find((p) => p.id === program.id)?.defaultSpeaker
      const known = def && podcast.speakers.find((x) => x.id === def)
      if (known) spk.push(known)
    }
    spk.forEach((x) => { if (!speakers.has(x.id)) speakers.set(x.id, x); if (!s!.speakerIds.includes(x.id)) s!.speakerIds.push(x.id) })
    const ep: Episode = {
      id: `yt:${v.id}`,
      seriesId: sid,
      programId: program.id,
      number: c.number,
      title: decode(c.title),
      rawTitle: decode(v.title),
      publishedAt: v.live?.state === 'upcoming' && v.live.startsAt ? v.live.startsAt : v.publishedAt,
      durationSec: v.durationSec,
      speakerIds: spk.map((x) => x.id),
      audioUrl: '',
      link: `https://www.youtube.com/watch?v=${v.id}`,
      classifiedBy: c.byRule ? 'rule' : 'fallback',
      key,
      kind: 'video',
      video,
      live: v.live,
    }
    episodes.push(ep)
    if (key) byKey.set(key, ep)
    videoOnly++
  }

  // Recount series from episodes; bundle new single-episode YouTube series into Standalone Sessions.
  const counts = new Map<string, Episode[]>()
  for (const e of episodes) { const l = counts.get(e.seriesId) ?? []; l.push(e); counts.set(e.seriesId, l) }
  for (const [sid, eps] of counts) {
    const s = series.get(sid)!
    if (eps.length === 1 && eps[0].kind === 'video' && !podcast.series.some((x) => x.id === sid) && !s.title.startsWith('Talks & Khutbahs')) {
      const bid = `${s.programId}--standalone`
      let b = series.get(bid)
      if (!b) { b = { ...s, id: bid, title: 'Standalone Sessions', speakerIds: [], hue: parseInt(hash(bid), 36) % 360 }; series.set(bid, b) }
      const e = eps[0]
      e.seriesId = bid
      e.title = e.number !== undefined ? `${s.title} ${e.number}` : (e.title === s.title ? s.title : `${s.title} · ${e.title}`)
      e.number = undefined
      s.speakerIds.forEach((x) => { if (!b!.speakerIds.includes(x)) b!.speakerIds.push(x) })
      series.delete(sid)
    }
  }
  const cutoff = now - ONGOING_DAYS * 864e5
  for (const s of series.values()) { s.episodeCount = 0; s.firstDate = '9999'; s.lastDate = '' }
  for (const e of episodes) {
    const s = series.get(e.seriesId)
    if (!s) continue
    s.episodeCount++
    if (e.publishedAt < s.firstDate) s.firstDate = e.publishedAt
    if (e.publishedAt > s.lastDate) s.lastDate = e.publishedAt
  }
  for (const [id, s] of series) {
    if (!s.episodeCount) { series.delete(id); continue }
    s.status = new Date(s.lastDate).getTime() >= cutoff ? 'ongoing' : 'complete'
  }

  episodes.sort((a, b) => a.seriesId.localeCompare(b.seriesId) || (a.number ?? 1e9) - (b.number ?? 1e9) || a.publishedAt.localeCompare(b.publishedAt))
  const usedPrograms = new Set([...series.values()].map((s) => s.programId))
  const programs = [...podcast.programs, ...YT_PROGRAMS.filter((p) => usedPrograms.has(p.id) && !podcast.programs.some((x) => x.id === p.id)).map((p) => ({ id: p.id, channel: p.channel, title: p.title }))]
  return {
    catalog: {
      ...podcast,
      version: `${podcast.version}.${hash(`${matched}|${videoOnly}|${yt?.generatedAt}|${live?.generatedAt}`)}`,
      speakers: [...speakers.values()].sort((a, b) => a.name.localeCompare(b.name)),
      programs,
      series: [...series.values()].sort((a, b) => b.lastDate.localeCompare(a.lastDate)),
      episodes,
    },
    aliases,
    matched,
    videoOnly,
  }
}

/** Live and upcoming streams, soonest first. */
export function liveNow(catalog: Catalog): Episode[] {
  return catalog.episodes
    .filter((e) => e.live && (e.live.state === 'live' || e.live.state === 'upcoming'))
    .sort((a, b) => (a.live!.state === 'live' ? -1 : 0) - (b.live!.state === 'live' ? -1 : 0) || (a.live!.startsAt ?? '').localeCompare(b.live!.startsAt ?? ''))
}

/** Audio↔video offset estimate: YouTube versions often have a longer intro. */
export function videoOffset(e: Episode): number {
  if (!e.video || !e.durationSec || !e.video.durationSec) return 0
  return Math.max(0, Math.min(300, e.video.durationSec - e.durationSec))
}
