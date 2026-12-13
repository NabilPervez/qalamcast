import { readFileSync, existsSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// Public URL for canonical / Open Graph / sitemap. Override with VITE_SITE_URL (e.g. a custom domain).
process.env.VITE_SITE_URL ||= 'https://qalamcast.netlify.app'
const SITE = process.env.VITE_SITE_URL.replace(/\/$/, '')

const DESCRIPTION = 'Roots Community and Qalam Institute classes, series by series: resume anywhere, track every class, keep a journal.'

/** robots.txt + sitemap.xml (static screens + every series from the committed catalog snapshot). */
function seoFiles(): Plugin {
  return {
    name: 'qc-seo-files',
    apply: 'build',
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10)
      const urls: [string, string, string][] = [['/', 'daily', '1.0'], ['/browse', 'daily', '0.8'], ['/donate', 'monthly', '0.5']]
      const snap = 'data/catalog.json'
      if (existsSync(snap)) {
        try {
          const cat = JSON.parse(readFileSync(snap, 'utf8')) as { series: { id: string }[]; speakers: { id: string }[] }
          for (const s of cat.series) urls.push([`/series/${encodeURIComponent(s.id)}`, 'weekly', '0.7'])
          for (const s of cat.speakers) urls.push([`/speaker/${encodeURIComponent(s.id)}`, 'monthly', '0.4'])
        } catch { /* snapshot missing or malformed: static pages only */ }
      }
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map(([u, f, p]) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod><changefreq>${f}</changefreq><priority>${p}</priority></url>`)
        .join('\n')}\n</urlset>\n`
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: xml })
      // Personal screens (library, journal, settings) and the API have nothing to index.
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /library\nDisallow: /journal\nDisallow: /settings\nDisallow: /search\n\nSitemap: ${SITE}/sitemap.xml\n` })
    },
  }
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    seoFiles(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Qalam Cast',
        short_name: 'Qalam Cast',
        description: DESCRIPTION,
        lang: 'en',
        dir: 'ltr',
        start_url: '/?source=pwa',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        theme_color: '#16202E',
        background_color: '#16202E',
        categories: ['education', 'books', 'lifestyle'],
        launch_handler: { client_mode: ['navigate-existing', 'auto'] },
        icons: [
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Library', short_name: 'Library', description: 'In progress, to watch and favorites', url: '/library?source=shortcut', icons: [{ src: '/shortcut-library.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Journal', short_name: 'Journal', description: 'Your notes from every class', url: '/journal?source=shortcut', icons: [{ src: '/shortcut-journal.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'Browse series', short_name: 'Browse', url: '/browse?source=shortcut', icons: [{ src: '/shortcut-browse.png', sizes: '96x96', type: 'image/png' }] },
        ],
        screenshots: [
          { src: '/screenshots/home-phone.png', sizes: '750x1624', type: 'image/png', form_factor: 'narrow', label: 'Home: continue listening and new classes' },
          { src: '/screenshots/series-phone.png', sizes: '750x1624', type: 'image/png', form_factor: 'narrow', label: 'A series with every class in order' },
          { src: '/screenshots/player-phone.png', sizes: '750x1624', type: 'image/png', form_factor: 'narrow', label: 'Now Playing with notes' },
          { src: '/screenshots/home-wide.png', sizes: '1280x800', type: 'image/png', form_factor: 'wide', label: 'Desktop layout with sidebar and player bar' },
        ],
      },
      workbox: {
        // Fonts are self-hosted now, so precache them with the app shell for a fully offline first paint.
        // Only the Latin font subsets are precached; other scripts are fetched (and cached) on first use.
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}', 'assets/*-latin-*.woff2', 'icon-*.png', 'apple-touch-icon.png', 'favicon-32.png', 'shortcut-*.png'],
        globIgnores: ['og.png', 'screenshots/**'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/(robots\.txt|sitemap\.xml|og\.png)$/],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname === '/api/catalog', handler: 'NetworkFirst', options: { cacheName: 'catalog', networkTimeoutSeconds: 6, expiration: { maxEntries: 2 } } },
          { urlPattern: ({ request, url }) => request.destination === 'font' && url.origin === self.location.origin, handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 30, maxAgeSeconds: 31536000 } } },
          { urlPattern: ({ request, url }) => request.destination === 'image' && url.origin !== self.location.origin, handler: 'CacheFirst', options: { cacheName: 'art', expiration: { maxEntries: 120, maxAgeSeconds: 2592000 }, cacheableResponse: { statuses: [0, 200] } } },
        ],
      },
    }),
  ],
})
