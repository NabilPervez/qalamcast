import { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useData } from '../store/catalog'
import { useProgress } from '../store/progress'
import { usePlayer, neighbor } from '../store/player'
import { fmtTime, seriesProgress } from '../lib'
import { Cover, Icon, SkipIcon } from './ui'

const NAV: [string, string, string][] = [['/', 'home', 'Home'], ['/browse', 'browse', 'Browse'], ['/library', 'library', 'Library'], ['/journal', 'journal', 'Journal']]

/** Phone: bottom tab bar. Hidden at ≥768px, where the Sidebar takes over. */
export function Tabs() {
  return (
    <nav className="tabs" aria-label="Main">
      {NAV.map(([to, icon, label]) => (
        <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
          <Icon name={icon} size={22} /><span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

/** Tablet: icon rail. Desktop: full sidebar with the series you're listening to. Same nav as the phone tabs. */
export function Sidebar() {
  const data = useData()!
  const progress = useProgress((s) => s.progress)
  const mine = useMemo(() => data.catalog.series
    .map((s) => ({ s, sp: seriesProgress(data, progress, s.id) }))
    .filter((x) => x.sp.started)
    .sort((a, b) => b.sp.lastAt - a.sp.lastAt)
    .slice(0, 8), [data, progress])
  return (
    <aside className="sidebar" aria-label="Main">
      <div className="side-brand serif">Qalam <em>Cast</em></div>
      <nav className="side-nav">
        {([...NAV, ['/donate', 'heart', 'Donate'], ['/settings', 'settings', 'Settings']] as [string, string, string][]).map(([to, icon, label]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'on' : '')} title={label}>
            <Icon name={icon} size={22} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
      {mine.length > 0 && (
        <div className="side-series">
          <div className="side-h">Your series</div>
          {mine.map(({ s, sp }) => (
            <NavLink key={s.id} to={`/series/${encodeURIComponent(s.id)}`} className={({ isActive }) => `side-item ${isActive ? 'on' : ''}`}>
              <Cover series={s} size="sm" eyebrow={false} />
              <span className="side-item-text"><span className="side-item-title">{s.title}</span><span className="muted small">{sp.done} of {sp.total} classes</span></span>
            </NavLink>
          ))}
        </div>
      )}
    </aside>
  )
}

/** Tablet/desktop: persistent bottom player bar (art + titles | transport + scrubber | speed + expand). */
export function PlayerBar() {
  const data = useData()
  const st = usePlayer()
  const settings = useProgress((s) => s.settings)
  const [scrub, setScrub] = useState<number | null>(null)
  const e = st.currentId ? data?.episodes.get(st.currentId) : undefined
  if (!e || !data) return null
  const series = data.series.get(e.seriesId)!
  const video = st.mode === 'video'
  const pos = scrub ?? st.pos
  const commit = () => { if (scrub != null) { st.seek(scrub); setScrub(null) } }
  const expand = () => (video ? st.openVideo(true) : st.openSheet(true))
  return (
    <div className="pbar" role="region" aria-label="Player">
      <button className="pbar-info" onClick={expand} aria-label="Open now playing">
        <Cover series={series} size="sm" />
        <span className="mini-text"><span className="mini-title">{e.title}</span><span className="muted small">{series.title}</span></span>
      </button>
      <div className="pbar-center">
        <div className="pbar-controls">
          <button className="icon-btn" onClick={st.prev} aria-label="Previous class"><Icon name="prev" size={20} /></button>
          <button className="icon-btn" onClick={() => st.skip(-settings.skipBack)} aria-label={`Back ${settings.skipBack} seconds`}><SkipIcon dir={-1} secs={settings.skipBack} size={28} /></button>
          <button className={`icon-btn play-btn sm ${st.buffering && st.playing ? 'buffering' : ''}`} onClick={video ? expand : st.toggle} aria-label={st.playing ? 'Pause' : 'Play'}><Icon name={st.playing && !video ? 'pause' : 'play'} /></button>
          <button className="icon-btn" onClick={() => st.skip(settings.skipFwd)} aria-label={`Forward ${settings.skipFwd} seconds`}><SkipIcon dir={1} secs={settings.skipFwd} size={28} /></button>
          <button className="icon-btn" onClick={st.next} disabled={!neighbor(e.id, 1)} aria-label="Next class"><Icon name="next" size={20} /></button>
        </div>
        <div className="pbar-scrub scrub">
          <span className="muted small">{fmtTime(pos)}</span>
          <input type="range" min={0} max={st.dur || 1} step={1} value={pos} aria-label="Seek"
            style={{ '--pct': `${st.dur ? (pos / st.dur) * 100 : 0}%` } as React.CSSProperties}
            onChange={(ev) => setScrub(Number(ev.target.value))} onPointerUp={commit} onKeyUp={commit} />
          <span className="muted small">-{fmtTime((st.dur || 0) - pos)}</span>
        </div>
      </div>
      <div className="pbar-right">
        <button className="pill" onClick={() => { const r = [0.75, 1, 1.25, 1.5, 1.75, 2]; st.setRate(r[(r.indexOf(st.rate) + 1) % r.length] ?? 1) }} aria-label="Playback speed">{st.rate}×</button>
        <button className="icon-btn" onClick={expand} aria-label="Open now playing"><Icon name="up" size={20} /></button>
      </div>
    </div>
  )
}

/** Desktop keyboard shortcuts: Space play/pause, ←/→ skip, Shift+←/→ previous/next class. */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement
      if (ev.metaKey || ev.ctrlKey || ev.altKey || t.closest('input, textarea, select, [contenteditable]')) return
      const st = usePlayer.getState()
      if (!st.currentId || st.mode === 'video') return
      const { skipBack, skipFwd } = useProgress.getState().settings
      if (ev.code === 'Space' && !t.closest('button, a')) { ev.preventDefault(); st.toggle() }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); ev.shiftKey ? st.prev() : st.skip(-skipBack) }
      else if (ev.key === 'ArrowRight') { ev.preventDefault(); ev.shiftKey ? st.next() : st.skip(skipFwd) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
