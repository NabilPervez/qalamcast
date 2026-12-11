import { create } from 'zustand'

interface UpdateState {
  needRefresh: boolean
  checking: boolean
  lastChecked: number | null
  registration: ServiceWorkerRegistration | null
  apply: (() => Promise<void>) | null
  check: () => Promise<void>
}

export const useUpdate = create<UpdateState>((set, get) => ({
  needRefresh: false,
  checking: false,
  lastChecked: null,
  registration: null,
  apply: null,
  check: async () => {
    const reg = get().registration
    if (!reg) return
    set({ checking: true })
    try { await reg.update() } catch { /* offline */ }
    // Give a found update a moment to install before reporting.
    setTimeout(() => set({ checking: false, lastChecked: Date.now() }), 1500)
  },
}))
