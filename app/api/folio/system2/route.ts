import { generateObject } from 'ai'
import { openai } from '@ai-sdk/openai'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getFolioCard, type FolioCard } from '@/content/folio/catalog'
import { folioSystem2Prompt } from '@/content/prompts/folio-system2'

export const runtime = 'nodejs'

const blurbSchema = z.object({
  blurb: z.string(),
})

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const query = typeof body?.query === 'string' ? body.query.trim() : ''
  const detailView =
    body?.detailView === 'article' || body?.detailView === 'about' || body?.detailView === 'collage'
      ? body.detailView
      : undefined
  const rawIds = Array.isArray(body?.cardIds) ? body.cardIds : []
  const cardIds = rawIds
    .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
    .slice(0, 6)

  if (!query) {
    return NextResponse.json({ error: 'Missing query' }, { status: 400 })
  }

  const shortlist: Array<{
    id: string
    header: string
    description: string
    badge: string
    pile: FolioCard['pile']
  }> = []
  for (const id of cardIds) {
    const card = getFolioCard(id)
    if (!card) continue
    shortlist.push({
      id: card.id,
      header: card.header,
      description: card.description ?? card.title,
      badge: card.badge,
      pile: card.pile,
    })
  }

  try {
    const { object } = await generateObject({
      model: openai('gpt-5.4-mini'),
      schema: blurbSchema,
      system: folioSystem2Prompt,
      prompt: [
        `User request:\n${query}`,
        '',
        detailView ? `Detail view: ${detailView}.` : '',
        shortlist.length
          ? `Selected works (JSON):\n${JSON.stringify(shortlist)}`
          : 'Selected works: none.',
      ]
        .filter(Boolean)
        .join('\n'),
      providerOptions: {
        openai: { reasoningEffort: 'none' },
      },
    })

    return NextResponse.json({ blurb: object.blurb })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Failed to generate blurb' }, { status: 500 })
  }
}
