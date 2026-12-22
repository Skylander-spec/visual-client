import type { LauncherLook } from '../../../shared/launcher-look'
import { loadAppearance } from './appearance'

let cached: Promise<Uint8Array | undefined> | undefined

async function exportPanorama(): Promise<Uint8Array | undefined> {
  const faces = await window.visual.panorama()
  if (!faces || faces.length !== 6) return
  const worker = new Worker(new URL('./launcherPanorama.worker.ts', import.meta.url), { type: 'module' })
  return new Promise(resolve => {
    const timer = setTimeout(() => finish(), 15000)
    function finish(data?: ArrayBuffer) {
      clearTimeout(timer)
      worker.terminate()
      resolve(data ? new Uint8Array(data) : undefined)
    }
    worker.onmessage = event => finish(event.data)
    worker.onerror = () => finish()
    worker.postMessage(faces.slice(0, 4))
  })
}

// Only the player's personal panorama needs rendering. Fixed scenes are
// packaged with the app so starting a game never waits for a static PNG.
export function previewPanorama(): Promise<Uint8Array | undefined> {
  if (!cached) {
    const task = exportPanorama().catch(() => undefined)
    cached = task
    void task.then(bytes => { if (!bytes && cached === task) cached = undefined })
  }
  return cached
}

export async function gameAppearance(): Promise<LauncherLook | undefined> {
  try {
    const { accent, scene, motion } = loadAppearance()
    if (scene !== 'panorama') return { accent, scene, motion }
    // Fall back to the last good panorama if Minecraft's assets are slow.
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const png = await Promise.race([
        previewPanorama(),
        new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 1500) })
      ])
      return { accent, scene, motion, png }
    } finally { clearTimeout(timer) }
  } catch { return undefined }
}
