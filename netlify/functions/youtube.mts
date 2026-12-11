import type { Config } from '@netlify/functions'
import { readCached, syncAndSave, ytEnv, YT_TTL_MS } from '../lib/ytstore'

// YouTube catalog: playlists → items → video details, classified on the client by shared/merge.ts.
// Served from Netlify Blobs (refreshed every 6h by youtube-sync); CDN-cached for 6h.
// Without YT_API_KEY it returns { disabled: true } and the app behaves exactly like v0.2.
export default async () => {
  const env = ytEnv()
  if (!env) return Response.json({ disabled: true, generatedAt: new Date().toISOString(), videos: [], errors: [] }, { headers: { 'cache-control': 'public, max-age=300' } })
  let { catalog } = await readCached()
  const stale = !catalog || Date.now() - new Date(catalog.generatedAt).getTime() > YT_TTL_MS
  if (stale) {
    try { catalog = await syncAndSave(env) } catch (e) { if (!catalog) return Response.json({ error: (e as Error).message }, { status: 502, headers: { 'cache-control': 'no-store' } }) }
  }
  return Response.json(catalog, {
    headers: {
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': 'public, durable, s-maxage=21600, stale-while-revalidate=86400',
    },
  })
}

export const config: Config = { path: '/api/youtube' }
