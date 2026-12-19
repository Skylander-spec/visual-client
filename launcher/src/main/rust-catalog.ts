import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { rustModsDirectory } from './horizon'
import { VError } from './errors'

const INDEX_URL = 'https://horizon-rust.github.io/horizon-mods/index.json'
type CatalogKind = 'mod' | 'shader' | 'native-mod' | 'resourcepack'
type Asset = { name: string; url: string; size: number; sha256?: string; sha512?: string }
type Release = { version: string; game: string; api: string; file: Asset }
type Project = { id: string; name: string; summary: string; kind: CatalogKind; versions: Release[] }
type Registry = { schema: number; projects: Project[]; revoked?: { sha256: string }[] }
type Entry = { id: string; name: string; summary: string; kind: CatalogKind; version: string; asset?: Asset; nativeBuild?: boolean }
// These registry content packs accompany separate native engine modules.
const NATIVE_CONTENT = new Set(['deepbore_quarry', 'projecte', 'voltz', 'wayfarer_stones'])

// This exact release rendered a test world in Visual Client 1.9.19.
const COMPLEMENTARY: Entry = {
  id: 'classic:complementary-reimagined',
  kind: 'shader',
  name: 'Complementary Reimagined',
  summary: 'Classic Iris/OptiFine shader pack. This release loaded in a Visual Client Rust test world.',
  version: 'r5.9.3',
  asset: {
    name: 'ComplementaryReimagined_r5.9.3.zip',
    url: 'https://cdn.modrinth.com/data/HVnmMxH1/versions/Bqen1mJX/ComplementaryReimagined_r5.9.3.zip',
    size: 553397,
    sha512: '45304b1d7862afdb2177b7e6226fc9c6737911d17a4ad46cc9c519ca4deb935f05072cd337cd8b19a15bb8062b57b54eceec7bdee4cd572d94858e2946d37d85'
  }
}

export function catalogEntries(index: Registry): Entry[] {
  if (index.schema !== 1 || !Array.isArray(index.projects)) throw new VError('rustCatalog.offline')
  const revoked = new Set((index.revoked ?? []).map(item => item.sha256))
  return index.projects.filter(project => typeof project.id === 'string' && typeof project.name === 'string' &&
    ['mod', 'shader', 'native-mod', 'resourcepack'].includes(project.kind) && Array.isArray(project.versions))
    .map(project => {
      const nativeBuild = project.kind === 'native-mod' || (project.kind === 'mod' && NATIVE_CONTENT.has(project.id))
      const compatible = project.versions.find(release => {
        const file = release.file
        // Registry shaders still advertise 0.1 but use newer manifest fields
        // rejected by this engine. List them without offering their download.
        return !nativeBuild && project.kind === 'mod' && release.game === '26.3' &&
          ['0.1', '0.2', '0.3'].includes(release.api) && file &&
          typeof file.name === 'string' && !/[\\/:]/.test(file.name) && file.name.endsWith('.hmod') &&
          Number.isSafeInteger(file.size) && file.size > 0 && file.size <= 64 * 1024 * 1024 &&
          typeof file.sha256 === 'string' && /^[a-f0-9]{64}$/.test(file.sha256) && !revoked.has(file.sha256) &&
          typeof file.url === 'string' && file.url.startsWith('https://github.com/horizon-rust/horizon-mods/releases/download/')
      })
      return {
        id: 'registry:' + project.id, kind: project.kind, name: project.name, summary: project.summary ?? '',
        version: (compatible ?? project.versions[0])?.version ?? '', nativeBuild,
        asset: compatible && { ...compatible.file, sha512: undefined }
      }
    })
}

let cached: { until: number; entries: Entry[] } | undefined
async function registry(force = false): Promise<Entry[]> {
  if (!force && cached && cached.until > Date.now()) return cached.entries
  const response = await fetch(INDEX_URL, { signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw new VError('rustCatalog.offline')
  const entries = catalogEntries(await response.json() as Registry)
  cached = { entries, until: Date.now() + 5 * 60_000 }
  return entries
}

function directory(mods: string, kind: CatalogKind): string {
  return kind === 'shader' ? path.join(path.dirname(mods), 'shaderpacks') : mods
}

export async function listRustCatalog(id: string, refresh = false) {
  const mods = rustModsDirectory(id)
  let entries: Entry[] = []
  let offline = false
  try { entries = await registry(refresh) } catch { offline = true }
  return {
    offline,
    entries: [...entries, COMPLEMENTARY].map(({ asset, ...entry }) => ({
      ...entry,
      downloadable: Boolean(asset),
      installed: Boolean(asset && fs.existsSync(path.join(directory(mods, entry.kind), asset.name)))
    }))
  }
}

export async function downloadRustCatalogEntry(id: string, entryId: string): Promise<string> {
  const mods = rustModsDirectory(id)
  const entry = entryId === COMPLEMENTARY.id ? COMPLEMENTARY : (await registry()).find(item => item.id === entryId)
  const asset = entry?.asset
  if (!entry || !asset) throw new VError('rustCatalog.unsupported')
  const dest = directory(mods, entry.kind)
  const target = path.join(dest, asset.name)
  if (fs.existsSync(target)) return asset.name
  const response = await fetch(asset.url, { signal: AbortSignal.timeout(60000) })
  if (!response.ok || !response.body) throw new VError('rustCatalog.download')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > asset.size) throw new VError('rustCatalog.checksum')
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  const bytes = Buffer.concat(chunks)
  const digest = crypto.createHash(asset.sha512 ? 'sha512' : 'sha256').update(bytes).digest('hex')
  if (size !== asset.size || digest !== (asset.sha512 ?? asset.sha256)) throw new VError('rustCatalog.checksum')
  await fs.promises.mkdir(dest, { recursive: true })
  const temp = path.join(dest, `.${crypto.randomUUID()}.download`)
  try {
    await fs.promises.writeFile(temp, bytes, { flag: 'wx' })
    await fs.promises.copyFile(temp, target, fs.constants.COPYFILE_EXCL)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  } finally {
    await fs.promises.rm(temp, { force: true })
  }
  return asset.name
}
