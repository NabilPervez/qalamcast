import { describe, it, expect } from 'vitest'
import { buildCatalog, parseFeed } from '../shared/build'
import { FEEDS } from '../shared/config'
import { merge, similarity, classifyVideo, videoOffset } from '../shared/merge'
import { isExcludedPlaylist, liveInfo, parseIsoDuration, parseChannelRss, toVideo } from '../shared/youtube'
import type { YtCatalog, YtVideo } from '../shared/types'

const NOW = new Date('2026-12-10T12:00:00Z').getTime()
const day = (n: number) => new Date(NOW - n * 864e5).toISOString()

function rss(items: { title: string; date: string; guid: string; dur?: string }[]) {
  return `<rss><channel><title>t</title>${items.map((i) => `<item><title>${i.title}</title><guid>${i.guid}</guid><pubDate>${new Date(i.date).toUTCString()}</pubDate><enclosure url="https://a/${i.guid}.mp3"/><itunes:duration>${i.dur ?? '3000'}</itunes:duration></item>`).join('')}</channel></rss>`
}
const hw = FEEDS.find((f) => f.id === 'heartwork')!
const podcast = buildCatalog([parseFeed(rss([
  { title: 'Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 28', date: day(14), guid: 'm28' },
  { title: 'Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 29', date: day(7), guid: 'm29' },
  { title: 'Heartwork: Reflections on Gratitude and Patience', date: day(30), guid: 'g1' },
]), hw)], [], new Date(NOW))

const v = (p: Partial<YtVideo>): YtVideo => ({ id: 'x', channel: 'roots', title: '', publishedAt: day(1), durationSec: 3600, playlists: [], ...p })
const yt = (videos: YtVideo[]): YtCatalog => ({ generatedAt: day(0), videos, errors: [] })
const opts = { includeVideoOnly: true, showShorts: false, now: NOW }

describe('youtube parsing', () => {
  it('ISO 8601 durations', () => {
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723)
    expect(parseIsoDuration('PT45M')).toBe(2700)
    expect(parseIsoDuration('P0D')).toBe(0)
  })
  it('excludes kids/promo playlists', () => {
    expect(isExcludedPlaylist('a', 'Bloom: Kids Halaqa')).toBe(true)
    expect(isExcludedPlaylist('a', 'Teen Talk')).toBe(true)
    expect(isExcludedPlaylist('a', 'Ramadan Fundraiser 2025')).toBe(true)
    expect(isExcludedPlaylist('a', 'Heartwork: The Messenger')).toBe(false)
  })
  it('live state', () => {
    expect(liveInfo({ snippet: { liveBroadcastContent: 'live' }, liveStreamingDetails: { actualStartTime: day(0) } })?.state).toBe('live')
    expect(liveInfo({ snippet: { liveBroadcastContent: 'upcoming' }, liveStreamingDetails: { scheduledStartTime: new Date(NOW + 3600e3).toISOString() } }, NOW)?.state).toBe('upcoming')
    expect(liveInfo({ snippet: { liveBroadcastContent: 'upcoming' }, liveStreamingDetails: { scheduledStartTime: day(3) } }, NOW)).toBeUndefined()
    expect(liveInfo({ snippet: { liveBroadcastContent: 'none' }, liveStreamingDetails: { actualEndTime: day(0) } })?.state).toBe('replay')
    expect(toVideo({ id: 'z', snippet: { liveBroadcastContent: 'upcoming', title: 't' }, liveStreamingDetails: { scheduledStartTime: day(3) } }, 'roots', [], NOW)).toBeNull()
    // Standing placeholder stream with no scheduled time (showed as "starts Soon" forever).
    expect(liveInfo({ snippet: { liveBroadcastContent: 'upcoming' }, liveStreamingDetails: {} }, NOW)).toBeUndefined()
    // Live and upcoming streams are never ingested.
    expect(toVideo({ id: 'y', snippet: { liveBroadcastContent: 'upcoming', title: 't' }, liveStreamingDetails: { scheduledStartTime: new Date(NOW + 3600e3).toISOString() } }, 'roots', [], NOW)).toBeNull()
    expect(toVideo({ id: 'x', snippet: { liveBroadcastContent: 'live', title: 't' }, liveStreamingDetails: { actualStartTime: day(0) } }, 'roots', [], NOW)).toBeNull()
  })
  it('channel RSS ids', () => {
    expect(parseChannelRss('<feed><entry><yt:videoId>abc</yt:videoId></entry><entry><yt:videoId>def</yt:videoId></entry></feed>')).toEqual(['abc', 'def'])
  })
})

describe('merge', () => {
  it('no YouTube data leaves the catalog untouched', () => {
    expect(merge(podcast, null, opts).catalog).toBe(podcast)
    expect(merge(podcast, { disabled: true, generatedAt: '', videos: [], errors: [] }, opts).catalog).toBe(podcast)
  })
  it('exact match on program + series + class number', () => {
    const r = merge(podcast, yt([v({ id: 'V29', title: 'Heartwork | The Messenger | Class 29', durationSec: 3300 })]), opts)
    const e = r.catalog.episodes.find((x) => x.number === 29)!
    expect(e.kind).toBe('both')
    expect(e.video?.id).toBe('V29')
    expect(r.aliases['yt:V29']).toBe(e.id)
    expect(r.catalog.episodes.length).toBe(podcast.episodes.length)
  })
  it('near-match by date + title similarity', () => {
    expect(similarity('Heartwork: Reflections on Gratitude and Patience', 'Reflections on Gratitude & Patience | Heartwork')).toBeGreaterThanOrEqual(0.85)
    const r = merge(podcast, yt([v({ id: 'G', title: 'Reflections on Gratitude & Patience | Heartwork', publishedAt: day(27) })]), opts)
    expect(r.matched).toBe(1)
    expect(r.videoOnly).toBe(0)
  })
  it('video-only class lands in the right series', () => {
    const r = merge(podcast, yt([v({ id: 'V30', title: 'Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 30', publishedAt: day(0) })]), opts)
    const e = r.catalog.episodes.find((x) => x.id === 'yt:V30')!
    expect(e.kind).toBe('video')
    expect(e.seriesId).toBe(podcast.episodes.find((x) => x.number === 29)!.seriesId)
    expect(r.catalog.series.find((s) => s.id === e.seriesId)!.episodeCount).toBe(3)
  })
  it('includeVideoOnly off drops unmatched videos, Shorts are hidden', () => {
    const vids = yt([v({ id: 'V30', title: 'Heartwork: The Messenger | Class 30' }), v({ id: 'S', title: 'Heartwork: The Messenger | Class 31', durationSec: 50 })])
    expect(merge(podcast, vids, { ...opts, includeVideoOnly: false }).videoOnly).toBe(0)
    expect(merge(podcast, vids, opts).videoOnly).toBe(1)
    expect(merge(podcast, vids, { ...opts, showShorts: true }).videoOnly).toBe(2)
  })
  it('uses the playlist as series when the title has no structure', () => {
    const c = classifyVideo(v({ title: 'Why we fall | Session 3', playlists: ['Heartwork: Rising Again'] }))
    expect(c).toMatchObject({ programId: 'heartwork', seriesTitle: 'Rising Again', number: 3 })
    const q = classifyVideo(v({ channel: 'qalam', title: 'Some talk', playlists: [] }))
    expect(q.programId).toBe('qalam')
  })
  it('one-off standalone video keeps a clean title (no stray number or trailing period)', () => {
    const r = merge(podcast, yt([v({ id: 'S1', channel: 'roots', title: 'This is Why You Still Feel Empty. | Part 1', playlists: ['Special Nights'] })]), opts)
    const t = r.catalog.episodes.find((x) => x.id === 'yt:S1')!.title
    expect(t).not.toMatch(/\d$/)
    expect(t).not.toMatch(/\.$/)
  })
  it('one-off video goes to Standalone Sessions', () => {
    const r = merge(podcast, yt([v({ id: 'O', channel: 'roots', title: 'A night of reminders', playlists: ['Special Nights'] })]), opts)
    expect(r.catalog.episodes.find((x) => x.id === 'yt:O')!.seriesId).toBe('roots-talks--standalone')
    expect(r.catalog.programs.some((p) => p.id === 'roots-talks')).toBe(true)
    // No title structure and no playlist: same yearly bucket as the podcast feeds.
    expect(merge(podcast, yt([v({ id: 'P', title: 'Untitled reminder' })]), opts).catalog.episodes.find((x) => x.id === 'yt:P')!.seriesId).toBe('roots-talks--talks-khutbahs-2026')
  })
  it('live stream hidden → replay → gains audio, keeping one id', () => {
    const liveTitle = 'Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 30'
    // 1. Live or upcoming (e.g. from an older cached sync): not shown at all.
    const live = yt([v({ id: 'L30', title: liveTitle, durationSec: 0, live: { state: 'live', startsAt: day(0) } }), v({ id: 'U1', title: 'Roots Community Live Stream', durationSec: 0, live: { state: 'upcoming' } })])
    expect(merge(podcast, live, opts).catalog.episodes.some((e) => e.id === 'yt:L30' || e.id === 'yt:U1')).toBe(false)
    // 2. Replay: still video-only, progress keyed yt:L30.
    const r2 = merge(podcast, yt([v({ id: 'L30', title: liveTitle, durationSec: 3700, live: { state: 'replay' } })]), opts)
    expect(r2.catalog.episodes.find((e) => e.id === 'yt:L30')?.live?.state).toBe('replay')
    // 3. Podcast audio arrives: merges, alias moves progress from yt:L30 to the podcast id.
    const withAudio = buildCatalog([parseFeed(rss([
      { title: 'Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 29', date: day(7), guid: 'm29' },
      { title: 'Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 30', date: day(-3), guid: 'm30', dur: '3400' },
    ]), hw)], [], new Date(NOW))
    const r3 = merge(withAudio, yt([v({ id: 'L30', title: liveTitle, durationSec: 3700, live: { state: 'replay' } })]), opts)
    const e = r3.catalog.episodes.find((x) => x.video?.id === 'L30')!
    expect(e.kind).toBe('both')
    expect(r3.aliases['yt:L30']).toBe(e.id)
    expect(videoOffset(e)).toBe(300)
  })
  it('re-uploads are de-duplicated', () => {
    const r = merge(podcast, yt([
      v({ id: 'A', title: 'Heartwork: The Messenger | Class 31', publishedAt: day(3) }),
      v({ id: 'B', title: 'Heartwork: The Messenger | Class 31', publishedAt: day(1) }),
    ]), opts)
    expect(r.catalog.episodes.filter((e) => e.number === 31).map((e) => e.id)).toEqual(['yt:A'])
  })
})

describe('quota guard', () => {
  it('never uses search.list (100 units per call)', async () => {
    const { readFileSync, readdirSync } = await import('node:fs')
    const files = ['shared/youtube.ts', 'netlify/lib/ytstore.ts', ...readdirSync('netlify/functions').map((f) => `netlify/functions/${f}`)]
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/get\(\s*['"]search['"]|\/search\?/)
  })
})

describe('merge regressions', () => {
  it('a neighbouring class never steals a match (Treasury Class 1/2 bug)', () => {
    const tu = FEEDS.find((f) => f.id === 'thirtyup')!
    const t = (n: number) => `Thirty & Up | Treasury of Imam Al-Ghazāli | Class ${n} | Ustadh AbdelRahman Murphy`
    const pod = buildCatalog([parseFeed(rss([
      { title: t(1), date: day(20), guid: 't1' },
      { title: t(2), date: day(13), guid: 't2' },
    ]), tu)], [], new Date(NOW))
    // Class 3 exists only on YouTube, and is published right next to podcast Class 2.
    const r = merge(pod, yt([
      v({ id: 'Y3', title: t(3), publishedAt: day(14) }),
      v({ id: 'Y2', title: t(2), publishedAt: day(13) }),
      v({ id: 'Y1', title: t(1), publishedAt: day(20) }),
    ]), opts)
    const byNum = (n: number) => r.catalog.episodes.find((e) => e.number === n)!
    expect(byNum(1)).toMatchObject({ kind: 'both', video: { id: 'Y1' } })
    expect(byNum(2)).toMatchObject({ kind: 'both', video: { id: 'Y2' } })
    expect(byNum(3)).toMatchObject({ kind: 'video', id: 'yt:Y3' })
  })
})
