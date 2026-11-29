// Generates the PNG app icons from src/assets/logo.svg.  Run: npm run icons
import sharp from 'sharp'
import { readFileSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const svg = readFileSync(`${root}src/assets/logo.svg`)
const BG = '#fff8f5' // app surface colour

copyFileSync(`${root}src/assets/logo.svg`, `${root}public/favicon.svg`)

/** Logo on a square background with padding (home-screen / touch icons look better padded). */
async function padded(size, file, padRatio) {
  const inner = Math.round(size * (1 - padRatio * 2))
  const logo = await sharp(svg, { density: 1024 }).resize(inner, inner).png().toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: logo, gravity: 'center' }])
    .png()
    .toFile(`${root}public/${file}`)
}

await sharp(svg, { density: 512 }).resize(32, 32).png().toFile(`${root}public/favicon-32.png`)
await padded(180, 'apple-touch-icon.png', 0.12)
await padded(192, 'icon-192.png', 0.12)
await padded(512, 'icon-512.png', 0.12)
console.log('icons written to public/')
