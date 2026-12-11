import type { Config } from '@netlify/functions'
import { syncAndSave, ytEnv } from '../lib/ytstore'

// Keeps the YouTube catalog in Netlify Blobs warm (about 1,600 quota units/day of 10,000).
export default async () => {
  const env = ytEnv(28000)
  if (!env) return
  const c = await syncAndSave(env)
  console.log(`youtube-sync: ${c.videos.length} videos`, c.errors.join(' | '))
}

export const config: Config = { schedule: '17 */6 * * *' }
