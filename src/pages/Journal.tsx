import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../store/catalog'
import { TAGS, activity, filterNotes, groupByDay, groupNotes, noteStats, tagCounts, toMarkdown, useNotes, type Note } from '../store/notes'
import { usePlayer } from '../store/player'
import { NoteEditor, NoteItem, useUndo } from '../components/notes'
import { Cover, EmptyState, Icon, SerifTitle, useTitle } from '../components/ui'

type View = 'class' | 'timeline' | 'actions' | 'starred'
const VIEWS: [View, string][] = [['class', 'By class'], ['timeline', 'Timeline'], ['actions', 'Actions'], ['starred', 'Starred']]

const dayLabel = (k: string) => {
  const d = new Date(`${k}T12:00:00`)
  const today = new Date(); today.setHours(12, 0, 0, 0)
  const diff = Math.round((today.getTime() - d.getTime()) / 864e5)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) })
}

function Heatmap({ notes }: { notes: Note[] }) {
  const days = useMemo(() => activity(notes, 15), [notes])
  const max = Math.max(1, ...days.map((d) => d.count))
  return (
    <div className="heatmap" role="img" aria-label="Notes per day, last 15 weeks">
      {days.map((d) => <span key={d.key} title={d.future ? '' : `${d.count} note${d.count === 1 ? '' : 's'} · ${dayLabel(d.key)}`}
        className={d.future ? 'future' : ''} style={{ '--a': d.count ? 0.25 + 0.75 * (d.count / max) : 0 } as React.CSSProperties} />)}
    </div>
  )
}

export default function Journal() {
  useTitle('Journal')
  const data = useData()!
  const notes = useNotes((s) => s.notes)
  const customTags = useNotes((s) => s.customTags)
  const removeTag = useNotes((s) => s.removeTag)
  const add = useNotes((s) => s.add)
  const play = usePlayer((s) => s.play)
  const openSheet = usePlayer((s) => s.openSheet)
  const [view, setView] = useState<View>('class')
  const [tag, setTag] = useState('')
  const [q, setQ] = useState('')
  const [seriesId, setSeriesId] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [adding, setAdding] = useState<string | null>(null)
  const [editTags, setEditTags] = useState(false)
  const [copied, setCopied] = useState(false)
  const undo = useUndo()

  const all = useMemo(() => Object.values(notes), [notes])
  const stats = useMemo(() => noteStats(all), [all])
  const tags = useMemo(() => tagCounts(all), [all])
  const filtered = useMemo(() => filterNotes(all, { tag, query: q, seriesId, starred: view === 'starred', openActions: false })
    .filter((n) => view !== 'actions' || n.tags.includes('action')), [all, tag, q, seriesId, view])
  const groups = useMemo(() => groupNotes(filtered), [filtered])
  const days = useMemo(() => groupByDay(filtered), [filtered])
  const seriesOpts = useMemo(() => [...new Map(all.map((n) => [n.seriesId, data.series.get(n.seriesId)?.title ?? n.seriesTitle]))].sort((a, b) => a[1].localeCompare(b[1])), [all, data])
  const tagList = [...new Set([...TAGS.filter((t) => tags.some(([x]) => x === t)), ...tags.map(([t]) => t), ...customTags])]

  const jump = (n: Note) => {
    if (!data.episodes.has(n.episodeId)) return
    play(n.episodeId, n.t)
    if (usePlayer.getState().mode === 'audio') openSheet(true)
  }
  const exportMd = (mode: 'copy' | 'file') => {
    const md = toMarkdown(groupNotes(filtered))
    if (mode === 'copy') { navigator.clipboard?.writeText(md).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }).catch(() => {}); return }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }))
    a.download = `qalam-cast-journal-${new Date().toISOString().slice(0, 10)}.md`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const toggleCollapse = (id: string) => { const s = new Set(collapsed); if (s.has(id)) s.delete(id); else s.add(id); setCollapsed(s) }
  const item = (n: Note, showClass = false) => <NoteItem key={n.id} n={n} onJump={jump} onDeleted={undo.deleted} showClass={showClass} />
  const maxTag = Math.max(1, ...tags.map(([, c]) => c))
  const actionsDone = all.filter((n) => n.tags.includes('action') && n.done).length
  const actionsAll = actionsDone + stats.openActions

  return (
    <div className="page journal">
      <header className="home-head"><div><div className="eyebrow">Your reflections</div><SerifTitle text="Journal" as="h1" className="brand" /></div></header>
      {!all.length ? (
        <EmptyState icon="journal" title="Nothing written yet" action={<Link to="/browse" className="btn-primary btn-inline">Find a class</Link>}>
          While a class plays, tap <strong>Note</strong>. The moment is saved with your thought, and you can jump back to it from here. Add a <strong>Takeaway</strong> for the whole class, and tick off action items later.
        </EmptyState>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat"><b>{stats.total}</b><span>notes</span></div>
            <div className="stat"><b>{stats.classes}</b><span>classes</span></div>
            <div className="stat"><b>{stats.streak}</b><span>day streak</span></div>
            <div className="stat"><b>{stats.week}</b><span>this week</span></div>
          </div>

          <div className="journal-viz">
            <div className="viz-card">
              <div className="viz-h"><span className="eyebrow">Activity</span><span className="muted small">{stats.days} day{stats.days === 1 ? '' : 's'} written</span></div>
              <Heatmap notes={all} />
            </div>
            <div className="viz-card">
              <div className="viz-h"><span className="eyebrow">Tags</span>{actionsAll > 0 && <span className="muted small">{actionsDone}/{actionsAll} actions done</span>}</div>
              {actionsAll > 0 && <div className="action-meter"><span style={{ width: `${(actionsDone / actionsAll) * 100}%` }} /></div>}
              <div className="tag-bars">
                {tags.slice(0, 6).map(([t, c]) => (
                  <button key={t} className={`tag-bar ${tag === t ? 'on' : ''}`} onClick={() => setTag(tag === t ? '' : t)}>
                    <span className="tag-bar-label">{t}</span><span className="tag-bar-track"><span style={{ width: `${(c / maxTag) * 100}%` }} /></span><span className="tag-bar-n">{c}</span>
                  </button>
                ))}
                {!tags.length && <p className="muted small">Tag notes to see them here.</p>}
              </div>
            </div>
          </div>

          <div className="seg journal-views" role="tablist">
            {VIEWS.map(([v, l]) => (
              <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
                {l}{v === 'actions' && stats.openActions ? <span className="count">{stats.openActions}</span> : v === 'starred' && stats.starred ? <span className="count">{stats.starred}</span> : null}
              </button>
            ))}
          </div>

          <div className="journal-tools">
            <input className="search-input" type="search" placeholder="Search your notes" value={q} onChange={(e) => setQ(e.target.value)} />
            {seriesOpts.length > 1 && (
              <select className="series-select" value={seriesId} onChange={(e) => setSeriesId(e.target.value)} aria-label="Filter by series">
                <option value="">All series</option>
                {seriesOpts.map(([id, t]) => <option key={id} value={id}>{t}</option>)}
              </select>
            )}
          </div>
          <div className="pill-row filters">
            <button className={`pill xs ${!tag ? 'active' : ''}`} onClick={() => setTag('')}>All tags</button>
            {tagList.map((t) => (
              <span key={t} className="tag-pill-wrap">
                <button className={`pill xs ${tag === t ? 'active' : ''}`} onClick={() => setTag(tag === t ? '' : t)}>#{t}</button>
                {editTags && customTags.includes(t) && <button className="tag-x" onClick={() => removeTag(t)} aria-label={`Remove tag ${t} from the list`}><Icon name="close" size={10} /></button>}
              </span>
            ))}
            {customTags.length > 0 && <button className="pill xs ghost" onClick={() => setEditTags(!editTags)}>{editTags ? 'Done' : 'Edit tags'}</button>}
          </div>
          <div className="journal-meta">
            <span className="muted small">{filtered.length} of {all.length} notes</span>
            <span className="pill-row">
              <button className="pill xs" onClick={() => exportMd('copy')} disabled={!filtered.length}>{copied ? 'Copied' : 'Copy as text'}</button>
              <button className="pill xs" onClick={() => exportMd('file')} disabled={!filtered.length}>Export .md</button>
            </span>
          </div>

          {!filtered.length && <p className="muted empty">{view === 'actions' ? 'No action items. Tag a note “action” to track it here.' : view === 'starred' ? 'Star a note to keep it here.' : 'No notes match.'}</p>}

          {view === 'class' && groups.map((g) => {
            const s = data.series.get(g.seriesId)
            const shut = collapsed.has(g.seriesId)
            const count = g.episodes.reduce((a, e) => a + e.notes.length, 0)
            return (
              <section key={g.seriesId} className="section journal-series">
                <div className="journal-series-head">
                  {s && <Cover series={s} size="sm" eyebrow={false} />}
                  <div className="journal-series-text">
                    {s ? <Link to={`/series/${encodeURIComponent(s.id)}`} className="serif journal-series-title">{s.title}</Link> : <span className="serif journal-series-title">{g.seriesTitle}</span>}
                    <span className="muted small">{count} note{count > 1 ? 's' : ''} · {g.episodes.length} class{g.episodes.length > 1 ? 'es' : ''}</span>
                  </div>
                  <button className="icon-btn sm" onClick={() => toggleCollapse(g.seriesId)} aria-expanded={!shut} aria-label={shut ? 'Expand' : 'Collapse'}><Icon name={shut ? 'down' : 'up'} size={18} /></button>
                </div>
                {!shut && g.episodes.map((ep) => {
                  const live = data.episodes.get(ep.episodeId)
                  return (
                    <div key={ep.episodeId} className="journal-episode">
                      <div className="journal-episode-head">
                        <div className="journal-episode-title">{live?.title ?? ep.episodeTitle}</div>
                        <button className="icon-btn xs" onClick={() => setAdding(adding === ep.episodeId ? null : ep.episodeId)} aria-label="Add a note to this class"><Icon name="plus" size={16} /></button>
                      </div>
                      {adding === ep.episodeId && (
                        <NoteEditor initial={{ kind: ep.notes.some((n) => n.kind === 'summary') ? 'moment' : 'summary', t: 0 }} onCancel={() => setAdding(null)}
                          onSave={(d) => { add({ episodeId: ep.episodeId, seriesId: g.seriesId, ...d, t: d.kind === 'summary' ? 0 : d.t, episodeTitle: live?.title ?? ep.episodeTitle, seriesTitle: s?.title ?? g.seriesTitle }); setAdding(null) }} />
                      )}
                      <div className="note-list">{ep.notes.map((n) => item(n))}</div>
                    </div>
                  )
                })}
              </section>
            )
          })}

          {view !== 'class' && days.map((d) => (
            <section key={d.day} className="section journal-day">
              <div className="journal-day-h"><span className="serif">{dayLabel(d.day)}</span><span className="muted small">{d.notes.length}</span></div>
              <div className="note-list">{(view === 'actions' ? [...d.notes].sort((a, b) => Number(!!a.done) - Number(!!b.done)) : d.notes).map((n) => item(n, true))}</div>
            </section>
          ))}
          {undo.bar}
        </>
      )}
    </div>
  )
}
