/**
 * Convert GIFs → looped webm + mp4 + poster.webp.
 *
 *   node scripts/convert-gif-videos.mjs          catalog face GIFs
 *   node scripts/convert-gif-videos.mjs --blog   GIFs referenced by articles
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG = path.join(ROOT, 'content/folio/catalog.ts')
const WRITING = path.join(ROOT, 'content/folio/writing')
const PUBLIC = path.join(ROOT, 'public')

function catalogGifFaces() {
  const text = fs.readFileSync(CATALOG, 'utf8')
  const faces = []
  for (const match of text.matchAll(/kind:\s*'image',\s*src:\s*"([^"]+\.gif)"/gi)) {
    faces.push(match[1])
  }
  return [...new Set(faces)]
}

function blogGifUrls() {
  const urls = []
  for (const name of fs.readdirSync(WRITING)) {
    if (!name.endsWith('.mdx')) continue
    const text = fs.readFileSync(path.join(WRITING, name), 'utf8')
    for (const match of text.matchAll(/\((\/blog\/[^)\s"]+\.gif)\)/g)) urls.push(match[1])
    for (const match of text.matchAll(/src="(\/blog\/[^"]+\.gif)"/g)) urls.push(match[1])
  }
  return [...new Set(urls)]
}

function publicFile(urlPath) {
  return path.join(PUBLIC, urlPath.replace(/^\//, ''))
}

function stemUrl(gifUrl) {
  return gifUrl.replace(/\.gif$/i, '')
}

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
      stdio: ['ignore', 'inherit', 'inherit'],
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exited ${code}`))
    })
  })
}

async function writePoster(gifFile, posterFile) {
  const frame = path.join(os.tmpdir(), `gif-frame-${process.pid}-${path.basename(gifFile)}.png`)
  try {
    await ffmpeg(['-i', gifFile, '-frames:v', '1', frame])
    await sharp(frame).rotate().webp({ quality: 82, effort: 4 }).toFile(posterFile)
  } finally {
    fs.rmSync(frame, { force: true })
  }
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
  await ffmpeg([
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
  await ffmpeg([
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

async function pool(items, limit, fn) {
  const queue = [...items]
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) {
      const item = queue.shift()
      await fn(item)
    }
  })
  await Promise.all(workers)
}

async function main() {
  const blog = process.argv.includes('--blog')
  const faces = blog ? blogGifUrls() : catalogGifFaces()
  let ok = 0
  await pool(faces, blog ? 2 : 1, async (face) => {
    if (await convertGif(face)) ok += 1
  })
  console.log(`\nconverted ${ok}/${faces.length}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
