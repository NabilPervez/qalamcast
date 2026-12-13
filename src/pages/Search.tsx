import { useMemo, useState } from 'react'
import Fuse from 'fuse.js'
import { Link } from 'react-router-dom'
import { useData } from '../store/catalog'
import { Avatar, EmptyState, Icon, PageHeader, SeriesCard, SerifTitle, useTitle } from '../components/ui'
import { EpisodeRow } from '../components/player'
import { shortName } from '../lib'

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')

export default function Search() {
  useTitle('Search')
  const data = useData()!
  const [q, setQ] = useState('')
  const fuse = useMemo(() => {
    const docs = data.catalog.episodes.map((e) => ({ e, text: strip(`${e.title} ${data.series.get(e.seriesId)?.title ?? ''}`), speakers: strip(e.speakerIds.map((id) => data.speakers.get(id)?.name).join(' ')) }))
    return new Fuse(docs, { keys: [{ name: 'text', weight: 0.7 }, { name: 'speakers', weight: 0.3 }], threshold: 0.32, ignoreLocation: true })
  }, [data])
  const term = strip(q.trim())
  const lower = term.toLowerCase()
  const series = term ? data.catalog.series.filter((s) => strip(s.title).toLowerCase().includes(lower)).slice(0, 6) : []
  const speakers = term ? data.catalog.speakers.filter((s) => strip(s.name).toLowerCase().includes(lower)) : []
  const eps = term.length > 1 ? fuse.search(term, { limit: 40 }).map((r) => r.item.e) : []
  return (
    <div className="page">
      <PageHeader back />
      <header className="home-head"><div><div className="eyebrow">Find a class</div><SerifTitle text="Search everything" as="h1" className="brand" /></div></header>
      <div className="search-wrap"><Icon name="search" size={18} /><input className="search-input" type="search" inputMode="search" enterKeyHint="search" placeholder="Series, speaker, surah…" aria-label="Search classes" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
      {speakers.length > 0 && (
        <div className="chips search-chips">{speakers.map((s) => <Link key={s.id} to={`/speaker/${s.id}`} className="chip"><Avatar name={s.name} photo={s.photo} size={22} />{shortName(s.name)}</Link>)}</div>
      )}
      {series.length > 0 && <div className="grid">{series.map((s) => <SeriesCard key={s.id} series={s} />)}</div>}
      {eps.length > 0 && <div className="list">{eps.map((e) => <EpisodeRow key={e.id} e={e} showSeries />)}</div>}
      {term.length > 1 && !eps.length && !series.length && !speakers.length && <EmptyState icon="search" title={`No matches for “${q.trim()}”`}>Check the spelling, or try a surah, a series or a speaker.</EmptyState>}
      {!term && <p className="muted empty">Try “Qaf”, “Ghazali”, “Messenger” or a speaker’s name.</p>}
    </div>
  )
}
