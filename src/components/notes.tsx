import { useEffect, useRef, useState } from 'react'
import type { Episode, Series } from '../../shared/types'
import { TAGS, byTime, normTag, useNotes, type Note, type NoteKind, type Tag } from '../store/notes'
import { currentAudioTime, usePlayer } from '../store/player'
import { useProgress } from '../store/progress'
import { useLibrary } from '../store/library'
import { fmtTime } from '../lib'
import { Icon } from './ui'

export interface Draft { text: string; tags: Tag[]; kind: NoteKind; t: number; starred: boolean }

/**
 * Note editor: text, kind (moment at a time / class takeaway), timestamp nudge, star, preset + custom tags.
 * Used for new notes (Now Playing, video) and editing (anywhere a note shows).
 */
export function NoteEditor({ initial, stamp, onSave, onCancel, onDelete, nowFn }: {
  initial?: Partial<Draft>; stamp?: number
  onSave: (d: Draft) => void; onCancel: () => void; onDelete?: () => void
  /** Returns the current class time when this note's class is the one playing (enables "Now"). */
  nowFn?: () => number | null
}) {
  const customTags = useNotes((s) => s.customTags)
  const addTag = useNotes((s) => s.addTag)
  const [text, setText] = useState(initial?.text ?? '')
  const [tags, setTags] = useState<Tag[]>(initial?.tags ?? [])
  const [kind, setKind] = useState<NoteKind>(initial?.kind ?? 'moment')
  const [t, setT] = useState(initial?.t ?? stamp ?? 0)
  const [starred, setStarred] = useState(!!initial?.starred)
  const [newTag, setNewTag] = useState<string | null>(null)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  useEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(320, el.scrollHeight)}px` } }, [text])
  const empty = !text.trim() && !tags.length
  const save = () => (empty ? onCancel() : onSave({ text, tags, kind, t, starred }))
  const toggleTag = (x: Tag) => setTags(tags.includes(x) ? tags.filter((y) => y !== x) : [...tags, x])
  const commitTag = () => { const x = normTag(newTag ?? ''); if (x) { addTag(x); if (!tags.includes(x)) setTags([...tags, x]) } setNewTag(null) }
  const allTags = [...TAGS, ...customTags, ...tags.filter((x) => !(TAGS as readonly string[]).includes(x) && !customTags.includes(x))]
  const now = nowFn?.()

  return (
    <div className="note-editor" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save() }}>
      <div className="note-editor-head">
        <div className="seg mini-seg" role="group" aria-label="Note type">
          <button type="button" className={kind === 'moment' ? 'on' : ''} onClick={() => setKind('moment')}>Moment</button>
          <button type="button" className={kind === 'summary' ? 'on' : ''} onClick={() => setKind('summary')}>Takeaway</button>
        </div>
        <button type="button" className={`icon-btn sm star ${starred ? 'on' : ''}`} onClick={() => setStarred(!starred)} aria-pressed={starred} aria-label="Star"><Icon name={starred ? 'starFill' : 'star'} size={20} /></button>
      </div>
      {kind === 'moment' && (
        <div className="note-time-edit">
          <span className="eyebrow">At {fmtTime(t)}</span>
          <button type="button" className="pill xs" onClick={() => setT(Math.max(0, t - 10))}>−10s</button>
          <button type="button" className="pill xs" onClick={() => setT(t + 10)}>+10s</button>
          {now != null && <button type="button" className="pill xs" onClick={() => setT(Math.floor(now))}>Now</button>}
        </div>
      )}
      <textarea ref={ref} rows={3} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={kind === 'summary' ? 'Your main takeaway from this class…' : 'What stood out?'} aria-label="Note" />
      <div className="pill-row tag-row">
        {allTags.map((x) => <button key={x} type="button" className={`pill tag ${tags.includes(x) ? 'active' : ''}`} aria-pressed={tags.includes(x)} onClick={() => toggleTag(x)}>{x}</button>)}
        {newTag == null
          ? <button type="button" className="pill tag ghost" onClick={() => setNewTag('')}><Icon name="plus" size={12} /> tag</button>
          : <input className="tag-input" autoFocus value={newTag} maxLength={24} placeholder="new tag" onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitTag() } if (e.key === 'Escape') { e.stopPropagation(); setNewTag(null) } }} onBlur={commitTag} />}
      </div>
      <div className="note-actions">
        {onDelete && <button type="button" className="pill danger" onClick={onDelete}>Delete</button>}
        <span className="spacer" />
        <button type="button" className="pill" onClick={onCancel}>Cancel</button>
        <button type="button" className="pill active" onClick={save} disabled={empty && !initial}>Save</button>
      </div>
    </div>
  )
}

/** Short-lived "Deleted · Undo" bar shared by every note list. */
let undoTimer: ReturnType<typeof setTimeout> | undefined
export function useUndo() {
  const [last, setLast] = useState<Note | null>(null)
  const restore = useNotes((s) => s.restore)
  return {
    deleted: (n: Note) => { setLast(n); clearTimeout(undoTimer); undoTimer = setTimeout(() => setLast(null), 6000) },
    bar: last && (
      <div className="undo-bar" role="status">
        <span>Note deleted</span>
        <button className="link" onClick={() => { restore(last); setLast(null) }}>Undo</button>
      </div>
    ),
  }
}

/** One note: timestamp chip (tap to jump there), text, tags, star, action checkbox. Tap the body to edit. */
export function NoteItem({ n, onJump, onDeleted, showClass }: { n: Note; onJump: (n: Note) => void; onDeleted?: (n: Note) => void; showClass?: boolean }) {
  const { update, remove } = useNotes()
  const currentId = usePlayer((s) => s.currentId)
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)
  const isAction = n.tags.includes('action')
  if (editing) {
    return <NoteEditor initial={n} onCancel={() => setEditing(false)}
      nowFn={() => (currentId === n.episodeId ? currentAudioTime() : null)}
      onDelete={() => { remove(n.id); onDeleted?.(n) }}
      onSave={(d) => { update(n.id, d); setEditing(false) }} />
  }
  const copy = () => {
    const txt = `${n.text}${n.kind !== 'summary' ? ` (${n.episodeTitle} @ ${fmtTime(n.t)})` : ` (${n.episodeTitle})`}`
    navigator.clipboard?.writeText(txt).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200) }).catch(() => {})
  }
  return (
    <div className={`note ${n.kind === 'summary' ? 'summary' : ''} ${n.starred ? 'starred' : ''} ${isAction && n.done ? 'done' : ''}`}>
      {n.kind === 'summary'
        ? <span className="note-time takeaway">Takeaway</span>
        : <button className="note-time" onClick={() => onJump(n)} aria-label={`Play from ${fmtTime(n.t)}`}><Icon name="play" size={11} />{fmtTime(n.t)}</button>}
      {isAction && (
        <button className={`note-check ${n.done ? 'on' : ''}`} onClick={() => update(n.id, { done: !n.done })} aria-pressed={!!n.done} aria-label={n.done ? 'Mark not done' : 'Mark done'}>
          {n.done && <Icon name="check" size={13} />}
        </button>
      )}
      <button className="note-body" onClick={() => setEditing(true)} aria-label="Edit note">
        {showClass && <span className="note-class muted small">{n.seriesTitle} · {n.episodeTitle}</span>}
        {n.text && <span className="note-text">{n.text}</span>}
        {n.tags.length > 0 && <span className="note-tags">{n.tags.map((t) => <span key={t} className={`tag-dot t-${t.replace(/[^a-z]/g, '')}`}>{t}</span>)}</span>}
      </button>
      <div className="note-side">
        <button className={`icon-btn xs star ${n.starred ? 'on' : ''}`} onClick={() => update(n.id, { starred: !n.starred })} aria-pressed={!!n.starred} aria-label="Star note"><Icon name={n.starred ? 'starFill' : 'star'} size={16} /></button>
        <button className="icon-btn xs" onClick={copy} aria-label="Copy note">{copied ? <Icon name="check" size={15} /> : <Icon name="copy" size={15} />}</button>
      </div>
    </div>
  )
}

/** Composer state for a playing class: catches the time on tap, optionally pauses while you write. */
export function useComposer() {
  const [composing, setComposing] = useState<number | null>(null)
  const resume = useRef(false)
  const currentId = usePlayer((s) => s.currentId)
  useEffect(() => { setComposing(null); resume.current = false }, [currentId])
  const start = () => {
    const st = usePlayer.getState()
    resume.current = false
    if (useProgress.getState().settings.pauseOnNote && st.playing) { st.toggle(); resume.current = true }
    setComposing(Math.floor(currentAudioTime()))
  }
  const stop = () => {
    setComposing(null)
    if (resume.current) { resume.current = false; const st = usePlayer.getState(); if (!st.playing) st.toggle() }
  }
  return { composing, start, stop, toggle: () => (composing != null ? stop() : start()) }
}

/** Now Playing / video sheet: the class's takeaway + timestamped notes, plus the composer. */
export function EpisodeNotes({ e, series, composer }: { e: Episode; series: Series; composer: ReturnType<typeof useComposer> }) {
  const notes = useNotes((s) => s.notes)
  const add = useNotes((s) => s.add)
  const play = usePlayer((s) => s.play)
  const undo = useUndo()
  const mine = Object.values(notes).filter((n) => n.episodeId === e.id).sort(byTime)
  const { composing, stop } = composer
  if (composing == null && !mine.length && !undo.bar) return null
  return (
    <section className="np-notes" aria-label="Your notes">
      {composing != null && (
        <NoteEditor stamp={composing} onCancel={stop} nowFn={currentAudioTime}
          onSave={(d) => { add({ episodeId: e.id, seriesId: series.id, ...d, t: d.kind === 'summary' ? 0 : d.t, episodeTitle: e.title, seriesTitle: series.title }); stop() }} />
      )}
      {mine.length > 0 && (
        <>
          <div className="eyebrow">Your notes · {mine.length}</div>
          <div className="note-list">{mine.map((n) => <NoteItem key={n.id} n={n} onJump={(x) => play(e.id, x.t)} onDeleted={undo.deleted} />)}</div>
        </>
      )}
      {undo.bar}
    </section>
  )
}

/** Favorite + Need to watch toggles for the class that's playing. */
export function LibraryPills({ e }: { e: Episode }) {
  const m = useLibrary((s) => s.episodes[e.id])
  const toggle = useLibrary((s) => s.toggle)
  return (
    <>
      <button className={`pill ${m?.fav ? 'active' : ''}`} onClick={() => toggle(e.id, 'fav')} aria-pressed={!!m?.fav}><Icon name={m?.fav ? 'heartFill' : 'heart'} size={14} /> {m?.fav ? 'Favorited' : 'Favorite'}</button>
      <button className={`pill ${m?.later ? 'active' : ''}`} onClick={() => toggle(e.id, 'later')} aria-pressed={!!m?.later}><Icon name={m?.later ? 'bookmarkFill' : 'bookmark'} size={14} /> Need to watch</button>
    </>
  )
}
