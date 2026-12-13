import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'

export interface Progress { pos: number; dur: number; done: boolean; at: number }
export interface Settings {
  speed: number; skipBack: number; skipFwd: number; autoplayNext: boolean; seriesSpeed: Record<string, number>
  /** Sources (YouTube). */
  includeVideoOnly: boolean; showShorts: boolean
  /** Per-program "Prefer video when available". Default off everywhere so background audio keeps working. */
  preferVideo: Record<string, boolean>
  /** Per-series Audio/Video choice from the series page toggle. Overrides preferVideo. */
  seriesMode: Record<string, 'audio' | 'video'>
  /** Per-episode audio↔video offset correction in seconds (from the Sync ±10s nudge). */
  videoOffsets: Record<string, number>
  /** Pause the class while a note is being written, resume on save/cancel. */
  pauseOnNote: boolean
}

interface State {
  ready: boolean
  progress: Record<string, Progress>
  settings: Settings
  /** Episodes published after this timestamp are "new". Set from the previous visit. */
  newSince: number
  init: () => Promise<void>
  save: (id: string, pos: number, dur: number) => void
  setDone: (ids: string[], done: boolean) => void
  updateSettings: (p: Partial<Settings>) => void
  importAll: (data: { progress?: Record<string, Progress>; settings?: Partial<Settings> }) => void
  /** Move progress from video-only ids (yt:<id>) to the podcast episode they now match. */
  applyAliases: (aliases: Record<string, string>) => void
}

export const DEFAULT_SETTINGS: Settings = { speed: 1, skipBack: 15, skipFwd: 30, autoplayNext: true, seriesSpeed: {}, includeVideoOnly: true, showShorts: false, preferVideo: {}, seriesMode: {}, videoOffsets: {}, pauseOnNote: false }

/**
 * Mark classes finished, or unplayed. Unplayed removes the record entirely: a zeroed record would still
 * count as "started" and pull the series into Your series / the sidebar after "Mark all unplayed".
 */
export function applyDone(progress: Record<string, Progress>, ids: string[], done: boolean, now: number): Record<string, Progress> {
  const next = { ...progress }
  for (const id of ids) {
    if (done) next[id] = { pos: next[id]?.dur ?? 0, dur: next[id]?.dur ?? 0, done: true, at: now }
    else delete next[id]
  }
  return next
}

export const isComplete = (pos: number, dur: number) => dur > 0 && (pos >= dur * 0.95 || dur - pos < 60)

let timer: ReturnType<typeof setTimeout> | undefined
function persist(get: () => State) {
  clearTimeout(timer)
  timer = setTimeout(() => {
    const { progress, settings } = get()
    idbSet('progress', progress).catch(() => {})
    idbSet('settings', settings).catch(() => {})
  }, 400)
}
export function flushProgress(get = useProgress.getState) {
  clearTimeout(timer)
  const { progress, settings } = get()
  idbSet('progress', progress).catch(() => {})
  idbSet('settings', settings).catch(() => {})
}

export const useProgress = create<State>((set, get) => ({
  ready: false,
  progress: {},
  settings: DEFAULT_SETTINGS,
  newSince: Date.now() - 7 * 864e5,
  init: async () => {
    const [progress, settings, lastVisit] = await Promise.all([
      idbGet<Record<string, Progress>>('progress'),
      idbGet<Settings>('settings'),
      idbGet<number>('lastVisit'),
    ]).catch(() => [undefined, undefined, undefined] as const)
    // First visit: treat the last 7 days as new. Later visits: anything since last visit (min 3 days window).
    const newSince = lastVisit ? Math.min(lastVisit, Date.now() - 3 * 864e5) : Date.now() - 7 * 864e5
    set({ ready: true, progress: progress ?? {}, settings: { ...DEFAULT_SETTINGS, ...settings }, newSince })
    setTimeout(() => idbSet('lastVisit', Date.now()).catch(() => {}), 15000)
  },
  save: (id, pos, dur) => {
    const prev = get().progress[id]
    const done = prev?.done || isComplete(pos, dur)
    set({ progress: { ...get().progress, [id]: { pos, dur, done, at: Date.now() } } })
    if (done && !prev?.done) navigator.storage?.persist?.().catch(() => {})
    persist(get)
  },
  setDone: (ids, done) => {
    set({ progress: applyDone(get().progress, ids, done, Date.now()) })
    persist(get)
  },
  updateSettings: (p) => {
    set({ settings: { ...get().settings, ...p } })
    persist(get)
  },
  importAll: (data) => {
    const merged = { ...get().progress }
    for (const [id, p] of Object.entries(data.progress ?? {})) if (!merged[id] || merged[id].at < p.at) merged[id] = p
    set({ progress: merged, settings: { ...get().settings, ...data.settings } })
    persist(get)
  },
  applyAliases: (aliases) => {
    const progress = get().progress
    let next: Record<string, Progress> | null = null
    for (const [from, to] of Object.entries(aliases)) {
      const p = progress[from]
      if (!p) continue
      next ??= { ...progress }
      const cur = next[to]
      if (!cur || cur.at < p.at || (p.done && !cur.done)) next[to] = { ...p, done: p.done || !!cur?.done }
      delete next[from]
    }
    if (next) { set({ progress: next }); persist(get) }
  },
}))
