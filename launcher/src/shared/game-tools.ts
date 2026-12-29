import catalog from './studio-catalog.json'

export const studioPages = catalog
export const studioItems = studioPages.flatMap(page => page.items)
export type StudioKey = 'studioHat' | 'studioTrail' | 'studioColor' | 'studioTrailSize' | 'studioOrbit' | 'studioSteps' | 'swordAngle' | 'swordSize' | 'swordX' | 'swordY' | 'swordTilt' | 'swordSwing' | 'studioHit' | 'studioKill' | 'studioHitSound' | 'studioKillSound' | 'studioVolume' | 'studioMarker'
  | 'focusBase' | 'focusVertical' | 'focusZoom' | 'focusPrecision' | 'focusIndicator' | 'focusCompass' | 'navTracker' | 'navKind' | 'navColor' | 'navDeath' | 'navBoundary' | 'navSpan'
  | 'nearMode' | 'nearRadius' | 'nearLimit' | 'nearCorner' | 'nearDetail' | 'nearFilter' | 'motionMenu' | 'motionSpeed' | 'motionColor' | 'motionGlow' | 'motionScale' | 'motionEcho'
  | 'worldGrade' | 'worldStrength' | 'worldAura' | 'worldHotbar' | 'worldGlide' | 'worldStatus'
const defaults = Object.fromEntries(studioItems.map(item => [item.key, item.initial])) as Record<StudioKey,number>
export const builtInVersions = Array.from({length:10}, (_,i) => '1.21.'+(i+2))
export const switches = ['fps','cps','keystrokes','coords','zoom','crosshair'] as const
export const presets = {
  combat:  [true, true, true, false, true, true],
  explore: [true, false, false, true, true, false],
  minimal: [false, false, false, false, true, false]
} as const
export const toolDefaults = {
  ...defaults, builtIn:true,
  fps:false, cps:false, keystrokes:false, coords:false, zoom:true, crosshair:false,
  crosshairStyle:0, crosshairColor:0x22d3ee, menuKey:true,
  renderDistance:12, far:256, reduced:true
}
export type GameTools = typeof toolDefaults
export type Support = 'native' | 'fabric' | 'vanilla' | 'unavailable' | 'custom' | 'unsupported'
export interface ToolsPanel { settings:GameTools; support:Support; legacy:boolean }
export const distances = [0,32,64,96,128,192,256,384,512,768,1024,2048,4096,10_000,100_000,1_000_000,3_750_000]

const range: Partial<Record<keyof GameTools, [number,number]>> = {
  ...Object.fromEntries(studioItems.map(item=>[item.key,[item.min,item.max]])),
  crosshairStyle:[0,2], crosshairColor:[0,0xffffff], renderDistance:[2,64], far:[0,3_750_000]
}
export function normalizeTools(input: unknown, strict = false): GameTools {
  const values = input && typeof input === 'object' ? input as Record<string,unknown> : {}
  return Object.fromEntries(Object.entries(toolDefaults).map(([k, fallback]) => {
    const v = values[k]
    const bounds = range[k as keyof GameTools]
    const valid = bounds ? typeof v === 'number' && Number.isInteger(v) && v >= bounds[0] && v <= bounds[1] : typeof v === 'boolean'
    if (strict && !valid) throw Error('engine.invalidTools')
    return [k,valid ? v : fallback]
  })) as GameTools
}
export function withPreset(input:GameTools, preset:keyof typeof presets): GameTools {
  return {...input, ...Object.fromEntries(switches.map((k,i)=>[k,presets[preset][i]]))}
}
