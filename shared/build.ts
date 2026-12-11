import { XMLParser } from 'fast-xml-parser'
import { FEEDS, PROGRAMS, OVERRIDES, ONGOING_DAYS, type FeedConfig } from './config'
import { classify, withAlways, decode, knownSpeaker, fixTypos, normalize, resolveSpeaker, seriesKey, slugify } from './classify'
import type { Catalog, Episode, Program, Series, Speaker } from './types'

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', isArray: (name) => name === 'item' })

function text(v: unknown): string {
  if (v == null) return ''
  if (typeof v === 'object') return String((v as Record<string, unknown>)['#text'] ?? '')
  return String(v)
}

export function parseDuration(v: unknown): number {
  const s = text(v).trim()
  if (!s) return 0
  if (/^\d+$/.test(s)) return Number(s)
  return s.split(':').map(Number).reduce((acc, n) => acc * 60 + (n || 0), 0)
}

/** RSS <category> values + itunes:keywords. Qalam puts speaker names only here. */
function feedTags(it: Record<string, any>): string[] {
  const cats = ([] as unknown[]).concat(it.category ?? []).map(text)
  const kw = text(it['itunes:keywords']).split(',')
  return [...cats, ...kw].map((t) => decode(t).trim()).filter(Boolean)
}

export interface FeedItem { guid: string; title: string; pubDate: string; audioUrl: string; durationSec: number; link?: string; tags?: string[] }
export interface ParsedFeed { feed: FeedConfig; image?: string; items: FeedItem[] }

export function parseFeed(xml: string, feed: FeedConfig): ParsedFeed {
  const doc = parser.parse(xml)
  const ch = doc?.rss?.channel
  if (!ch) throw new Error(`${feed.id}: not an RSS feed`)
  const image = ch['itunes:image']?.['@href'] ?? ch.image?.url
  const items: FeedItem[] = (ch.item ?? [])
    .map((it: Record<string, any>) => ({
      guid: text(it.guid) || it.enclosure?.['@url'] || text(it.title),
      title: text(it.title),
      pubDate: new Date(text(it.pubDate)).toISOString(),
      audioUrl: it.enclosure?.['@url'] ?? '',
      durationSec: parseDuration(it['itunes:duration']),
      link: text(it.link) || undefined,
      tags: feedTags(it),
    }))
    .filter((i: FeedItem) => i.audioUrl && i.title)
  return { feed, image, items }
}

export function hash(s: string): string {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

export function buildCatalog(parsed: ParsedFeed[], errors: string[] = [], now = new Date()): Catalog {
  const speakers = new Map<string, Speaker>()
  const series = new Map<string, Series>()
  const episodes: Episode[] = []
  const seen = new Set<string>()
  const programImages = new Map<string, string>()
  const variants = new Map<string, Map<string, number>>()
  const epSeriesLabel = new Map<string, string>()

  for (const { feed, image, items } of parsed) {
    if (image) programImages.set(feed.defaultProgram, image)
    for (const item of items) {
      const key = normalize(item.title)
      const ov = OVERRIDES[key]
      if (ov?.hide) continue
      const c = classify(item.title, feed, item.pubDate)
      if (ov?.program) c.programId = ov.program
      if (ov?.series) c.seriesTitle = ov.series
      // De-dupe: same program + series + class number (feeds re-post), or same normalized title.
      const dedupe = c.number !== undefined ? `${c.programId}|${seriesKey(c.seriesTitle)}|${c.number}` : `${c.programId}|${key}`
      if (seen.has(dedupe)) continue
      seen.add(dedupe)

      // No speaker in the title → use known speakers named in the item's category/keyword tags.
      if (!c.speakerNames.length && item.tags?.length) {
        for (const t of item.tags) { const k = knownSpeaker(t); if (k && !c.speakerNames.includes(k.name)) c.speakerNames.push(k.name) }
      }
      const program = PROGRAMS.find((p) => p.id === c.programId) ?? PROGRAMS.find((p) => p.id === feed.defaultProgram)!
      withAlways(c.speakerNames, program.id)
      const spk = c.speakerNames.map(resolveSpeaker)
      spk.forEach((s) => { if (!speakers.has(s.id)) speakers.set(s.id, s) })
      const display = fixTypos(c.seriesTitle.split(':')[0].trim())
      const seriesId = `${program.id}--${slugify(seriesKey(c.seriesTitle))}`
      const v = variants.get(seriesId) ?? new Map<string, number>()
      v.set(display, (v.get(display) ?? 0) + 1)
      variants.set(seriesId, v)
      let s = series.get(seriesId)
      if (!s) {
        s = { id: seriesId, programId: program.id, channel: program.channel, title: display, speakerIds: [], status: 'complete', firstDate: item.pubDate, lastDate: item.pubDate, episodeCount: 0, hue: parseInt(hash(seriesId), 36) % 360 }
        series.set(seriesId, s)
      }
      s.episodeCount++
      if (item.pubDate < s.firstDate) s.firstDate = item.pubDate
      if (item.pubDate > s.lastDate) s.lastDate = item.pubDate
      spk.forEach((x) => { if (!s!.speakerIds.includes(x.id)) s!.speakerIds.push(x.id) })

      const epId = hash(item.guid)
      epSeriesLabel.set(epId, decode(c.seriesTitle))
      episodes.push({
        id: epId,
        seriesId,
        programId: program.id,
        number: c.number,
        title: decode(c.title),
        rawTitle: decode(item.title),
        publishedAt: item.pubDate,
        durationSec: item.durationSec,
        speakerIds: spk.map((x) => x.id),
        audioUrl: item.audioUrl,
        link: item.link,
        classifiedBy: c.byRule ? 'rule' : 'fallback',
        key: c.number !== undefined ? `${program.id}|${seriesKey(c.seriesTitle)}|${c.number}` : undefined,
        kind: 'audio',
      })
    }
  }

  // Series title = most common variant (ties: more capital letters, i.e. Title Case wins).
  const caps = (x: string) => (x.match(/[A-Z]/g) ?? []).length
  for (const [id, v] of variants) {
    const best = [...v.entries()].sort((a, b) => b[1] - a[1] || caps(b[0]) - caps(a[0]))[0]?.[0]
    const s = series.get(id)
    if (s && best) s.title = best
  }

  // Bundle one-off sessions (series with a single episode) into "Standalone Sessions" per program.
  for (const s of [...series.values()]) {
    if (s.episodeCount !== 1 || s.title.startsWith('Talks & Khutbahs')) continue
    const bundleId = `${s.programId}--standalone`
    let b = series.get(bundleId)
    if (!b) {
      b = { ...s, id: bundleId, title: 'Standalone Sessions', speakerIds: [], episodeCount: 0, hue: parseInt(hash(bundleId), 36) % 360 }
      series.set(bundleId, b)
    }
    for (const e of episodes) {
      if (e.seriesId !== s.id) continue
      e.seriesId = bundleId
      const label = epSeriesLabel.get(e.id) ?? s.title
      e.title = e.number !== undefined && !e.title.startsWith(label) ? `${label} ${e.number}${e.title.includes(' · ') ? ' · ' + e.title.split(' · ').slice(1).join(' · ') : ''}` : label
      e.number = undefined
    }
    b.episodeCount++
    if (s.firstDate < b.firstDate) b.firstDate = s.firstDate
    if (s.lastDate > b.lastDate) b.lastDate = s.lastDate
    s.speakerIds.forEach((x) => { if (!b!.speakerIds.includes(x)) b!.speakerIds.push(x) })
    series.delete(s.id)
  }

  const cutoff = now.getTime() - ONGOING_DAYS * 864e5
  for (const s of series.values()) s.status = new Date(s.lastDate).getTime() >= cutoff ? 'ongoing' : 'complete'

  // Order: number asc, then date asc.
  episodes.sort((a, b) => a.seriesId.localeCompare(b.seriesId) || (a.number ?? 1e9) - (b.number ?? 1e9) || a.publishedAt.localeCompare(b.publishedAt))

  const programs: Program[] = PROGRAMS.map((p) => ({ id: p.id, channel: p.channel, title: p.title, schedule: p.schedule, artwork: programImages.get(p.id) }))
  const latest = episodes.reduce((m, e) => (e.publishedAt > m ? e.publishedAt : m), '')
  return {
    version: hash(`${episodes.length}|${latest}`),
    generatedAt: now.toISOString(),
    speakers: [...speakers.values()].sort((a, b) => a.name.localeCompare(b.name)),
    programs,
    series: [...series.values()].sort((a, b) => b.lastDate.localeCompare(a.lastDate)),
    episodes,
    errors,
  }
}

/** Fetch every feed in parallel (5s timeout each) and build the catalog. */
export async function fetchCatalog(fetchImpl: typeof fetch = fetch): Promise<Catalog> {
  const errors: string[] = []
  const results = await Promise.all(
    FEEDS.map(async (feed) => {
      try {
        const res = await fetchImpl(feed.url, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'QalamCast/0.1 (personal podcast player)' } })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return parseFeed(await res.text(), feed)
      } catch (e) {
        errors.push(`${feed.id}: ${(e as Error).message}`)
        return null
      }
    }),
  )
  return buildCatalog(results.filter((r): r is ParsedFeed => !!r), errors)
}
