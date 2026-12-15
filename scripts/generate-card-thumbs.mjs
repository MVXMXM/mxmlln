/**
 * Build *.card.webp stills for catalog image faces that still point at
 * full-size jpeg/png/webp sources. Long edge 800px — matches existing
 * hand-made *.card.webp faces.
 *
 * Usage: node scripts/generate-card-thumbs.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG = path.join(ROOT, 'content/folio/catalog.ts')
const PUBLIC = path.join(ROOT, 'public')
const LONG_EDGE = 800
const WEBP_QUALITY = 78

function publicFile(urlPath) {
  return path.join(PUBLIC, urlPath.replace(/^\//, ''))
}

function cardThumbPath(src) {
  const clean = src.replace(/^\.\//, '/').replace(/^\//, '/')
  if (/\.card\.webp$/i.test(clean)) return clean
  return clean.replace(/\.(webp|png|jpe?g|gif|avif)$/i, '.card.webp')
}

function catalogImageSrcs() {
  const text = fs.readFileSync(CATALOG, 'utf8')
  const faces = []
  for (const match of text.matchAll(/kind:\s*'image',\s*src:\s*"([^"]+)"/g)) {
    faces.push(match[1])
  }
  return faces.filter((src) => src.startsWith('/assets/') || src.startsWith('/blog/'))
}

async function writeCardThumb(sourceFile, outFile) {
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
  const faces = catalogImageSrcs()
  let wrote = 0
  let skipped = 0
  let missing = 0
  let bytesIn = 0
  let bytesOut = 0
  const mapping = []

  for (const face of faces) {
    const outUrl = cardThumbPath(face)
    const outFile = publicFile(outUrl)
    if (/\.card\.webp$/i.test(face)) {
      skipped += 1
      continue
    }
    const sourceFile = publicFile(face)
    if (!fs.existsSync(sourceFile)) {
      missing += 1
      console.warn('missing source', face)
      continue
    }
    await writeCardThumb(sourceFile, outFile)
    const inSize = fs.statSync(sourceFile).size
    const outSize = fs.statSync(outFile).size
    bytesIn += inSize
    bytesOut += outSize
    wrote += 1
    mapping.push([face, outUrl])
    console.log(
      `${(outSize / 1024).toFixed(1)}KB ← ${(inSize / 1024).toFixed(1)}KB  ${outUrl}`,
    )
  }

  console.log(
    `\nwrote ${wrote}, skipped ${skipped}, missing ${missing}; ${(bytesIn / 1024 / 1024).toFixed(1)}MB → ${(bytesOut / 1024 / 1024).toFixed(1)}MB`,
  )

  if (mapping.length) {
    console.log('\nCatalog replacements:')
    for (const [from, to] of mapping) {
      console.log(`  "${from}" → "${to}"`)
    }
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
