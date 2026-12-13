import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { useCatalog } from './store/catalog'
import { PlayerBar, Sidebar, Tabs, useShortcuts } from './components/shell'
import { useProgress } from './store/progress'
import { restoreLast, usePlayer } from './store/player'
import { useYouTube, YT_ENABLED } from './store/youtube'
import { MiniPlayer, NowPlaying } from './components/player'
import { UpdateToast } from './components/UpdateToast'
import Home from './pages/Home'
import Browse from './pages/Browse'
import SeriesPage from './pages/Series'
import { useNotes } from './store/notes'
import { useLibrary } from './store/library'

// Secondary screens load on demand (all chunks are precached by the service worker, so they work offline).
const SpeakerPage = lazy(() => import('./pages/Speaker'))
const Library = lazy(() => import('./pages/Library'))
const Search = lazy(() => import('./pages/Search'))
const Journal = lazy(() => import('./pages/Journal'))
const Settings = lazy(() => import('./pages/Settings'))
const Donate = lazy(() => import('./pages/Donate'))

const VideoSheet = lazy(() => import('./components/VideoSheet'))

/** New screens start at the top; Back/Forward return to where you were on that screen. */
const scrollPos = new Map<string, number>()
let scrollKey = ''
function ScrollManager() {
  const loc = useLocation()
  const type = useNavigationType()
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    // Record continuously: by the time a route change commits, the page may already be shorter.
    const onScroll = () => { if (scrollKey) scrollPos.set(scrollKey, window.scrollY) }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    scrollKey = ''
    const target = type === 'POP' ? scrollPos.get(loc.key) ?? 0 : 0
    // Lazy screens may need a few frames before they're tall enough to scroll back into place.
    let tries = 0, raf = 0
    const go = () => {
      window.scrollTo(0, target)
      if (Math.abs(window.scrollY - target) > 2 && tries++ < 30) raf = requestAnimationFrame(go)
      else scrollKey = loc.key
    }
    go()
    return () => cancelAnimationFrame(raf)
  }, [loc.key, type])
  return null
}

export default function App() {
  const { status, data, load } = useCatalog()
  const init = useProgress((s) => s.init)
  const ready = useProgress((s) => s.ready)
  useEffect(() => { init(); load(); useNotes.getState().init(); useLibrary.getState().init() }, [init, load])
  useShortcuts()
  // YouTube: full catalog once per session (and again on catalog refresh).
  useEffect(() => { if (YT_ENABLED) useYouTube.getState().load() }, [])
  const videoMode = usePlayer((s) => s.mode === 'video' && s.videoOpen)
  useEffect(() => { if (data && ready) restoreLast() }, [data, ready])
  // Coming back to the app: pull new episodes if the catalog is older than 15 minutes.
  useEffect(() => {
    const onVis = () => {
      const { fetchedAt, refresh } = useCatalog.getState()
      if (document.visibilityState === 'visible' && (!fetchedAt || Date.now() - fetchedAt > 15 * 60000)) refresh()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  if (!data || !ready) {
    return (
      <div className="splash">
        <img src="/favicon.svg" alt="" width="72" height="72" className="splash-mark" />
        <h1 className="serif brand">Qalam <em>Cast</em></h1>
        {status === 'error' ? (
          <><p className="muted">Couldn’t load the class catalog. Check your connection.</p><button className="btn-primary" onClick={load}>Try again</button></>
        ) : <div className="loader" aria-label="Loading" />}
      </div>
    )
  }

  return (
    <BrowserRouter>
      <ScrollManager />
      <a className="skip-link" href="#main">Skip to content</a>
      <Sidebar />
      <main className="app" id="main">
        {status === 'offline' && <div className="offline-note">Offline: showing your saved catalog</div>}
        <Suspense fallback={<div className="page page-loading" aria-busy="true"><div className="loader" /></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/browse" element={<Browse />} />
          <Route path="/series/:id" element={<SeriesPage />} />
          <Route path="/speaker/:id" element={<SpeakerPage />} />
          <Route path="/library" element={<Library />} />
          <Route path="/search" element={<Search />} />
          <Route path="/journal" element={<Journal />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/donate" element={<Donate />} />
          <Route path="*" element={<Home />} />
        </Routes>
        </Suspense>
      </main>
      <div className="dock">
        <MiniPlayer />
        <PlayerBar />
        <Tabs />
      </div>
      <NowPlaying />
      {videoMode && <Suspense fallback={null}><VideoSheet /></Suspense>}
      <UpdateToast />
    </BrowserRouter>
  )
}
