# Folio view layers

Working model for how content altitude & navigation relate. Early draft — refine as the zoomable shell lands.

| Layer | Role | Transition |
| --- | --- | --- |
| **Orb** | Outermost overview of the folio world | Scale (zoom) |
| **Timeline & pile pages** | Same world at closer altitude — chronological or collection landings | Scale, or peer facets of the root |
| **Carousel** | Items inside a collection | Hierarchy (push / select) |
| **Detail** | Leaf content surface (case study, writing, project page) | Hierarchy (push / select) |
| **Lightbox** | Atomic media viewer | Modality (full-screen, dismiss) |

```mermaid
flowchart TB
  Orb --> TimelinePile["Timeline / pile page"]
  TimelinePile --> Carousel
  Carousel --> Detail
  Detail --> Lightbox
  Carousel --> Lightbox
```
