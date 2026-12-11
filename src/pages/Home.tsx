import { Link } from 'react-router-dom'
import { useMemo } from 'react'
import { useData } from '../store/catalog'
import { useProgress } from '../store/progress'
import { usePlayer } from '../store/player'
import { seriesProgress } from '../lib'
import { Cover, Icon, Section, SeriesCard } from '../components/ui'
import { EpisodeRow } from '../components/player'
import type { Episode } from '../../shared/types'

export default function Home() {
  const data = useData()!
  const progress = useProgress((s) => s.progress)
  const newSince = useProgress((s) => s.newSince)
  const play = usePlayer((s) => s.play)

  const { cont, fresh, mine, ongoing } = useMemo(() => {
    const inProgress = Object.entries(progress)
      .filter(([id, p]) => !p.done && p.pos > 15 && data.episodes.has(id))
      .sort((a, b) => b[1].at - a[1].at)
      .map(([id]) => data.episodes.get(id)!)
    const started = data.catalog.series
      .map((s) => ({ s, sp: seriesProgress(data, progress, s.id) }))
      .filter((x) => x.sp.started)
      .sort((a, b) => b.sp.lastAt - a.sp.lastAt)
    const cont: Episode[] = [...inProgress.slice(0, 5)]
    for (const { sp } of started) if (sp.nextUp && !cont.some((e) => e.seriesId === sp.nextUp!.seriesId)) cont.push(sp.nextUp)
    const fresh = [...data.catalog.episodes]
      .filter((e) => new Date(e.publishedAt).getTime() > newSince)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, 8)
    return { cont: cont.slice(0, 10), fresh, mine: started.map((x) => x.s), ongoing: data.catalog.series.filter((s) => s.status === 'ongoing') }
  }, [data, progress, newSince])

  return (
    <div className="page">
      <header className="home-head">
        <div>
          <div className="eyebrow">Roots × Qalam</div>
          <h1 className="serif brand">Qalam <em>Cast</em></h1>
        </div>
        <div className="head-actions"><Link to="/donate" className="icon-btn donate-btn" aria-label="Donate"><Icon name="heart" /></Link><Link to="/settings" className="icon-btn" aria-label="Settings"><Icon name="settings" /></Link></div>
      </header>

      {cont.length > 0 && (
        <Section title="Continue listening" eyebrow="Pick up where you left off">
          <div className="hscroll">
            {cont.map((e) => {
              const s = data.series.get(e.seriesId)!
              const p = progress[e.id]
              const dur = p?.dur || e.durationSec
              return (
                <button key={e.id} className="cont-card" onClick={() => play(e.id)}>
                  <Cover series={s} />
                  <div className="cont-meta">
                    <div className="cont-title">{e.title}</div>
                    <div className="muted small">{s.title}</div>
                    <div className="ep-bar"><span style={{ width: `${p && dur ? (p.pos / dur) * 100 : 0}%` }} /></div>
                  </div>
                </button>
              )
            })}
          </div>
        </Section>
      )}

      {fresh.length > 0 && (
        <Section title="New this week" eyebrow="Fresh from the masjid">
          <div className="list">{fresh.map((e) => <EpisodeRow key={e.id} e={e} showSeries />)}</div>
        </Section>
      )}

      {mine.length > 0 && (
        <Section title="Your series">
          <div className="grid">{mine.slice(0, 6).map((s) => <SeriesCard key={s.id} series={s} />)}</div>
        </Section>
      )}

      <Section title="Ongoing series" eyebrow="Weekly classes" action={<Link className="link small" to="/browse">See all</Link>}>
        <div className="grid">{ongoing.map((s) => <SeriesCard key={s.id} series={s} />)}</div>
      </Section>
    </div>
  )
}
