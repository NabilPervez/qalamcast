import { Link, useParams } from 'react-router-dom'
import { useCallback, useRef, useState } from 'react'
import { useData } from '../store/catalog'
import { useProgress } from '../store/progress'
import { usePlayer } from '../store/player'
import { useLibrary } from '../store/library'
import { CHANNEL_LABEL, SUPPORT, fmtDur, seriesProgress, shortName, yearRange } from '../lib'
import { Avatar, Cover, Icon, PageHeader, Ring, SerifTitle, useDismiss, useTitle } from '../components/ui'
import { EpisodeRow, SeriesModeToggle } from '../components/player'

export default function SeriesPage() {
  const { id = '' } = useParams()
  const data = useData()!
  const progress = useProgress((s) => s.progress)
  const setDone = useProgress((s) => s.setDone)
  const play = usePlayer((s) => s.play)
  const [desc, setDesc] = useState(false)
  const [menu, setMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useDismiss(menuRef, menu, useCallback(() => setMenu(false), []))
  const fav = useLibrary((s) => !!s.series[decodeURIComponent(id)]?.fav)
  const toggleFav = useLibrary((s) => s.toggleSeries)
  const series = data.series.get(decodeURIComponent(id))
  useTitle(series?.title, series ? `${series.title}: ${series.episodeCount} classes from ${series.channel === 'roots' ? 'Roots Community' : 'Qalam Institute'}, series by series on Qalam Cast.` : undefined)
  if (!series) return <div className="page"><PageHeader back /><p className="muted empty">Series not found. It may have been renamed.</p></div>

  const eps = data.bySeries.get(series.id) ?? []
  const list = desc ? [...eps].reverse() : eps
  const sp = seriesProgress(data, progress, series.id)
  const program = data.programs.get(series.programId)
  const total = eps.reduce((a, e) => a + e.durationSec, 0)
  const startLabel = !sp.started ? 'Start series' : sp.nextUp ? `Continue · ${sp.nextUp.title}` : 'Replay series'

  return (
    <div className="page">
      <PageHeader back right={
        <div className="menu-wrap head-actions" ref={menuRef}>
          <button className={`icon-btn fav-btn ${fav ? 'on' : ''}`} onClick={() => toggleFav(series.id)} aria-pressed={fav} aria-label={fav ? 'Remove series from favorites' : 'Favorite series'}><Icon name={fav ? 'heartFill' : 'heart'} /></button>
          <button className="icon-btn" onClick={() => setMenu(!menu)} aria-label="More" aria-expanded={menu} aria-haspopup="menu"><Icon name="more" /></button>
          {menu && (
            <div className="menu" role="menu" onClick={() => setMenu(false)}>
              <button onClick={() => setDone(eps.map((e) => e.id), true)}>Mark all played</button>
              <button onClick={() => setDone(eps.map((e) => e.id), false)}>Mark all unplayed</button>
              {navigator.share && <button onClick={() => navigator.share({ title: series.title, url: location.href }).catch(() => {})}>Share</button>}
            </div>
          )}
        </div>
      } />
      <div className="series-hero" style={{ "--sh": series.hue } as React.CSSProperties}>
        <Cover series={series} size="lg" />
        <div className="series-hero-meta">
          <div className="eyebrow">{CHANNEL_LABEL[series.channel]} · {program?.title}{program?.schedule && series.status === 'ongoing' ? ` · ${program.schedule}` : ''}</div>
          <SerifTitle text={series.title} as="h1" className="series-h1" />
          <div className="chips">
            {series.speakerIds.map((sid) => {
              const s = data.speakers.get(sid)
              return s && <Link key={sid} to={`/speaker/${sid}`} className="chip"><Avatar name={s.name} photo={s.photo} size={22} />{shortName(s.name)}</Link>
            })}
          </div>
          <div className="muted small">{yearRange(series)} · {eps.length} classes{total ? ` · ${fmtDur(total)}` : ''} · {series.status === 'ongoing' ? 'Ongoing' : 'Complete'}</div>
        </div>
      </div>

      <div className="series-actions">
        <button className="btn-primary" onClick={() => play((sp.nextUp ?? eps[0]).id)}><Icon name="play" size={18} /> {startLabel}</button>
        <Ring value={sp.total ? sp.done / sp.total : 0} size={52} label={<small>{sp.done}/{sp.total}</small>} />
      </div>

      <SeriesModeToggle seriesId={series.id} />

      <div className="list-head">
        <span className="eyebrow">Classes</span>
        <button className="icon-btn sm" onClick={() => setDesc(!desc)} aria-label="Toggle sort"><Icon name="sort" size={18} /> <span className="small">{desc ? 'Newest' : 'In order'}</span></button>
      </div>
      <div className="list">{list.map((e) => <EpisodeRow key={e.id} e={e} />)}</div>

      <footer className="attribution">
        Content © {series.channel === 'roots' ? 'Roots Community, under the guidance of Qalam Institute' : 'Qalam Institute'}. Audio streams from their official podcast feed; videos play in YouTube's player.
        <a href={SUPPORT[series.channel]} target="_blank" rel="noreferrer">Support {CHANNEL_LABEL[series.channel]} ↗</a>
      </footer>
    </div>
  )
}
