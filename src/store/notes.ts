import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'

/**
 * Journal notes: quick, timestamped thoughts tied to a class (pattern from halaqa-notes).
 * Stored under their own IndexedDB key, separate from progress, so neither can corrupt the other.
 * Titles are snapshotted so a note still reads right if the catalog renames or drops the episode.
 */
export const TAGS = ['reminder', 'action', 'question', "du'a", 'ayah', 'hadith', 'quote'] as const
/** Preset tags plus any custom tag the user creates (stored lower-case). */
export type Tag = string
/** 'moment' = tied to a time in the class; 'summary' = one-off takeaway / reflection for the whole class. */
export type NoteKind = 'moment' | 'summary'

export interface Note {
  id: string
  episodeId: string
  seriesId: string
  /** Seconds into the class when the note was started. */
  t: number
  text: string
  tags: Tag[]
  /** Missing on notes from before Sprint 10 = 'moment'. */
  kind?: NoteKind
  starred?: boolean
  /** Action items: ticked off when done. */
  done?: boolean
  episodeTitle: string
  seriesTitle: string
  createdAt: number
  updatedAt: number
}

interface State {
  ready: boolean
  notes: Record<string, Note>
  /** Custom tags the user created (presets live in TAGS). */
  customTags: string[]
  init: () => Promise<void>
  add: (n: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => string | undefined
  update: (id: string, p: Partial<Pick<Note, 'text' | 'tags' | 't' | 'kind' | 'starred' | 'done'>>) => void
  remove: (id: string) => void
  /** Put a deleted note back (Undo). */
  restore: (n: Note) => void
  addTag: (t: string) => void
  removeTag: (t: string) => void
  importAll: (notes?: Record<string, Note>) => number
  applyAliases: (aliases: Record<string, string>) => void
}

const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
const persist = (notes: Record<string, Note>) => { idbSet('notes', notes).catch(() => {}) }
export const normTag = (t: string) => t.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-').slice(0, 24)

export const isEmptyNote = (n: Pick<Note, 'text' | 'tags'>) => !n.text.trim() && !n.tags.length

export const useNotes = create<State>((set, get) => ({
  ready: false,
  notes: {},
  customTags: [],
  init: async () => {
    const [notes, customTags] = await Promise.all([idbGet<Record<string, Note>>('notes'), idbGet<string[]>('noteTags')]).catch(() => [undefined, undefined] as const)
    set({ ready: true, notes: notes ?? {}, customTags: customTags ?? [] })
  },
  add: (n) => {
    if (isEmptyNote(n)) return
    const now = Date.now()
    const note: Note = { ...n, text: n.text.trim(), t: Math.max(0, Math.floor(n.t)), id: uid(), createdAt: now, updatedAt: now }
    const notes = { ...get().notes, [note.id]: note }
    set({ notes }); persist(notes)
    navigator.storage?.persist?.().catch(() => {})
    return note.id
  },
  restore: (n) => { const notes = { ...get().notes, [n.id]: n }; set({ notes }); persist(notes) },
  addTag: (raw) => {
    const t = normTag(raw)
    if (!t || (TAGS as readonly string[]).includes(t) || get().customTags.includes(t)) return
    const customTags = [...get().customTags, t]
    set({ customTags }); idbSet('noteTags', customTags).catch(() => {})
  },
  removeTag: (t) => { const customTags = get().customTags.filter((x) => x !== t); set({ customTags }); idbSet('noteTags', customTags).catch(() => {}) },
  update: (id, p) => {
    const cur = get().notes[id]
    if (!cur) return
    const next = { ...cur, ...p, text: (p.text ?? cur.text).trim(), t: Math.max(0, Math.floor(p.t ?? cur.t)), updatedAt: Date.now() }
    if (isEmptyNote(next)) return get().remove(id)
    const notes = { ...get().notes, [id]: next }
    set({ notes }); persist(notes)
  },
  remove: (id) => {
    const notes = { ...get().notes }
    delete notes[id]
    set({ notes }); persist(notes)
  },
  importAll: (incoming) => {
    if (!incoming) return 0
    const notes = { ...get().notes }
    let n = 0
    for (const [id, note] of Object.entries(incoming)) {
      if (!note?.episodeId || typeof note.text !== 'string') continue
      if (!notes[id] || notes[id].updatedAt < note.updatedAt) { notes[id] = note; n++ }
    }
    set({ notes }); persist(notes)
    return n
  },
  /** Video-only ids (yt:<id>) that later match a podcast episode: move their notes along. */
  applyAliases: (aliases) => {
    let changed = false
    const notes = { ...get().notes }
    for (const note of Object.values(notes)) {
      const to = aliases[note.episodeId]
      if (to) { notes[note.id] = { ...note, episodeId: to }; changed = true }
    }
    if (changed) { set({ notes }); persist(notes) }
  },
}))

/** Pure helpers (unit-tested). */
export function filterNotes(notes: Note[], { tag = '', query = '', seriesId = '', starred = false, openActions = false }: { tag?: string; query?: string; seriesId?: string; starred?: boolean; openActions?: boolean }) {
  const q = query.trim().toLowerCase()
  return notes.filter((n) => (!seriesId || n.seriesId === seriesId) && (!tag || n.tags.includes(tag)) &&
    (!starred || n.starred) && (!openActions || (n.tags.includes('action') && !n.done)) &&
    (!q || [n.text, n.episodeTitle, n.seriesTitle, ...n.tags].some((s) => s.toLowerCase().includes(q))))
}

export interface NoteGroup { seriesId: string; seriesTitle: string; episodes: { episodeId: string; episodeTitle: string; notes: Note[] }[] }

/** Class summary first, then moments in timestamp order. */
export const byTime = (a: Note, b: Note) => (a.kind === 'summary' ? 0 : 1) - (b.kind === 'summary' ? 0 : 1) || a.t - b.t || a.createdAt - b.createdAt

/** Series → class → notes, with the most recently touched series and class first and notes in timestamp order. */
export function groupNotes(notes: Note[]): NoteGroup[] {
  const latest = (ns: Note[]) => Math.max(...ns.map((n) => n.updatedAt))
  const bySeries = new Map<string, Map<string, Note[]>>()
  for (const n of notes) {
    const eps = bySeries.get(n.seriesId) ?? bySeries.set(n.seriesId, new Map()).get(n.seriesId)!
    ;(eps.get(n.episodeId) ?? eps.set(n.episodeId, []).get(n.episodeId)!).push(n)
  }
  return [...bySeries].map(([seriesId, eps]) => {
    const episodes = [...eps].map(([episodeId, ns]) => ({ episodeId, episodeTitle: ns[0].episodeTitle, notes: [...ns].sort(byTime) }))
      .sort((a, b) => latest(b.notes) - latest(a.notes))
    return { seriesId, seriesTitle: episodes[0].notes[0].seriesTitle, episodes }
  }).sort((a, b) => latest(b.episodes.flatMap((e) => e.notes)) - latest(a.episodes.flatMap((e) => e.notes)))
}

const DAY = 864e5
/** Local calendar day key, e.g. 2026-12-11. */
export const dayKey = (ts: number) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export interface NoteStats { total: number; classes: number; series: number; days: number; streak: number; week: number; openActions: number; starred: number }

/** Headline numbers for the Journal. Streak = consecutive days with a note, ending today or yesterday. */
export function noteStats(notes: Note[], now = Date.now()): NoteStats {
  const days = new Set(notes.map((n) => dayKey(n.createdAt)))
  let streak = 0
  let d = now
  if (!days.has(dayKey(d))) d -= DAY
  while (days.has(dayKey(d))) { streak++; d -= DAY }
  return {
    total: notes.length,
    classes: new Set(notes.map((n) => n.episodeId)).size,
    series: new Set(notes.map((n) => n.seriesId)).size,
    days: days.size,
    streak,
    week: notes.filter((n) => now - n.createdAt < 7 * DAY).length,
    openActions: notes.filter((n) => n.tags.includes('action') && !n.done).length,
    starred: notes.filter((n) => n.starred).length,
  }
}

/** Notes per day for the last `weeks` weeks, oldest first, aligned so the last column ends today. */
export function activity(notes: Note[], weeks = 15, now = Date.now()): { key: string; count: number; future: boolean }[] {
  const counts = new Map<string, number>()
  for (const n of notes) { const k = dayKey(n.createdAt); counts.set(k, (counts.get(k) ?? 0) + 1) }
  const today = new Date(now); today.setHours(12, 0, 0, 0)
  const end = today.getTime() + (6 - today.getDay()) * DAY // Saturday of this week
  const out = []
  for (let i = weeks * 7 - 1; i >= 0; i--) { const t = end - i * DAY; const k = dayKey(t); out.push({ key: k, count: counts.get(k) ?? 0, future: t > now + DAY / 2 }) }
  return out
}

export function tagCounts(notes: Note[]): [string, number][] {
  const m = new Map<string, number>()
  for (const n of notes) for (const t of n.tags) m.set(t, (m.get(t) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

/** Timeline view: notes grouped by the day they were written, newest day first. */
export function groupByDay(notes: Note[]): { day: string; notes: Note[] }[] {
  const m = new Map<string, Note[]>()
  for (const n of [...notes].sort((a, b) => b.createdAt - a.createdAt)) { const k = dayKey(n.createdAt); (m.get(k) ?? m.set(k, []).get(k)!).push(n) }
  return [...m].map(([day, ns]) => ({ day, notes: ns }))
}

const mmss = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(x).padStart(2, '0')}` }

/** Markdown export of grouped notes (series → class → notes). */
export function toMarkdown(groups: NoteGroup[]): string {
  const out: string[] = ['# Qalam Cast Journal', '']
  for (const g of groups) {
    out.push(`## ${g.seriesTitle}`, '')
    for (const e of g.episodes) {
      out.push(`### ${e.episodeTitle}`, '')
      for (const n of e.notes) {
        const head = n.kind === 'summary' ? '**Takeaway**' : `\`${mmss(n.t)}\``
        const box = n.tags.includes('action') ? (n.done ? '[x] ' : '[ ] ') : ''
        const tags = n.tags.length ? ` ${n.tags.map((t) => `#${t}`).join(' ')}` : ''
        out.push(`- ${box}${head}${n.starred ? ' ★' : ''} ${n.text.replace(/\n/g, '\n  ')}${tags}`)
      }
      out.push('')
    }
  }
  return out.join('\n').trim() + '\n'
}
