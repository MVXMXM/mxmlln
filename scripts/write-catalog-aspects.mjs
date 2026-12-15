/**
 * Measure catalog face assets and write media.aspect (width/height) into
 * content/folio/catalog.ts. Images use media.src; videos use poster
 * (or *.poster.webp beside the webm).
 *
 * Usage: node scripts/write-catalog-aspects.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG = path.join(ROOT, 'content/folio/catalog.ts')
const PUBLIC = path.join(ROOT, 'public')

function publicFile(urlPath) {
  return path.join(PUBLIC, urlPath.replace(/^\//, ''))
}

function formatAspect(width, height) {
  const ratio = width / Math.max(height, 1)
  if (!Number.isFinite(ratio) || ratio <= 0) return 1
  if (Math.abs(ratio - 1) < 0.005) return 1
  return Math.round(ratio * 1000) / 1000
}

async function measure(urlPath) {
  const file = publicFile(urlPath)
  if (!fs.existsSync(file)) throw new Error(`missing ${urlPath}`)
  const meta = await sharp(file, { animated: false, pages: 1 }).metadata()
  const width = meta.width ?? 0
  const height = meta.height ?? 0
  if (width < 1 || height < 1) throw new Error(`bad dimensions ${urlPath}`)
  return formatAspect(width, height)
}

function faceSrc(kind, src, poster) {
  if (kind === 'image') return src
  if (poster) return poster
  if (/\.webm$/i.test(src)) return src.replace(/\.webm$/i, '.poster.webp')
  throw new Error(`no face still for video ${src}`)
}

async function main() {
  let text = fs.readFileSync(CATALOG, 'utf8')

  if (!text.includes('aspect: number')) {
    text = text
      .replace(
        /\| \{ kind: 'image'; src: string(?:; aspect: number)? \}/,
        "| { kind: 'image'; src: string; aspect: number }",
      )
      .replace(
        /\| \{ kind: 'video'; src: string; poster\?: string(?:; aspect: number)? \}/,
        "| { kind: 'video'; src: string; poster?: string; aspect: number }",
      )
  }

  const pattern =
    /media:\s*\{(\s*kind:\s*'(image|video)',\s*src:\s*"([^"]+)"(?:,\s*poster:\s*"([^"]+)")?(?:,\s*aspect:\s*-?\d+(?:\.\d+)?)?\s*)\}/g

  const matches = [...text.matchAll(pattern)]
  if (!matches.length) throw new Error('no media blocks matched')

  let wrote = 0
  for (const match of matches.reverse()) {
    const [full, , kind, src, poster] = match
    const aspect = await measure(faceSrc(kind, src, poster))
    const posterPart = poster ? `, poster: "${poster}"` : ''
    const next =
      kind === 'video' && poster && /\n/.test(full)
        ? `media: {\n      kind: '${kind}',\n      src: "${src}",\n      poster: "${poster}",\n      aspect: ${aspect},\n    }`
        : `media: { kind: '${kind}', src: "${src}"${posterPart}, aspect: ${aspect} }`
    const start = match.index
    text = text.slice(0, start) + next + text.slice(start + full.length)
    wrote += 1
    console.log(`${aspect}\t${kind}\t${src}`)
  }

  // Preserve the one intentional multiline block if the flat rewrite collapsed it —
  // re-expand Abstraction if present as a single line is fine too.

  fs.writeFileSync(CATALOG, text)
  console.log(`\nwrote aspect on ${wrote} media blocks`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
