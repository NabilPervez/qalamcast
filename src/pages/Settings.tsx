import { useRef, useState } from 'react'
import { useCatalog } from '../store/catalog'
import { useProgress } from '../store/progress'
import { PageHeader, SerifTitle, useTitle } from '../components/ui'
import { SUPPORT } from '../lib'
import { useUpdate } from '../store/update'
import { useNotes } from '../store/notes'
import { useLibrary } from '../store/library'
import { useYouTube, YT_ENABLED } from '../store/youtube'

export default function Settings() {
  useTitle('Settings')
  const { settings, updateSettings, progress, importAll } = useProgress()
  const { catalog } = useCatalog((s) => s.data!)
  const source = useCatalog((s) => s.source)
  const { refresh, refreshing, fetchedAt } = useCatalog()
  const upd = useUpdate()
  const { yt, ytAt } = useYouTube()
  const programs = useCatalog((s) => s.data!.catalog.programs)
  const videoCount = catalog.episodes.filter((e) => e.video).length
  const [epMsg, setEpMsg] = useState('')
  const checkEpisodes = async () => {
    const r = await refresh()
    setEpMsg(r === null ? 'Couldn’t reach the feeds. Try again when online.' : r.added ? `${r.added} new episode${r.added > 1 ? 's' : ''} added.` : 'You’re up to date.')
  }
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ app: 'qalam-cast', exportedAt: new Date().toISOString(), progress, settings, notes: useNotes.getState().notes, noteTags: useNotes.getState().customTags, library: { episodes: useLibrary.getState().episodes, series: useLibrary.getState().series } }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `qalam-cast-progress-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    // Revoking right away cancels the download in Safari.
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const importData = async (f: File) => {
    try {
      const json = JSON.parse(await f.text())
      if (json.app !== 'qalam-cast') throw new Error()
      importAll(json)
      const nNotes = useNotes.getState().importAll(json.notes)
      for (const t of Array.isArray(json.noteTags) ? json.noteTags : []) useNotes.getState().addTag(String(t))
      const nLib = useLibrary.getState().importAll(json.library)
      setMsg(`Imported ${Object.keys(json.progress ?? {}).length} episodes of progress${nNotes ? `, ${nNotes} notes` : ''}${nLib ? `, ${nLib} library marks` : ''}.`)
    } catch { setMsg('That file is not a Qalam Cast backup.') }
  }

  return (
    <div className="page">
      <PageHeader back />
      <SerifTitle text="Settings" as="h1" className="brand" />
      <div className="settings">
        <label className="setting"><span>Skip back</span>
          <select value={settings.skipBack} onChange={(e) => updateSettings({ skipBack: Number(e.target.value) })}>{[5, 10, 15, 30].map((n) => <option key={n} value={n}>{n}s</option>)}</select>
        </label>
        <label className="setting"><span>Skip forward</span>
          <select value={settings.skipFwd} onChange={(e) => updateSettings({ skipFwd: Number(e.target.value) })}>{[10, 15, 30, 45, 60].map((n) => <option key={n} value={n}>{n}s</option>)}</select>
        </label>
        <label className="setting"><span>Default speed</span>
          <select value={settings.speed} onChange={(e) => updateSettings({ speed: Number(e.target.value) })}>{[0.75, 1, 1.25, 1.5, 1.75, 2].map((n) => <option key={n} value={n}>{n}×</option>)}</select>
        </label>
        <label className="setting"><span>Pause while writing a note</span>
          <input type="checkbox" checked={settings.pauseOnNote} onChange={(e) => updateSettings({ pauseOnNote: e.target.checked })} />
        </label>
        <label className="setting"><span>Autoplay next class</span>
          <input type="checkbox" checked={settings.autoplayNext} onChange={(e) => updateSettings({ autoplayNext: e.target.checked })} />
        </label>
      </div>

      {YT_ENABLED && (
        <>
          <h3 className="eyebrow settings-h">Sources</h3>
          <div className="settings">
            <label className="setting"><span>Include YouTube-only videos<br /><span className="muted small">Classes and stream replays with no podcast audio yet</span></span>
              <input type="checkbox" checked={settings.includeVideoOnly} onChange={(e) => updateSettings({ includeVideoOnly: e.target.checked })} />
            </label>
            <label className="setting"><span>Show Shorts and clips<br /><span className="muted small">Videos under 3 minutes</span></span>
              <input type="checkbox" checked={settings.showShorts} onChange={(e) => updateSettings({ showShorts: e.target.checked })} />
            </label>
            <div className="setting col">
              <span>Prefer video when available<br /><span className="muted small">Per program. Video stops when the app is hidden; audio keeps playing on the lock screen.</span></span>
              <div className="pill-row">
                {programs.map((p) => (
                  <button key={p.id} className={`pill ${settings.preferVideo[p.id] ? 'active' : ''}`} onClick={() => updateSettings({ preferVideo: { ...settings.preferVideo, [p.id]: !settings.preferVideo[p.id] } })}>{p.title}</button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      <h3 className="eyebrow settings-h">Updates</h3>
      <div className="settings">
        <div className="setting">
          <span>App version {__APP_VERSION__}<br /><span className="muted small">{upd.needRefresh ? 'A new version is ready' : upd.lastChecked ? 'You have the latest version' : 'Checks automatically every hour'}</span></span>
          {upd.needRefresh
            ? <button className="pill active" onClick={() => upd.apply?.()}>Update now</button>
            : <button className="pill" onClick={upd.check} disabled={upd.checking || !upd.registration}>{upd.checking ? 'Checking…' : 'Check'}</button>}
        </div>
        <div className="setting">
          <span>Episodes<br /><span className="muted small">{epMsg || `Updated ${new Date(fetchedAt ?? catalog.generatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`}</span></span>
          <button className="pill" onClick={checkEpisodes} disabled={refreshing}>{refreshing ? 'Checking…' : 'Refresh'}</button>
        </div>
        {YT_ENABLED && (
          <div className="setting">
            <span>Videos<br /><span className="muted small">{yt ? `${videoCount} classes with video · updated ${new Date(ytAt ?? yt.generatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : 'YouTube not connected yet'}</span></span>
          </div>
        )}
      </div>

      <h3 className="eyebrow settings-h">Backup</h3>
      <div className="settings">
        <button className="setting" onClick={exportData}><span>Export backup</span><span className="muted small">{Object.keys(progress).length} episodes</span></button>
        <button className="setting" onClick={() => file.current?.click()}><span>Import progress</span><span className="muted small">.json</span></button>
        <input ref={file} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
      </div>
      {msg && <p className="muted small">{msg}</p>}

      <h3 className="eyebrow settings-h">About</h3>
      <div className="about muted small">
        <p>Qalam Cast is a personal listening app for classes from <b>Roots Community</b> and <b>Qalam Institute</b>. All audio streams directly from their official podcast feeds. Nothing is re-hosted.</p>
        <p><a href={SUPPORT.roots} target="_blank" rel="noreferrer">Support Roots ↗</a> · <a href={SUPPORT.qalam} target="_blank" rel="noreferrer">Support Qalam ↗</a></p>
        <p>Catalog: {catalog.episodes.length} classes in {catalog.series.length} series · updated {new Date(catalog.generatedAt).toLocaleString()} · source: {source}</p>
        {catalog.errors.length > 0 && <p>Feed issues: {catalog.errors.join('; ')}</p>}
        {yt && yt.errors.length > 0 && <p>YouTube: {yt.errors.join('; ')}</p>}
        <p>Videos play in YouTube's own player and are never downloaded.</p>
      </div>
    </div>
  )
}
