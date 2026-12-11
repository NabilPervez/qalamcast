import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { Progress } from './progress'

/**
 * Library marks, kept under their own IndexedDB key (`library`), separate from progress and notes.
 * Each mark is a timestamp so lists can sort by "when you added it" and imports can merge newest-wins.
 *  - fav:       favorite class (pinned at the top of every Library list it appears in)
 *  - later:     "Need to watch" queue
 *  - dismissed: removed from In progress. Position is kept; it comes back if you play it again afterwards.
 */
export interface EpisodeMark { fav?: number; later?: number; dismissed?: number; at: number }
export interface SeriesMark { fav?: number; at: number }
export interface LibraryData { episodes: Record<string, EpisodeMark>; series: Record<string, SeriesMark> }

type EpKey = 'fav' | 'later' | 'dismissed'

interface State extends LibraryData {
  ready: boolean
  init: () => Promise<void>
  toggle: (id: string, key: EpKey, on?: boolean) => void
  toggleSeries: (id: string, on?: boolean) => void
  /** Clear one mark from many episodes at once (e.g. "Clear finished from Need to watch"). */
  clear: (ids: string[], key: EpKey) => void
  importAll: (d?: Partial<LibraryData>) => number
  applyAliases: (aliases: Record<string, string>) => void
}

const clean = (m: EpisodeMark) => m.fav || m.later || m.dismissed
const persist = (s: LibraryData) => { idbSet('library', { episodes: s.episodes, series: s.series }).catch(() => {}) }

export const useLibrary = create<State>((set, get) => ({
  ready: false,
  episodes: {},
  series: {},
  init: async () => {
    const d = await idbGet<LibraryData>('library').catch(() => undefined)
    set({ ready: true, episodes: d?.episodes ?? {}, series: d?.series ?? {} })
  },
  toggle: (id, key, on) => {
    const cur = get().episodes[id] ?? { at: 0 }
    const want = on ?? !cur[key]
    const next: EpisodeMark = { ...cur, [key]: want ? Date.now() : undefined, at: Date.now() }
    // Adding to the queue or favorites un-dismisses it, so it can show in In progress again.
    if (want && key !== 'dismissed') next.dismissed = undefined
    const episodes = { ...get().episodes }
    if (clean(next)) episodes[id] = next; else delete episodes[id]
    set({ episodes }); persist(get())
    if (want) navigator.storage?.persist?.().catch(() => {})
  },
  toggleSeries: (id, on) => {
    const cur = get().series[id]
    const want = on ?? !cur?.fav
    const series = { ...get().series }
    if (want) series[id] = { fav: Date.now(), at: Date.now() }; else delete series[id]
    set({ series }); persist(get())
  },
  clear: (ids, key) => {
    const episodes = { ...get().episodes }
    for (const id of ids) {
      const m = episodes[id]
      if (!m?.[key]) continue
      const next = { ...m, [key]: undefined, at: Date.now() }
      if (clean(next)) episodes[id] = next; else delete episodes[id]
    }
    set({ episodes }); persist(get())
  },
  importAll: (d) => {
    if (!d) return 0
    let n = 0
    const episodes = { ...get().episodes }, series = { ...get().series }
    for (const [id, m] of Object.entries(d.episodes ?? {})) if (m && (!episodes[id] || episodes[id].at < m.at)) { episodes[id] = m; n++ }
    for (const [id, m] of Object.entries(d.series ?? {})) if (m && (!series[id] || series[id].at < m.at)) { series[id] = m; n++ }
    set({ episodes, series }); persist(get())
    return n
  },
  applyAliases: (aliases) => {
    let changed = false
    const episodes = { ...get().episodes }
    for (const [from, to] of Object.entries(aliases)) {
      const m = episodes[from]
      if (!m) continue
      const cur = episodes[to]
      episodes[to] = cur ? { fav: cur.fav ?? m.fav, later: cur.later ?? m.later, dismissed: cur.dismissed ?? m.dismissed, at: Math.max(cur.at, m.at) } : m
      delete episodes[from]
      changed = true
    }
    if (changed) { set({ episodes }); persist(get()) }
  },
}))

/* ---------- Pure helpers (unit-tested) ---------- */

export type Shelf = 'progress' | 'later' | 'completed' | 'favorites'
export type SortKey = 'recent' | 'added' | 'oldest' | 'series' | 'left'

export interface ShelfEp { id: string; seriesId: string; programId: string; publishedAt: string; durationSec: number; title: string }

/** In progress = started (>15s), not finished, and not removed since it was last played. */
export function inProgress(p: Progress | undefined, m: EpisodeMark | undefined) {
  return !!p && !p.done && p.pos > 15 && !(m?.dismissed && m.dismissed >= p.at)
}

/** Which episodes go on a shelf, before sorting. */
export function shelfIds(shelf: Shelf, eps: Map<string, ShelfEp>, progress: Record<string, Progress>, marks: Record<string, EpisodeMark>): string[] {
  const ids = new Set<string>([...Object.keys(progress), ...Object.keys(marks)])
  return [...ids].filter((id) => {
    if (!eps.has(id)) return false
    const p = progress[id], m = marks[id]
    if (shelf === 'progress') return inProgress(p, m)
    if (shelf === 'later') return !!m?.later
    if (shelf === 'completed') return !!p?.done
    return !!m?.fav
  })
}

export function sortShelf(ids: string[], key: SortKey, shelf: Shelf, eps: Map<string, ShelfEp>, progress: Record<string, Progress>, marks: Record<string, EpisodeMark>, seriesTitle: (id: string) => string): string[] {
  const added = (id: string) => (shelf === 'later' ? marks[id]?.later : shelf === 'favorites' ? marks[id]?.fav : undefined) ?? progress[id]?.at ?? 0
  const recent = (id: string) => Math.max(progress[id]?.at ?? 0, marks[id]?.at ?? 0)
  const left = (id: string) => { const p = progress[id]; const d = p?.dur || eps.get(id)!.durationSec; return Math.max(0, d - (p?.done ? d : p?.pos ?? 0)) }
  const pub = (id: string) => new Date(eps.get(id)!.publishedAt).getTime()
  const cmp: Record<SortKey, (a: string, b: string) => number> = {
    recent: (a, b) => recent(b) - recent(a),
    added: (a, b) => added(b) - added(a),
    oldest: (a, b) => pub(a) - pub(b),
    series: (a, b) => seriesTitle(eps.get(a)!.seriesId).localeCompare(seriesTitle(eps.get(b)!.seriesId)) || pub(a) - pub(b),
    left: (a, b) => left(a) - left(b),
  }
  return [...ids].sort(cmp[key])
}

/** Favorites first (their own section), then the rest, each keeping the chosen order. */
export function splitFavorites(ids: string[], marks: Record<string, EpisodeMark>) {
  return { favs: ids.filter((id) => marks[id]?.fav), rest: ids.filter((id) => !marks[id]?.fav) }
}

/** Total listening time left across a list, in seconds. */
export function timeLeft(ids: string[], eps: Map<string, ShelfEp>, progress: Record<string, Progress>) {
  return ids.reduce((a, id) => { const p = progress[id]; const d = p?.dur || eps.get(id)?.durationSec || 0; return a + (p?.done ? 0 : Math.max(0, d - (p?.pos ?? 0))) }, 0)
}
