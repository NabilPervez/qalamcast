import { Link, useNavigate } from 'react-router-dom'
import { useEffect, type CSSProperties, type ReactNode, type RefObject } from 'react'
import type { Series, Speaker } from '../../shared/types'
import { useData } from '../store/catalog'
import { useProgress } from '../store/progress'
import { CHANNEL_LABEL, initials, seriesProgress, shortName } from '../lib'

const P = (d: string) => <path d={d} />
const ICONS: Record<string, ReactNode> = {
  play: P('M8 5.5v13l11-6.5z'),
  pause: <><rect x="6.5" y="5" width="4" height="14" rx="1" /><rect x="13.5" y="5" width="4" height="14" rx="1" /></>,
  home: P('M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z'),
  browse: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  library: P('M5 4h3v16H5zM10.5 4h3v16h-3zM16 5l3-.8 3.6 15-3 .8z'),
  search: <><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>,
  settings: <><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>,
  back: <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  up: <path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  down: <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />,
  next: P('M6 5.5v13l9-6.5zM16 5h2.5v14H16z'),
  prev: P('M18 5.5v13l-9-6.5zM8 5H5.5v14H8z'),
  moon: P('M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'),
  sort: <path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  headphones: <path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zm16 0h-3v6h2a1 1 0 0 0 1-1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  video: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m17 10 4-2.5v9L17 14z" /></>,
  journal: <><path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M9.5 8.5h5.5M9.5 12h5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>,
  note: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.1A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.5 2.7C19.5 15.4 12 20 12 20z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  heartFill: <path d="M12 20s-7.5-4.6-7.5-10.1A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.5 2.7C19.5 15.4 12 20 12 20z" />,
  bookmark: <path d="M6.5 4h11v16l-5.5-4-5.5 4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  bookmarkFill: <path d="M6.5 4h11v16l-5.5-4-5.5 4z" />,
  star: <path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />,
  starFill: <path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" />,
  close: <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
  plus: <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
  expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" fill="none" stroke="currentColor" strokeWidth="2" /></>,
  more: <><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></>,
}

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>{ICONS[name]}</svg>
}

export function SkipIcon({ dir, secs, size = 30 }: { dir: -1 | 1; secs: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d={dir < 0 ? 'M16 5a11 11 0 1 1-10.4 7.4' : 'M16 5a11 11 0 1 0 10.4 7.4'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d={dir < 0 ? 'M16 1.5v7l-5-3.5z' : 'M16 1.5v7l5-3.5z'} fill="currentColor" />
      <text x="16" y="20.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="currentColor" fontFamily="Inter Variable, Inter, sans-serif">{secs}</text>
    </svg>
  )
}

export function Ring({ value, size = 44, stroke = 4, label }: { value: number; size?: number; stroke?: number; label?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--ring-track)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--ember)" strokeWidth={stroke} fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, value))} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      {label !== undefined && <span>{label}</span>}
    </div>
  )
}

/** Serif title with the last word set in italic, like the Roots flyers. */
export function SerifTitle({ text, as: Tag = 'h2', className }: { text: string; as?: 'h1' | 'h2' | 'h3'; className?: string }) {
  const words = text.split(' ')
  if (words.length < 2) return <Tag className={`serif ${className ?? ''}`}><em>{text}</em></Tag>
  const last = words.pop()
  return <Tag className={`serif ${className ?? ''}`}>{words.join(' ')} <em>{last}</em></Tag>
}

const SKIP = new Set(['the', 'a', 'an', 'of', 'from', 'and', 'to', 'in', 'on'])
/** First letter of the first meaningful word, for the tiny list cover. */
function monogram(t: string): string {
  const w = t.split(/\s+/).find((x) => !SKIP.has(x.toLowerCase())) ?? t
  return (w.match(/\p{L}/u)?.[0] ?? '·').toUpperCase()
}

export function coverStyle(hue: number): CSSProperties {
  return { '--h': hue } as CSSProperties
}

export function Cover({ series, size = 'md', eyebrow = true }: { series: Series; size?: 'sm' | 'md' | 'lg'; eyebrow?: boolean }) {
  const data = useData()!
  const program = data.programs.get(series.programId)
  const spk = series.speakerIds.map((id) => data.speakers.get(id)).filter(Boolean) as Speaker[]
  return (
    <div className={`cover cover-${size}`} style={coverStyle(series.hue)}>
      {eyebrow && size !== 'sm' && <div className="eyebrow">{program?.title ?? ''}</div>}
      {size !== 'sm' ? <SerifTitle text={series.title} as="h3" className="cover-title" /> : <span className="cover-mono serif">{monogram(series.title)}</span>}
      {size === 'lg' && spk[0] && (
        <div className="cover-spk"><Avatar name={spk[0].name} photo={spk[0].photo} size={26} /><span>{shortName(spk[0].name)}{spk.length > 1 ? ` +${spk.length - 1}` : ''}</span></div>
      )}
      {size !== 'sm' && <div className="cover-foot"><b>{CHANNEL_LABEL[series.channel]}</b> / {program?.title}</div>}
    </div>
  )
}

export function Avatar({ name, size = 40, hue, photo }: { name: string; size?: number; hue?: number; photo?: string }) {
  const h = hue ?? [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)
  if (photo) return <img className="avatar" src={photo} alt={name} width={size} height={size} loading="lazy" style={{ width: size, height: size, objectFit: 'cover' }} />
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, ...coverStyle(h) }}>{initials(name)}</span>
}

export function SeriesCard({ series, wide }: { series: Series; wide?: boolean }) {
  const data = useData()!
  const progress = useProgress((s) => s.progress)
  const sp = seriesProgress(data, progress, series.id)
  return (
    <Link to={`/series/${encodeURIComponent(series.id)}`} className={`series-card ${wide ? 'wide' : ''}`}>
      <Cover series={series} />
      <div className="series-card-meta">
        <div>
          <div className="series-card-title">{series.title}</div>
          <div className="muted small">{sp.done}/{sp.total} classes{series.status === 'ongoing' ? ' · Ongoing' : ''}</div>
        </div>
        {sp.started && <Ring value={sp.total ? sp.done / sp.total : 0} size={30} stroke={3} />}
      </div>
    </Link>
  )
}

/** Back inside the app; on a deep link (first page in this tab) go Home instead of leaving the app. */
export function useBack() {
  const navigate = useNavigate()
  return () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate('/', { replace: true }))
}

export const DEFAULT_DESCRIPTION = 'Listen to Roots Community and Qalam Institute classes series by series: resume where you left off, track every class, and keep a journal of what you learn.'

/** Sets the tab / task-switcher title and the share description for the current screen. */
export function useTitle(title?: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} · Qalam Cast` : 'Qalam Cast · Roots & Qalam classes, series by series'
    document.querySelector('meta[name="description"]')?.setAttribute('content', description ?? DEFAULT_DESCRIPTION)
  }, [title, description])
}

/** Close a popover on outside tap or Escape. */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const onDown = (ev: Event) => { if (!ref.current?.contains(ev.target as Node)) close() }
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); close() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey, true) }
  }, [ref, open, close])
}

/** Friendly empty state: icon, title, one line and an optional action. */
export function EmptyState({ icon, title, children, action }: { icon: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} size={26} /></span>
      <p className="serif empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  )
}

export function PageHeader({ title, back, right }: { title?: string; back?: boolean; right?: ReactNode }) {
  const goBack = useBack()
  return (
    <header className="page-header">
      {back ? <button className="icon-btn" onClick={goBack} aria-label="Back"><Icon name="back" /></button> : <span />}
      <div className="page-header-title">{title}</div>
      {right ?? <span />}
    </header>
  )
}

export function Section({ title, eyebrow, children, action }: { title: string; eyebrow?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<SerifTitle text={title} /></div>
        {action}
      </div>
      {children}
    </section>
  )
}
