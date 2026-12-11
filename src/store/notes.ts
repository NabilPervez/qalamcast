import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'

/**
 * Journal notes: quick, timestamped thoughts tied to a class (pattern from halaqa-notes).
 * Stored under their own IndexedDB key, separate from progress, so neither can corrupt the other.
 * Titles are snapshotted so a note still reads right if the catalog renames or drops the episode.
 */
export const TAGS = ['reminder', 'action', 'question', "du'a"] as const
export type Tag = (typeof TAGS)[number]

export interface Note {
  id: string
  episodeId: string
  seriesId: string
  /** Seconds into the class when the note was started. */
  t: number
  text: string
  tags: Tag[]
  episodeTitle: string
  seriesTitle: string
  createdAt: number
  updatedAt: number
}

interface State {
  ready: boolean
  notes: Record<string, Note>
  init: () => Promise<void>
  add: (n: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => void
  update: (id: string, p: Partial<Pick<Note, 'text' | 'tags'>>) => void
  remove: (id: string) => void
  importAll: (notes?: Record<string, Note>) => number
  applyAliases: (aliases: Record<string, string>) => void
}

const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
const persist = (notes: Record<string, Note>) => { idbSet('notes', notes).catch(() => {}) }

export const isEmptyNote = (n: Pick<Note, 'text' | 'tags'>) => !n.text.trim() && !n.tags.length

export const useNotes = create<State>((set, get) => ({
  ready: false,
  notes: {},
  init: async () => {
    const notes = await idbGet<Record<string, Note>>('notes').catch(() => undefined)
    set({ ready: true, notes: notes ?? {} })
  },
  add: (n) => {
    if (isEmptyNote(n)) return
    const now = Date.now()
    const note: Note = { ...n, text: n.text.trim(), t: Math.max(0, Math.floor(n.t)), id: uid(), createdAt: now, updatedAt: now }
    const notes = { ...get().notes, [note.id]: note }
    set({ notes }); persist(notes)
    navigator.storage?.persist?.().catch(() => {})
  },
  update: (id, p) => {
    const cur = get().notes[id]
    if (!cur) return
    const next = { ...cur, ...p, text: (p.text ?? cur.text).trim(), updatedAt: Date.now() }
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
export function filterNotes(notes: Note[], { tag = '', query = '', seriesId = '' }: { tag?: string; query?: string; seriesId?: string }) {
  const q = query.trim().toLowerCase()
  return notes.filter((n) => (!seriesId || n.seriesId === seriesId) && (!tag || n.tags.includes(tag as Tag)) &&
    (!q || [n.text, n.episodeTitle, n.seriesTitle, ...n.tags].some((s) => s.toLowerCase().includes(q))))
}

export interface NoteGroup { seriesId: string; seriesTitle: string; episodes: { episodeId: string; episodeTitle: string; notes: Note[] }[] }

/** Series → class → notes, with the most recently touched series and class first and notes in timestamp order. */
export function groupNotes(notes: Note[]): NoteGroup[] {
  const latest = (ns: Note[]) => Math.max(...ns.map((n) => n.updatedAt))
  const bySeries = new Map<string, Map<string, Note[]>>()
  for (const n of notes) {
    const eps = bySeries.get(n.seriesId) ?? bySeries.set(n.seriesId, new Map()).get(n.seriesId)!
    ;(eps.get(n.episodeId) ?? eps.set(n.episodeId, []).get(n.episodeId)!).push(n)
  }
  return [...bySeries].map(([seriesId, eps]) => {
    const episodes = [...eps].map(([episodeId, ns]) => ({ episodeId, episodeTitle: ns[0].episodeTitle, notes: [...ns].sort((a, b) => a.t - b.t || a.createdAt - b.createdAt) }))
      .sort((a, b) => latest(b.notes) - latest(a.notes))
    return { seriesId, seriesTitle: episodes[0].notes[0].seriesTitle, episodes }
  }).sort((a, b) => latest(b.episodes.flatMap((e) => e.notes)) - latest(a.episodes.flatMap((e) => e.notes)))
}
