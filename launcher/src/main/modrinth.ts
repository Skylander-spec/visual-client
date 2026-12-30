import { isNativeEngine } from '../shared/engines'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { pipeline } from 'stream/promises'
import { Readable, Transform } from 'stream'
import AdmZip from 'adm-zip'
import { instanceDir } from './paths'
import { getProfile, updateMods, InstalledMod } from './profiles'
import { VError } from './errors'

const API = 'https://api.modrinth.com/v2'
const UA = 'visual-client/1.0.0 (magel82@gmx.de)'

/**
 * Wählt die spielbare Datei einer Version. Wichtig: `-sources`/`-javadoc`/`-dev`
 * niemals installieren — deren fabric.mod.json enthält nur eine Vorlage
 * (`${mod_id}`), an der Fabric die gesamte Mod-Suche abbricht und das Spiel gar
 * nicht mehr startet.
 */
function pickFile<T extends { filename: string; primary: boolean }>(files: T[]): T {
  const usable = files.filter((f) => !/-(sources|javadoc|dev)\.jar$/i.test(f.filename))
  const pool = usable.length ? usable : files
  return pool.find((f) => f.primary) ?? pool[0]
}

async function api<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new VError('error.modrinth', { status: res.status })
  return res.json() as Promise<T>
}

export interface SearchHit {
  project_id: string
  slug?: string
  title: string
  description: string
  icon_url: string | null
  downloads: number
  author: string
  categories: string[]
}

export type ProjectType = 'mod' | 'resourcepack' | 'shader'

export interface SearchOpts {
  query: string
  mcVersion: string
  loader: string
  projectType?: ProjectType
  offset?: number
  sort?: 'relevance' | 'downloads' | 'newest' | 'follows'
  category?: string
}

export async function searchMods(opts: SearchOpts): Promise<{ hits: SearchHit[]; total_hits: number }> {
  const type = opts.projectType ?? 'mod'
  const facetList = [[`versions:${opts.mcVersion}`], [`project_type:${type}`]]
  // Loader-Filter nur für Mods — Resourcepacks/Shader sind loader-unabhängig
  if (type === 'mod') facetList.unshift([`categories:${opts.loader}`])
  if (opts.category) facetList.push([`categories:${opts.category}`])
  const index = opts.sort ?? (opts.query ? 'relevance' : 'downloads')
  const url = `${API}/search?query=${encodeURIComponent(opts.query)}&facets=${encodeURIComponent(
    JSON.stringify(facetList)
  )}&limit=20&offset=${opts.offset ?? 0}&index=${index}`
  return api(url)
}

interface ModrinthVersion {
  id: string
  name: string
  version_number: string
  date_published: string
  files: { url: string; filename: string; primary: boolean }[]

  dependencies?: { project_id: string | null; dependency_type: string }[]
}

async function latestVersion(
  projectId: string,
  mcVersion: string,
  loader: string | null
): Promise<ModrinthVersion | null> {
  const loaderQuery = loader ? `loaders=${encodeURIComponent(JSON.stringify([loader]))}&` : ''
  const versions = await api<ModrinthVersion[]>(
    `${API}/project/${projectId}/version?${loaderQuery}` +
      `game_versions=${encodeURIComponent(JSON.stringify([mcVersion]))}`
  )
  return versions[0] ?? null
}

const TYPE_FOLDERS: Record<ProjectType, string> = {
  mod: 'mods',
  resourcepack: 'resourcepacks',
  shader: 'shaderpacks'
}

/** Bricht ab, wenn so lange kein einziges Byte mehr ankommt. */
const STILLSTAND_MS = 60_000

/**
 * Datei laden, optional mit Fortschritt.
 *
 * Ohne `onProgress` meldet ein großer Download nichts — beim Java-Paket
 * (rund 180 MB) stand die Oberfläche minutenlang still und wirkte
 * abgestürzt. Zusätzlich wacht ein Stillstands-Wächter: reißt die
 * Verbindung ab, hing der Vorgang vorher unbegrenzt, weil fetch von sich
 * aus keine Zeitgrenze kennt.
 */
export async function downloadFile(
  url: string,
  dest: string,
  onProgress?: (geladen: number, gesamt: number) => void
): Promise<void> {
  const abbruch = new AbortController()
  let wecker: NodeJS.Timeout | undefined
  const anstossen = (): void => {
    if (wecker) clearTimeout(wecker)
    wecker = setTimeout(() => abbruch.abort(), STILLSTAND_MS)
  }

  try {
    anstossen()
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: abbruch.signal })
    if (!res.ok || !res.body) throw new VError('error.download', { status: res.status })

    const gesamt = Number(res.headers.get('content-length') ?? 0)
    let geladen = 0
    const zaehlen = new Transform({
      transform(stueck, _kodierung, weiter) {
        geladen += stueck.length
        anstossen()
        onProgress?.(geladen, gesamt)
        weiter(null, stueck)
      }
    })
    await pipeline(Readable.fromWeb(res.body as never), zaehlen, fs.createWriteStream(dest))
  } catch (err) {
    // Angefangene Datei nicht liegen lassen — sonst gilt sie beim nächsten
    // Versuch als fertig vorhanden.
    try {
      fs.rmSync(dest, { force: true })
    } catch {
      /* egal */
    }
    if (abbruch.signal.aborted) throw new VError('error.downloadStalled')
    throw err
  } finally {
    if (wecker) clearTimeout(wecker)
  }
}

export async function installMod(
  profileId: string,
  projectId: string,
  kind: ProjectType = 'mod',
  replaceFile?: string
): Promise<InstalledMod & { missingDependencies?: string[] }> {
  const profile = getProfile(profileId)
  if (!profile) throw new VError('error.profileMissing')
  if (isNativeEngine(profile.engine)) throw new VError('engine.modsHint')
  // Only an explicit catalog install can create a missing file. A repair or
  // update belongs to one active file and must not resurrect stale entries.
  let selectedStat: fs.Stats | undefined
  const checkSelection = (records: InstalledMod[]) => {
    if (replaceFile === undefined) return
    const tracked = records.some(item =>
      (item.kind ?? 'mod') === kind && item.projectId === projectId && item.fileName === replaceFile
    )
    if (!tracked || path.basename(replaceFile) !== replaceFile || /\.disabled$/i.test(replaceFile)) {
      throw new VError('error.contentChanged')
    }
    const stat = fs.lstatSync(path.join(instanceDir(profileId), TYPE_FOLDERS[kind], replaceFile), { throwIfNoEntry: false })
    if (!stat?.isFile() || (selectedStat && (selectedStat.ino !== stat.ino ||
        selectedStat.size !== stat.size || selectedStat.mtimeMs !== stat.mtimeMs))) {
      throw new VError('error.contentChanged')
    }
    selectedStat = stat
  }
  checkSelection(profile.mods)
  const loader = profile.loader ?? 'forge'
  // Resourcepacks/Shader sind loader-unabhängig
  const version = await latestVersion(projectId, profile.mcVersion, kind === 'mod' ? loader : null)
  if (!version) {
    throw new VError(
      kind === 'mod' ? 'error.noLoaderVersion' : 'error.noVersion',
      { loader, version: profile.mcVersion }
    )
  }
  const file = pickFile(version.files)
  const project = await api<{ title: string; icon_url: string | null }>(`${API}/project/${projectId}`)

  const destDir = path.join(instanceDir(profileId), TYPE_FOLDERS[kind])
  if (replaceFile !== undefined) checkSelection(getProfile(profileId)?.mods ?? [])
  fs.mkdirSync(destDir, { recursive: true })
  if (path.basename(file.filename) !== file.filename) throw new Error('Invalid mod filename')
  const staged = path.join(destDir, `.${randomUUID()}.download`)
  let current: InstalledMod[]
  try {
    await downloadFile(file.url, staged)
    const fresh = getProfile(profileId)
    if (!fresh || fresh.loader !== profile.loader || fresh.mcVersion !== profile.mcVersion || isNativeEngine(fresh.engine)) {
      throw new VError('error.profileMissing')
    }
    checkSelection(fresh.mods)
    current = fresh.mods
    const previous = current.find(m => m.projectId === projectId && (m.kind ?? 'mod') === kind)
    const oldName = replaceFile ?? (kind === 'mod' ? previous?.fileName : undefined)
    const oldPath = oldName && path.basename(oldName) === oldName ? path.join(destDir, oldName) : null
    const disabled = oldPath && fs.existsSync(oldPath + '.disabled') && !fs.existsSync(oldPath)
    const target = path.join(destDir, file.filename + (disabled ? '.disabled' : ''))
    const previousPath = oldPath && (disabled ? oldPath + '.disabled' : oldPath)
    if (replaceFile !== undefined && previousPath !== target &&
        (fs.existsSync(target) || fs.existsSync(target + '.disabled'))) throw new VError('error.contentChanged')
    let backup: string | undefined
    if (previousPath && previousPath !== target && fs.existsSync(previousPath)) {
      const backups = path.join(instanceDir(profileId), 'content-backups', randomUUID())
      fs.mkdirSync(backups, { recursive: true })
      backup = path.join(backups, path.basename(previousPath))
      fs.renameSync(previousPath, backup)
    }
    try {
      fs.renameSync(staged, target)
    } catch (error) {
      if (backup && previousPath) fs.renameSync(backup, previousPath)
      throw error
    }
  } finally {
    fs.rmSync(staged, { force: true })
  }

  const installed: InstalledMod = {
    projectId,
    versionId: version.id,
    fileName: file.filename,
    name: project.title,
    iconUrl: project.icon_url ?? undefined,
    kind
  }
  const mods = current.filter((m) => m.projectId !== projectId)
  mods.push(installed)
  updateMods(profileId, mods)

  // A click installs exactly one file. Report other required projects for manual selection.
  if (kind === 'mod' && version.dependencies?.length) {
    const required = new Set((version.dependencies ?? [])
      .filter(dep => dep.dependency_type === 'required' && dep.project_id)
      .map(dep => dep.project_id!))
    const enabled = new Set(listInstalledContent(profileId)
      .filter(item => item.kind === 'mod' && item.enabled)
      .flatMap(item => item.projectIds ?? []))
    const missing = [...required].filter(id => !enabled.has(id))
    if (missing.length) return { ...installed, missingDependencies: missing }
  }
  return installed
}

export function uninstallMod(profileId: string, projectId: string): void {
  const profile = getProfile(profileId)
  if (!profile) return
  const mod = profile.mods.find((m) => m.projectId === projectId)
  if (mod) {
    const folder = TYPE_FOLDERS[(mod.kind as ProjectType) ?? 'mod'] ?? 'mods'
    const file = path.join(instanceDir(profileId), folder, mod.fileName)
    if (fs.existsSync(file)) fs.unlinkSync(file)
  }
  updateMods(profileId, profile.mods.filter((m) => m.projectId !== projectId))
}

export interface UpdateInfo {
  projectId: string
  name: string
  currentVersionId: string
  latestVersionId: string
  latestName: string
}

export async function checkUpdates(profileId: string): Promise<UpdateInfo[]> {
  const profile = getProfile(profileId)
  if (!profile || isNativeEngine(profile.engine)) return []
  const updates: UpdateInfo[] = []
  const checked = new Set<string>()
  for (const mod of listInstalledContent(profileId)) {
    if (!mod.enabled || !mod.projectId || !mod.versionId || checked.has(mod.projectId)) continue
    checked.add(mod.projectId)
    try {
      const loader = (mod.kind ?? 'mod') === 'mod' ? profile.loader ?? 'forge' : null
      const latest = await latestVersion(mod.projectId, profile.mcVersion, loader)
      if (latest && latest.id !== mod.versionId) {
        updates.push({
          projectId: mod.projectId,
          name: mod.name,
          currentVersionId: mod.versionId,
          latestVersionId: latest.id,
          latestName: latest.version_number
        })
      }
    } catch {
      // Mod evtl. entfernt — ignorieren
    }
  }
  return updates
}

export interface InstalledItem {
  name: string
  fileName: string
  kind: ProjectType
  projectId?: string
  projectIds?: string[]
  versionId?: string
  iconUrl?: string
  enabled: boolean
}

function prettyName(file: string): string {
  return file
    .replace(/\.(jar|zip|disabled)$/gi, '')
    .replace(/[-_]/g, ' ')
    .replace(/\s*\d[\d.+]*.*$/, '') // Versionsnummern hinten abschneiden
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || file
}

/**
 * Scannt die echten Profil-Ordner (mods/resourcepacks/shaderpacks) und listet
 * ALLE Inhalte — auch automatische Abhängigkeiten, den Branding-Mod und
 * manuell abgelegte Dateien. Namen/Icons kommen aus der Tracking-Liste,
 * wo vorhanden; sonst aus dem Dateinamen.
 */
export function listInstalledContent(profileId: string): InstalledItem[] {
  const profile = getProfile(profileId)
  if (!profile || isNativeEngine(profile.engine)) return []
  const dir = instanceDir(profileId)
  // Older packs could track both a slug and a project ID for the same file.
  // Keep the aliases for catalog matching. Expose one row per real file.
  const tracked = new Map<string, InstalledMod[]>()
  for (const m of profile.mods) {
    const key = (m.kind ?? 'mod') + '/' + m.fileName.replace(/\.disabled$/i, '')
    const entries = tracked.get(key) ?? []
    entries.push(m)
    tracked.set(key, entries)
  }

  const items: InstalledItem[] = []
  const scan = (folder: string, kind: ProjectType, exts: string[]): void => {
    const p = path.join(dir, folder)
    if (!fs.existsSync(p)) return
    for (const f of fs.readdirSync(p)) {
      let isDir = false
      try {
        isDir = fs.statSync(path.join(p, f)).isDirectory()
      } catch {
        continue
      }
      const lower = f.toLowerCase()
      if (!isDir && !exts.some((e) => lower.endsWith(e) || lower.endsWith(e + '.disabled'))) continue
      const base = f.replace(/\.disabled$/i, '')
      const entries = isDir ? undefined : tracked.get(kind + '/' + base)
      const t = entries?.at(-1)
      items.push({
        name: t?.name ?? prettyName(base),
        fileName: f,
        kind,
        projectId: t?.projectId,
        projectIds: entries && [...new Set(entries.map(m => m.projectId))],
        versionId: t?.versionId,
        iconUrl: t?.iconUrl,
        enabled: !lower.endsWith('.disabled')
      })
    }
  }
  scan('mods', 'mod', ['.jar'])
  scan('resourcepacks', 'resourcepack', ['.zip'])
  scan('shaderpacks', 'shader', ['.zip'])
  return items.sort((a, b) => a.name.localeCompare(b.name))
}

const TYPE_FOLDER_NAMES: Record<ProjectType, string> = {
  mod: 'mods',
  resourcepack: 'resourcepacks',
  shader: 'shaderpacks'
}

/** Beliebige Inhalts-Datei entfernen (auch untracked). */
export function removeContentFile(profileId: string, kind: ProjectType, fileName: string): void {
  const dir = instanceDir(profileId)
  const target = path.join(dir, TYPE_FOLDER_NAMES[kind], fileName)
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true })
  }
  // aus der Tracking-Liste nehmen, falls vorhanden
  const profile = getProfile(profileId)
  if (profile) {
    const base = fileName.replace(/\.disabled$/i, '')
    updateMods(
      profileId,
      profile.mods.filter((m) => (m.kind ?? 'mod') !== kind || m.fileName.replace(/\.disabled$/i, '') !== base)
    )
  }
}

/** Inhalt an/aus schalten (.jar <-> .jar.disabled). */
export function toggleContentFile(
  profileId: string,
  kind: ProjectType,
  fileName: string
): boolean {
  const dir = instanceDir(profileId)
  const folder = path.join(dir, TYPE_FOLDER_NAMES[kind])
  const src = path.join(folder, fileName)
  if (!fs.existsSync(src)) return false
  const disabled = fileName.toLowerCase().endsWith('.disabled')
  const dest = disabled
    ? path.join(folder, fileName.replace(/\.disabled$/i, ''))
    : path.join(folder, fileName + '.disabled')
  fs.renameSync(src, dest)
  return !disabled // neuer enabled-Status
}

/** .mrpack-Modpack in ein Profil importieren (Modrinth-Format). */
export async function importMrpack(profileId: string, mrpackPath: string): Promise<number> {
  if (isNativeEngine(getProfile(profileId)?.engine)) throw new VError('engine.modsHint')
  const profile = getProfile(profileId)
  if (!profile) throw new VError('error.profileMissing')
  const zip = new AdmZip(mrpackPath)
  const indexEntry = zip.getEntry('modrinth.index.json')
  if (!indexEntry) throw new VError('error.mrpackIndex')
  const index = JSON.parse(indexEntry.getData().toString('utf8'))
  const dir = instanceDir(profileId)
  let count = 0
  for (const file of index.files ?? []) {
    const dest = path.join(dir, file.path)
    if (!path.resolve(dest).startsWith(path.resolve(dir))) continue // Zip-Slip-Schutz
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    await downloadFile(file.downloads[0], dest)
    count++
  }
  // overrides/ direkt entpacken
  for (const entry of zip.getEntries()) {
    if (entry.entryName.startsWith('overrides/') && !entry.isDirectory) {
      const rel = entry.entryName.slice('overrides/'.length)
      const dest = path.join(dir, rel)
      if (!path.resolve(dest).startsWith(path.resolve(dir))) continue
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.writeFileSync(dest, entry.getData())
    }
  }
  return count
}
