# Information Architecture

MVXMXM is an 'intelligent' design portfolio, which functions like a digital assistant who's sole focus is to pitch visitors on Maximillian Piras' design skills. It's essentially Maximillian's agent, in the sense that it leverages AI to autonomously function as an authorized representative on his behalf.

**Implementation roadmap** (gap vs today, PR-sized workstreams): [`folio-ia-progression.md`](./folio-ia-progression.md).  
**ResolveDetailView** (choose the detail view and open its URL): [`ia-resolve-detail-view.md`](./ia-resolve-detail-view.md).

## Behavior

All interactions are grounded in presenting design artifacts that best match a visitor's intent. A prompt composer allows visitors to make natural language requests for which the system will present the most relevant work (or ask follow up questions if the intent is unclear). When intent is not specified in language, the GUI is the frictionless fallback to browse manually. Pairing composer + GUI makes content discoverable without locking interaction to one path.

GUI navigation is straightforward (Overview → Detail → Artifact). Prompting is the path that needs an explicit data flow:

```mermaid
flowchart TD
  Prompt[User prompt] --> Context[Read on-screen context]
  Context --> CtxType{Context}
  CtxType -->|Overview / all work| ScopeAll[Reason over all work]
  CtxType -->|Detail view| RelCtx["AssessContextRelevance · S1"]
  CtxType -->|Artifact view| RelCtx
  RelCtx -->|Yes| ScopeCtx[Reason over prompt relative to context]
  RelCtx -->|No| ScopeAll
  ScopeCtx --> Clear["AssessIntentClarity · S1"]
  ScopeAll --> Clear
  Clear -->|No| Clarify["ClarifyIntent · S2"]
  Clarify --> Prompt
  Clear -->|Yes| Match["SelectArtifacts · S1"]
  Match -->|No| Error[Error for now]
  Match -->|Yes| Single["ResolveDetailView · S1"]
  Single -->|Case study / article| ShowAuthored[Display authored detail]
  Single -->|Collage| Collage[Display collage]
  ShowAuthored --> Blurb["WriteBlurb · S2"]
  Collage --> Blurb
```

### Tools

Named model-facing actions the assistant can invoke while handling a prompt (verbs, not views). Parameters/results are the contract for the prompt rework — System 2 never selects.

| Tool | System | Description | Parameters | Result |
| --- | --- | --- | --- | --- |
| **AssessContextRelevance** | S1 | Decide whether on-screen context is about the visitor’s prompt, or search should widen to all work | `prompt`, `context` (overview \| detail \| artifact) | `corpus`: `context` \| `all-work` |
| **AssessIntentClarity** | S1 | Decide whether the prompt is clear enough to select work | `prompt`, `corpus` | `clear`: bool |
| **ClarifyIntent** | S2 | Ask a short follow-up when intent is unclear | `prompt`, `corpus`, ambiguity hint | `followUpQuestion` |
| **SelectArtifacts** | S1 | Pick catalog artifacts that best match the prompt within the chosen corpus | `prompt`, `corpus`, catalog projection | `artifactIds` (empty → error for now) |
| **ResolveDetailView** | S1 | Choose how to present the shortlist: authored case study / article, or a collage | `artifactIds`, authored detail index | `detailView`: case study \| article \| collage (+ id when authored) |
| **WriteBlurb** | S2 | Write the answer blurb for the selected artifacts and detail view | `prompt`, `artifactIds`, `detailView` | `blurb` |

## Views

How design work is presented across the portfolio.

| Name | Role | Scale
| --- | --- | --- |
| **Overview** | Holistic view of all content | Ecosystem |
| **Detail** | Focus in on specific artifacts | Molecule |
| **Artifact** | A specific piece of design work | Atom |

## Detail views

An arrangement of artifacts in response to visitor intent, whether it be an explicit query or manual browsing. When intent matches an existing arrangement, the user experience is akin to returning a search result; when none fit, the system builds a **collage** to recontextuale existing artifacts.

| Type | What it is | Author |
| --- | --- | --- |
| **Case study** | Pre-written narrative of a project | Designer |
| **Article** | Pre-written essays, notes, etc. | Designer |
| **Collage** | Runtime recontextualization of disparate artifacts to match visitor’s prompt | Agent |

## Artifacts

Atomic units of design work (see `FolioCard` in [`content/folio/catalog.ts`](../content/folio/catalog.ts)).

| Attribute | Role |
| --- | --- |
| **id** | Stable identity for select / cite / stage |
| **description** | Human label + retrieval blurb |
| **media** | Stage-ready image or video |
| **date** | When the work landed  |
| **discipline** | Animation, brand identity, UIUX, illustration, writing, speaking, etc. |
| **client** | Commissioning org / publication when there is one |
| **project** | Optional soft group for artifacts from the same engagement |
| **role** | Maximillian’s contribution |
| **themes** | Freeform facets (AI, music, editorial, …) |
| **action** | What interacting with an artifact does |