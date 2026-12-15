# Folio chat evals

How we measure whether each IA / System 1–2 iteration helps rather than drifts. Companion to [`information-architecture.md`](./information-architecture.md) and [`folio-ia-progression.md`](./folio-ia-progression.md). No harness in-repo yet — this is the target shape.

**Principle:** Eval **tools**, not vibes. One gold set of prompts; per-tool expectations; a small offline runner that hits the same contracts as production. LLM-as-judge only where hard checks cannot score voice.

## What “positive” means

| Layer | Good change looks like | Bad change looks like |
| --- | --- | --- |
| SelectArtifacts | Higher recall of expected ids; fewer wrong piles on clear asks | Better blurb but worse card picks |
| WriteBlurb / ClarifyIntent | Shorter, grounded, on-policy replies; fewer template phrases | Fluent prose that invents works or skips contact facts |
| Routing (clarity → clarify vs select) | Vague prompts clarify; clear prompts select | Everything clarifies, or unclear still miss/Sorry |
| ResolveDetailView | Right view type for the shortlist | Always collage when a single article should win |

Ship a **baseline report** before each progression PR; re-run the same suite after; merge only if the tools you touched hold or improve and nothing adjacent collapses.

## Case format

Store fixtures as JSON (proposed path: `evals/folio/cases/*.json` or one `cases.jsonl`). Each case:

```json
{
  "id": "ai-ux-clear",
  "prompt": "Show me AI UX work",
  "context": { "view": "overview" },
  "tags": ["select", "theme", "clear"],
  "expect": {
    "clear": true,
    "mustInclude": ["some-catalog-id"],
    "mustExclude": [],
    "allowEmpty": false,
    "detailView": "collage",
    "blurb": {
      "mode": "work",
      "maxWords": 25,
      "forbidSubstrings": ["Based on your interest", "you will enjoy"]
    }
  }
}
```

Cover buckets early (≈30–50 cases is enough to start):

- **Clear work** — theme, client/badge, discipline/pile, writing/read
- **Ambiguous** — “show me something cool” → expect `clear: false` once clarity exists
- **Empty / OOS** — no catalog match → empty select; work miss vs hello/contact
- **Hello / contact** — non-empty blurb, no required ids; see [Non-carousel replies](#non-carousel-replies)
- **Context** (later) — same prompt under overview vs detail; relevance / corpus expectations

## Non-carousel replies

Chat-only turns (empty Select + S2 prose: hello, contact, and later clarify) need product rules beyond “non-empty string.” Today’s assistant line is plain `<p>{assistantMessage}</p>` in [`HomeDock.tsx`](../app/(folio)/HomeDock.tsx) — miss copy already special-cases an X link via `MissBlurb`; normal replies do not linkify.

### Policy

1. **Hyperlinks** — Any channel the model cites (X, LinkedIn, email, Medium, Instagram, Dribbble) must render as a real `<a href>` (mailto / https). Prefer the UI linkifying known contact URLs/handles from the same allowlist as the System 2 prompt, rather than trusting the model to emit markdown. Eval the **rendered** contract: expected hrefs present for contact cases; bare `x.com/…` / `linkedin.com/…` left as dead text = fail.
2. **Hello pushes forward** — Greetings must not stop at an intro. Agent-like close: ask what they need next, e.g. “What are your current design needs?” (wording may vary; intent must be a forward question about their design needs / what to show). Eval: hello-tagged cases require a question mark and a needs/intent ask (`mustMatch` / rubric); pure “Hi, I’m Maximillian…” with no ask = fail.

### Prompt + UI work

- ~~[`content/prompts/folio-system2.ts`](../content/prompts/folio-system2.ts)~~ — **done:** hello introduces + asks design needs; contact cites full allowlisted `mailto`/`https` URLs.
- HomeDock — still TODO: shared reply renderer that linkifies those URLs (reuse the miss-link pattern; do not only fix miss).

### Case expectations (add to hello/contact fixtures)

```json
{
  "id": "hello",
  "prompt": "hello",
  "tags": ["chat-only", "hello"],
  "expect": {
    "allowEmpty": true,
    "blurb": {
      "mode": "hello",
      "maxWords": 40,
      "mustAskDesignNeeds": true,
      "forbidSubstrings": ["Based on your interest", "you will enjoy"]
    }
  }
}
```

```json
{
  "id": "contact-email",
  "prompt": "How can I get in touch?",
  "tags": ["chat-only", "contact"],
  "expect": {
    "allowEmpty": true,
    "blurb": {
      "mode": "contact",
      "mustLinkHrefs": ["mailto:max@mxmlln.com"],
      "forbidSubstrings": ["Based on your interest"]
    }
  }
}
```

Author `mustInclude` from real [`catalog.ts`](../content/folio/catalog.ts) ids. Prefer small must-sets (1–3) over exhaustive lists so catalog edits do not thrash the suite.

## Metrics by tool

### SelectArtifacts (S1) — primary gate

- **Recall@k** — fraction of `mustInclude` ids present in the returned shortlist (k ≤ 6)
- **Contamination** — any `mustExclude` hit = fail
- **Empty rate** — by tag (`clear-work` should be ~0; `oos` / hello may be 1)
- **Latency** — p50/p95 of the Decisions hop

Run against `/api/folio/system1` (or a shared select helper) so threshold / ranking changes show up.

### WriteBlurb / ClarifyIntent (S2)

**Hard checks (always):**

- Schema: string blurb / follow-up present when expected
- Length: word cap
- Grounding: no catalog `header`/`title` outside the shortlist (and none when shortlist empty except allowed contact URLs/handles)
- Policy substrings: forbid recommender template; contact cases must mention an allowed channel
- **Contact links:** `mustLinkHrefs` satisfied after linkify (or equivalent structured reply) — see [Non-carousel replies](#non-carousel-replies)
- **Hello:** `mustAskDesignNeeds` — reply includes a forward question about their design needs
- Clarify cases: text is a question; pipeline must not also return artifact ids

**Soft checks (sample or on demand):**

- Rubric judge (cheap model): natural Maximillian voice; answers the ask; no invented works — score 1–5, track mean + fail below threshold

### AssessIntentClarity / ResolveDetailView

- Accuracy vs gold `clear` / `detailView` labels
- Confusion pairs matter more than aggregate accuracy (e.g. clear-work marked unclear)

### Pipeline smoke

A thin end-to-end path per case: which branch ran (`clarify` | `select+blurb` | `miss` | `chat-only`) and whether the JSON shape matches `expect`. Does not replace tool metrics; catches wiring regressions in HomeDock’s chain.

## Harness shape

1. **Fixtures** under `evals/folio/` (cases + optional `baselines/`).
2. **Runner** (`scripts/folio-eval.ts` or similar): load cases → call S1/S2 (needs `OPENAI_API_KEY`) → score → write `evals/folio/last-report.json` plus a short markdown summary.
3. **Baseline discipline:** commit or archive a dated baseline when starting an IA slice; PR description links before/after recall and fail lists.
4. **CI:** not blocking at first (cost + model variance). Run manually / on demand before merging progression PRs. Revisit CI once the suite is stable and budgets are clear.
5. **Determinism:** pin models already used in routes; record model id + prompt hash in the report. Accept small flakiness on S1 ranks; treat hard S2 policy fails as real.

## Rollout vs IA progression

| When | Eval work |
| --- | --- |
| Now / next PR | Seed ~30 cases; SelectArtifacts recall + hello/contact hard checks (design-needs ask + link hrefs); first baseline. Pair with prompt + HomeDock linkify for non-carousel replies. |
| Clarity / clarify slice | Add clear/unclear labels + clarify pipeline smokes |
| ResolveDetailView | Add `detailView` expectations |
| Catalog attr enrichment | Re-baseline Select; expect recall↑ on theme/client cases, not wholesale case rewrites |
| Context relevance | Add context-varying twins of the same prompt |

## Explicit non-goals

- No Playwright “chat looks right” as the main quality gate — too slow and weak on retrieval.
- No single end-to-end LLM grade for the whole turn as the only metric.
- Do not block ordinary UI PRs on full eval runs until the suite is cheap and trusted.
