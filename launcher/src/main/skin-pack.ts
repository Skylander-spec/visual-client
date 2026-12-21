import fs from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { atomicWrite, skinForModel, type LocalSkin } from './local-skin'
import { VError } from './errors'

const archive = 'Visual-Local-Skin.zip'
const marker = 'visual-client/local-skin-v1'
const names = ['alex','ari','efe','kai','makena','noor','steve','sunny','zuri']

/** Minecraft uses java.util.UUID.hashCode and floorMod to select a default texture.
 * Keep the actual launch UUID and model. Never replace every player's default texture. */
export function skinSlot(uuid: string, version: string) {
  const id = (uuid || '').replace(/-/g,'')
  if (!/^[\da-f]{32}$/i.test(id)) throw new VError('error.skinPack')
  const hash = Buffer.from(id,'hex')
  const key = hash.readInt32BE(0) ^ hash.readInt32BE(4) ^ hash.readInt32BE(8) ^ hash.readInt32BE(12)
  const [major,minor,patch=0] = version.split('.').map(Number)
  const modern = major > 1 || minor > 19 || (minor === 19 && patch >= 3)
  const index = ((key % 18)+18)%18
  const thin = modern ? index < 9 : (key & 1) !== 0
  const texture = modern ? 'player/' + (thin ? 'slim/' : 'wide/') + names[index % 9] : thin ? 'alex' : 'steve'
  return { file:'assets/minecraft/textures/entity/' + texture + '.png', model:thin ? 'slim' as const : 'classic' as const }
}

function format(version: string) {
  const [major,m,p=0] = version.split('.').map(Number)
  if (major > 1 || m > 21 || (m === 21 && p >= 9)) return { min_format:[65,0], max_format:[999,0] }
  const format = m === 21 ? p >= 7 ? 64 : p >= 6 ? 63 : p >= 5 ? 55 : p >= 4 ? 46 : p >= 2 ? 42 : 34
    : m === 20 ? p >= 5 ? 32 : p >= 3 ? 22 : p >= 2 ? 18 : 15
    : m === 19 ? p >= 4 ? 13 : p >= 3 ? 12 : 9
    : m === 18 ? 8 : m === 17 ? 7 : m === 16 && p >= 2 ? 6 : m >= 15 ? 5 : m >= 13 ? 4 : m >= 11 ? 3 : m >= 9 ? 2 : 1
  return { pack_format:format }
}

/** Update only our own entries. Preserve unrelated settings, packs and line endings. */
function patchOptions(text: string, selected: string | null): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(eol)
  for (const key of ['resourcePacks:', 'incompatibleResourcePacks:']) {
    const index = lines.findIndex(line => line.startsWith(key))
    const entry = key === 'resourcePacks:' && selected
    if (index < 0 && !entry) continue
    const values: unknown = index < 0 ? [] : JSON.parse(lines[index].slice(key.length))
    if (!Array.isArray(values) || values.some(v => typeof v !== 'string')) throw new VError('error.skinPack')
    const next = values.filter(v => v !== archive && v !== 'file/'+archive)
    if (entry) next.push(entry)
    if (index < 0) lines.splice(lines.length - (lines.at(-1) === '' ? 1 : 0),0,key+JSON.stringify(next))
    else if (JSON.stringify(values) !== JSON.stringify(next)) lines[index] = key + JSON.stringify(next)
  }
  return lines.join(eol)
}

/** Optional, local resource pack for Java offline play. No jar, mod installation or account changes.
 * Other players sharing the same fallback texture will also look different on this computer. */
export function prepareJavaSkin(dir: string, version: string, uuid: string, skin: LocalSkin | null): void {
  const packs = path.join(dir,'resourcepacks')
  const target = path.join(packs,archive)
  const options = path.join(dir,'options.txt')
  const exists = fs.existsSync(target)
  if (!skin && !exists) return
  try {
    if (exists) {
      const file = fs.lstatSync(target)
      let owned = false
      if (file.isFile() && file.size <= 256*1024) {
        try { owned = new AdmZip(target).getZipComment() === marker }
        catch { /* Treat corrupt archives like an unrelated user file. */ }
      }
      if (!owned) {
        if (skin) throw new VError('error.skinPack')
        return
      }
    }
    const before = fs.existsSync(options) ? fs.readFileSync(options,'utf8') : ''
    const old = /^1\.(?:[89]|1[0-2])(?:\.|$)/.test(version)
    const active = skin && /^(?:1\.(?:[89]|[1-9]\d)|2[6-9])(?:\.|$)/.test(version)
    const after = patchOptions(before,active ? (old ? '' : 'file/') + archive : null)
    if (skin && active) {
      const pack = new AdmZip()
      const slot = skinSlot(uuid,version)
      pack.addZipComment(marker)
      pack.addFile('pack.mcmeta',Buffer.from(JSON.stringify({pack:{description:'Visual Client · Local Skin', ...format(version)}})))
      pack.addFile(slot.file,skinForModel(skin,slot.model))
      fs.mkdirSync(packs,{recursive:true})
      atomicWrite(target,pack.toBuffer())
    }
    if (before !== after) atomicWrite(options,after)
    if (!active && exists) fs.unlinkSync(target)
  } catch { throw new VError('error.skinPack') }
}
