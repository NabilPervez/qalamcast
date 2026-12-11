import { useLibrary } from './library'
import { useNotes } from './notes'
import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { Catalog, Episode, Series, Speaker, Program } from '../../shared/types'
import { merge } from '../../shared/merge'
import { useYouTube } from './youtube'
import { useProgress } from './progress'

// Committed snapshot (data/catalog.json, written by the daily GitHub Action). Optional.
const snapshots = import.meta.glob<{ default: Catalog }>('../../data/catalog.json', { eager: true })
const SNAPSHOT: Catalog | undefined = Object.values(snapshots)[0]?.default

export interface Indexed {
  catalog: Catalog
  episodes: Map<string, Episode>
  series: Map<string, Series>
  speakers: Map<string, Speaker>
  programs: Map<string, Program>
  bySeries: Map<string, Episode[]>
}

function index(catalog: Catalog): Indexed {
  const bySeries = new Map<string, Episode[]>()
  for (const e of catalog.episodes) {
    const list = bySeries.get(e.seriesId) ?? []
    list.push(e)
    bySeries.set(e.seriesId, list)
  }
  return {
    catalog,
    episodes: new Map(catalog.episodes.map((e) => [e.id, e])),
    series: new Map(catalog.series.map((s) => [s.id, s])),
    speakers: new Map(catalog.speakers.map((s) => [s.id, s])),
    programs: new Map(catalog.programs.map((p) => [p.id, p])),
    bySeries,
  }
}

interface CatalogState {
  /** Podcast-only catalog (v0.2). YouTube is merged on top in memory. */
  podcast: Catalog | null
  data: Indexed | null
  status: 'loading' | 'ready' | 'offline' | 'error'
  source: 'live' | 'cache' | 'snapshot' | 'fixture' | null
  fetchedAt: number | null
  refreshing: boolean
  load: () => Promise<void>
  refresh: () => Promise<{ added: number } | null>
}

/** Podcast catalog + YouTube (when available) → indexed catalog for the screens. */
function build(podcast: Catalog): Indexed {
  const { yt } = useYouTube.getState()
  if (!yt) return index(podcast)
  try {
    const { includeVideoOnly, showShorts } = useProgress.getState().settings
    const r = merge(podcast, yt, { includeVideoOnly, showShorts })
    if (Object.keys(r.aliases).length) { useProgress.getState().applyAliases(r.aliases); useNotes.getState().applyAliases(r.aliases); useLibrary.getState().applyAliases(r.aliases) }
    return index(r.catalog)
  } catch (e) {
    console.warn('YouTube merge failed; showing podcast only', e)
    return index(podcast)
  }
}

export const useCatalog = create<CatalogState>((set, get) => ({
  podcast: null,
  data: null,
  status: 'loading',
  source: null,
  fetchedAt: null,
  refreshing: false,
  load: async () => {
    const cached = await idbGet<Catalog>('catalog').catch(() => undefined)
    if (cached) set({ podcast: cached, data: build(cached), status: 'ready', source: 'cache' })
    try {
      const res = await fetch('/api/catalog', { headers: { accept: 'application/json' } })
      if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error(`HTTP ${res.status}`)
      const live = (await res.json()) as Catalog
      if (!live.episodes?.length) throw new Error('empty catalog')
      set({ podcast: live, data: build(live), status: 'ready', source: 'live', fetchedAt: Date.now() })
      idbSet('catalog', live).catch(() => {})
    } catch {
      if (cached) return set({ status: navigator.onLine ? 'ready' : 'offline' })
      if (SNAPSHOT) return set({ podcast: SNAPSHOT, data: build(SNAPSHOT), status: 'ready', source: 'snapshot' })
      if (import.meta.env.DEV) {
        const { fixture } = await import('../dev/fixture')
        const fx = fixture()
        return set({ podcast: fx, data: build(fx), status: 'ready', source: 'fixture' })
      }
      set({ status: 'error' })
    }
  },
  refresh: async () => {
    if (get().refreshing) return null
    set({ refreshing: true })
    const before = new Set<string>(get().data?.catalog.episodes.map((e) => e.id) ?? [])
    useYouTube.getState().load()
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const live = (await res.json()) as Catalog
      if (!live.episodes?.length) throw new Error()
      set({ podcast: live, data: build(live), status: 'ready', source: 'live', fetchedAt: Date.now(), refreshing: false })
      idbSet('catalog', live).catch(() => {})
      return { added: live.episodes.filter((e) => !before.has(e.id)).length }
    } catch {
      set({ refreshing: false })
      return null
    }
  },
}))

export const useData = () => useCatalog((s) => s.data)

// Re-merge when YouTube data or the Sources settings change.
function rebuild() { const p = useCatalog.getState().podcast; if (p) useCatalog.setState({ data: build(p) }) }
useYouTube.subscribe((s, prev) => { if (s.yt !== prev.yt) rebuild() })
useProgress.subscribe((s, prev) => {
  if (s.settings.includeVideoOnly !== prev.settings.includeVideoOnly || s.settings.showShorts !== prev.settings.showShorts) rebuild()
})
