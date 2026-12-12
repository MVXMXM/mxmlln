/**
 * Convert catalog face GIFs → looped webm + mp4 + poster.webp (Bangkok-style).
 * Usage: node scripts/convert-gif-videos.mjs
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG = path.join(ROOT, 'content/folio/catalog.ts')
const PUBLIC = path.join(ROOT, 'public')

function catalogGifFaces() {
  const text = fs.readFileSync(CATALOG, 'utf8')
  const faces = []
  for (const match of text.matchAll(/kind:\s*'image',\s*src:\s*"([^"]+\.gif)"/gi)) {
    faces.push(match[1])
  }
  return [...new Set(faces)]
}

function publicFile(urlPath) {
  return path.join(PUBLIC, urlPath.replace(/^\//, ''))
}

function stemUrl(gifUrl) {
  return gifUrl.replace(/\.gif$/i, '')
}

function ffmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    stdio: ['ignore', 'inherit', 'inherit'],
  })
}

async function writePoster(gifFile, posterFile) {
  await sharp(gifFile, { animated: false, pages: 1 })
    .rotate()
    .webp({ quality: 82, effort: 4 })
    .toFile(posterFile)
}

async function convertGif(gifUrl) {
  const gifFile = publicFile(gifUrl)
  if (!fs.existsSync(gifFile)) {
    console.warn('missing', gifUrl)
    return false
  }
  const stem = stemUrl(gifUrl)
  const webmFile = publicFile(`${stem}.webm`)
  const mp4File = publicFile(`${stem}.mp4`)
  const posterFile = publicFile(`${stem}.poster.webp`)

  console.log('→', gifUrl)
  // Even dims + yuv420p — GIF/gbrap sources otherwise fail VP9/H.264.
  const vf = 'scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos,format=yuv420p'
  ffmpeg([
    '-i',
    gifFile,
    '-an',
    '-vf',
    vf,
    '-c:v',
    'libvpx-vp9',
    '-b:v',
    '0',
    '-crf',
    '34',
    '-row-mt',
    '1',
    '-auto-alt-ref',
    '0',
    webmFile,
  ])
  ffmpeg([
    '-i',
    gifFile,
    '-an',
    '-vf',
    vf,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-crf',
    '23',
    '-preset',
    'medium',
    mp4File,
  ])
  await writePoster(gifFile, posterFile)

  const sizes = [gifFile, webmFile, mp4File, posterFile].map((file) => ({
    name: path.basename(file),
    kb: (fs.statSync(file).size / 1024).toFixed(0),
  }))
  console.log('  ', sizes.map((s) => `${s.name} ${s.kb}KB`).join(' · '))
  return true
}

async function main() {
  const faces = catalogGifFaces()
  let ok = 0
  for (const face of faces) {
    if (await convertGif(face)) ok += 1
  }
  console.log(`\nconverted ${ok}/${faces.length}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
