import { create } from 'zustand'
import { useCatalog } from './catalog'
import { useProgress, flushProgress } from './progress'
import type { Episode } from '../../shared/types'
import { videoOffset } from '../../shared/merge'

/** Controller registered by the (lazy-loaded) VideoSheet while a YouTube player exists. */
export interface VideoCtl { time: () => number; pause: () => void; play: () => void; seek: (t: number) => void; setRate: (r: number) => void }
let videoCtl: VideoCtl | null = null
export function registerVideo(ctl: VideoCtl | null) { videoCtl = ctl }

/** Audio or video for an episode with both: series toggle, then per-program preference, then audio. */
export function preferredMode(e: Episode): 'audio' | 'video' {
  const st = useProgress.getState().settings
  return st.seriesMode[e.seriesId] ?? (st.preferVideo[e.programId] ? 'video' : 'audio')
}

/** iOS/Android only allow audio.play() without a tap if the element was started by a tap before.
 *  Called from the tap that opens a video, so audio can take over later when the screen turns off. */
function primeAudio(url: string) {
  if (!audio || !url) return
  if (audio.src !== url) { audio.src = url; audio.load() }
  audio.muted = true
  audio.play().then(() => { audio.pause(); audio.muted = false }).catch(() => { audio.muted = false })
}

/** Seconds the YouTube version runs ahead of the podcast audio for this episode (estimate + user nudge). */
export function offsetFor(e: Episode): number {
  return Math.max(0, videoOffset(e) + (useProgress.getState().settings.videoOffsets[e.id] ?? 0))
}

const audio = typeof Audio !== 'undefined' ? new Audio() : (null as unknown as HTMLAudioElement)
if (audio) audio.preload = 'metadata'

interface PlayerState {
  currentId: string | null
  playing: boolean
  buffering: boolean
  pos: number
  dur: number
  rate: number
  sleepAt: number | 'end' | null
  sheetOpen: boolean
  /** 'video' while a YouTube player owns playback (video-only episodes, or after Watch). */
  mode: 'audio' | 'video'
  videoOpen: boolean
  /** Where the video player should start (seconds, video timeline). */
  videoStart: number
  error: string | null
  /** at: optional start time in seconds (used by Journal note timestamps). */
  play: (id: string, at?: number) => void
  toggle: () => void
  seek: (t: number) => void
  skip: (delta: number) => void
  next: () => void
  prev: () => void
  setRate: (r: number) => void
  setSleep: (min: number | 'end' | null) => void
  openSheet: (open: boolean) => void
  /** Switch the current episode from audio to its YouTube video at the same point. */
  watch: () => void
  /** Switch back from video to podcast audio at the same point. */
  listen: () => void
  openVideo: (open: boolean) => void
}

const ep = (id: string | null): Episode | undefined => (id ? useCatalog.getState().data?.episodes.get(id) : undefined)
function siblings(e: Episode) { return useCatalog.getState().data?.bySeries.get(e.seriesId) ?? [] }
export function neighbor(id: string, dir: 1 | -1) {
  const e = ep(id)
  if (!e) return undefined
  const list = siblings(e)
  return list[list.findIndex((x) => x.id === id) + dir]
}

let lastSave = 0
let lastPos = 0
function saveNow() {
  const { currentId, mode } = usePlayer.getState()
  if (mode === 'video') return
  if (currentId && audio.duration && isFinite(audio.duration)) useProgress.getState().save(currentId, audio.currentTime, audio.duration)
}

export const usePlayer = create<PlayerState>((set, get) => ({
  currentId: null,
  playing: false,
  buffering: false,
  pos: 0,
  dur: 0,
  rate: 1,
  sleepAt: null,
  sheetOpen: false,
  mode: 'audio',
  videoOpen: false,
  videoStart: 0,
  error: null,
  play: (id, at) => {
    const e = ep(id)
    if (!e) return
    const prefer = e.kind === 'both' && preferredMode(e) === 'video'
    if (e.kind === 'video' || !e.audioUrl || prefer) {
      if (get().currentId === id && get().mode === 'video') { set({ videoOpen: true }); if (at != null) videoCtl?.seek(at + offsetFor(e)); videoCtl?.play(); return }
      saveNow()
      if (!audio.paused) audio.pause()
      const p = useProgress.getState().progress[id]
      const audioPos = at ?? (p && !p.done ? Math.max(0, p.pos - 5) : 0)
      const start = e.kind === 'both' ? audioPos + offsetFor(e) : audioPos
      const rate = useProgress.getState().settings.seriesSpeed[e.seriesId] ?? useProgress.getState().settings.speed
      if (e.audioUrl) primeAudio(e.audioUrl)
      else audio.removeAttribute('src')
      set({ currentId: id, mode: 'video', videoOpen: true, sheetOpen: false, videoStart: start, pos: audioPos, dur: e.durationSec || e.video?.durationSec || 0, rate, error: null, playing: false, buffering: false })
      localStorage.setItem('qc:last', id)
      return
    }
    if (get().mode === 'video') { videoCtl?.pause(); set({ mode: 'audio', videoOpen: false }) }
    if (get().currentId === id && audio.src) { if (at != null) audio.currentTime = at; audio.play().catch(() => {}); return }
    saveNow()
    const { progress, settings } = useProgress.getState()
    const p = progress[id]
    const start = at ?? (p && !p.done ? Math.max(0, p.pos - 5) : 0)
    const rate = settings.seriesSpeed[e.seriesId] ?? settings.speed
    audio.src = e.audioUrl
    audio.currentTime = 0
    const onMeta = () => { if (start) audio.currentTime = start; audio.removeEventListener('loadedmetadata', onMeta) }
    audio.addEventListener('loadedmetadata', onMeta)
    audio.playbackRate = rate
    audio.defaultPlaybackRate = rate
    set({ currentId: id, pos: start, dur: e.durationSec || p?.dur || 0, rate, error: null, buffering: true })
    localStorage.setItem('qc:last', id)
    setMediaSession(e)
    audio.play().catch((err) => set({ playing: false, buffering: false, error: err?.name === 'NotAllowedError' ? null : 'Could not play this episode.' }))
  },
  toggle: () => {
    const { currentId } = get()
    if (!currentId) return
    if (get().mode === 'video') { if (get().playing) videoCtl?.pause(); else { set({ videoOpen: true }); videoCtl?.play() } return }
    if (!audio.src) return get().play(currentId)
    if (audio.paused) audio.play().catch(() => {})
    else audio.pause()
  },
  seek: (t) => { if (get().mode === 'video') { videoCtl?.seek(t); return } audio.currentTime = Math.max(0, Math.min(t, audio.duration || t)); set({ pos: audio.currentTime }) },
  skip: (d) => (get().mode === 'video' ? videoCtl?.seek((videoCtl?.time() ?? 0) + d) : get().seek(audio.currentTime + d)),
  next: () => { const id = get().currentId; const n = id && neighbor(id, 1); if (n) get().play(n.id) },
  prev: () => {
    const id = get().currentId
    const t = get().mode === 'video' ? videoCtl?.time() ?? 0 : audio.currentTime
    if (t > 10) return get().seek(0)
    const p = id && neighbor(id, -1)
    if (p) get().play(p.id)
  },
  setRate: (r) => {
    videoCtl?.setRate(r)
    audio.playbackRate = r
    audio.defaultPlaybackRate = r
    set({ rate: r })
    const e = ep(get().currentId)
    const s = useProgress.getState()
    if (e) s.updateSettings({ seriesSpeed: { ...s.settings.seriesSpeed, [e.seriesId]: r } })
  },
  setSleep: (min) => set({ sleepAt: min === null || min === 'end' ? min : Date.now() + min * 60000 }),
  openSheet: (open) => set({ sheetOpen: open }),
  openVideo: (open) => {
    if (open) return set({ videoOpen: true })
    const t = videoCtl?.time()
    videoCtl?.pause()
    set({ videoOpen: false, ...(t != null && t > 0 ? { videoStart: t } : {}) })
  },
  watch: () => {
    const e = ep(get().currentId)
    if (!e?.video) return
    const at = (audio.src ? audio.currentTime : get().pos) || 0
    saveNow()
    audio.pause()
    set({ mode: 'video', videoOpen: true, sheetOpen: false, videoStart: at + offsetFor(e), playing: false })
    primeAudio(e.audioUrl)
  },
  listen: () => {
    const e = ep(get().currentId)
    if (!e?.audioUrl) return
    audio.muted = false
    const vt = videoCtl?.time() ?? get().videoStart
    videoCtl?.pause()
    const at = Math.max(0, vt - offsetFor(e))
    set({ mode: 'audio', videoOpen: false, sheetOpen: true, pos: at })
    const resume = () => { audio.currentTime = at; audio.play().catch(() => {}) }
    if (audio.src && audio.src === e.audioUrl) return resume()
    audio.src = e.audioUrl
    const rate = useProgress.getState().settings.seriesSpeed[e.seriesId] ?? useProgress.getState().settings.speed
    audio.playbackRate = rate
    audio.defaultPlaybackRate = rate
    const onMeta = () => { audio.currentTime = at; audio.removeEventListener('loadedmetadata', onMeta) }
    audio.addEventListener('loadedmetadata', onMeta)
    setMediaSession(e)
    set({ pos: at, rate, buffering: true })
    audio.play().catch(() => set({ playing: false, buffering: false }))
  },
}))

/** Called by the VideoSheet every few seconds and on pause/end. Video time → progress (audio timeline for 'both'). */
export function saveVideoProgress(e: Episode, videoTime: number, videoDur: number) {
  if (e.kind === 'both' && e.durationSec) {
    const pos = Math.max(0, Math.min(e.durationSec, videoTime - offsetFor(e)))
    useProgress.getState().save(e.id, pos, e.durationSec)
    usePlayer.setState({ pos, dur: e.durationSec })
  } else if (videoDur > 0) {
    useProgress.getState().save(e.id, videoTime, videoDur)
    usePlayer.setState({ pos: videoTime, dur: videoDur })
  }
}

function setMediaSession(e: Episode) {
  if (!('mediaSession' in navigator)) return
  const data = useCatalog.getState().data!
  const series = data.series.get(e.seriesId)
  const speaker = e.speakerIds.map((id) => data.speakers.get(id)?.name).filter(Boolean).join(', ')
  const art = data.programs.get(e.programId)?.artwork
  navigator.mediaSession.metadata = new MediaMetadata({
    title: series ? `${e.title} · ${series.title}` : e.title,
    artist: speaker || 'Qalam Cast',
    album: data.programs.get(e.programId)?.title ?? 'Qalam Cast',
    artwork: art ? [{ src: art, sizes: '512x512', type: 'image/jpeg' }] : [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  })
}

if (audio) {
  const s = () => usePlayer.getState()
  const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
    ['play', () => audio.play()],
    ['pause', () => audio.pause()],
    ['seekbackward', (d) => s().skip(-(d.seekOffset ?? useProgress.getState().settings.skipBack))],
    ['seekforward', (d) => s().skip(d.seekOffset ?? useProgress.getState().settings.skipFwd)],
    ['seekto', (d) => d.seekTime != null && s().seek(d.seekTime)],
    ['previoustrack', () => s().prev()],
    ['nexttrack', () => s().next()],
  ]
  if ('mediaSession' in navigator) for (const [a, h] of handlers) { try { navigator.mediaSession.setActionHandler(a, h) } catch { /* unsupported */ } }

  // iOS 17+: play through the silent switch.
  try { (navigator as any).audioSession && ((navigator as any).audioSession.type = 'playback') } catch { /* noop */ }

  audio.addEventListener('play', () => { if (usePlayer.getState().mode === 'audio') usePlayer.setState({ playing: true }) })
  audio.addEventListener('playing', () => usePlayer.setState({ buffering: false }))
  audio.addEventListener('waiting', () => usePlayer.setState({ buffering: true }))
  audio.addEventListener('pause', () => { if (usePlayer.getState().mode === 'audio') usePlayer.setState({ playing: false }); saveNow(); flushProgress() })
  audio.addEventListener('error', () => usePlayer.getState().mode === 'audio' && audio.getAttribute('src') && usePlayer.setState({ playing: false, buffering: false, error: 'Audio failed to load. Check your connection.' }))
  audio.addEventListener('loadedmetadata', () => usePlayer.setState({ dur: audio.duration }))
  audio.addEventListener('timeupdate', () => {
    const st = s()
    usePlayer.setState({ pos: audio.currentTime })
    if (typeof st.sleepAt === 'number' && Date.now() >= st.sleepAt) { audio.pause(); usePlayer.setState({ sleepAt: null }) }
    const now = Date.now()
    if (now - lastSave > 5000) { lastSave = now; saveNow() }
    if ('mediaSession' in navigator && audio.duration && isFinite(audio.duration) && now - lastPos > 3000) {
      lastPos = now
      try { navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate }) } catch { /* noop */ }
    }
  })
  audio.addEventListener('seeked', saveNow)
  audio.addEventListener('ended', () => {
    saveNow()
    const st = s()
    if (st.sleepAt === 'end') { usePlayer.setState({ sleepAt: null }); return }
    if (useProgress.getState().settings.autoplayNext) st.next()
  })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { saveNow(); flushProgress() } })
  window.addEventListener('pagehide', () => { saveNow(); flushProgress() })
}

/** Restore the last episode into the mini-player (paused) after catalog loads. */
export function restoreLast() {
  const id = localStorage.getItem('qc:last')
  const e = ep(id)
  if (!e || usePlayer.getState().currentId) return
  const p = useProgress.getState().progress[e.id]
  const video = e.kind === 'video' || !e.audioUrl
  usePlayer.setState({ currentId: e.id, pos: p?.pos ?? 0, dur: p?.dur || e.durationSec, ...(video ? { mode: 'video' as const, videoStart: p && !p.done ? p.pos : 0 } : {}) })
}

if (import.meta.env.DEV && typeof window !== 'undefined') (window as any).__qc = { usePlayer }
