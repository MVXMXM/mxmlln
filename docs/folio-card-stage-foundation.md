# Card-stage foundation for the folio redesign

Reference plan for the homepage card system and chat recommend path. Meant to span multiple PRs.

**Overview:** One persistent card stage driven by pose layouts, with a typed catalog shared by stage and chat — `/api/folio/system1` (Decisions) selects cards, `/api/folio/system2` (Responses) writes the blurb, React owns chrome/mode, and a DOM runtime writes transforms.

Further chat/IA workstreams (context, clarify, detail views, evals): [`folio-ia-progression.md`](./folio-ia-progression.md) and [`design-agent-evals-plan.md`](./design-agent-evals-plan.md).

## Workstreams

1. ~~Add `content/folio` catalog (stage + retrieval fields); migrate off HTML + `folio-meta` + `folio-card-map` as source of truth~~ — **done:** [`content/folio/catalog.ts`](../content/folio/catalog.ts) (work + writing records); writing MDX in [`content/folio/writing/`](../content/folio/writing/). ~~`folio-card-map` shim~~ deleted.
2. ~~Build **Orchestrator** in [`app/(folio)/orchestrator/`](../app/(folio)/orchestrator/) (not WebGL): intents → poses → rAF presenter → actors~~ — **done:** viewport scale `1`; piles cutover on `/` via `folioPileCards()`; FolioEngine no longer boots the homepage.
3. ~~Port orbit + carousel onto Orchestrator; wire HomeDock by card id~~ — **done:** formations in [`orchestrator/formations.ts`](../app/(folio)/orchestrator/formations.ts); HomeDock resolves by catalog id (`data-card-id`); chat paint routes through the shared presenter. *(Carousel still uses a temporary `.folio-carousel-host` for the session; further no-reparent cleanup is optional polish.)*
4. ~~Add `/api/folio/system1` (Decisions) + `/api/folio/system2` (Responses blurb); remove `/api/openai/meta` and legacy request/response shapes~~ — **done** (HomeDock chains S1→S2; URL bridge / `folio-meta` / meta route / `urls[]` aliases removed).
5. ~~Add **orb** and **about** as Orchestrator modes~~ — **done** (`FolioMode` includes `orb` / `about`; layouts in `orchestrator/layouts/`). Still open: **`read`** mode + compose `/blog/[slug]` onto the folio shell.

## Chat flow: typed records + System 1 + System 2

### Request path

One user submit. One user-facing **loading** state until the answer is ready. System 1 → System 2 is an automatic pipeline behind that loading state — not two UI phases, and not a second user prompt.

1. On submit, enter **loading** (orbit / spin) and keep it up for the whole turn.
2. Behind the scenes, post `{ query }` to **`/api/folio/system1`**.
3. **System 1 — Decisions** (`gpt-6-luna` is the Decisions API model, `POST /v1/decisions`):
   - `input`: user query + compact catalog projection as `input_json` (`id`, `header`, `description`, `tags`; not full article bodies).
   - `questions`: one **predicate** (or relevance **score**) per card — “Does this card answer the user’s request?” Deck size stays well under the 400-question cap.
   - Route ranks by probability, applies a threshold, returns **`{ cardIds }`** (0–6). Loading UI does **not** change on this response.
4. Still in loading, client immediately posts `{ query, cardIds }` to **`/api/folio/system2`** (including when `cardIds` is empty — hello/contact / miss).
5. **System 2 — Responses** (OpenAI Responses API / AI SDK equivalent):
   - System prompt from [`content/prompts/folio-system2.ts`](../content/prompts/folio-system2.ts): Maximillian voice + short instructions for the blurb schema only.
   - Context: **only the shortlisted records** (header, description), or none when empty.
   - Output: `{ blurb }` — model does not invent works; stage chrome stays on the catalog / DOM.
6. **When System 2 succeeds:** exit loading → answer formation (carousel for ids, or chat-only / miss when empty) + show blurb.

Two routes exist so selection and narration can fail/retry/cache independently — not so the UI shows two waiting states. System 2 never sees the full deck. Chat response *look* stays aligned with main (loading orbit → blurb + cards); this path changes how selection and narration are produced.

```mermaid
sequenceDiagram
  participant Dock as HomeDock
  participant S1 as folio system1
  participant Dec as Decisions API
  participant S2 as folio system2
  participant Resp as Responses API
  participant Stage as CardStage
  Dock->>Stage: enter loading and hold
  Dock->>S1: query
  S1->>Dec: query + compact catalog JSON
  Dec-->>S1: per-card probabilities
  S1-->>Dock: cardIds
  Note over Dock,Stage: still loading no UI phase change
  Dock->>S2: query plus cardIds
  S2->>Resp: shortlist records + voice prompt
  Resp-->>S2: blurb
  S2-->>Dock: blurb
  Dock->>Stage: exit loading show answer
```

### What changed vs legacy meta

| Legacy | Now |
| --- | --- |
| One giant `folio-meta` prompt + URL picks (`cardURL` / `cardURLs`) | **System 1:** Decisions over `folioCatalogCompact()` by `id`; **System 2:** [`folio-system2.ts`](../content/prompts/folio-system2.ts) blurb for shortlist only |
| `/api/openai/meta` + double-encoded `AiResponse` | **`/api/folio/system1`** → `{ cardIds }`; **`/api/folio/system2`** → `{ blurb }` |
| Client `cardIdsForAnswer` / `folioCardForUrl` / `urls[]` aliases | Deleted — HomeDock passes System 1 ids into `revealSessionCardIds` |
| Docs pointed at meta | [`AGENTS.md`](../AGENTS.md) points at system1 / system2 |

Do **not** ship full MDX / essay bodies on the System 1 / Decisions hot path; System 2 only sees the shortlisted compact fields.

### Catalog (current)

**Removed with the URL bridge:** `FolioCard.urls`, `byUrl` / `normUrl` / `folioCardForUrl`, `cardIdsForAnswer`, `PILE_ONLY_URLS`, `FolioTarget` / `folio-card-map`.

**Keep:** `FOLIO_CARDS`, counts, `getFolioCard`, `folioCardForSlug`, `folioCatalogCompact`, and stage/retrieval fields (`id`, `pile`, `media`, `action`, `href`, `slug`, `header`, `description`).

### Explicit non-goals

- Do not use System 1 / Decisions to write the blurb or free-form JSON chrome.
- Do not use System 2 / Responses to select from the full deck — it only sees `cardIds` from System 1.
- Do not use a single Decisions `choice` over the whole deck when multi-card theme answers are required — prefer per-card predicates/scores.
- Do not pass the full case-study essay list into System 1; that recreates the old latency/cost problem.

## What this deliberately abandons

- ~~HTML as card source of truth~~ — **done**
- ~~mode-specific ad hoc style writers~~ — **mostly done** (presenter + layout poses; residual formation host for carousel)
- ~~Mode-specific DOM reparenting + style save/restore as the transition model~~ — **mostly done** (orb/about/piles stay on stage; carousel host remains)
- ~~A separate infinite-orb page that bypasses Next~~ — **done** (orb is an Orchestrator mode on `/`)
- ~~`/api/openai/meta`, `defineProblem`, double-encoded `AiResponse`, and the hand-maintained `folio-meta` case-study wall + URL scrape as the chat → card bridge~~ — **done**

The orb WIP’s useful idea (camera + eased poses over one deck) becomes *one layout* on the shared stage, not a second app. — **done**

## Latency, browser, device (expectations)

- **Rendering:** Staying on DOM keeps **cross-browser support in the same boat as main today** (Safari `webm`→`mp4`, video hydrate/dehydrate, no WebGL GPU / context-loss class of bugs). Mobile cost is still “many layered cards + blur,” which we already have in orbit/carousel — not a new stack. WebGL may help later if CSS blur/overdraw is the bottleneck; it is not assumed here.
- **Chat latency:** System 1 + System 2 is **two network hops** vs the old one fat `generateObject`. Expectation: System 1 should feel **faster and cheaper per card** (Decisions + compact JSON), and System 2 only sees the shortlist. **Wall-clock may be similar or slightly higher** until tuned. User-facing loading still covers the whole chain.
- **Failure modes:** empty shortlist + empty blurb → miss copy; System 2 fail → failure copy; retries can target one hop.

## Writing / blog (folio-owned)

- ~~MDX posts live under [`content/folio/writing/`](../content/folio/writing/) (loaded by [`lib/blog.ts`](../lib/blog.ts)).~~ — **done.** Public assets stay at `/blog/...` for now.
- ~~Catalog writing records use `action: 'read'`, `slug`, and `href: /blog/[slug]`. Homepage piles include every catalog card for `animating` / `branding` / `speaking` / `writing` (`about` stays off the piles face).~~ — **done.**
- **Read mode (later):** opening an article is addressed by `/blog/[slug]`, which should render the shared folio chrome + article body (not a forever-separate blog app, and not in-place state on `/` that loses the URL).
- System 1 still never receives full MDX bodies — compact catalog fields only.
