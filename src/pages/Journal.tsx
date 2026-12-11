import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../store/catalog'
import { TAGS, filterNotes, groupNotes, useNotes, type Note } from '../store/notes'
import { usePlayer } from '../store/player'
import { NoteItem } from '../components/notes'
import { Cover, SerifTitle } from '../components/ui'

export default function Journal() {
  const data = useData()!
  const notes = useNotes((s) => s.notes)
  const play = usePlayer((s) => s.play)
  const openSheet = usePlayer((s) => s.openSheet)
  const [tag, setTag] = useState('')
  const [q, setQ] = useState('')
  const all = useMemo(() => Object.values(notes), [notes])
  const groups = useMemo(() => groupNotes(filterNotes(all, { tag, query: q })), [all, tag, q])
  const jump = (n: Note) => {
    if (!data.episodes.has(n.episodeId)) return
    play(n.episodeId, n.t)
    if (usePlayer.getState().mode === 'audio') openSheet(true)
  }
  const classes = new Set(all.map((n) => n.episodeId)).size

  return (
    <div className="page">
      <header className="home-head"><div><div className="eyebrow">Your reflections</div><SerifTitle text="Journal" as="h1" className="brand" /></div></header>
      {!all.length ? (
        <div className="empty journal-empty">
          <p className="serif journal-empty-title">Nothing written yet</p>
          <p className="muted">While a class plays, open Now Playing and tap <strong>Note</strong>. The moment is saved with your thought, and you can jump back to it from here.</p>
        </div>
      ) : (
        <>
          <p className="muted small">{all.length} note{all.length > 1 ? 's' : ''} across {classes} class{classes > 1 ? 'es' : ''}</p>
          <input className="search-input" type="search" placeholder="Search your notes" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="pill-row filters">
            <button className={`pill ${!tag ? 'active' : ''}`} onClick={() => setTag('')}>All</button>
            {TAGS.map((t) => <button key={t} className={`pill ${tag === t ? 'active' : ''}`} onClick={() => setTag(tag === t ? '' : t)}>{t}</button>)}
          </div>
          {!groups.length && <p className="muted empty">No notes match.</p>}
          {groups.map((g) => {
            const s = data.series.get(g.seriesId)
            return (
              <section key={g.seriesId} className="section journal-series">
                <div className="journal-series-head">
                  {s && <Cover series={s} size="sm" eyebrow={false} />}
                  {s ? <Link to={`/series/${encodeURIComponent(s.id)}`} className="serif journal-series-title">{s.title}</Link> : <span className="serif journal-series-title">{g.seriesTitle}</span>}
                </div>
                {g.episodes.map((ep) => (
                  <div key={ep.episodeId} className="journal-episode">
                    <div className="journal-episode-title">{data.episodes.get(ep.episodeId)?.title ?? ep.episodeTitle}</div>
                    <div className="note-list">{ep.notes.map((n) => <NoteItem key={n.id} n={n} onJump={jump} />)}</div>
                  </div>
                ))}
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}
