/** Full-viewport wash at rest; focusGradeFront tightens into a spotlight on hover. */
export const GRADE_FRONT_REST: Partial<CSSStyleDeclaration> = {
  position: 'fixed',
  zIndex: '2',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: '100vw',
  height: '100lvh',
  backgroundColor: 'rgba(255, 255, 255, 0.75)',
  overflow: 'hidden',
  filter: 'blur(150px)',
  borderRadius: '0px',
  opacity: '1',
  pointerEvents: 'none',
  transition: 'all 0.5s ease',
}

/** Orb keeps the full bloom; pile rows get a soft rectangle over the whole row. */
const GRADE_FOCUS_SIZE = 600
const GRADE_FOCUS_BLUR = 50
const GRADE_FOCUS_RADIUS = 400
const GRADE_FOCUS_ROW_PAD_X = 28
const GRADE_FOCUS_ROW_PAD_Y = 8
const GRADE_FOCUS_ROW_RADIUS = 28
const GRADE_FOCUS_ROW_BLUR = 40

export function resetGradeFront() {
  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (!gradeFront) return
  // Kill leftover intro/focus transitions so REST geometry & opacity snap cleanly.
  gradeFront.style.transition = 'none'
  Object.assign(gradeFront.style, GRADE_FRONT_REST)
  gradeFront.style.transition = ''
}

export function focusGradeFront(hit: HTMLElement, opts: { followOnly?: boolean } = {}) {
  const gradeFront = document.querySelector<HTMLElement>('.gradeFront')
  if (!gradeFront) return
  const rect = hit.getBoundingClientRect()
  const cx = `${rect.left + rect.width / 2}px`
  const cy = `${rect.top + rect.height / 2}px`
  if (opts.followOnly) {
    gradeFront.style.top = cy
    gradeFront.style.left = cx
    return
  }

  const pileRow = hit.classList.contains('folio-pile')
  if (pileRow) {
    gradeFront.style.width = `${Math.max(1, rect.width + GRADE_FOCUS_ROW_PAD_X * 2)}px`
    gradeFront.style.height = `${Math.max(1, rect.height + GRADE_FOCUS_ROW_PAD_Y * 2)}px`
    gradeFront.style.top = cy
    gradeFront.style.left = cx
    gradeFront.style.filter = `blur(${GRADE_FOCUS_ROW_BLUR}px)`
    gradeFront.style.borderRadius = `${GRADE_FOCUS_ROW_RADIUS}px`
  } else {
    gradeFront.style.width = `${GRADE_FOCUS_SIZE}px`
    gradeFront.style.height = `${GRADE_FOCUS_SIZE}px`
    gradeFront.style.top = cy
    gradeFront.style.left = cx
    gradeFront.style.filter = `blur(${GRADE_FOCUS_BLUR}px)`
    gradeFront.style.borderRadius = `${GRADE_FOCUS_RADIUS}px`
  }

  gradeFront.style.opacity = '1'
  gradeFront.style.transform = 'translate(-50%, -50%)'
  gradeFront.style.transition =
    'width 0.45s ease, height 0.45s ease, filter 0.45s ease, border-radius 0.45s ease, top 0.25s linear, left 0.25s linear'
}
