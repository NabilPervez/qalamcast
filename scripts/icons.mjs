// Renders PWA icons from public/favicon.svg, plus favicon-32 and the manifest shortcut icons.
// Run: node scripts/icons.mjs
import sharp from 'sharp'
const svg = 'public/favicon.svg'
await sharp(svg).resize(192).png().toFile('public/icon-192.png')
await sharp(svg).resize(512).png().toFile('public/icon-512.png')
await sharp(svg).resize(180).png().toFile('public/apple-touch-icon.png')
await sharp(svg).resize(32).png().toFile('public/favicon-32.png')
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#16202E' } })
  .composite([{ input: await sharp(svg).resize(400).png().toBuffer(), gravity: 'center' }]).png().toFile('public/icon-maskable-512.png')

// Shortcut icons: the app's own line glyphs on an ink tile with the ember accent.
const glyphs = {
  library: '<path d="M5 4h3v16H5zM10.5 4h3v16h-3zM16 5l3-.8 3.6 15-3 .8z" fill="#F4EDE3"/>',
  journal: '<path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6z" fill="none" stroke="#F4EDE3" stroke-width="2" stroke-linejoin="round"/><path d="M9.5 8.5h5.5M9.5 12h5.5" stroke="#E46B2E" stroke-width="2" stroke-linecap="round"/>',
  browse: '<rect x="4" y="4" width="7" height="7" rx="1.5" fill="#F4EDE3"/><rect x="13" y="4" width="7" height="7" rx="1.5" fill="#E46B2E"/><rect x="4" y="13" width="7" height="7" rx="1.5" fill="#F4EDE3"/><rect x="13" y="13" width="7" height="7" rx="1.5" fill="#F4EDE3"/>',
}
for (const [name, g] of Object.entries(glyphs)) {
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="22" fill="#16202E"/><g transform="translate(24 24) scale(2)">${g}</g></svg>`
  await sharp(Buffer.from(tile)).png().toFile(`public/shortcut-${name}.png`)
}
console.log('icons done')
