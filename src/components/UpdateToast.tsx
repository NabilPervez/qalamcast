import { useRegisterSW } from 'virtual:pwa-register/react'

export function UpdateToast() {
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) { if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000) },
  })
  if (!needRefresh) return null
  return (
    <div className="toast" role="status">
      <span>A new version of Qalam Cast is ready.</span>
      <button className="pill active" onClick={() => updateServiceWorker(true)}>Refresh</button>
      <button className="pill" onClick={() => setNeedRefresh(false)}>Later</button>
    </div>
  )
}
