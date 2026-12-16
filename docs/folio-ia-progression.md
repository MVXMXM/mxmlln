# Folio IA progression

Roadmap from today’s System 1 → System 2 chat path toward [`information-architecture.md`](./information-architecture.md). Span across PRs; check workstreams off as they land. The IA doc stays the target behavior; this file tracks the gap and order of work. Evals for each slice: [`design-agent-evals-plan.md`](./design-agent-evals-plan.md).

**Overview:** Collapse today’s select→blurb→carousel into named IA tools, then add context, intent clarity / clarify, and detail-view resolution without rebuilding the assistant in one shot.

## Where we are vs the IA

Today’s path is a **collapsed subset** of the IA flowchart: always search all work → select ids → write blurb → always show a collage-like carousel (or miss / conversational empty).

```mermaid
flowchart LR
  Prompt[User prompt] --> S1[SelectArtifacts approx]
  S1 -->|ids| S2[WriteBlurb]
  S2 --> Collage[Carousel always]
  S1 -->|empty| S2empty[WriteBlurb empty ok]
  S2empty -->|blurb| ChatOnly[Hello contact reply]
  S2empty -->|no blurb| Miss[Sorry miss]
```

| IA tool | Today | Gap |
| --- | --- | --- |
| AssessContextRelevance | Missing — no on-screen `context` in the request | Always `all-work` |
| AssessIntentClarity | Missing | Unclear asks still force Select or miss |
| ClarifyIntent | Missing | No follow-up question turn |
| SelectArtifacts | [`app/api/folio/system1/route.ts`](../app/api/folio/system1/route.ts) ≈ this | Rename/contract; empty is interim chat/miss, IA says error for now |
| ResolveDetailView | Missing — HomeDock always `revealSessionCardIds` | See [`ia-resolve-detail-view.md`](./ia-resolve-detail-view.md) |
| WriteBlurb | [`app/api/folio/system2/route.ts`](../app/api/folio/system2/route.ts) | No `detailView`; prompt still persona+contact, not view-aware. Reply lives in HomeDock on `/` only — see [`ia-resolve-detail-view.md`](./ia-resolve-detail-view.md) |

Catalog vs IA artifact attrs ([`content/folio/catalog.ts`](../content/folio/catalog.ts)): have `id`, `description`, `media`, `action`, pile/badge. Missing for retrieval quality: `date`, `discipline`, `client`, `project`, `role`, `themes`.

Hello/contact is a **deliberate interim lane** outside the IA artifact flowchart (empty Select → S2 prose). Keep it; do not let it block the tool pipeline. IA’s “empty → error” stays the default for **work** asks with no match.

## Workstreams

1. **Name the pipeline after IA tools** (thin, no new behavior) — treat current hops as **SelectArtifacts** → **WriteBlurb** in routes, [`HomeDock.tsx`](../app/(folio)/HomeDock.tsx), and docs. Prefer `artifactIds` in JSON as the contract migrates.
2. **Plumb `context` on every submit** (stub relevance) — client sends `{ prompt, context: { view, artifactIds? } }` from formation/back source (piles ≈ overview, carousel/session ≈ detail, single focus ≈ artifact). Server: **AssessContextRelevance** as a cheap S1 predicate or hardcode `corpus: 'all-work'` until scoped corpora are real.
3. **AssessIntentClarity + ClarifyIntent** — after corpus is known, S1 → `clear` (+ optional ambiguity hint). If unclear → S2 **ClarifyIntent** → `followUpQuestion`; exit loading with no cards; do not run Select. If clear → Select → WriteBlurb. HomeDock needs an `awaitingClarify` turn state.
4. **ResolveDetailView** — after Select: choose the detail view from the shortlist plus an authored detail index, then open that destination. WriteBlurb still runs for every path; the turn is shell state (session-backed) so it survives the route, and on authored pages it is a collapsed overlay rather than a block above the content. Articles are one-card (`action: 'read'`). About and piles are index rows, not new `FolioCard`s. Collage is the leftover shortlist. Whether a prompt on a detail stays there or widens is **AssessContextRelevance** (workstreams 2 and 6), then this tool runs again. Plan: [`ia-resolve-detail-view.md`](./ia-resolve-detail-view.md).
5. **Enrich catalog for better Select** (parallel-friendly after 1) — optional IA fields on `FolioCard` into `folioCatalogCompact()`.
6. **Make AssessContextRelevance real** — only after overview/detail/artifact are reliable stage facts; Select over a context-scoped corpus when relevance returns `context`.

## Suggested PR slices

- **Next:** workstream 4 (ResolveDetailView pass) — see [`ia-resolve-detail-view.md`](./ia-resolve-detail-view.md).
- **Parallel-friendly:** workstreams 1–3 (rename/contract + context stub + clarity/clarify) and 5 as capacity allows.
- **Last:** workstream 6 once views are distinct enough to scope a corpus.

## Near-term product polish (chat-only)

Independent of the numbered workstreams; can ship with the eval seed:

- ~~**Hello pushes forward**~~ — **done in prompt:** [`folio-system2.ts`](../content/prompts/folio-system2.ts) intro + design-needs ask; contact cites full `mailto`/`https` URLs.
- **Linkify contact channels** in assistant replies (email, X, LinkedIn, etc.) — plain `<p>` today; miss copy already links X. Prompt now emits full URLs; UI still needs to turn them into `<a>`.

Details & eval hard checks: [`design-agent-evals-plan.md`](./design-agent-evals-plan.md#chat-only-turns).

## Explicit non-goals (until the tool list stabilizes)

- Do not merge S1/S2 into one HTTP route — IA cares about tool contracts, not route count.
- Do not rebuild full agent tool-calling; keep Decisions predicates + Responses `generateObject`.
- Do not treat hello/contact as SelectArtifacts failures; keep the empty-shortlist S2 lane until IA adds an explicit non-artifact tool.
