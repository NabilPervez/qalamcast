// YouTube video sheet. Lazy-loaded so audio-only sessions never load the IFrame API.
// YouTube rules: visible player ≥200×200, no overlays, no background or audio-only playback, no downloads.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../store/catalog'
import { usePlayer, registerVideo, saveVideoProgress, neighbor, offsetFor, syncShadow, handoffToAudio } from '../store/player'
import { useProgress } from '../store/progress'
import { fmtTime, speakerNames } from '../lib'
import { Icon } from './ui'
import { EpisodeRow, SourceToggle } from './player'
import { EpisodeNotes, LibraryPills, useComposer } from './notes'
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

function Player({ e, start }: { e: Episode; start: number }) {
  const host = useRef<HTMLDivElement>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let player: any
    let timer: ReturnType<typeof setInterval> | undefined
    let disposed = false
    const save = () => { try { if (player?.getCurrentTime) saveVideoProgress(e, player.getCurrentTime(), player.getDuration() || e.video?.durationSec || 0) } catch { /* noop */ } }
    const isVideo = () => usePlayer.getState().mode === 'video'
    const ytPlaying = () => { try { const s = player?.getPlayerState?.(); return s === 1 || s === 3 } catch { return false } }
    const shadow = () => { try { if (player?.getCurrentTime) syncShadow(player.getCurrentTime(), ytPlaying()) } catch { /* noop */ } }
    // Screen off / app minimized: YouTube can't play in the background, so the podcast audio (already running
    // muted in sync, see syncShadow) is unmuted at the same point. Video-only classes have no audio and pause.
    const onVis = () => {
      if (document.visibilityState !== 'hidden' || !isVideo()) return
      save()
      const wasPlaying = ytPlaying() || usePlayer.getState().playing
      if (wasPlaying && e.audioUrl && handoffToAudio({ sheet: true })) return
      try { player?.pauseVideo() } catch { /* noop */ }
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
            if (start > 0) player.seekTo(start, true)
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
            // After a handoff to audio, YouTube's own pause must not touch the audio player's state.
            if (!isVideo()) return
            shadow()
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
        if (!isVideo()) return
        save()
        shadow()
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
      if (isVideo()) usePlayer.setState({ playing: false })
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
  const composer = useComposer()
  const e = st.currentId ? data?.episodes.get(st.currentId) : undefined
  const docked = st.videoDocked
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && !docked && !(ev.target as HTMLElement).closest?.('.note-editor') && st.openVideo(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [st, docked])
  if (!e?.video || !data || st.mode !== 'video' || !st.videoOpen) return null
  const series = data.series.get(e.seriesId)
  const program = data.programs.get(e.programId)
  const nxt = neighbor(e.id, 1)
  const nudge = (d: number) => {
    updateSettings({ videoOffsets: { ...settings.videoOffsets, [e.id]: (settings.videoOffsets[e.id] ?? 0) + d } })
  }

  // One tree for both layouts so the YouTube player is never torn down when docking.
  return (
    <div className={docked ? 'video-dock' : 'sheet video-sheet'} role="dialog" aria-label="Video">
      {!docked ? (
        <header className="page-header">
          <button className="icon-btn" onClick={() => st.openVideo(false)} aria-label={e.audioUrl ? 'Minimize (switches to audio)' : 'Minimize'}><Icon name="down" /></button>
          <div className="eyebrow">Video</div>
          <span />
        </header>
      ) : null}
      <Player key={e.video.id} e={e} start={st.videoStart} />
      {docked ? (
        <div className="dock-bar">
          <button className="dock-title" onClick={() => st.openVideo(true)}><span className="mini-title">{e.title}</span><span className="muted small">{series?.title}</span></button>
          <button className="icon-btn sm" onClick={() => st.openVideo(true)} aria-label="Expand video"><Icon name="expand" size={18} /></button>
          <button className="icon-btn sm" onClick={st.closeVideo} aria-label="Stop and close video"><Icon name="close" size={18} /></button>
        </div>
      ) : (
        <div className="sheet-body video-body">
          <div className="np-titles">
            {series && <Link to={`/series/${encodeURIComponent(series.id)}`} onClick={() => st.openVideo(false)} className="eyebrow link">{program?.title} · {series.title}</Link>}
            <h2 className="serif np-title">{e.title}</h2>
            <div className="muted">{speakerNames(data, e.speakerIds)}</div>
          </div>
          <SourceToggle e={e} />
          <p className="muted small video-note">{e.audioUrl ? 'Minimize or turn the screen off and the podcast audio carries on from the same point.' : 'Minimize to keep watching in a small window while you browse. No podcast audio for this class yet, so it pauses if you leave the app.'}</p>
          <div className="pill-row">
            <button className={`pill ${composer.composing != null ? 'active' : ''}`} onClick={composer.toggle}><Icon name="note" size={14} /> Note</button>
            <LibraryPills e={e} />
            <button className={`pill ${panel ? 'active' : ''}`} onClick={() => setPanel(!panel)}>{st.rate}×</button>
            {e.kind === 'both' && (
              <>
                <button className="pill" onClick={() => { nudge(-10); st.skip(-10) }} aria-label="Sync back 10 seconds">Sync −10s</button>
                <button className="pill" onClick={() => { nudge(10); st.skip(10) }} aria-label="Sync forward 10 seconds">Sync +10s</button>
              </>
            )}
            <a className="pill" href={`https://www.youtube.com/watch?v=${e.video.id}`} target="_blank" rel="noreferrer">YouTube ↗</a>
          </div>
          {panel && <div className="pill-row choices">{SPEEDS.map((r) => <button key={r} className={`pill ${st.rate === r ? 'active' : ''}`} onClick={() => { st.setRate(r); setPanel(false) }}>{r}×</button>)}</div>}
          {series && <EpisodeNotes e={e} series={series} composer={composer} />}
          {e.kind === 'both' && <div className="muted small">Audio offset {fmtTime(offsetFor(e))}</div>}
          {nxt && (
            <div className="up-next">
              <div className="eyebrow">Up next</div>
              <EpisodeRow e={nxt} menu={false} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
