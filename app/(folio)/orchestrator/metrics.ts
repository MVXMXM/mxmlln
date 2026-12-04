/** FolioEngine authored sizes — kept as-is now that viewport scale is 1. */
export const ORCH = {
  card: 300,
  stack: 400,
  label: 464,
  fanSpread: 200,
  expandCard: 400,
  expandGap: 32,
  expandMargin: 118,
  border: 10,
  radius: 24,
} as const

export function expandedLayout(viewportWidth: number) {
  const margin = ORCH.expandMargin
  const gap = ORCH.expandGap
  const available = Math.max(200, viewportWidth - margin * 2)
  const size = Math.min(ORCH.expandCard, available)
  const cols = Math.max(1, Math.floor((available + gap) / (size + gap)))
  return { size, gap, cols, available, margin }
}
