import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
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
import SpeakerPage from './pages/Speaker'
import Library from './pages/Library'
import Search from './pages/Search'
import Journal from './pages/Journal'
import { useNotes } from './store/notes'
import { useLibrary } from './store/library'
import Settings from './pages/Settings'
import Donate from './pages/Donate'

const VideoSheet = lazy(() => import('./components/VideoSheet'))

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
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
        <h1 className="serif brand">Qalam <em>Cast</em></h1>
        {status === 'error' ? (
          <><p className="muted">Couldn’t load the class catalog. Check your connection.</p><button className="btn-primary" onClick={load}>Try again</button></>
        ) : <div className="loader" aria-label="Loading" />}
      </div>
    )
  }

  return (
    <BrowserRouter>
      <ScrollTop />
      <Sidebar />
      <main className="app">
        {status === 'offline' && <div className="offline-note">Offline: showing your saved catalog</div>}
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
