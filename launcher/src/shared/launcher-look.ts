export const accents = [
  ['violet', '#ad82ff', '#d2b7ff'], ['blue', '#3b82f6', '#93c5fd'], ['cyan', '#22d3ee', '#67e8f9'],
  ['teal', '#14b8a6', '#5eead4'], ['green', '#22c55e', '#86efac'], ['yellow', '#eab308', '#fde047'],
  ['orange', '#f97316', '#fdba74'], ['red', '#ef4444', '#fda4af'], ['pink', '#ec4899', '#f9a8d4']
] as const

// Only built-in scene IDs and a bounded PNG cross the renderer boundary.
export type LauncherLook = {
  accent: typeof accents[number][0]
  scene: 'sakura' | 'sunset' | 'village' | 'panorama'
  motion: boolean
  png?: Uint8Array
}
