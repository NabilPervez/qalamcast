import { useEffect, useRef, useState } from 'react'
import type { Episode, Series } from '../../shared/types'
import { TAGS, useNotes, type Note, type Tag } from '../store/notes'
import { usePlayer } from '../store/player'
import { fmtTime } from '../lib'
import { Icon } from './ui'

/** Text box + tag pills. Used for new notes (Now Playing) and for editing (Journal). */
export function NoteEditor({ initial, stamp, onSave, onCancel, onDelete }: {
  initial?: Pick<Note, 'text' | 'tags'>; stamp?: number
  onSave: (text: string, tags: Tag[]) => void; onCancel: () => void; onDelete?: () => void
}) {
  const [text, setText] = useState(initial?.text ?? '')
  const [tags, setTags] = useState<Tag[]>(initial?.tags ?? [])
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  const empty = !text.trim() && !tags.length
  const save = () => (empty ? onCancel() : onSave(text, tags))
  return (
    <div className="note-editor" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save() }}>
      {stamp != null && <div className="eyebrow">Note at {fmtTime(stamp)}</div>}
      <textarea ref={ref} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="What stood out?" aria-label="Note" />
      <div className="note-editor-foot">
        <div className="pill-row">
          {TAGS.map((t) => <button key={t} type="button" className={`pill tag ${tags.includes(t) ? 'active' : ''}`} aria-pressed={tags.includes(t)}
            onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>{t}</button>)}
        </div>
        <div className="note-actions">
          {onDelete && <button type="button" className="pill danger" onClick={onDelete}>Delete</button>}
          <button type="button" className="pill" onClick={onCancel}>Cancel</button>
          <button type="button" className="pill active" onClick={save} disabled={empty && !initial}>Save</button>
        </div>
      </div>
    </div>
  )
}

/** One note: timestamp chip (tap to jump there), text, tags. Tap the body to edit. */
export function NoteItem({ n, onJump }: { n: Note; onJump: (n: Note) => void }) {
  const { update, remove } = useNotes()
  const [editing, setEditing] = useState(false)
  if (editing) {
    return <NoteEditor initial={n} onCancel={() => setEditing(false)} onDelete={() => remove(n.id)}
      onSave={(text, tags) => { update(n.id, { text, tags }); setEditing(false) }} />
  }
  return (
    <div className="note">
      <button className="note-time" onClick={() => onJump(n)} aria-label={`Play from ${fmtTime(n.t)}`}><Icon name="play" size={11} />{fmtTime(n.t)}</button>
      <button className="note-body" onClick={() => setEditing(true)} aria-label="Edit note">
        {n.text && <span className="note-text">{n.text}</span>}
        {n.tags.length > 0 && <span className="note-tags">{n.tags.map((t) => <span key={t} className="tag-dot">{t}</span>)}</span>}
      </button>
    </div>
  )
}

/** Now Playing: the notes for this class plus the composer. The timestamp is caught when you tap Note, not when you save. */
export function EpisodeNotes({ e, series, composing, setComposing }: { e: Episode; series: Series; composing: number | null; setComposing: (t: number | null) => void }) {
  const notes = useNotes((s) => s.notes)
  const add = useNotes((s) => s.add)
  const seek = usePlayer((s) => s.seek)
  const mine = Object.values(notes).filter((n) => n.episodeId === e.id).sort((a, b) => a.t - b.t)
  if (composing == null && !mine.length) return null
  return (
    <section className="np-notes" aria-label="Your notes">
      {composing != null && (
        <NoteEditor stamp={composing} onCancel={() => setComposing(null)}
          onSave={(text, tags) => { add({ episodeId: e.id, seriesId: series.id, t: composing, text, tags, episodeTitle: e.title, seriesTitle: series.title }); setComposing(null) }} />
      )}
      {mine.length > 0 && (
        <>
          <div className="eyebrow">Your notes · {mine.length}</div>
          <div className="note-list">{mine.map((n) => <NoteItem key={n.id} n={n} onJump={(x) => seek(x.t)} />)}</div>
        </>
      )}
    </section>
  )
}
