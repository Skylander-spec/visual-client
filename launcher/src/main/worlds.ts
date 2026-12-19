import fs from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'

export interface LocalWorld {
  id: string
  name: string
  lastModified: string
  versionName?: string
  canQuickPlay: boolean
  iconDataUrl?: string
}

// Only release versions with Mojang's official Quick Play arguments are accepted.
export function supportsQuickPlay(version: string): boolean {
  if (!/^\d+\.\d+(?:\.\d+)?$/.test(version)) return false
  const [major, minor] = version.split('.').map(Number)
  return major === 1 ? minor >= 20 : major >= 26
}

function validWorldId(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 255 &&
    id !== '.' && id !== '..' && !id.startsWith('-') && !/[\\/:"\x00-\x1f\x7f]/.test(id)
}

/** A bounded, non-following read. World files are untrusted imported content. */
function readFile(file: string, limit: number): { data: Buffer; modified: Date } {
  if (!fs.lstatSync(file).isFile()) throw new Error('Keine reguläre Weltdatei.')
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0))
  try {
    const stat = fs.fstatSync(fd)
    if (!stat.isFile() || stat.size <= 0 || stat.size > limit) throw new Error('Weltdatei ist zu groß oder leer.')
    const data = Buffer.alloc(stat.size)
    let offset = 0
    while (offset < data.length) {
      const read = fs.readSync(fd, data, offset, data.length - offset, offset)
      if (!read) throw new Error('Weltdatei wurde während des Lesens geändert.')
      offset += read
    }
    return { data, modified: stat.mtime }
  } finally { fs.closeSync(fd) }
}

/** Read only LevelName and Version.Name; never change or migrate level.dat. */
export function worldMetadata(compressed: Buffer): { name?: string; versionName?: string } {
  const data = gunzipSync(compressed, { maxOutputLength: 8 * 1024 * 1024 })
  let offset = 0
  let nodes = 0
  const bytes = (size: number): Buffer => {
    if (!Number.isSafeInteger(size) || size < 0 || offset + size > data.length) throw new Error('Ungültige NBT-Länge.')
    const result = data.subarray(offset, offset + size)
    offset += size
    return result
  }
  const string = (): string => bytes(bytes(2).readUInt16BE()).toString('utf8')
  const value = (type: number, depth: number): unknown => {
    if (++nodes > 100_000 || depth > 32) throw new Error('NBT-Grenze überschritten.')
    switch (type) {
      case 1: return bytes(1).readInt8()
      case 2: return bytes(2).readInt16BE()
      case 3: return bytes(4).readInt32BE()
      case 4: bytes(8); return undefined
      case 5: bytes(4); return undefined
      case 6: bytes(8); return undefined
      case 7: case 11: case 12: {
        const count = bytes(4).readInt32BE()
        bytes(count * (type === 7 ? 1 : type === 11 ? 4 : 8))
        return undefined
      }
      case 8: return string()
      case 9: {
        const child = bytes(1).readUInt8()
        const count = bytes(4).readInt32BE()
        if (count < 0 || count > 100_000) throw new Error('Ungültige NBT-Liste.')
        for (let index = 0; index < count; index++) value(child, depth + 1)
        return undefined
      }
      case 10: {
        const result: Record<string, unknown> = Object.create(null)
        for (;;) {
          const child = bytes(1).readUInt8()
          if (child === 0) return result
          const key = string()
          result[key] = value(child, depth + 1)
        }
      }
      default: throw new Error('Unbekannter NBT-Typ.')
    }
  }
  if (bytes(1).readUInt8() !== 10) throw new Error('NBT-Wurzel fehlt.')
  string()
  const root = value(10, 0) as Record<string, any>
  const info = root.Data
  return {
    name: typeof info?.LevelName === 'string' ? info.LevelName.replace(/§./g, '').slice(0, 200) : undefined,
    versionName: typeof info?.Version?.Name === 'string' ? info.Version.Name.slice(0, 80) : undefined
  }
}

function savesDirectory(gameDirectory: string): string | null {
  // Resolve the configured root once, but reject a linked instance or saves folder.
  if (!fs.existsSync(gameDirectory)) return null
  if (!fs.lstatSync(gameDirectory).isDirectory()) throw new Error('Ungültiger Profilordner.')
  const root = fs.realpathSync(gameDirectory)
  const saves = path.join(root, 'saves')
  if (!fs.existsSync(saves)) return null
  if (!fs.lstatSync(saves).isDirectory() || fs.realpathSync(saves) !== saves) {
    throw new Error('Verknüpfte Weltordner werden nicht direkt geöffnet. Bitte das Minecraft-Menü verwenden.')
  }
  return saves
}

function readWorld(saves: string, id: string, version: string): LocalWorld | null {
  if (!validWorldId(id)) return null
  const directory = path.join(saves, id)
  try {
    if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync(directory) !== directory) return null
    const level = readFile(path.join(directory, 'level.dat'), 2 * 1024 * 1024)
    let metadata: ReturnType<typeof worldMetadata> = {}
    try { metadata = worldMetadata(level.data) } catch { /* Still show the world; direct launch remains disabled. */ }
    const world: LocalWorld = {
      id, name: metadata.name || id, lastModified: level.modified.toISOString(),
      versionName: metadata.versionName,
      // Upgrades/downgrades stay behind Minecraft's own confirmation/backup screens.
      canQuickPlay: supportsQuickPlay(version) && metadata.versionName === version
    }
    try {
      const icon = readFile(path.join(directory, 'icon.png'), 256 * 1024).data
      if (icon.length >= 24 && icon.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
          icon.toString('ascii', 12, 16) === 'IHDR' && icon.readUInt32BE(16) === 64 && icon.readUInt32BE(20) === 64) {
        world.iconDataUrl = `data:image/png;base64,${icon.toString('base64')}`
      }
    } catch { /* An icon is optional. */ }
    return world
  } catch { return null }
}

export async function listWorlds(gameDirectory: string, version: string): Promise<{ supported: boolean; worlds: LocalWorld[] }> {
  const saves = savesDirectory(gameDirectory)
  const worlds: LocalWorld[] = []
  if (saves) {
    const folders = (await fs.promises.readdir(saves, { withFileTypes: true }))
      .filter(entry => entry.isDirectory()).slice(0, 1000)
    let iconBudget = 8 * 1024 * 1024
    for (const entry of folders) {
      // Yield between bounded NBT reads so large libraries cannot monopolize Electron.
      await new Promise<void>(resolve => setImmediate(resolve))
      const world = readWorld(saves, entry.name, version)
      if (!world) continue
      if (world.iconDataUrl) {
        if (world.iconDataUrl.length > iconBudget) delete world.iconDataUrl
        else iconBudget -= world.iconDataUrl.length
      }
      worlds.push(world)
    }
  }
  worlds.sort((a, b) => b.lastModified.localeCompare(a.lastModified) || a.name.localeCompare(b.name))
  return { supported: supportsQuickPlay(version), worlds }
}

export function quickPlayArguments(gameDirectory: string, version: string, worldId: unknown): string[] {
  if (!validWorldId(worldId)) throw new Error('Ungültiger Weltordner.')
  if (!supportsQuickPlay(version)) throw new Error('Direktstart benötigt Minecraft Java 1.20 oder neuer.')
  const saves = savesDirectory(gameDirectory)
  const world = saves && readWorld(saves, worldId, version)
  if (!world) throw new Error('Diese lokale Welt ist nicht mehr verfügbar. Bitte die Weltliste aktualisieren.')
  if (!world.canQuickPlay) throw new Error('Die gespeicherte Weltversion stimmt nicht mit dem Profil überein oder ist unbekannt. Bitte über das Minecraft-Menü öffnen und dort die Versions- und Sicherungshinweise beachten.')
  return ['--quickPlaySingleplayer', world.id]
}
