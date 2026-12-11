import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useUpdate } from '../store/update'

export function UpdateToast() {
  const [dismissed, setDismissed] = useState(false)
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return
      useUpdate.setState({ registration: reg })
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000)
    },
  })
  useEffect(() => { useUpdate.setState({ needRefresh, apply: () => updateServiceWorker(true) }) }, [needRefresh, updateServiceWorker])
  if (!needRefresh || dismissed) return null
  return (
    <div className="toast" role="status">
      <span>A new version of Qalam Cast is ready.</span>
      <button className="pill active" onClick={() => updateServiceWorker(true)}>Update</button>
      <button className="pill" onClick={() => setDismissed(true)}>Later</button>
    </div>
  )
}
