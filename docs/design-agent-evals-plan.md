# Design Agent Evals Plan

Target harness for System 1 / 2 (and later IA tools). Companion to [`folio-ia-progression.md`](./folio-ia-progression.md). No fixtures or runner in-repo yet.

## Case format

Fixtures under `evals/folio/cases/*.json` (or one `cases.jsonl`). Each case:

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

Author `mustInclude` from real [`catalog.ts`](../content/folio/catalog.ts) ids. Prefer small must-sets (1–3).

Buckets to seed (~30–50):

- **Clear work** — theme, client/badge, discipline/pile, writing/read
- **Ambiguous** — expect `clear: false` once clarity exists
- **Empty / OOS** — empty select; work miss vs hello/contact
- **Hello / contact** — see [Chat-only turns](#chat-only-turns)
- **Context** (later) — same prompt under overview vs detail

## Chat-only turns

Empty SelectArtifacts shortlist + S2 prose (hello, contact; later ClarifyIntent). Independent of how work results are presented (collage / article / case study).

### Checks

- **Contact:** `mustLinkHrefs` after linkify (allowlisted `mailto` / `https`). Bare unlinked URLs fail.
- **Hello:** `mustAskDesignNeeds` — forward question about their design needs (not intro-only).

### Example fixtures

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

## Metrics by tool

### SelectArtifacts (S1)

- **Recall@k** — `mustInclude` present in shortlist (k ≤ 6)
- **Contamination** — any `mustExclude` → fail
- **Empty rate** — by tag
- **Latency** — p50/p95 of the Decisions hop

Hit `/api/folio/system1` (or a shared select helper).

### WriteBlurb / ClarifyIntent (S2)

Hard:

- Schema / word cap
- No catalog `header`/`title` outside the shortlist (except allowlisted contact URLs when empty)
- Forbid recommender template substrings
- Contact: `mustLinkHrefs`; hello: `mustAskDesignNeeds`
- Clarify: question text; no artifact ids on that branch

Soft (sample): cheap rubric judge — voice, answers the ask, no invented works (1–5).

### AssessIntentClarity / ResolveDetailView

Accuracy vs gold `clear` / `detailView`; watch confusion pairs.

### Pipeline smoke

Per case: branch (`clarify` | `select+blurb` | `miss` | `chat-only`) and JSON shape vs `expect`.

## Harness

1. Fixtures in `evals/folio/` (+ optional `baselines/`).
2. Runner (`scripts/folio-eval.ts`): load cases → call S1/S2 (`OPENAI_API_KEY`) → score → `evals/folio/last-report.json` + short markdown summary.
3. Baseline before an IA slice; PR notes before/after recall and fails.
4. Manual / on-demand first; CI later once cheap and stable.
5. Record model id + prompt hash; hard S2 fails are real; S1 ranks may flake slightly.

## Rollout

| When | Eval work |
| --- | --- |
| Next | ~30 cases; Select recall + hello/contact hard checks; first baseline; HomeDock linkify |
| Clarity / clarify | clear/unclear labels + clarify smokes |
| ResolveDetailView | `detailView` expectations |
| Catalog attrs | re-baseline Select |
| Context relevance | context twins of the same prompt |
