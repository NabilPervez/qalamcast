import { useCallback, useEffect, useRef, useState } from 'react'
import { EpisodeNotes, LibraryPills, useComposer } from './notes'
import { useLibrary, inProgress } from '../store/library'
import { Link } from 'react-router-dom'
import { useData } from '../store/catalog'
import { usePlayer, neighbor } from '../store/player'
import { useProgress } from '../store/progress'
import { fmtDate, fmtDur, fmtTime, speakerNames } from '../lib'
import { Cover, Icon, SkipIcon, useDismiss } from './ui'
import type { Episode } from '../../shared/types'

export function EpisodeRow({ e, showSeries, menu = true }: { e: Episode; showSeries?: boolean; menu?: boolean }) {
  const data = useData()!
  const p = useProgress((s) => s.progress[e.id])
  const m = useLibrary((s) => s.episodes[e.id])
  const newSince = useProgress((s) => s.newSince)
  // Narrow selectors: a long class list must not re-render 4×/s while audio plays.
  const isCur = usePlayer((s) => s.currentId === e.id)
  const playing = usePlayer((s) => s.currentId === e.id && s.playing)
  const onPlay = () => { const st = usePlayer.getState(); if (isCur) st.toggle(); else st.play(e.id) }
  const isNew = !p && new Date(e.publishedAt).getTime() > newSince
  const dur = p?.dur || e.durationSec
  const pct = p && dur ? Math.min(1, p.pos / dur) : 0
  const series = data.series.get(e.seriesId)
  return (
    <div className={`ep-row ${isCur ? 'current' : ''} ${p?.done ? 'done' : ''}`}>
      <button className="ep-main" onClick={onPlay}>
        <span className="ep-num">{e.number ?? '•'}</span>
        <span className="ep-body">
          <span className="ep-title">{isNew && <i className="dot" aria-label="New" />}{showSeries && series ? `${series.title} · ` : ''}{e.title}</span>
          <span className="ep-meta muted small">
            {m?.fav && <span className="mark fav" title="Favorite"><Icon name="heartFill" size={12} /></span>}
            {m?.later && <span className="mark" title="Need to watch"><Icon name="bookmarkFill" size={12} /></span>}
            {e.kind === 'video' ? <span className="badge" title="Video only"><Icon name="video" size={12} /></span> : e.kind === 'both' ? <span className="badge soft" title="Audio + video"><Icon name="video" size={12} /></span> : null}
            {fmtDate(e.publishedAt)}{dur ? ` · ${p && !p.done && p.pos > 30 ? `${fmtDur(dur - p.pos)} left` : fmtDur(dur)}` : ''}
            {e.speakerIds.length > 1 || (showSeries && e.speakerIds.length) ? ` · ${speakerNames(data, e.speakerIds)}` : ''}
          </span>
          {pct > 0 && !p?.done && <span className="ep-bar"><span style={{ width: `${pct * 100}%` }} /></span>}
        </span>
        <span className={`ep-play ${isCur && playing ? 'on' : ''}`}>{p?.done && !isCur ? <Icon name="check" size={18} /> : <Icon name={isCur && playing ? 'pause' : 'play'} size={18} />}</span>
      </button>
      {menu && <RowMenu e={e} />}
    </div>
  )
}

/** ⋯ on every class row: favorite, need to watch, finished/unfinished, reset, remove from In progress. */
export function RowMenu({ e }: { e: Episode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const p = useProgress((s) => s.progress[e.id])
  const setDone = useProgress((s) => s.setDone)
  const m = useLibrary((s) => s.episodes[e.id])
  const toggle = useLibrary((s) => s.toggle)
  useDismiss(ref, open, useCallback(() => setOpen(false), []))
  const act = (f: () => void) => () => { f(); setOpen(false) }
  return (
    <div className="menu-wrap row-menu" ref={ref}>
      <button className="icon-btn sm" onClick={() => setOpen(!open)} aria-label={`Options for ${e.title}`} aria-expanded={open} aria-haspopup="menu"><Icon name="more" size={18} /></button>
      {open && (
        <div className="menu" role="menu">
          <button onClick={act(() => toggle(e.id, 'fav'))}><Icon name={m?.fav ? 'heartFill' : 'heart'} size={16} /> {m?.fav ? 'Remove from favorites' : 'Favorite'}</button>
          <button onClick={act(() => toggle(e.id, 'later'))}><Icon name={m?.later ? 'bookmarkFill' : 'bookmark'} size={16} /> {m?.later ? 'Remove from Need to watch' : 'Need to watch'}</button>
          {inProgress(p, m) && <button onClick={act(() => toggle(e.id, 'dismissed', true))}><Icon name="close" size={16} /> Remove from In progress</button>}
          <button onClick={act(() => setDone([e.id], !p?.done))}><Icon name="check" size={16} /> {p?.done ? 'Mark as unfinished' : 'Mark as finished'}</button>
          {p && !p.done && p.pos > 0 && <button onClick={act(() => setDone([e.id], false))}><Icon name="prev" size={16} /> Reset progress</button>}
        </div>
      )}
    </div>
  )
}

export function MiniPlayer() {
  const data = useData()
  const { currentId, playing, buffering, pos, dur, toggle, skip, openSheet, mode, videoOpen, openVideo } = usePlayer()
  const skipFwd = useProgress((s) => s.settings.skipFwd)
  const e = currentId ? data?.episodes.get(currentId) : undefined
  if (!e || !data) return null
  const series = data.series.get(e.seriesId)!
  if (mode === 'video') {
    if (videoOpen) return null
    return (
      <div className="mini" role="region" aria-label="Video paused">
        <div className="mini-bar"><span style={{ width: `${dur ? (pos / dur) * 100 : 0}%` }} /></div>
        <button className="mini-info" onClick={() => openVideo(true)}>
          {e.video?.thumb ? <img className="mini-thumb" src={e.video.thumb} alt="" onError={(ev) => ev.currentTarget.setAttribute('data-broken', '')} /> : <Cover series={series} size="sm" />}
          <span className="mini-text"><span className="mini-title">{e.title}</span><span className="muted small">Video · keep app open while watching</span></span>
        </button>
        <button className="icon-btn play-btn sm" onClick={() => openVideo(true)} aria-label="Resume video"><Icon name="play" /></button>
      </div>
    )
  }
  return (
    <div className="mini" role="region" aria-label="Now playing">
      <div className="mini-bar"><span style={{ width: `${dur ? (pos / dur) * 100 : 0}%` }} /></div>
      <button className="mini-info" onClick={() => openSheet(true)}>
        <Cover series={series} size="sm" />
        <span className="mini-text"><span className="mini-title">{e.title}</span><span className="muted small">{series.title}</span></span>
      </button>
      <button className={`icon-btn play-btn sm ${buffering && playing ? 'buffering' : ''}`} onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} /></button>
      <button className="icon-btn" onClick={() => skip(skipFwd)} aria-label={`Forward ${skipFwd} seconds`}><SkipIcon dir={1} secs={skipFwd} size={28} /></button>
    </div>
  )
}

/**
 * Seek slider. Holds the drag value locally and commits once on release. Also commits on pointercancel
 * and blur, so a drag interrupted by a scroll or a system gesture can't leave the slider frozen.
 */
export function Scrubber({ pos, dur, onSeek, label = 'Seek' }: { pos: number; dur: number; onSeek: (t: number) => void; label?: string }) {
  const [drag, setDrag] = useState<number | null>(null)
  const dragRef = useRef<number | null>(null)
  const v = drag ?? pos
  const commit = () => { const t = dragRef.current; dragRef.current = null; setDrag(null); if (t != null) onSeek(t) }
  return (
    <input type="range" className="scrubber" min={0} max={dur || 1} step={1} value={Math.min(v, dur || 1)} aria-label={label}
      aria-valuetext={`${fmtTime(v)} of ${fmtTime(dur)}`}
      style={{ '--pct': `${dur ? Math.min(100, (v / dur) * 100) : 0}%` } as React.CSSProperties}
      onChange={(ev) => { const t = Number(ev.target.value); dragRef.current = t; setDrag(t) }}
      onPointerUp={commit} onPointerCancel={commit} onBlur={commit} onKeyUp={commit} onTouchEnd={commit} />
  )
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2]
const SLEEPS: (number | 'end')[] = [15, 30, 45, 60, 'end']

export function NowPlaying() {
  const data = useData()
  const st = usePlayer()
  const settings = useProgress((s) => s.settings)
  const [panel, setPanel] = useState<'speed' | 'sleep' | null>(null)
  const composer = useComposer()
  const [, tick] = useState(0)
  useEffect(() => { if (typeof st.sleepAt !== 'number') return; const t = setInterval(() => tick((x) => x + 1), 15000); return () => clearInterval(t) }, [st.sleepAt])
  const sheetRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  const sheetOpen = st.sheetOpen
  useEffect(() => {
    if (!sheetOpen) return
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && !(ev.target as HTMLElement).closest?.('.note-editor') && usePlayer.getState().openSheet(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheetOpen])
  const e = st.currentId ? data?.episodes.get(st.currentId) : undefined
  if (!e || !data || !st.sheetOpen || st.mode === 'video') return null
  const series = data.series.get(e.seriesId)!
  const program = data.programs.get(e.programId)
  const nxt = neighbor(e.id, 1)
  const pos = st.pos
  const sleepLabel = st.sleepAt === 'end' ? 'End of class' : typeof st.sleepAt === 'number' ? `${Math.max(1, Math.round((st.sleepAt - Date.now()) / 60000))}m` : 'Sleep'
  return (
    <>
    <div className="sheet-scrim" onClick={() => st.openSheet(false)} aria-hidden />
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Now playing" ref={sheetRef}>
      <div className="sheet-bg" style={{ '--h': series.hue } as React.CSSProperties} />
      <header className="page-header sheet-grab"
        onPointerDown={(ev) => {
          // Phone: drag the header down to dismiss, like a native sheet.
          if (ev.pointerType === 'mouse' || window.innerWidth >= 768 || (ev.target as HTMLElement).closest('button')) return
          drag.current = { y: ev.clientY, dy: 0 }
          ev.currentTarget.setPointerCapture(ev.pointerId)
          if (sheetRef.current) sheetRef.current.style.transition = 'none'
        }}
        onPointerMove={(ev) => {
          const d = drag.current
          if (!d || !sheetRef.current) return
          d.dy = Math.max(0, ev.clientY - d.y)
          sheetRef.current.style.transform = `translateY(${d.dy}px)`
        }}
        onPointerUp={() => {
          const d = drag.current, el = sheetRef.current
          drag.current = null
          if (!d || !el) return
          el.style.transition = 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)'
          if (d.dy > 110) { el.style.transform = 'translateY(100%)'; setTimeout(() => usePlayer.getState().openSheet(false), 200) }
          else el.style.transform = ''
        }}
        onPointerCancel={() => { drag.current = null; if (sheetRef.current) sheetRef.current.style.transform = '' }}>
        <span className="grab-handle" aria-hidden />
        <button className="icon-btn" onClick={() => st.openSheet(false)} aria-label="Close"><Icon name="down" /></button>
        <div className="eyebrow">Now playing</div>
        <span />
      </header>
      <div className="sheet-body">
        <div className={`np-cover ${st.playing ? 'playing' : ''}`}><Cover series={series} size="lg" /></div>
        <SourceToggle e={e} />
        <div className="np-titles">
          <Link to={`/series/${encodeURIComponent(series.id)}`} onClick={() => st.openSheet(false)} className="eyebrow link">{program?.title} · {series.title}</Link>
          <h2 className="serif np-title">{e.title}</h2>
          <div className="muted">{speakerNames(data, e.speakerIds)}</div>
        </div>
        <div className="scrub">
          <Scrubber pos={st.pos} dur={st.dur} onSeek={st.seek} />
          <div className="scrub-times muted small"><span>{fmtTime(pos)}</span><span>-{fmtTime((st.dur || 0) - pos)}</span></div>
        </div>
        <div className="controls">
          <button className="icon-btn" onClick={st.prev} aria-label="Previous class"><Icon name="prev" size={26} /></button>
          <button className="icon-btn" onClick={() => st.skip(-settings.skipBack)} aria-label={`Back ${settings.skipBack} seconds`}><SkipIcon dir={-1} secs={settings.skipBack} size={38} /></button>
          <button className={`icon-btn play-btn lg ${st.buffering && st.playing ? 'buffering' : ''}`} onClick={st.toggle} aria-label={st.playing ? 'Pause' : 'Play'}><Icon name={st.playing ? 'pause' : 'play'} size={34} /></button>
          <button className="icon-btn" onClick={() => st.skip(settings.skipFwd)} aria-label={`Forward ${settings.skipFwd} seconds`}><SkipIcon dir={1} secs={settings.skipFwd} size={38} /></button>
          <button className="icon-btn" onClick={st.next} disabled={!nxt} aria-label="Next class"><Icon name="next" size={26} /></button>
        </div>
        {st.error && <div className="error-note">{st.error}</div>}
        <div className="pill-row">
          <button className={`pill ${panel === 'speed' ? 'active' : ''}`} onClick={() => setPanel(panel === 'speed' ? null : 'speed')}>{st.rate}×</button>
          <button className={`pill ${panel === 'sleep' || st.sleepAt ? 'active' : ''}`} onClick={() => setPanel(panel === 'sleep' ? null : 'sleep')}><Icon name="moon" size={14} /> {sleepLabel}</button>
          <button className={`pill ${composer.composing != null ? 'active' : ''}`} onClick={composer.toggle}><Icon name="note" size={14} /> Note</button>
          <LibraryPills e={e} />
          {e.link && <a className="pill" href={e.link} target="_blank" rel="noreferrer">Source ↗</a>}
        </div>
        {panel === 'speed' && <div className="pill-row choices">{SPEEDS.map((r) => <button key={r} className={`pill ${st.rate === r ? 'active' : ''}`} onClick={() => { st.setRate(r); setPanel(null) }}>{r}×</button>)}</div>}
        {panel === 'sleep' && (
          <div className="pill-row choices">
            {SLEEPS.map((m) => <button key={m} className="pill" onClick={() => { st.setSleep(m); setPanel(null) }}>{m === 'end' ? 'End of class' : `${m} min`}</button>)}
            {st.sleepAt && <button className="pill" onClick={() => { st.setSleep(null); setPanel(null) }}>Off</button>}
          </div>
        )}
        <EpisodeNotes e={e} series={series} composer={composer} />
        {nxt && (
          <div className="up-next">
            <div className="eyebrow">Up next</div>
            <EpisodeRow e={nxt} menu={false} />
          </div>
        )}
      </div>
    </div>
    </>
  )
}

/** Audio | Video switch for the episode that's playing. Unavailable sides are disabled with a reason. */
export function SourceToggle({ e }: { e: Episode }) {
  const { mode, watch, listen } = usePlayer()
  const hasAudio = !!e.audioUrl, hasVideo = !!e.video
  if (!hasAudio && !hasVideo) return null
  return (
    <div className="seg" role="group" aria-label="Audio or video">
      <button className={mode === 'audio' ? 'on' : ''} disabled={!hasAudio} aria-pressed={mode === 'audio'} onClick={() => mode !== 'audio' && listen()} title={hasAudio ? 'Listen (keeps playing with the screen off)' : 'No podcast audio for this class yet'}>
        <Icon name="headphones" size={15} /> Audio
      </button>
      <button className={mode === 'video' ? 'on' : ''} disabled={!hasVideo} aria-pressed={mode === 'video'} onClick={() => mode !== 'video' && watch()} title={hasVideo ? 'Watch on YouTube player' : 'No video for this class'}>
        <Icon name="video" size={15} /> Video
      </button>
    </div>
  )
}

/** Series page: choose whether this series plays as audio or video by default. */
export function SeriesModeToggle({ seriesId }: { seriesId: string }) {
  const data = useData()!
  const settings = useProgress((s) => s.settings)
  const update = useProgress((s) => s.updateSettings)
  const eps = data.bySeries.get(seriesId) ?? []
  const withVideo = eps.filter((x) => x.video).length
  if (!withVideo) return null
  const anyEp = eps[0]
  const cur = settings.seriesMode[seriesId] ?? (settings.preferVideo[anyEp.programId] ? 'video' : 'audio')
  const set = (m: 'audio' | 'video') => update({ seriesMode: { ...settings.seriesMode, [seriesId]: m } })
  return (
    <div className="series-mode">
      <div className="seg" role="group" aria-label="Play this series as">
        <button className={cur === 'audio' ? 'on' : ''} aria-pressed={cur === 'audio'} onClick={() => set('audio')}><Icon name="headphones" size={15} /> Audio</button>
        <button className={cur === 'video' ? 'on' : ''} aria-pressed={cur === 'video'} onClick={() => set('video')}><Icon name="video" size={15} /> Video</button>
      </div>
      <span className="muted small">{withVideo}/{eps.length} classes have video{cur === 'video' ? ' · audio takes over when the screen is off' : ''}</span>
    </div>
  )
}
