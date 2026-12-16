# IA: ResolveDetailView

Implementation plan for the **ResolveDetailView** tool in [`information-architecture.md`](./information-architecture.md): given a shortlist, choose the detail view and open its URL (article, case study, or collage on `/`).

**Pipeline tracker:** [`folio-ia-progression.md`](./folio-ia-progression.md) workstream 4.  
**Earlier in the same turn:** [`AssessContextRelevance`](./information-architecture.md) (workstreams 2 and 6) decides whether a prompt on a detail stays in that context or widens to all work. This tool does not make that call.

## Purpose

Today the assistant can select artifacts and show a carousel (or miss/hello) **on `/`**. It cannot yet:

1. Open an authored detail when that is how the shortlist should be presented (e.g. one essay → `/blog/[slug]`).
2. Resolve an **authored arrangement** when the visitor asked for that set, not a handful of its members. About is the first one (today a dock-pill stage hack on `/`). Piles are the same index, later.

GUI already reaches articles via cards. The gap is **prompt path ↔ URL**, so the agent and the address bar agree.

A prompt typed while a detail is already on screen is a different, earlier decision. **AssessContextRelevance** returns `corpus`: `context` or `all-work`. SelectArtifacts then runs on that corpus, and ResolveDetailView runs the same way it does from overview. If the new `detailView` names a different URL, the client opens it. Overview itself is a GUI destination (logo → `/`), not a `detailView`.

```mermaid
flowchart TD
  prompt[User prompt]
  where{Current view}
  rel["AssessContextRelevance"]
  select[SelectArtifacts]
  resolve[ResolveDetailView]
  article["Article /blog/slug"]
  about["About /about"]
  collage["Collage on /"]
  prompt --> where
  where -->|Overview| select
  where -->|Detail or artifact| rel
  rel -->|context or all-work| select
  select --> resolve
  resolve --> article
  resolve --> about
  resolve --> collage
```

## Non-goals

- Do **not** invent `FolioView = 'read'` as the primary model. Authored details are URL routes; Orchestrator covers overview + collage (+ interim stage about until `/about` exists).
- Do **not** own “leave this detail.” That is AssessContextRelevance plus the client applying whatever `detailView` comes back. Plumbing `context` from article and about pages belongs on workstreams 2 and 6.

## Target navigation contract

| `detailView` | Route | Client |
| --- | --- | --- |
| Article | `/blog/[slug]` (shell exists) | `article` + id → push that URL |
| About | `/about` (new) | `about` → push `/about` |
| Pile | `/` for now (shareable URL later) | `pile` + id → same open as a pile click: that pile’s cards |
| Collage | `/` + formation | `collage` + ids → show the shortlist on `/` |
| Case study | TBD authored route | Later |

Articles are one-card arrangements (`action: 'read'` + `slug`). About and piles are multi-card arrangements in an authored detail index. Collage is the runtime shortlist on `/`. One client helper applies the result after the chat pipeline (and chrome can call the same routes).

## Authored detail index

About is not a `FolioCard`. Cards are artifacts: each one is scored on its own, and Select keeps at most six. The About timeline is `FOLIO_ABOUT_SLOTS` (many cards, most of them filed under work piles). A pile is the same shape: `pile` is a tag on cards, and a pile click already opens that whole set. Neither is an atom the model can pick today, so “show me branding” comes back as a collage of a few branding cards, and “tell me about yourself” falls through to the empty-select hello lane.

Add an **authored detail index** next to `FOLIO_CARDS` in [`content/folio/catalog.ts`](../content/folio/catalog.ts). An entry is an arrangement, not a fake card (no media, no `action`):

| Field | About | Pile (later, same type) |
| --- | --- | --- |
| `id` | `about` | `writing`, `branding`, … |
| `kind` | `about` | `pile` |
| `description` | Retrieval blurb for Select | Retrieval blurb (“brand identity work”, …) |
| `memberIds` | `folioAboutCardIds()` | cards with that `pile` |
| Destination | `/about` | existing pile open on `/` until a URL exists |

## Execution

ResolveDetailView is one deterministic pass after SelectArtifacts and before WriteBlurb. Inputs are the select result and the index. Output is `detailView`, plus an id when the view is authored. A second model call waits until a shortlist is genuinely ambiguous between two authored details.

**Select.** The compact catalog Select already scores gains the index rows (`id`, `kind`, `description`). Each row is its own predicate, same as a card. Today [`system1`](../app/api/folio/system1/route.ts) drops any id that is not a `FolioCard`, so an arrangement id never leaves Select until that filter accepts index ids. An arrangement that clears the threshold stays a view candidate, separate from the artifact shortlist (the cap of six applies to cards).

**Resolve.** Walk what cleared:

1. An index entry that cleared, when every other clearer is one of its `memberIds`, wins. Result is `{ detailView: entry.kind, id: entry.id }`. Those member cards are not also staged. Cards outside the arrangement can still form a collage when the entry itself does not clear.
2. Otherwise a single remaining card with `action: 'read'` and a `slug` is `{ detailView: 'article', id }`.
3. Otherwise the remaining card ids are `{ detailView: 'collage', artifactIds }`.

Empty select stays the hello / miss lane. An about-you prompt should clear the `about` row, so that ask no longer depends on the lane.

**Open.** WriteBlurb receives `detailView`. The client stores the turn, then opens the destination in the contract table. The suggestion pills play the same user line and loading beat as a typed prompt, then open that destination with a fixed blurb. A pile click calls the same open.

A pile or a case study is another index row (`kind`, `memberIds`, destination). Resolve and open already branch on `kind`. They do not grow a second pipeline.

## WriteBlurb on the destination

The IA runs WriteBlurb for both authored details and collage. The user prompt and the blurb have to be available on the page that opens.

Today both lines live in [`HomeDock`](../app/(folio)/HomeDock.tsx) state on `/`, in `.folio-focus-column`. The folio shell keeps the turn for the destination. [`(folio)/layout.tsx`](../app/(folio)/layout.tsx) stays mounted across client transitions inside the group.

### Carrying the turn

The URL stays the authored destination (`/about`, `/blog/[slug]`). The transcript is this visit, not a query param.

One transcript store in the folio shell, written when WriteBlurb returns and before the client opens the destination. A turn is the user prompt, the blurb, `detailView`, and the id. `sessionStorage` backs the store. Opening an authored page is a full load — the homepage stage mutates DOM outside React, so a client transition throws on unmount (same as a writing card). The destination reads the turn back after that load. A shared or pasted link stays the authored page without the reply.

### Showing it

On `/` the focus column can stay. The stage leaves room, and the blurb is the short answer.

An article or about page keeps a slot above the content. A direct visit leaves it blank. A visit that continues from the prompt — the same signal that skips the intro — fills it: the user line, the blurb beside the same spinning mark that answers on the stage, a rule, then the page. On that arrival the user line slides up from where the loading state left it, the blurb streams while the mark turns, and the page fades and rises in under the rule. The mark lands on its front face when the stream ends. Back and forward show the settled exchange without replaying the entrance. A shared or pasted link stays the page without the reply.

Article pages use the same dock as `/about`: composer, contact, and back. The blog index keeps the logo and the contact orb.
