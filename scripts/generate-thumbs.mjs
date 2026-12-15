/**
 * Build *.thumb.webp stills for every catalog card face.
 * Long edge 400px — on-stage paint for piles, orb, carousel, About.
 *
 * Usage: node scripts/generate-thumbs.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG = path.join(ROOT, 'content/folio/catalog.ts')
const PUBLIC = path.join(ROOT, 'public')
const LONG_EDGE = 400
const WEBP_QUALITY = 78

/** On-stage thumb path for a media/poster/full src. */
export function thumbPath(src) {
  const clean = src.replace(/^\.\//, '/').replace(/^\//, '/')
  if (/\.thumb\.webp$/i.test(clean)) return clean
  if (/\.full\.webp$/i.test(clean)) return clean.replace(/\.full\.webp$/i, '.thumb.webp')
  if (/\.poster\.webp$/i.test(clean)) return clean.replace(/\.poster\.webp$/i, '.thumb.webp')
  return clean.replace(/\.(webp|png|jpe?g|gif|avif)$/i, '.thumb.webp')
}

function publicFile(urlPath) {
  return path.join(PUBLIC, urlPath.replace(/^\//, ''))
}

function catalogFaceSrcs() {
  const text = fs.readFileSync(CATALOG, 'utf8')
  const faces = new Set()
  for (const match of text.matchAll(/poster:\s*"([^"]+)"/g)) faces.add(match[1])
  for (const match of text.matchAll(/kind:\s*'video',\s*src:\s*"([^"]+)"/g)) {
    const src = match[1]
    if (/\.webm$/i.test(src)) faces.add(src.replace(/\.webm$/i, '.poster.webp'))
  }
  for (const match of text.matchAll(/kind:\s*'image',\s*src:\s*"([^"]+)"/g)) {
    faces.add(match[1])
  }
  return [...faces].filter((src) => src.startsWith('/assets/') || src.startsWith('/blog/'))
}

function pickSource(faceSrc) {
  const candidates = []
  if (/\.poster\.webp$/i.test(faceSrc) || /\.full\.webp$/i.test(faceSrc)) {
    candidates.push(faceSrc)
  } else {
    const stem = faceSrc.replace(/\.(webp|png|jpe?g|gif|avif)$/i, '')
    candidates.push(
      `${stem}.full.webp`,
      `${stem}.poster.webp`,
      faceSrc,
      `${stem}.webp`,
      `${stem}.jpeg`,
      `${stem}.jpg`,
      `${stem}.png`,
      `${stem}.gif`,
    )
  }
  for (const candidate of candidates) {
    const file = publicFile(candidate)
    if (fs.existsSync(file)) return { url: candidate, file }
  }
  return null
}

async function writeThumb(sourceFile, outFile) {
  await fs.promises.mkdir(path.dirname(outFile), { recursive: true })
  await sharp(sourceFile, { animated: false, pages: 1 })
    .rotate()
    .resize({
      width: LONG_EDGE,
      height: LONG_EDGE,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: WEBP_QUALITY, effort: 4 })
    .toFile(outFile)
}

async function main() {
  const faces = catalogFaceSrcs()
  let wrote = 0
  let skipped = 0
  let missing = 0
  let bytesIn = 0
  let bytesOut = 0

  for (const face of faces) {
    const outUrl = thumbPath(face)
    const outFile = publicFile(outUrl)
    const source = pickSource(face)
    if (!source) {
      missing += 1
      console.warn('missing source', face)
      continue
    }
    if (path.resolve(source.file) === path.resolve(outFile)) {
      skipped += 1
      continue
    }
    await writeThumb(source.file, outFile)
    const inSize = fs.statSync(source.file).size
    const outSize = fs.statSync(outFile).size
    bytesIn += inSize
    bytesOut += outSize
    wrote += 1
    console.log(
      `${(outSize / 1024).toFixed(1)}KB ← ${(inSize / 1024).toFixed(1)}KB  ${outUrl}`,
    )
  }

  console.log(
    `\nwrote ${wrote}, skipped ${skipped}, missing ${missing}; ${(bytesIn / 1024 / 1024).toFixed(1)}MB → ${(bytesOut / 1024 / 1024).toFixed(1)}MB`,
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
