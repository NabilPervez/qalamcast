import { Link, useSearchParams } from 'react-router-dom'
import { useMemo } from 'react'
import { useData } from '../store/catalog'
import { Avatar, EmptyState, Icon, SeriesCard, SerifTitle, useTitle } from '../components/ui'
import { CHANNEL_LABEL, shortName } from '../lib'
import type { ChannelId } from '../../shared/types'

type Tab = 'series' | 'speakers' | 'programs'

export default function Browse() {
  useTitle('Browse')
  const data = useData()!
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'series'
  const channel = (params.get('ch') as ChannelId | null) ?? null
  const status = params.get('st')
  const setP = (k: string, v: string | null) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }) }

  const speakers = useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of data.catalog.series) for (const id of s.speakerIds) counts.set(id, (counts.get(id) ?? 0) + 1)
    const eps = new Map<string, number>()
    for (const e of data.catalog.episodes) for (const id of e.speakerIds) eps.set(id, (eps.get(id) ?? 0) + 1)
    return data.catalog.speakers.map((s) => ({ s, series: counts.get(s.id) ?? 0, eps: eps.get(s.id) ?? 0 })).sort((a, b) => b.eps - a.eps)
  }, [data])

  const series = data.catalog.series.filter((s) => (!channel || s.channel === channel) && (!status || s.status === status))

  return (
    <div className="page">
      <header className="home-head"><div><div className="eyebrow">Library of classes</div><SerifTitle text="Browse all" as="h1" className="brand" /></div><div className="head-actions"><Link to="/search" className="icon-btn search-btn" aria-label="Search"><Icon name="search" /></Link><Link to="/donate" className="icon-btn donate-btn" aria-label="Donate"><Icon name="heart" /></Link></div></header>
      <div className="seg" role="tablist" aria-label="Browse by">
        {(['series', 'speakers', 'programs'] as Tab[]).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setP('tab', t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
      </div>

      {tab === 'series' && (
        <>
          <div className="pill-row filters scroll-row" role="group" aria-label="Filters">
            <button className={`pill ${!channel ? 'active' : ''}`} onClick={() => setP('ch', null)}>All</button>
            {(['roots', 'qalam'] as ChannelId[]).map((c) => <button key={c} className={`pill ${channel === c ? 'active' : ''}`} onClick={() => setP('ch', channel === c ? null : c)}>{CHANNEL_LABEL[c]}</button>)}
            <span className="pill-sep" />
            <button className={`pill ${status === 'ongoing' ? 'active' : ''}`} onClick={() => setP('st', status === 'ongoing' ? null : 'ongoing')}>Ongoing</button>
            <button className={`pill ${status === 'complete' ? 'active' : ''}`} onClick={() => setP('st', status === 'complete' ? null : 'complete')}>Complete</button>
          </div>
          <div className="grid">{series.map((s) => <SeriesCard key={s.id} series={s} />)}</div>
          {!series.length && <EmptyState icon="browse" title="No series match" action={<button className="pill" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}>Try another source or status.</EmptyState>}
        </>
      )}

      {tab === 'speakers' && (
        <div className="speaker-grid">
          {speakers.map(({ s, series, eps }) => (
            <Link key={s.id} to={`/speaker/${s.id}`} className="speaker-card">
              <Avatar name={s.name} photo={s.photo} size={64} />
              <div className="speaker-name">{shortName(s.name)}</div>
              <div className="muted small">{series} series · {eps} classes</div>
            </Link>
          ))}
        </div>
      )}

      {tab === 'programs' && (
        <div className="list">
          {data.catalog.programs.map((p) => {
            const list = data.catalog.series.filter((s) => s.programId === p.id)
            if (!list.length) return null
            return (
              <section key={p.id} className="section">
                <div className="section-head"><div><div className="eyebrow">{CHANNEL_LABEL[p.channel]}{p.schedule ? ` · ${p.schedule}` : ''}</div><SerifTitle text={p.title} /></div></div>
                <div className="hscroll">{list.map((s) => <SeriesCard key={s.id} series={s} wide />)}</div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
