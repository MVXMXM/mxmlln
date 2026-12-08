# Information Architecture

MVXMXM is an 'intelligent' design portfolio, which functions like a digital assistant who's sole focus is to pitch visitors on Maximillian Piras' design skills. It's essentially Maximillian's agent, in the sense that it leverages AI to autonomously function as an authorized representative on his behalf.

## Behavior

All interactions are grounded in presenting design artifacts that best match a visitor's intent. A prompt composer allows visitors to make natural language requests for which the system will present the most relevant work (or ask follow up questions if the intent is unclear). When intent is not specified in language, the GUI is the frictionless fallback to browse manually. Pairing composer + GUI makes content discoverable without locking interaction to one path.

GUI navigation is straightforward (Overview → Detail → Artifact). Prompting is the path that needs an explicit data flow:

```mermaid
flowchart TD
  Prompt[User prompt] --> Context[Read on-screen context]
  Context --> CtxType{Context}
  CtxType -->|Overview / all work| ScopeAll[Reason over all work]
  CtxType -->|Detail view| RelCtx{Context relevant to prompt?}
  CtxType -->|Artifact view| RelCtx
  RelCtx -->|Yes| ScopeCtx[Reason over prompt relative to context]
  RelCtx -->|No| ScopeAll
  ScopeCtx --> Clear{Intent clear?}
  ScopeAll --> Clear
  Clear -->|No| Clarify[Ask follow-up question]
  Clarify --> Prompt
  Clear -->|Yes| Match{Relevant artifacts in catalog?}
  Match -->|No| Error[Error for now]
  Match -->|Yes| Single{All pertain to one case study or article?}
  Single -->|Yes| ShowAuthored[Display that case study or article]
  Single -->|No| Collage[Create collage of relevant artifacts]
```

**Context** is whatever is on screen when the prompt is sent: all work (Overview), a Detail view (case study / article / collage), or a single Artifact view. It biases what the model might be asked about; it is not automatically the search corpus.

**Relevance gate.** If the visitor is deep in a detail or artifact but the prompt is about something else, drop context and reason over all work.

**Clarify** sits after the corpus is chosen (context vs all work). The same skill can fire earlier if the prompt is too vague to judge context relevance — treat that as Clarify before the relevance gate, then re-enter from the prompt.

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

## Skills

Actions the system can take to serve visitor intent.

| Skill | When | Outcome |
| --- | --- | --- |
| **Search work** | Visitor asks for specific proof (topic, medium, client, vibe) | Select one or more artifacts; present via a view tool (often carousel, sometimes a collage or other detail view) |
| **Clarify** | Query is too vague or ambiguous to select well | Ask a short clarifying question before searching |