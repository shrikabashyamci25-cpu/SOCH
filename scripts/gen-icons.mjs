// Generates the PNG app icons from src/assets/logo.svg.  Run: npm run icons
import sharp from 'sharp'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const svg = readFileSync(`${root}src/assets/logo.svg`)
const BG = '#0A0A0A' // the logo's black tile, so padded icons have no visible border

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
await sharp(svg, { density: 512 }).resize(48, 48).png().toFile(`${root}public/favicon-48.png`)

/** favicon.ico with 16, 32 and 48 px PNG images inside (ICO allows embedded PNGs). */
async function writeIco(file, sizes) {
  const pngs = await Promise.all(sizes.map((n) => sharp(svg, { density: 512 }).resize(n, n).png().toBuffer()))
  const header = Buffer.alloc(6 + 16 * sizes.length)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(sizes.length, 4)
  let offset = header.length
  sizes.forEach((n, i) => {
    const e = 6 + 16 * i
    header.writeUInt8(n >= 256 ? 0 : n, e) // width
    header.writeUInt8(n >= 256 ? 0 : n, e + 1) // height
    header.writeUInt8(0, e + 2) // palette
    header.writeUInt8(0, e + 3) // reserved
    header.writeUInt16LE(1, e + 4) // colour planes
    header.writeUInt16LE(32, e + 6) // bits per pixel
    header.writeUInt32LE(pngs[i].length, e + 8)
    header.writeUInt32LE(offset, e + 12)
    offset += pngs[i].length
  })
  writeFileSync(`${root}public/${file}`, Buffer.concat([header, ...pngs]))
}
await writeIco('favicon.ico', [16, 32, 48])
await padded(180, 'apple-touch-icon.png', 0.06)
await padded(192, 'icon-192.png', 0.06)
await padded(512, 'icon-512.png', 0.06)
// Maskable: Android crops to a circle/squircle; keep the orb inside the 80% safe zone.
await padded(512, 'icon-maskable-512.png', 0.12)
console.log('icons written to public/')
