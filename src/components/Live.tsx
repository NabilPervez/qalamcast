import { useEffect, useState } from 'react'
import { useData } from '../store/catalog'
import { usePlayer } from '../store/player'
import { liveNow } from '../../shared/merge'
import type { Episode } from '../../shared/types'

function when(iso?: string): string {
  if (!iso) return 'Soon'
  const d = new Date(iso)
  return d.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
}

function countdown(iso?: string): string {
  if (!iso) return ''
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'starting soon'
  const h = Math.floor(ms / 3600e3), m = Math.ceil((ms % 3600e3) / 60e3)
  return h >= 24 ? `in ${Math.floor(h / 24)}d` : h ? `in ${h}h ${m}m` : `in ${m}m`
}

/** Download an .ics file for an upcoming stream (works with Apple, Google and Outlook calendars). */
export function addToCalendar(e: Episode, title: string) {
  if (!e.live?.startsAt) return
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const start = new Date(e.live.startsAt)
  const end = new Date(start.getTime() + 90 * 60000)
  const url = `https://www.youtube.com/watch?v=${e.video?.id}`
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Qalam Cast//EN', 'BEGIN:VEVENT', `UID:${e.id}@qalamcast`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`, `SUMMARY:${title.replace(/[,;]/g, ' ')}`, `URL:${url}`, `DESCRIPTION:Live on YouTube: ${url}`, 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Starting soon', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  a.download = `${title.slice(0, 40).replace(/[^\w ]+/g, '')}.ics`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

/** Home: red LIVE banner for streams happening now, then Upcoming cards. */
export function LiveStrip({ seriesId }: { seriesId?: string }) {
  const data = useData()!
  const play = usePlayer((s) => s.play)
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t) }, [])
  const items = liveNow(data.catalog).filter((e) => !seriesId || e.seriesId === seriesId)
  if (!items.length) return null
  return (
    <div className="live-strip">
      {items.map((e) => {
        const s = data.series.get(e.seriesId)
        const p = data.programs.get(e.programId)
        const label = s && s.title !== 'Standalone Sessions' && !s.title.startsWith('Talks') ? `${p?.title} · ${s.title}` : p?.title ?? ''
        if (e.live!.state === 'live') {
          return (
            <button key={e.id} className="live-banner" onClick={() => play(e.id)}>
              <span className="live-pill">LIVE</span>
              <span className="live-text"><b>{label}</b><span className="small">{e.title} · tap to watch</span></span>
            </button>
          )
        }
        return (
          <div key={e.id} className="upcoming-card">
            {e.video?.thumb && <img src={e.video.thumb} alt="" onError={(ev) => ev.currentTarget.setAttribute('data-broken', '')} />}
            <div className="upcoming-meta">
              <div className="eyebrow">Upcoming · {countdown(e.live!.startsAt)}</div>
              <b>{label} · starts {when(e.live!.startsAt)}</b>
              <span className="muted small">{e.title}</span>
              <div className="pill-row">
                <button className="pill" onClick={() => addToCalendar(e, `${label}: ${e.title}`)}>Add to calendar</button>
                <button className="pill" onClick={() => play(e.id)}>Open</button>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
