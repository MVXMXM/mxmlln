# Card-stage foundation for the folio redesign

Reference plan for the homepage card system and chat recommend path. Meant to span multiple PRs.

**Overview:** One persistent card stage driven by pose layouts, with a typed catalog shared by stage and chat — `/api/folio/system1` (Decisions) selects cards, `/api/folio/system2` (Responses) writes the blurb, React owns chrome/mode, and a DOM runtime writes transforms.

## Workstreams

1. ~~Add `content/folio` catalog (stage + retrieval fields); migrate off HTML + `folio-meta` + `folio-card-map` as source of truth~~ — **done:** [`content/folio/catalog.ts`](../content/folio/catalog.ts) (work + writing records); [`content/folio-card-map.ts`](../content/folio-card-map.ts) re-exports `targetForCardUrl` from the catalog. Writing MDX lives in [`content/folio/writing/`](../content/folio/writing/). *(URL bridge + `folio-meta` wall still live for chat until System 1/2.)*
2. ~~Build **Orchestrator** in [`app/(folio)/orchestrator/`](../app/(folio)/orchestrator/) (not WebGL): intents → poses → rAF presenter → actors~~ — **done:** viewport scale `1`; piles cutover on `/` via `folioPileCards()`; FolioEngine no longer boots the homepage.
3. ~~Port orbit + carousel onto Orchestrator; wire HomeDock by card id~~ — **done:** formations in [`orchestrator/formations.ts`](../app/(folio)/orchestrator/formations.ts); HomeDock resolves by catalog id (`data-card-id`); chat paint routes through the shared presenter. *(Carousel still uses a temporary `.folio-carousel-host` for the session; further no-reparent cleanup is optional polish.)*
4. Add `/api/folio/system1` (Decisions) + `/api/folio/system2` (Responses blurb); remove `/api/openai/meta` and legacy request/response shapes
5. ~~Add **orb** and **about** as Orchestrator modes~~ — **done** (`FolioMode` includes `orb` / `about`; layouts in `orchestrator/layouts/`). Still open: **`read`** mode + compose `/blog/[slug]` onto the folio shell.

## Chat flow: typed records + System 1 + System 2

### Today (still legacy)

Stage/chat already key cards by catalog `id`, but selection + blurb still go through one legacy hop:

- Knowledge wall in [`content/prompts/folio-meta.ts`](../content/prompts/folio-meta.ts)
- Single `generateObject` at [`/api/openai/meta`](../app/api/openai/meta/route.ts)
- Answer URLs reverse-mapped via [`content/folio-card-map.ts`](../content/folio-card-map.ts) / `cardIdsForAnswer` (no title scrape)
- Shapes: `{ defineProblem }` in, `{ AiResponse: "<json string>" }` out

System 1 + System 2 replace that path; the URL bridge and `folio-meta` wall go with it.

### Target request path

One user submit. One user-facing **loading** state until the answer is ready. System 1 → System 2 is an automatic pipeline behind that loading state — not two UI phases, and not a second user prompt.

1. On submit, enter **loading** (orbit / spin) and keep it up for the whole turn.
2. Behind the scenes, post `{ query }` to **`/api/folio/system1`** (no more `/api/openai/meta`).
3. **System 1 — Decisions** (`gpt-6-luna` is the Decisions API model, `POST /v1/decisions`):
   - `input`: user query + compact catalog projection as `input_json` (`id`, `header`, `description`, `tags`; not full article bodies).
   - `questions`: one **predicate** (or relevance **score**) per card — “Does this card answer the user’s request?” Deck size stays well under the 400-question cap.
   - Route ranks by probability, applies a threshold, returns **`{ cardIds }`** (1–6). Loading UI does **not** change on this response.
4. Still in loading, client immediately posts `{ query, cardIds }` to **`/api/folio/system2`**.
5. **System 2 — Responses** (OpenAI Responses API / AI SDK equivalent):
   - System prompt from [`content/prompts/folio-system2.ts`](../content/prompts/folio-system2.ts) (new): Maximillian voice + short instructions for the blurb schema only.
   - Context: **only the shortlisted records** (header, description).
   - Output: `{ blurb }` (chrome fields mapped from catalog by `cardIds`) — model does not invent URLs or scrape knowledge walls.
6. **Only when System 2 succeeds:** exit loading → answer formation (carousel / selected cards) + show blurb. `cardsForAnswer(urls)` and `folio-card-map` title matching go away.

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

### What changes in prompts

| Today ([`folio-meta.ts`](../content/prompts/folio-meta.ts)) | Target |
| --- | --- |
| One giant system prompt: persona + response schema + every case study’s image/header/description/URL/long Content | **System 1:** no prose wall — card evidence is `input_json` from the catalog compact view; Decisions `instructions` are short per-question relevance checks keyed by `id` (optional tiny helper module `content/prompts/folio-system1.ts` only if shared question text needs a home) |
| Model must choose `cardURL` / `cardURLs` from memorized list | **System 2:** [`content/prompts/folio-system2.ts`](../content/prompts/folio-system2.ts) — persona + “write one short blurb for these selected works”; no full deck; no URL invention |
| Duplicated copy vs HTML cards and `folio-card-map` | Single catalog; both systems project records |
| File named `folio-meta` | Retire `folio-meta`; System 2 owns the voice prompt |

Do **not** ship full MDX / essay bodies on the System 1 / Decisions hot path; System 2 only sees the shortlisted compact fields.

### What changes in API / client

| Surface | Today | Target |
| --- | --- | --- |
| Route path | [`app/api/openai/meta/route.ts`](../app/api/openai/meta/route.ts) — opaque “meta” | **`/api/folio/system1`** ([`app/api/folio/system1/route.ts`](../app/api/folio/system1/route.ts)) for Decisions selection; **`/api/folio/system2`** ([`app/api/folio/system2/route.ts`](../app/api/folio/system2/route.ts)) for Responses blurb. Remove `/api/openai/meta` (temporary redirect only if something external still hits it). Distinct from [`app/api/chat`](../app/api/chat) streaming. |
| Request body | `{ defineProblem: string }` | System 1: `{ query: string }`. System 2: `{ query: string, cardIds: string[] }` |
| Response body | `{ AiResponse: "<json string>" }` then client `JSON.parse` | System 1: flat `{ cardIds, …chrome from catalog }`. System 2: flat `{ blurb }` — no double-encoded string |
| Handler | One `generateObject` with `folioMetaPrompt` + zod `{ blurb, cardImage, cardHeader, cardDescription, cardURL, cardURLs }` | System 1: Decisions → rank ids → map chrome from catalog. System 2: Responses (or AI SDK wrapping Responses) → blurb for shortlist only |
| Prompt module | [`content/prompts/folio-meta.ts`](../content/prompts/folio-meta.ts) | [`content/prompts/folio-system2.ts`](../content/prompts/folio-system2.ts) for voice/blurb; compact catalog builder lives next to the typed records for System 1 |
| [`content/folio-card-map.ts`](../content/folio-card-map.ts) | URL → pile/title/badge | Delete after stage resolves by `id`; keep temporary `urls[]` aliases on records during migration |
| [`HomeDock.tsx`](../app/(folio)/HomeDock.tsx) / answer resolve | Single `fetch('/api/openai/meta')`, `defineProblem`, parse `AiResponse` / `cardURLs`, then **URL → catalog id** via `cardIdsForAnswer` (no title scrape) | On one submit: enter loading once; auto-chain System 1 → System 2 behind it; exit loading only when blurb + `cardIds` are ready — drop the URL bridge |
| Docs ([`AGENTS.md`](../AGENTS.md)) | References homepage chat as `/api/openai/meta` | Update to System 1 / System 2 (`/api/folio/system1`, `/api/folio/system2`) |
| Env / SDK | `@ai-sdk/openai` generateObject only | System 1: Decisions client (`gpt-6-luna`). System 2: Responses API (via AI SDK if available). Do not mix responsibilities across the two routes |

### Catalog deletions when chat reworks (System 1 / 2 + id-based stage)

**Tech debt (live now):** stage/chat already key cards by catalog `id` (`data-card-id`), but `/api/openai/meta` + `folio-meta` still emit **URLs**. [`cardIdsForAnswer`](../app/(folio)/orchestrator/formations.ts) / `folioCardForUrl` map those URLs → ids so Orchestrator can select actors without title scrape. Remove this bridge when System 1 returns `{ cardIds }` and HomeDock stops parsing `cardURL` / `cardURLs`.

Once selection is by `cardIds` and the URL bridge is gone, strip this migration glue from [`content/folio/catalog.ts`](../content/folio/catalog.ts):

- **`FolioCard.urls`** — per-card alias arrays (and the field on the type). Chat stops round-tripping URLs; media/href/slug cover real links.
- **`byUrl` map**, **`normUrl`**, **`folioCardForUrl`** — only exist to resolve those aliases.
- **`cardIdsForAnswer`**, **`cardsForAnswer`** in [`orchestrator/formations.ts`](../app/(folio)/orchestrator/formations.ts) — URL → id client bridge; HomeDock should pass System 1 ids straight into `revealSessionCardIds`.
- ~~**`PILE_ONLY_URLS`**~~ — **removed.** Unique pieces from former collection pages are normal catalog records (archive assets live under `public/assets/img` & `public/assets/id` like other work). System 1 should never answer with the old collection page URLs; pick card ids instead.
- **`FolioTarget`** type — legacy scrape shape (`pile` / `title` / `badge`).
- **`targetForCardUrl`** — URL → `FolioTarget` bridge.

Also delete the shim file [`content/folio-card-map.ts`](../content/folio-card-map.ts) (re-exports of the above) once nothing imports it.

**Keep:** `FOLIO_CARDS`, counts, `getFolioCard`, `folioCardForSlug`, `folioCatalogCompact`, and stage/retrieval fields (`id`, `pile`, `media`, `action`, `href`, `slug`, `header`, `description`).

### Explicit non-goals

- Do not use System 1 / Decisions to write the blurb or free-form JSON chrome.
- Do not use System 2 / Responses to select from the full deck — it only sees `cardIds` from System 1.
- Do not use a single Decisions `choice` over the whole deck when multi-card theme answers are required — prefer per-card predicates/scores.
- Do not pass the full case-study essay list into System 1; that recreates today’s latency/cost problem.

## What this deliberately abandons

- ~~HTML as card source of truth~~ — **done**
- ~~mode-specific ad hoc style writers~~ — **mostly done** (presenter + layout poses; residual formation host for carousel)
- ~~Mode-specific DOM reparenting + style save/restore as the transition model~~ — **mostly done** (orb/about/piles stay on stage; carousel host remains)
- ~~A separate infinite-orb page that bypasses Next~~ — **done** (orb is an Orchestrator mode on `/`)
- `/api/openai/meta`, `defineProblem`, double-encoded `AiResponse`, and the hand-maintained `folio-meta` case-study wall + URL scrape as the chat → card bridge — **still open**

The orb WIP’s useful idea (camera + eased poses over one deck) becomes *one layout* on the shared stage, not a second app. — **done**

## Latency, browser, device (expectations)

- **Rendering:** Staying on DOM keeps **cross-browser support in the same boat as main today** (Safari `webm`→`mp4`, video hydrate/dehydrate, no WebGL GPU / context-loss class of bugs). Mobile cost is still “many layered cards + blur,” which we already have in orbit/carousel — not a new stack. WebGL may help later if CSS blur/overdraw is the bottleneck; it is not assumed here.
- **Chat latency:** System 1 + System 2 is **two network hops** vs today’s one `generateObject`. Expectation: System 1 should feel **faster and cheaper per card** (Decisions + compact JSON, marketed as much quicker than full Responses for bounded questions), and System 2 only sees the shortlist. **Wall-clock may be similar or slightly higher** than one fat meta call until tuned (parallelism is limited because System 2 needs `cardIds`). User-facing loading still covers the whole chain, so the main risk is total wait, not an extra UI state. Worth measuring against current `/api/openai/meta` before calling it a win.
- **Failure modes:** System 1 empty / System 2 fail can keep today’s empty-miss / failure copy; retries can target one hop.

## Writing / blog (folio-owned)

- ~~MDX posts live under [`content/folio/writing/`](../content/folio/writing/) (loaded by [`lib/blog.ts`](../lib/blog.ts)).~~ — **done.** Public assets stay at `/blog/...` for now.
- ~~Catalog writing records use `action: 'read'`, `slug`, and `href: /blog/[slug]`. Homepage piles include every catalog card for `animating` / `branding` / `speaking` / `writing` (`about` stays off the piles face).~~ — **done.**
- **Read mode (later):** opening an article is addressed by `/blog/[slug]`, which should render the shared folio chrome + article body (not a forever-separate blog app, and not in-place state on `/` that loses the URL).
- System 1 still never receives full MDX bodies — compact catalog fields only.
