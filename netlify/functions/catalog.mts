import type { Config } from '@netlify/functions'
import { fetchCatalog } from '../../shared/build'

// Live catalog: fetches the 5 official podcast feeds and classifies episodes into series.
// Cached on Netlify's CDN for 30 minutes (new episodes appear within ~30 min), served stale for a day if feeds fail.
export default async () => {
  const catalog = await fetchCatalog()
  if (!catalog.episodes.length) {
    return Response.json({ error: 'All feeds failed', errors: catalog.errors }, { status: 502, headers: { 'cache-control': 'no-store' } })
  }
  return Response.json(catalog, {
    headers: {
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': 'public, durable, s-maxage=1800, stale-while-revalidate=86400',
    },
  })
}

export const config: Config = { path: '/api/catalog' }
