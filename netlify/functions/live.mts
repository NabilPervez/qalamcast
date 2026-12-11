import type { Config } from '@netlify/functions'
import { getStore } from '@netlify/blobs'
import { checkLive, resolveChannels } from '../../shared/youtube'
import { readCached, ytEnv } from '../lib/ytstore'

// Live check: channel RSS (free) + one videos.list call (1 unit). CDN-cached for 2 minutes (~720 units/day).
export default async () => {
  const env = ytEnv(8000)
  if (!env) return Response.json({ disabled: true, generatedAt: new Date().toISOString(), videos: [], errors: [] }, { headers: { 'cache-control': 'public, max-age=300' } })
  let { channels } = await readCached()
  if (!channels.length) {
    const r = await resolveChannels(env)
    channels = r.channels
    if (channels.length) await getStore('youtube').setJSON('channels', channels).catch(() => {})
  }
  const live = await checkLive(env, channels)
  return Response.json(live, {
    headers: {
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': 'public, durable, s-maxage=120, stale-while-revalidate=600',
    },
  })
}

export const config: Config = { path: '/api/live' }
