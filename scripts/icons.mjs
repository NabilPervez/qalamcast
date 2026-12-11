// Renders PWA icons from public/favicon.svg. Run: node scripts/icons.mjs
import sharp from 'sharp'
const svg = 'public/favicon.svg'
await sharp(svg).resize(192).png().toFile('public/icon-192.png')
await sharp(svg).resize(512).png().toFile('public/icon-512.png')
await sharp(svg).resize(180).png().toFile('public/apple-touch-icon.png')
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#16202E' } })
  .composite([{ input: await sharp(svg).resize(400).png().toBuffer(), gravity: 'center' }]).png().toFile('public/icon-maskable-512.png')
console.log('icons done')
