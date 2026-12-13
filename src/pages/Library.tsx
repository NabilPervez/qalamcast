import { useEffect, useMemo, useState } from 'react'
import { useData } from '../store/catalog'
import { useProgress } from '../store/progress'
import { usePlayer } from '../store/player'
import { useLibrary, shelfIds, sortShelf, splitFavorites, timeLeft, type Shelf, type SortKey } from '../store/library'
import { Link } from 'react-router-dom'
import { EmptyState, SerifTitle, SeriesCard, Icon, useTitle } from '../components/ui'
import { EpisodeRow } from '../components/player'
import { CHANNEL_LABEL, fmtDur } from '../lib'
import type { ChannelId } from '../../shared/types'

const SHELVES: [Shelf, string][] = [['progress', 'In progress'], ['later', 'To watch'], ['completed', 'Completed'], ['favorites', 'Favorites']]
const SORTS: Record<Shelf, [SortKey, string][]> = {
  progress: [['recent', 'Last played'], ['left', 'Least time left'], ['series', 'Series'], ['oldest', 'Oldest class']],
  later: [['added', 'Recently added'], ['oldest', 'Oldest class'], ['series', 'Series'], ['left', 'Shortest first']],
  completed: [['recent', 'Recently finished'], ['series', 'Series'], ['oldest', 'Oldest class']],
  favorites: [['added', 'Recently added'], ['series', 'Series'], ['oldest', 'Oldest class']],
}
const EMPTY: Record<Shelf, [icon: string, title: string, line: string]> = {
  progress: ['headphones', 'Nothing in progress', 'Start any class and it waits for you here, right where you stopped.'],
  later: ['bookmark', 'Your list is empty', 'Tap ⋯ on any class, or the bookmark in Now Playing, to save it for later.'],
  completed: ['check', 'No finished classes yet', 'Classes you finish collect here, with your notes one tap away.'],
  favorites: ['heart', 'No favorites yet', 'Tap the heart on a class or a series to keep it close.'],
}

const load = <T,>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? d } catch { return d } }

export default function Library() {
  useTitle('Library')
  const data = useData()!
  const progress = useProgress((s) => s.progress)
  const marks = useLibrary((s) => s.episodes)
  const favSeries = useLibrary((s) => s.series)
  const clear = useLibrary((s) => s.clear)
  const play = usePlayer((s) => s.play)
  const [shelf, setShelf] = useState<Shelf>(() => load('qc:lib:shelf', 'progress'))
  const [sorts, setSorts] = useState<Record<Shelf, SortKey>>(() => load('qc:lib:sorts', { progress: 'recent', later: 'added', completed: 'recent', favorites: 'added' }))
  const [channel, setChannel] = useState<ChannelId | ''>('')
  useEffect(() => { localStorage.setItem('qc:lib:shelf', JSON.stringify(shelf)) }, [shelf])
  useEffect(() => { localStorage.setItem('qc:lib:sorts', JSON.stringify(sorts)) }, [sorts])

  const seriesTitle = (id: string) => data.series.get(id)?.title ?? ''
  const byChannel = (id: string) => !channel || data.series.get(data.episodes.get(id)!.seriesId)?.channel === channel
  const counts = useMemo(() => Object.fromEntries(SHELVES.map(([s]) => [s, shelfIds(s, data.episodes, progress, marks).length])) as Record<Shelf, number>, [data, progress, marks])
  const ids = useMemo(() => sortShelf(shelfIds(shelf, data.episodes, progress, marks).filter(byChannel), sorts[shelf], shelf, data.episodes, progress, marks, seriesTitle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shelf, sorts, channel, data, progress, marks])
  const { favs, rest } = shelf === 'favorites' ? { favs: [], rest: ids } : splitFavorites(ids, marks)
  const left = shelf === 'progress' || shelf === 'later' ? timeLeft(ids, data.episodes, progress) : 0
  const finishedInQueue = shelf === 'later' ? ids.filter((id) => progress[id]?.done) : []
  const seriesFavs = shelf === 'favorites' ? Object.entries(favSeries).filter(([id]) => data.series.has(id) && (!channel || data.series.get(id)!.channel === channel)).sort((a, b) => (b[1].fav ?? 0) - (a[1].fav ?? 0)).map(([id]) => data.series.get(id)!) : []
  const rows = (list: string[]) => <div className="list">{list.map((id) => <EpisodeRow key={id} e={data.episodes.get(id)!} showSeries />)}</div>
  const total = ids.length + seriesFavs.length

  return (
    <div className="page">
      <header className="home-head"><div><div className="eyebrow">Your listening</div><SerifTitle text="My library" as="h1" className="brand" /></div></header>
      <div className="seg lib-tabs" role="tablist" aria-label="Shelves">
        {SHELVES.map(([s, l]) => (
          <button key={s} role="tab" aria-selected={shelf === s} className={shelf === s ? 'on' : ''} onClick={() => setShelf(s)}>
            {l}{counts[s] ? <span className="count">{counts[s]}</span> : null}
          </button>
        ))}
      </div>

      <div className="lib-tools">
        <div className="pill-row">
          {(['', 'roots', 'qalam'] as const).map((c) => <button key={c} className={`pill xs ${channel === c ? 'active' : ''}`} onClick={() => setChannel(c)}>{c ? CHANNEL_LABEL[c] : 'All'}</button>)}
        </div>
        <label className="sort-select"><Icon name="sort" size={15} />
          <select value={sorts[shelf]} onChange={(e) => setSorts({ ...sorts, [shelf]: e.target.value as SortKey })} aria-label="Sort">
            {SORTS[shelf].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>

      {ids.length > 0 && (
        <div className="lib-summary">
          <span className="muted small">{ids.length} class{ids.length > 1 ? 'es' : ''}{left ? ` · ${fmtDur(left)} left` : ''}</span>
          <span className="pill-row">
            {shelf === 'later' && finishedInQueue.length > 0 && <button className="pill xs" onClick={() => clear(finishedInQueue, 'later')}>Clear {finishedInQueue.length} finished</button>}
            {(shelf === 'later' || shelf === 'progress') && <button className="pill xs active" onClick={() => play((favs[0] ?? rest[0]))}><Icon name="play" size={12} /> Play top</button>}
          </span>
        </div>
      )}

      {!total && (channel && counts[shelf]
        ? <p className="muted empty">Nothing from {CHANNEL_LABEL[channel]} here.</p>
        : <EmptyState icon={EMPTY[shelf][0]} title={EMPTY[shelf][1]} action={<Link to="/browse" className="btn-primary btn-inline">Browse series</Link>}>{EMPTY[shelf][2]}</EmptyState>)}

      {seriesFavs.length > 0 && (
        <section className="lib-section">
          <div className="lib-h"><Icon name="heartFill" size={14} /> Series</div>
          <div className="grid">{seriesFavs.map((s) => <SeriesCard key={s.id} series={s} />)}</div>
        </section>
      )}
      {favs.length > 0 && (
        <section className="lib-section">
          <div className="lib-h fav"><Icon name="heartFill" size={14} /> Favorites</div>
          {rows(favs)}
        </section>
      )}
      {rest.length > 0 && (
        <section className="lib-section">
          {(favs.length > 0 || seriesFavs.length > 0) && <div className="lib-h">{shelf === 'favorites' ? 'Classes' : 'Everything else'}</div>}
          {rows(rest)}
        </section>
      )}
    </div>
  )
}
