import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { YtCatalog } from '../../shared/types'

/** Feature flag: set VITE_YT_ENABLED=false at build time to turn every YouTube feature off. */
export const YT_ENABLED = import.meta.env.VITE_YT_ENABLED !== 'false'

interface YtState {
  yt: YtCatalog | null
  live: YtCatalog | null
  ytAt: number | null
  liveAt: number | null
  load: () => Promise<void>
  checkLive: () => Promise<void>
}

async function getJson(url: string): Promise<YtCatalog | null> {
  const res = await fetch(url, { headers: { accept: 'application/json' } })
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) return null
  const j = (await res.json()) as YtCatalog
  return j.disabled ? null : j
}

/** Separate store: the podcast catalog and its cache are never touched by YouTube failures. */
export const useYouTube = create<YtState>((set) => ({
  yt: null,
  live: null,
  ytAt: null,
  liveAt: null,
  load: async () => {
    if (!YT_ENABLED) return
    const cached = await idbGet<YtCatalog>('yt').catch(() => undefined)
    if (cached) set({ yt: cached })
    try {
      const yt = await getJson('/api/youtube')
      if (yt?.videos?.length) { set({ yt, ytAt: Date.now() }); idbSet('yt', yt).catch(() => {}) }
      else if (import.meta.env.DEV && !cached) await devFixture(set)
    } catch { if (import.meta.env.DEV && !cached) await devFixture(set) }
  },
  checkLive: async () => {
    if (!YT_ENABLED) return
    try {
      const live = await getJson('/api/live')
      if (live) set({ live, liveAt: Date.now() })
    } catch { /* ignore: the dev fixture provides live data */ }
  },
}))

async function devFixture(set: (p: Partial<YtState>) => void) {
  const { ytFixture } = await import('../dev/fixture')
  const f = ytFixture()
  set({ yt: f.yt, live: f.live, ytAt: Date.now(), liveAt: Date.now() })
}
