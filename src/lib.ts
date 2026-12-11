import type { Indexed } from './store/catalog'
import type { Progress } from './store/progress'
import type { Episode, Series } from '../shared/types'

export function fmtTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

export function fmtDur(sec: number): string {
  if (!sec) return ''
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60)
  return h ? `${h}h ${m}m` : `${m}m`
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

export function yearRange(s: Series): string {
  const a = s.firstDate.slice(0, 4), b = s.lastDate.slice(0, 4)
  return a === b ? a : `${a}–${b}`
}

export interface SeriesProgress { done: number; total: number; started: boolean; nextUp?: Episode; lastAt: number }

export function seriesProgress(data: Indexed, progress: Record<string, Progress>, seriesId: string): SeriesProgress {
  const eps = data.bySeries.get(seriesId) ?? []
  let done = 0, started = false, lastAt = 0
  let nextUp: Episode | undefined
  for (const e of eps) {
    const p = progress[e.id]
    if (p) { started = true; lastAt = Math.max(lastAt, p.at) }
    if (p?.done) done++
    else if (!nextUp) nextUp = e
  }
  return { done, total: eps.length, started, nextUp, lastAt }
}

export function speakerNames(data: Indexed, ids: string[]): string {
  return ids.map((id) => data.speakers.get(id)?.name ?? id).join(', ')
}

export const CHANNEL_LABEL = { roots: 'Roots', qalam: 'Qalam' } as const
export const SUPPORT = { roots: 'https://www.rootsdfw.org/sustain', qalam: 'https://www.qalam.institute/support' } as const

/** Short speaker name without honorific, for chips. */
export function shortName(name: string): string {
  return name.replace(/^(Ustadh(a|ah)?|Shaykh|Sheikh|Imam|Mufti|Dr\.?)\s+/i, '')
}

export function initials(name: string): string {
  return shortName(name).split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
}
