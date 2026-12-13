import { Link } from 'react-router-dom'
import { useMemo } from 'react'
import { useData } from '../store/catalog'
import { useProgress } from '../store/progress'
import { usePlayer } from '../store/player'
import { fmtDur, seriesProgress, speakerNames } from '../lib'
import { Cover, Icon, Section, SeriesCard, coverStyle, useTitle } from '../components/ui'
import { EpisodeRow } from '../components/player'
import type { Episode } from '../../shared/types'

/** Time-of-day greeting for the Home header. */
function greeting(d = new Date()): string {
  const h = d.getHours()
  return h < 5 ? 'Late night listening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** The one thing to do next: resume the class you were in, or start the newest one. */
function Hero({ e, resume }: { e: Episode; resume: boolean }) {
  const data = useData()!
  const p = useProgress((s) => s.progress[e.id])
  const isCur = usePlayer((s) => s.currentId === e.id)
  const playing = usePlayer((s) => s.currentId === e.id && s.playing)
  const s = data.series.get(e.seriesId)!
  const dur = p?.dur || e.durationSec
  const pct = p && dur ? Math.min(1, p.pos / dur) : 0
  const onPlay = () => { const st = usePlayer.getState(); if (isCur) st.toggle(); else st.play(e.id) }
  // "Class 19" says little on its own; lead with the series name instead.
  const generic = /^(class|session|episode|part)\s*\d+$/i.test(e.title.trim())
  return (
    <section className="hero" style={coverStyle(s.hue)} aria-label={resume ? 'Continue listening' : 'Latest class'}>
      <div className="hero-bg" aria-hidden />
      <Link to={`/series/${encodeURIComponent(s.id)}`} className="hero-cover" aria-label={s.title}><Cover series={s} /></Link>
      <div className="hero-body">
        <div className="eyebrow">{resume ? 'Continue listening' : 'Latest class'}</div>
        <h2 className="serif hero-title">{generic ? s.title : e.title}</h2>
        <div className="muted small hero-sub">{generic ? e.title : s.title}{e.speakerIds.length ? ` · ${speakerNames(data, e.speakerIds)}` : ''}</div>
        {resume && pct > 0 && <div className="ep-bar hero-bar"><span style={{ width: `${pct * 100}%` }} /></div>}
        <div className="hero-actions">
          <button className="btn-primary btn-inline" onClick={onPlay}>
            <Icon name={playing ? 'pause' : 'play'} size={18} /> {playing ? 'Pause' : resume ? 'Resume' : 'Play'}
          </button>
          <span className="muted small">{dur ? (resume && p && !p.done ? `${fmtDur(dur - p.pos)} left` : fmtDur(dur)) : ''}</span>
        </div>
      </div>
    </section>
  )
}

export default function Home() {
  useTitle()
  const data = useData()!
  const progress = useProgress((s) => s.progress)
  const newSince = useProgress((s) => s.newSince)
  const play = usePlayer((s) => s.play)
  const greet = greeting()

  const { hero, cont, fresh, mine, ongoing } = useMemo(() => {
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
    const byDate = [...data.catalog.episodes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    const fresh = byDate.filter((e) => new Date(e.publishedAt).getTime() > newSince).slice(0, 8)
    const hero = cont[0] ? { e: cont[0], resume: !!progress[cont[0].id]?.pos } : byDate[0] ? { e: byDate[0], resume: false } : null
    return {
      hero,
      cont: cont.slice(1, 11),
      fresh: fresh.filter((e) => e.id !== hero?.e.id),
      mine: started.map((x) => x.s),
      ongoing: data.catalog.series.filter((s) => s.status === 'ongoing'),
    }
  }, [data, progress, newSince])

  return (
    <div className="page">
      <header className="home-head is-home">
        <div>
          <div className="eyebrow"><span className="m-only">{greet}</span><span className="d-only">Roots × Qalam</span></div>
          <h1 className="serif brand"><span className="m-only">Qalam <em>Cast</em></span><span className="d-only">{greet.split(' ').slice(0, -1).join(' ')} <em>{greet.split(' ').pop()}</em></span></h1>
        </div>
        <div className="head-actions">
          <Link to="/search" className="icon-btn search-btn" aria-label="Search"><Icon name="search" /></Link>
          <Link to="/donate" className="icon-btn donate-btn" aria-label="Support the teachers"><Icon name="heart" /></Link>
          <Link to="/settings" className="icon-btn settings-btn" aria-label="Settings"><Icon name="settings" /></Link>
        </div>
      </header>

      {hero && <Hero e={hero.e} resume={hero.resume} />}

      {cont.length > 0 && (
        <Section title="Pick up again" eyebrow="In your queue">
          <div className="hscroll">
            {cont.map((e) => {
              const s = data.series.get(e.seriesId)!
              const p = progress[e.id]
              const dur = p?.dur || e.durationSec
              return (
                <button key={e.id} className="cont-card" onClick={() => play(e.id)} aria-label={`Play ${e.title}, ${s.title}`}>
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
        <Section title="Your series" action={<Link className="link small" to="/library">Library</Link>}>
          <div className="grid">{mine.slice(0, 6).map((s) => <SeriesCard key={s.id} series={s} />)}</div>
        </Section>
      )}

      <Section title="Ongoing series" eyebrow="Weekly classes" action={<Link className="link small" to="/browse">See all</Link>}>
        <div className="grid">{ongoing.map((s) => <SeriesCard key={s.id} series={s} />)}</div>
      </Section>
    </div>
  )
}
