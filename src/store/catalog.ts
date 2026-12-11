import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { Catalog, Episode, Series, Speaker, Program } from '../../shared/types'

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
  data: Indexed | null
  status: 'loading' | 'ready' | 'offline' | 'error'
  source: 'live' | 'cache' | 'snapshot' | 'fixture' | null
  fetchedAt: number | null
  refreshing: boolean
  load: () => Promise<void>
  refresh: () => Promise<{ added: number } | null>
}

export const useCatalog = create<CatalogState>((set, get) => ({
  data: null,
  status: 'loading',
  source: null,
  fetchedAt: null,
  refreshing: false,
  load: async () => {
    const cached = await idbGet<Catalog>('catalog').catch(() => undefined)
    if (cached) set({ data: index(cached), status: 'ready', source: 'cache' })
    try {
      const res = await fetch('/api/catalog', { headers: { accept: 'application/json' } })
      if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error(`HTTP ${res.status}`)
      const live = (await res.json()) as Catalog
      if (!live.episodes?.length) throw new Error('empty catalog')
      set({ data: index(live), status: 'ready', source: 'live', fetchedAt: Date.now() })
      idbSet('catalog', live).catch(() => {})
    } catch {
      if (cached) return set({ status: navigator.onLine ? 'ready' : 'offline' })
      if (SNAPSHOT) return set({ data: index(SNAPSHOT), status: 'ready', source: 'snapshot' })
      if (import.meta.env.DEV) {
        const { fixture } = await import('../dev/fixture')
        return set({ data: index(fixture()), status: 'ready', source: 'fixture' })
      }
      set({ status: 'error' })
    }
  },
  refresh: async () => {
    if (get().refreshing) return null
    set({ refreshing: true })
    const before = new Set<string>(get().data?.catalog.episodes.map((e) => e.id) ?? [])
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const live = (await res.json()) as Catalog
      if (!live.episodes?.length) throw new Error()
      set({ data: index(live), status: 'ready', source: 'live', fetchedAt: Date.now(), refreshing: false })
      idbSet('catalog', live).catch(() => {})
      return { added: live.episodes.filter((e) => !before.has(e.id)).length }
    } catch {
      set({ refreshing: false })
      return null
    }
  },
}))

export const useData = () => useCatalog((s) => s.data)
