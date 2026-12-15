import { NextRequest, NextResponse } from 'next/server'
import { folioCatalogCompact, getFolioCard } from '@/content/folio/catalog'

export const runtime = 'nodejs'

const MODEL = 'gpt-6-luna'
const MAX_CARDS = 6
const MIN_PROBABILITY = 0.42

type PredicateAnswer = {
  type?: string
  name?: string
  probability?: number
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const query = typeof body?.query === 'string' ? body.query.trim() : ''
  if (!query) {
    return NextResponse.json({ error: 'Missing query' }, { status: 400 })
  }

  const key = process.env.OPENAI_API_KEY
  if (!key) {
    return NextResponse.json({ error: 'Missing OPENAI_API_KEY' }, { status: 500 })
  }

  const cards = folioCatalogCompact()
  const questions = cards.map((card) => ({
    type: 'predicate' as const,
    name: card.id,
    instructions: `Does portfolio card "${card.id}" answer or strongly relate to the user's request? Use that card's header, description, and tags in the cards JSON.`,
  }))

  try {
    const res = await fetch('https://api.openai.com/v1/decisions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        input: [
          {
            role: 'user',
            content: [
              {
                type: 'input_text',
                text: `User request:\n${query}`,
              },
              {
                type: 'input_json',
                data: { cards },
              },
            ],
          },
        ],
        questions,
      }),
    })

    const data = (await res.json().catch(() => ({}))) as {
      answers?: PredicateAnswer[]
      error?: { message?: string }
    }
    if (!res.ok) {
      console.error('system1 decisions', res.status, data)
      return NextResponse.json(
        { error: data.error?.message ?? 'Decisions request failed' },
        { status: 502 },
      )
    }

    const ranked = (data.answers ?? [])
      .filter(
        (answer): answer is PredicateAnswer & { name: string; probability: number } =>
          answer.type === 'predicate' &&
          typeof answer.name === 'string' &&
          typeof answer.probability === 'number',
      )
      .sort((a, b) => b.probability - a.probability)

    const cardIds = ranked
      .filter((answer) => answer.probability >= MIN_PROBABILITY)
      .slice(0, MAX_CARDS)
      .map((answer) => answer.name)
      .filter((id) => Boolean(getFolioCard(id)))

    return NextResponse.json({ cardIds })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Failed to select cards' }, { status: 500 })
  }
}
