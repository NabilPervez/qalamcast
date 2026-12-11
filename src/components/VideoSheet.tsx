// YouTube video sheet. Lazy-loaded so audio-only sessions never load the IFrame API.
// YouTube rules: visible player ≥200×200, no overlays, no background or audio-only playback, no downloads.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../store/catalog'
import { usePlayer, registerVideo, saveVideoProgress, neighbor, offsetFor } from '../store/player'
import { useProgress } from '../store/progress'
import { fmtTime, speakerNames } from '../lib'
import { Icon } from './ui'
import { EpisodeRow, SourceToggle } from './player'
import type { Episode } from '../../shared/types'

declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void } }

let apiPromise: Promise<any> | null = null
function loadApi(): Promise<any> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  apiPromise ??= new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT) }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.async = true
    s.onerror = () => { apiPromise = null; reject(new Error('YouTube player failed to load')) }
    document.head.appendChild(s)
  })
  return apiPromise
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2]

function Countdown({ at }: { at: string }) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t) }, [])
  const ms = new Date(at).getTime() - Date.now()
  if (ms <= 0) return <span>Starting soon</span>
  const h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3), s = Math.floor((ms % 60e3) / 1000)
  return <span>Starts in {h ? `${h}h ` : ''}{m}m {String(s).padStart(2, '0')}s</span>
}

function Player({ e, start }: { e: Episode; start: number }) {
  const host = useRef<HTMLDivElement>(null)
  const [err, setErr] = useState<string | null>(null)
  const isLive = e.live?.state === 'live' || e.live?.state === 'upcoming'

  useEffect(() => {
    let player: any
    let timer: ReturnType<typeof setInterval> | undefined
    let disposed = false
    const save = () => { try { if (player?.getCurrentTime) saveVideoProgress(e, player.getCurrentTime(), player.getDuration() || e.video?.durationSec || 0) } catch { /* noop */ } }
    // Screen off / app hidden: YouTube can't play in the background, so hand off to the podcast audio
    // at the same point (when this class has it). Video-only classes just pause.
    const onVis = () => {
      if (document.visibilityState !== 'hidden') return
      save()
      if (e.audioUrl && usePlayer.getState().playing && usePlayer.getState().mode === 'video') usePlayer.getState().listen()
      else { try { player?.pauseVideo() } catch { /* noop */ } }
    }

    loadApi().then((YT) => {
      if (disposed || !host.current) return
      const el = document.createElement('div')
      host.current.replaceChildren(el)
      player = new YT.Player(el, {
        videoId: e.video!.id,
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, start: Math.floor(start), origin: location.origin, autoplay: 1 },
        events: {
          onReady: () => {
            const rate = usePlayer.getState().rate
            try { player.setPlaybackRate(rate) } catch { /* noop */ }
            if (start > 0 && !isLive) player.seekTo(start, true)
            player.playVideo()
            registerVideo({
              time: () => player.getCurrentTime?.() ?? 0,
              pause: () => player.pauseVideo?.(),
              play: () => player.playVideo?.(),
              seek: (t: number) => player.seekTo?.(Math.max(0, t), true),
              setRate: (r: number) => player.setPlaybackRate?.(r),
            })
          },
          onStateChange: (ev: { data: number }) => {
            const S = YT.PlayerState
            if (ev.data === S.PLAYING) usePlayer.setState({ playing: true, buffering: false })
            else if (ev.data === S.BUFFERING) usePlayer.setState({ buffering: true })
            else if (ev.data === S.PAUSED) { usePlayer.setState({ playing: false }); save() }
            else if (ev.data === S.ENDED) {
              usePlayer.setState({ playing: false })
              save()
              const st = usePlayer.getState()
              if (st.sleepAt === 'end') { usePlayer.setState({ sleepAt: null }); return }
              if (useProgress.getState().settings.autoplayNext) st.next()
            }
          },
          onError: (ev: { data: number }) => setErr(ev.data === 101 || ev.data === 150 ? 'The owner has turned off playback in other apps for this video.' : 'This video could not be played.'),
        },
      })
      timer = setInterval(() => {
        save()
        const st = usePlayer.getState()
        if (typeof st.sleepAt === 'number' && Date.now() >= st.sleepAt) { player.pauseVideo(); usePlayer.setState({ sleepAt: null }) }
      }, 5000)
    }).catch((x) => setErr((x as Error).message))
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onVis)

    return () => {
      disposed = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onVis)
      save()
      registerVideo(null)
      try { player?.destroy() } catch { /* noop */ }
      usePlayer.setState({ playing: false })
    }
    // Re-create only when the video changes; start is read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.video?.id])

  return (
    <div className="video-frame">
      <div ref={host} className="video-host" />
      {err && (
        <div className="video-err">
          <p>{err}</p>
          <a className="btn-primary" href={`https://www.youtube.com/watch?v=${e.video!.id}${start ? `&t=${Math.floor(start)}` : ''}`} target="_blank" rel="noreferrer">Open in YouTube ↗</a>
        </div>
      )}
    </div>
  )
}

export default function VideoSheet() {
  const data = useData()
  const st = usePlayer()
  const settings = useProgress((s) => s.settings)
  const updateSettings = useProgress((s) => s.updateSettings)
  const [panel, setPanel] = useState(false)
  const e = st.currentId ? data?.episodes.get(st.currentId) : undefined
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && st.openVideo(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [st])
  if (!e?.video || !data || st.mode !== 'video' || !st.videoOpen) return null
  const series = data.series.get(e.seriesId)
  const program = data.programs.get(e.programId)
  const nxt = neighbor(e.id, 1)
  const live = e.live?.state
  const nudge = (d: number) => {
    updateSettings({ videoOffsets: { ...settings.videoOffsets, [e.id]: (settings.videoOffsets[e.id] ?? 0) + d } })
  }

  return (
    <div className="sheet video-sheet" role="dialog" aria-label="Video">
      <header className="page-header">
        <button className="icon-btn" onClick={() => st.openVideo(false)} aria-label="Close video (pauses)"><Icon name="down" /></button>
        <div className="eyebrow">{live === 'live' ? <span className="live-pill">LIVE</span> : live === 'upcoming' ? 'Upcoming stream' : 'Video'}</div>
        <span />
      </header>
      <Player key={e.video.id} e={e} start={st.videoStart} />
      <div className="sheet-body video-body">
        <div className="np-titles">
          {series && <Link to={`/series/${encodeURIComponent(series.id)}`} onClick={() => st.openVideo(false)} className="eyebrow link">{program?.title} · {series.title}</Link>}
          <h2 className="serif np-title">{e.title}</h2>
          <div className="muted">{speakerNames(data, e.speakerIds)}</div>
          {live === 'upcoming' && e.live?.startsAt && <div className="muted small"><Countdown at={e.live.startsAt} /></div>}
        </div>
        <SourceToggle e={e} />
        <p className="muted small video-note">{e.audioUrl ? 'If the screen turns off, the podcast audio carries on from the same point.' : 'No podcast audio for this class yet, so it pauses when the screen turns off.'}</p>
        <div className="pill-row">
          {!live || live === 'replay' ? <button className={`pill ${panel ? 'active' : ''}`} onClick={() => setPanel(!panel)}>{st.rate}×</button> : null}
          {e.kind === 'both' && (
            <>
              <button className="pill" onClick={() => { nudge(-10); st.skip(-10) }} aria-label="Sync back 10 seconds">Sync −10s</button>
              <button className="pill" onClick={() => { nudge(10); st.skip(10) }} aria-label="Sync forward 10 seconds">Sync +10s</button>
            </>
          )}
          <a className="pill" href={`https://www.youtube.com/watch?v=${e.video.id}`} target="_blank" rel="noreferrer">YouTube ↗</a>
        </div>
        {panel && <div className="pill-row choices">{SPEEDS.map((r) => <button key={r} className={`pill ${st.rate === r ? 'active' : ''}`} onClick={() => { st.setRate(r); setPanel(false) }}>{r}×</button>)}</div>}
        {e.kind === 'both' && <div className="muted small">Audio offset {fmtTime(offsetFor(e))}</div>}
        {nxt && (
          <div className="up-next">
            <div className="eyebrow">Up next</div>
            <EpisodeRow e={nxt} />
          </div>
        )}
      </div>
    </div>
  )
}
