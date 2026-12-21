import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { nativeImage } from 'electron'
import { DATA_DIR } from './paths'
import { getActiveAccount, type Account } from './auth'
import { VError } from './errors'
import { expandLegacy, fitArms, isModel, type SkinModel } from '../shared/skin-layout'

export const SKINS_DIR = path.join(DATA_DIR, 'skins')
const selections = path.join(SKINS_DIR, 'local.json')
const signature = Buffer.from('89504e470d0a1a0a', 'hex')
const limit = 1024 * 1024
export type Selection = { name: string; variant: SkinModel }
export type LocalSkin = Selection & { dataUrl: string }
type Library = { accounts: Record<string, Selection>; models: Record<string, SkinModel> }

export function fileIn(dir: string, name: string): string {
  if (typeof name !== 'string' || !name.trim() || name.length > 255 || /[\\/:*\x00-\x1f?"<>|]/.test(name) ||
      name === '.' || name === '..') throw new VError('error.skinMissing')
  let file = path.join(dir,name + '.png')
  // An existing library may contain a mixed-case extension on a case-sensitive filesystem.
  if (!fs.existsSync(file) && fs.existsSync(dir)) {
    const found = fs.readdirSync(dir).find(f=>f.slice(0,-4)===name && /\.png$/i.test(f))
    if (found) file = path.join(dir,found)
  }
  if (fs.existsSync(file) && !fs.lstatSync(file).isFile()) throw new VError('error.skinMissing')
  return file
}

function library(): Library {
  const clean: Library = { accounts: Object.create(null), models: Object.create(null) }
  if (!fs.existsSync(selections)) return clean
  let saved: Library
  try {
    saved = JSON.parse(fs.readFileSync(selections, 'utf8')) as Library
    if (!saved || typeof saved !== 'object' ||
        [saved.accounts,saved.models].some(r=>!r || typeof r!=='object' || Array.isArray(r))) throw Error()
  } catch { throw new VError('error.skinLibrary') }
  for (const [id,s] of Object.entries(saved.accounts)) {
    if (s && typeof s.name === 'string' && isModel(s.variant)) clean.accounts[id] = s
  }
  for (const [name,model] of Object.entries(saved.models)) if (isModel(model)) clean.models[name] = model
  return clean
}

export function atomicWrite(file: string, contents: string | Buffer): void {
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(temp, contents, { flag: 'wx' })
    fs.renameSync(temp, file)
  } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp) }
}

function persist(data: Library): void {
  fs.mkdirSync(SKINS_DIR, {recursive:true})
  atomicWrite(selections, JSON.stringify(data,null,2))
}

export function models(): Record<string,SkinModel> {
  try { return library().models }
  catch { return Object.create(null) } // Browsing is still safe. Writes require an intact library.
}

export function rememberModel(name: string, variant: SkinModel): void {
  const data = library()
  data.models[name] = variant
  persist(data)
}

/** A file may be equipped by more than one local account. */
export function moveSelections(from: string, to: string | null): void {
  const data = library()
  let changed = false
  if (data.models[from]) {
    if (to) data.models[to] = data.models[from]
    delete data.models[from]
    changed = true
  }
  for (const [id,item] of Object.entries(data.accounts)) if (item.name === from) {
    if (to) item.name = to
    else delete data.accounts[id]
    changed = true
  }
  if (changed) persist(data)
}

/** Check the header before handing bytes to the native decoder. */
export function checkSkin(bytes: Buffer): Electron.NativeImage {
  if (bytes.length < 45 || bytes.length > limit || !bytes.subarray(0,8).equals(signature) ||
      bytes.toString('ascii',12,16) !== 'IHDR' || bytes.readUInt32BE(16) !== 64 ||
      ![32,64].includes(bytes.readUInt32BE(20))) throw new VError('error.invalidSkin')
  const img = nativeImage.createFromBuffer(bytes)
  if (img.isEmpty() || img.getSize().width !== 64 || img.getSize().height !== bytes.readUInt32BE(20))
    throw new VError('error.invalidSkin')
  return img
}

export function readSkin(file: string): Buffer {
  if (!fs.existsSync(file)) throw new VError('error.skinMissing')
  if (!fs.statSync(file).isFile() || fs.statSync(file).size > limit) throw new VError('error.invalidSkin')
  const bytes = fs.readFileSync(file)
  checkSkin(bytes)
  return bytes
}

export function skinBytes(dataUrl: string): Buffer {
  if (typeof dataUrl !== 'string' || dataUrl.length > 2*limit || !/^data:image\/png;base64,[\w+/]+={0,2}$/.test(dataUrl))
    throw new VError('error.invalidSkin')
  const bytes = Buffer.from(dataUrl.slice(22),'base64')
  checkSkin(bytes)
  return bytes
}

export function skinForModel(skin: LocalSkin, target: SkinModel): Buffer {
  const source = checkSkin(Buffer.from(skin.dataUrl.slice(22),'base64'))
  const model = source.getSize().height === 32 ? 'classic' : skin.variant
  const raw = fitArms(expandLegacy(source.toBitmap()),model,target)
  return nativeImage.createFromBitmap(Buffer.from(raw),{width:64,height:64}).toPNG()
}

export function currentSkin(account: Account | null): LocalSkin | null {
  if (account?.type !== 'offline') return null
  try {
    const choice = library().accounts[account.id]
    if (!choice) return null
    const bytes = readSkin(fileIn(SKINS_DIR,choice.name))
    return { ...choice, dataUrl: 'data:image/png;base64,' + bytes.toString('base64') }
  } catch { return null } // Missing file or unreadable preferences. Keep both intact for recovery.
}

/** Local-only IPC. Never falls back to uploading a skin if the account was switched. */
export function selectSkin(id: string, name: string | null, variant: SkinModel): LocalSkin | null {
  const account = getActiveAccount()
  if (!account || account.type !== 'offline' || account.id !== id) throw new VError('error.accountChanged')
  if (!isModel(variant)) throw new VError('error.invalidSkin')
  const data = library()
  if (name === null) delete data.accounts[id]
  else {
    const bytes = readSkin(fileIn(SKINS_DIR,name))
    data.accounts[id] = { name, variant: bytes.readUInt32BE(20) === 32 ? 'classic' : variant }
  }
  persist(data)
  return currentSkin(account)
}
