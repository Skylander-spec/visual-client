import { promises as fs } from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { accents, type LauncherLook } from '../shared/launcher-look'
import { DATA_DIR } from './paths'

function background(data: unknown, panoramic: boolean): Buffer | undefined {
  if (!ArrayBuffer.isView(data) || data.byteLength < 33 || data.byteLength > (panoramic ? 12 : 6) * 1024 * 1024) return
  const png = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  if (png.subarray(0, 16).toString('hex') !== '89504e470d0a1a0a0000000d49484452') return
  const width = png.readUInt32BE(16)
  if ((width !== 1440 && !(panoramic && width === 3840)) || png.readUInt32BE(20) !== 810) return
  return png
}

async function replace(file: string, value: string | Buffer): Promise<void> {
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    await fs.writeFile(temp, value, { flag: 'wx' })
    await fs.rename(temp, file)
  } finally { await fs.unlink(temp).catch(() => {}) }
}

// The launcher owns the snapshot. Only the in-game button writes enabled.txt.
// Keeping them separate also permits starting a second profile while playing.
export async function prepareLauncherLook(prefs: LauncherLook | undefined, scenesDir: string): Promise<string | undefined> {
  const dir = path.join(DATA_DIR, 'launcher-look')
  try {
    await fs.mkdir(dir, { recursive: true })
    if (!prefs) return dir
    const [, base, light] = accents.find(row => row[0] === prefs.accent) ?? accents[0]
    const scene = ['sakura', 'sunset', 'village', 'panorama'].find(id => id === prefs.scene) ?? 'sakura'
    const file = path.join(dir, scene + '.png')
    const previous = await fs.stat(file).catch(() => undefined)
    let png = scene === 'panorama' ? background(prefs.png, true) : undefined
    if (!png && (scene !== 'panorama' || !previous?.size)) {
      const asset = scene === 'panorama' ? 'sakura' : scene
      const bundled = await fs.readFile(path.join(scenesDir, asset + '.png')).catch(() => undefined)
      png = background(bundled, false)
    }
    if (png && (previous?.size !== png.length || !png.equals(await fs.readFile(file)))) {
      await replace(file, png)
    }
    await replace(path.join(dir, 'appearance.json'), JSON.stringify({
      accent: parseInt(base.slice(1), 16), bright: parseInt(light.slice(1), 16),
      motion: prefs.motion === true, scene
    }))
    return dir
  } catch {
    // A read-only folder should not prevent a game from starting.
    return dir
  }
}
