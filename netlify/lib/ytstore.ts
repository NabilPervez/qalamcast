// Server-side store for YouTube sync results (Netlify Blobs). Used by the youtube, youtube-sync and live functions.
import { getStore } from '@netlify/blobs'
import { syncYouTube, type ResolvedChannel, type YtEnv } from '../../shared/youtube'
import type { YtCatalog } from '../../shared/types'

export const YT_TTL_MS = 6 * 3600e3

export function ytEnv(deadlineMs = 22000): YtEnv | null {
  const key = process.env.YT_API_KEY
  if (!key) return null
  return { key, referer: process.env.YT_REFERER ?? process.env.URL ?? 'https://qalamcast.netlify.app', deadline: Date.now() + deadlineMs }
}

const store = () => getStore('youtube')

export async function readCached(): Promise<{ catalog: YtCatalog | null; channels: ResolvedChannel[] }> {
  try {
    const s = store()
    const [catalog, channels] = await Promise.all([s.get('catalog', { type: 'json' }), s.get('channels', { type: 'json' })])
    return { catalog: (catalog as YtCatalog) ?? null, channels: (channels as ResolvedChannel[]) ?? [] }
  } catch { return { catalog: null, channels: [] } }
}

/** Run a full sync and save it. Keeps the previous catalog if the new one came back empty. */
export async function syncAndSave(env: YtEnv): Promise<YtCatalog> {
  const prev = await readCached()
  const { catalog, channels } = await syncYouTube(env, prev.channels)
  const s = store()
  if (channels.length) await s.setJSON('channels', channels).catch(() => {})
  if (catalog.videos.length || !prev.catalog) {
    await s.setJSON('catalog', catalog).catch(() => {})
    return catalog
  }
  return { ...prev.catalog, errors: [...catalog.errors, 'kept previous sync'] }
}
