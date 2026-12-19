import valley from '../assets/sakura.png'
import sunset from '../assets/horizon-sunset.webp'
import village from '../assets/horizon-village.webp'

export const scenes = [
  { id: 'sakura', image: valley, label: 'ui.sakura' },
  { id: 'sunset', image: sunset, label: 'ui.sunset' },
  { id: 'village', image: village, label: 'ui.village' },
  { id: 'panorama', image: '', label: 'engine.panorama' }
] as const

export const accents = [
  ['violet', '#ad82ff', '#d2b7ff'], ['blue', '#3b82f6', '#93c5fd'], ['cyan', '#22d3ee', '#67e8f9'],
  ['teal', '#14b8a6', '#5eead4'], ['green', '#22c55e', '#86efac'], ['yellow', '#eab308', '#fde047'],
  ['orange', '#f97316', '#fdba74'], ['red', '#ef4444', '#fda4af'], ['pink', '#ec4899', '#f9a8d4']
] as const

export type Appearance = {
  accent: typeof accents[number][0]
  scene: typeof scenes[number]['id']
  motion: boolean
  avatar: boolean
  animatedSkin: boolean
  pauseInGame: boolean
}
export type AppearanceProps = { appearance: Appearance; change: (values: Partial<Appearance>) => void }
export function loadAppearance(): Appearance {
  let oldColor: string | undefined
  try { oldColor = JSON.parse(localStorage.getItem('accent') || 'null')?.a } catch { /* use preset */ }
  const oldAccent = accents.find(color => color[1] === oldColor)?.[0]
  const current = localStorage.getItem('visual.accent')
  return {
    accent: accents.find(c => c[0] === current)?.[0] ?? oldAccent ?? 'violet',
    scene: scenes.find(s => s.id === localStorage.getItem('visual.scene'))?.id ?? 'sakura',
    motion: localStorage.getItem('panoramaAnim') !== '0',
    avatar: localStorage.getItem('visual.showSkin') !== '0',
    animatedSkin: localStorage.getItem('skinAnim') !== '0',
    pauseInGame: localStorage.getItem('visual.pauseInGame') !== '0'
  }
}

export function applyAppearance(prefs: Appearance): void {
  const [, color, bright] = accents.find(c => c[0] === prefs.accent) ?? accents[0]
  document.documentElement.style.setProperty('--accent', color)
  document.documentElement.style.setProperty('--accent-2', bright)
  localStorage.setItem('visual.accent', prefs.accent)
  localStorage.setItem('visual.scene', prefs.scene)
  localStorage.setItem('panoramaAnim', prefs.motion ? '1' : '0')
  localStorage.setItem('visual.showSkin', prefs.avatar ? '1' : '0')
  localStorage.setItem('skinAnim', prefs.animatedSkin ? '1' : '0')
  localStorage.setItem('visual.pauseInGame', prefs.pauseInGame ? '1' : '0')
}
