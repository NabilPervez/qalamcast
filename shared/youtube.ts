// YouTube Data API v3 sync. Metadata only: titles, durations, thumbnails, live status.
// Never fetches, proxies or caches YouTube media (see AGENTS.md).
import { XMLParser } from 'fast-xml-parser'
import { YT_AGGREGATE_PLAYLISTS, YT_CHANNELS, YT_EXCLUDE } from './config'
import { normalize } from './classify'
import type { ChannelId, LiveInfo, YtCatalog, YtVideo } from './types'

const API = 'https://www.googleapis.com/youtube/v3'
const MAX_PAGES_PER_PLAYLIST = 30 // 1,500 videos
const CONCURRENCY = 12

export interface YtEnv { key: string; referer?: string; fetchImpl?: typeof fetch; deadline?: number }

export function parseIsoDuration(s: string | undefined): number {
  const m = s?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  if (!m) return 0
  return (Number(m[1] ?? 0) * 86400) + (Number(m[2] ?? 0) * 3600) + (Number(m[3] ?? 0) * 60) + Number(m[4] ?? 0)
}

export function isExcludedPlaylist(id: string, title: string): boolean {
  if (YT_EXCLUDE.playlistIds.includes(id)) return true
  const t = normalize(title)
  return YT_EXCLUDE.keywords.some((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t))
}

export const isAggregatePlaylist = (title: string) => YT_AGGREGATE_PLAYLISTS.includes(normalize(title))

/** Live state from a videos.list item. Returns undefined for ordinary uploads. */
export function liveInfo(item: any, now = Date.now()): LiveInfo | undefined {
  const lbc = item?.snippet?.liveBroadcastContent
  const lsd = item?.liveStreamingDetails
  if (lbc === 'live') return { state: 'live', startsAt: lsd?.actualStartTime ?? lsd?.scheduledStartTime }
  if (lbc === 'upcoming') {
    const at = lsd?.scheduledStartTime
    // Cancelled or never started: upcoming for more than 24h past its scheduled time.
    if (at && now - new Date(at).getTime() > 864e5) return undefined
    return { state: 'upcoming', startsAt: at }
  }
  if (lsd?.actualEndTime) return { state: 'replay', startsAt: lsd.actualStartTime }
  return undefined
}

export function toVideo(item: any, channel: ChannelId, playlists: string[], now = Date.now()): YtVideo | null {
  const live = liveInfo(item, now)
  const lbc = item?.snippet?.liveBroadcastContent
  if (lbc === 'upcoming' && !live) return null // stale/cancelled stream
  if (item?.status?.privacyStatus && item.status.privacyStatus !== 'public') return null
  const th = item?.snippet?.thumbnails
  return {
    id: item.id,
    channel,
    title: item?.snippet?.title ?? '',
    publishedAt: item?.liveStreamingDetails?.actualStartTime ?? item?.snippet?.publishedAt ?? new Date(now).toISOString(),
    durationSec: parseIsoDuration(item?.contentDetails?.duration),
    thumb: (th?.medium ?? th?.high ?? th?.default)?.url,
    playlists,
    live,
    embeddable: item?.status?.embeddable,
  }
}

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]) }
  }))
  return out
}

export function client(env: YtEnv) {
  const f = env.fetchImpl ?? fetch
  let calls = 0
  async function get(path: string, params: Record<string, string>): Promise<any> {
    if (env.deadline && Date.now() > env.deadline) throw new Error('deadline')
    calls++
    const qs = new URLSearchParams({ ...params, key: env.key })
    const res = await f(`${API}/${path}?${qs}`, { signal: AbortSignal.timeout(8000), headers: env.referer ? { referer: env.referer } : {} })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`${path} HTTP ${res.status}${body ? ': ' + body.slice(0, 160) : ''}`)
    }
    return res.json()
  }
  async function all(path: string, params: Record<string, string>, maxPages = MAX_PAGES_PER_PLAYLIST): Promise<any[]> {
    const items: any[] = []
    let pageToken = ''
    for (let p = 0; p < maxPages; p++) {
      const r = await get(path, { ...params, maxResults: '50', ...(pageToken ? { pageToken } : {}) })
      items.push(...(r.items ?? []))
      if (!r.nextPageToken) break
      pageToken = r.nextPageToken
    }
    return items
  }
  async function videos(ids: string[]): Promise<any[]> {
    const chunks: string[][] = []
    for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50))
    return (await pool(chunks, CONCURRENCY, (c) => get('videos', { part: 'snippet,contentDetails,liveStreamingDetails,status', id: c.join(',') }).then((r) => r.items ?? []))).flat()
  }
  return { get, all, videos, calls: () => calls }
}

export interface ResolvedChannel { channel: ChannelId; id: string; uploads: string }

/** Resolve configured handles/usernames to channel ids (1 unit per lookup). */
export async function resolveChannels(env: YtEnv, known: ResolvedChannel[] = []): Promise<{ channels: ResolvedChannel[]; errors: string[] }> {
  const c = client(env)
  const errors: string[] = []
  const channels: ResolvedChannel[] = []
  for (const cfg of YT_CHANNELS) {
    const hit = known.find((k) => k.channel === cfg.channel)
    if (hit) { channels.push(hit); continue }
    const tries: Record<string, string>[] = [
      ...(cfg.id ? [{ id: cfg.id }] : []),
      ...cfg.handles.map((h) => ({ forHandle: h })),
      ...cfg.usernames.map((u) => ({ forUsername: u })),
    ]
    let found: ResolvedChannel | undefined
    for (const t of tries) {
      try {
        const r = await c.get('channels', { part: 'contentDetails', ...t })
        const it = r.items?.[0]
        if (it) { found = { channel: cfg.channel, id: it.id, uploads: it.contentDetails?.relatedPlaylists?.uploads }; break }
      } catch (e) { errors.push(`${cfg.channel}: ${(e as Error).message}`); break }
    }
    if (found) channels.push(found)
    else errors.push(`${cfg.channel}: channel not found (set YT_CHANNELS id in shared/config.ts)`)
  }
  return { channels, errors }
}

/** Full sync: every playlist on both channels plus the uploads playlist, then video details. */
export async function syncYouTube(env: YtEnv, known: ResolvedChannel[] = []): Promise<{ catalog: YtCatalog; channels: ResolvedChannel[] }> {
  const c = client(env)
  const { channels, errors } = await resolveChannels(env, known)
  const membership = new Map<string, { channel: ChannelId; playlists: Set<string>; excluded: boolean }>()

  for (const ch of channels) {
    try {
      const playlists = await c.all('playlists', { part: 'snippet', channelId: ch.id }, 10)
      const lists = playlists.map((p) => ({ id: p.id as string, title: (p.snippet?.title ?? '') as string }))
      const results = await pool([{ id: ch.uploads, title: '' }, ...lists], CONCURRENCY, async (pl) => {
        try {
          const items = await c.all('playlistItems', { part: 'contentDetails', playlistId: pl.id })
          return { pl, ids: items.map((i) => i.contentDetails?.videoId as string).filter(Boolean) }
        } catch (e) { errors.push(`${ch.channel} playlist ${pl.title || 'uploads'}: ${(e as Error).message}`); return { pl, ids: [] as string[] } }
      })
      for (const { pl, ids } of results) {
        const excluded = pl.title && isExcludedPlaylist(pl.id, pl.title)
        for (const id of ids) {
          const m = membership.get(id) ?? { channel: ch.channel, playlists: new Set<string>(), excluded: false }
          membership.set(id, m)
          if (excluded) m.excluded = true
          else if (pl.title && !isAggregatePlaylist(pl.title)) m.playlists.add(pl.title)
        }
      }
    } catch (e) { errors.push(`${ch.channel}: ${(e as Error).message}`) }
  }

  // A video in an excluded playlist (kids, promos...) and in no other named playlist is dropped.
  const ids = [...membership.entries()].filter(([, m]) => !(m.excluded && !m.playlists.size)).map(([id]) => id)
  const details = ids.length ? await c.videos(ids).catch((e) => { errors.push(`videos: ${(e as Error).message}`); return [] }) : []
  const now = Date.now()
  const videos = details
    .map((d) => { const m = membership.get(d.id)!; return toVideo(d, m.channel, [...m.playlists], now) })
    .filter((v): v is YtVideo => !!v)
  errors.push(`api calls: ${c.calls()}`)
  return { catalog: { generatedAt: new Date(now).toISOString(), videos, errors }, channels }
}

const rss = new XMLParser({ ignoreAttributes: false, isArray: (n) => n === 'entry' })

/** Video ids from a channel's public RSS feed (newest 15, no quota cost). */
export function parseChannelRss(xml: string): string[] {
  const doc = rss.parse(xml)
  return (doc?.feed?.entry ?? []).map((e: any) => String(e['yt:videoId'] ?? '')).filter(Boolean)
}

/** Cheap live check: channel RSS (free) + one videos.list call. */
export async function checkLive(env: YtEnv, channels: ResolvedChannel[]): Promise<YtCatalog> {
  const f = env.fetchImpl ?? fetch
  const errors: string[] = []
  const byId = new Map<string, ChannelId>()
  await Promise.all(channels.map(async (ch) => {
    try {
      const res = await f(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`, { signal: AbortSignal.timeout(6000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      for (const id of parseChannelRss(await res.text())) byId.set(id, ch.channel)
    } catch (e) { errors.push(`${ch.channel} rss: ${(e as Error).message}`) }
  }))
  const details = byId.size ? await client(env).videos([...byId.keys()]).catch((e) => { errors.push((e as Error).message); return [] }) : []
  const now = Date.now()
  const videos = details.map((d) => toVideo(d, byId.get(d.id)!, [], now)).filter((v): v is YtVideo => !!v)
  return { generatedAt: new Date(now).toISOString(), videos, errors }
}
