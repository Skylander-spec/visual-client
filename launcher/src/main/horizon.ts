import { isNativeEngine } from '../shared/engines'
import type { FriendLaunch } from './friend-hub'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { spawn, execFile } from 'child_process'
import { promisify } from 'util'
import { clearInterval, setInterval } from 'node:timers'
import AdmZip from 'adm-zip'
import { app } from 'electron'
import { DATA_DIR, MC_ROOT, instanceDir } from './paths'
import { getProfile, touchLastPlayed } from './profiles'
import { downloadFile } from './modrinth'
import { VError } from './errors'
import type { StatusFn } from './launch'
import type { rustSession } from './auth'
import { serverAddress } from '../shared/server-address'

const GAME = 'v0.2.97'
const exec = promisify(execFile)
const busy = new Set<string>()
export async function withIdleNativeProfile<T>(id: string, operation: () => Promise<T>): Promise<T> {
  if (busy.has(id)) throw new VError('engine.busy')
  busy.add(id)
  try { return await operation() }
  finally { busy.delete(id) }
}
async function hash(file: string, algorithm = 'sha256'): Promise<string> {
  const digest = crypto.createHash(algorithm)
  for await (const chunk of fs.createReadStream(file)) digest.update(chunk)
  return digest.digest('hex')
}

function setupLog(id: string, line: string, fresh = false): void {
  try {
    fs.writeFileSync(path.join(instanceDir(id), 'rust-setup.log'),
      `${new Date().toISOString()} ${line}\n`, { flag: fresh ? 'w' : 'a' })
  } catch { /* Logging must not block the setup. */ }
}

function preparationError(err: unknown, id: string): Error {
  const failure = err as { message?: string; stderr?: string; stdout?: string; code?: string | number }
  const output = String(failure.stderr || failure.message || err)
  const detail = output.trim().split(/\r?\n/).filter(Boolean).slice(-1).join('').slice(0, 400)
    .replace(/\bhorizon-prepare(?:\.exe)?\b/gi, 'visual-prepare')
    .replace(/\bHorizon\b/g, 'Visual Client')
  setupLog(id, `Failed (${failure.code ?? 'unknown'}):\n${failure.stdout || ''}\n${output}`)
  if (err instanceof VError) return err
  return new VError('engine.prepareDetail', { detail })
}

async function verifiedDownload(url: string, dest: string, sha1: string): Promise<void> {
  const parsed = new URL(url)
  if (!/^[a-f0-9]{40}$/.test(sha1) || parsed.protocol !== 'https:' ||
      !['piston-meta.mojang.com', 'piston-data.mojang.com', 'launcher.mojang.com', 'launchermeta.mojang.com', 'resources.download.minecraft.net', 'libraries.minecraft.net'].includes(parsed.hostname)) throw new VError('engine.archive')
  if (fs.existsSync(dest) && await hash(dest, 'sha1') === sha1) return
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  const temp = `${dest}.${crypto.randomUUID()}.tmp`
  try {
    await downloadFile(url, temp)
    if (await hash(temp, 'sha1') !== sha1) throw new VError('engine.checksum')
    fs.renameSync(temp, dest)
  } finally {
    fs.rmSync(temp, { force: true })
  }
}

// The Java launcher may have a newer version JSON or a different language
// index with the same id. Give the exporter its own immutable file tree.
// Only add missing files to the shared cache. Never replace a Java file.
async function stageInput(
  source: string, relative: string, url: string, digest: string,
  accepted: readonly string[] = [], aliases: readonly string[] = []
): Promise<string> {
  const file = path.resolve(source, relative)
  const cached = path.resolve(MC_ROOT, relative)
  if (!file.startsWith(source + path.sep) || !cached.startsWith(path.resolve(MC_ROOT) + path.sep)) {
    throw new VError('engine.archive')
  }
  await fs.promises.mkdir(path.dirname(file), {recursive:true})
  const allowed = new Set([digest, ...accepted])
  for (const candidate of [cached, ...aliases]) {
    const stat = await fs.promises.lstat(candidate).catch(() => undefined)
    if (!stat?.isFile()) continue
    // Manifest and index files are small. Copy them so they cannot change
    // under the exporter when another instance updates its Java profile.
    if (file.endsWith('.json')) {
      if (stat.size > 4 * 1024 * 1024) continue
      const bytes = await fs.promises.readFile(candidate)
      if (!allowed.has(crypto.createHash('sha1').update(bytes).digest('hex'))) continue
      await fs.promises.writeFile(file, bytes, {flag:'wx'})
      return file
    }
    // Link content-addressed assets and libraries. Copy on filesystems
    // without hard links, then verify the exact bytes that will be read.
    await fs.promises.link(candidate, file).catch(() =>
      fs.promises.copyFile(candidate, file, fs.constants.COPYFILE_EXCL | fs.constants.COPYFILE_FICLONE))
    if (await hash(file, 'sha1') === digest) return file
    await fs.promises.unlink(file)
  }
  await verifiedDownload(url, file, digest)
  // link() is exclusive even if Java created the destination during transfer.
  // Cache population is optional on read-only or cross-device installations.
  await fs.promises.mkdir(path.dirname(cached), {recursive:true})
    .then(() => fs.promises.link(file, cached)).catch(() => {})
  return file
}

// Wait for every in-flight operation before cleaning up a failed export.
async function prepareBatch<T>(items: readonly T[], processItem: (item:T) => Promise<void>): Promise<void> {
  let next = 0
  let stopped = false
  const results = await Promise.allSettled(Array.from({length:Math.min(6, items.length)}, async () => {
    try {
      while (!stopped && next < items.length) await processItem(items[next++])
    } catch (error) {
      stopped = true
      throw error
    }
  }))
  const failure = results.find(r => r.status === 'rejected')
  if (failure?.status === 'rejected') throw failure.reason
}

type Program = 'visual-client' | 'visual-prepare'

const bundle = (): string => path.join(app.getAppPath(), 'build', 'rust')

type BloodBuild = { abi:number; sha256:string; platform:string }
function runtimeManifest(): { sha256: string; blood?: BloodBuild; preparation?: { executable: string; exporters: string } } {
  const file = path.join(bundle(), 'build.json')
  if (!fs.existsSync(file)) throw new VError('engine.visualBuildMissing')
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

async function bundledBytes(name: string, expected: string): Promise<Buffer> {
  const source = path.join(bundle(), name)
  if (!fs.existsSync(source)) throw new VError('engine.visualBuildMissing')
  const bytes = await fs.promises.readFile(source)
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== expected) throw new VError('engine.checksum')
  return bytes
}

function bloodFile():string {
  if (process.platform === 'win32') return 'visual_blood.dll'
  return process.platform === 'darwin' ? 'libvisual_blood.dylib' : 'libvisual_blood.so'
}

function shippedBlood(info:ReturnType<typeof runtimeManifest>) {
  const b = info.blood
  return b?.abi === 3 && b.platform === process.platform + '-' + process.arch &&
    /^[a-f0-9]{64}$/.test(b.sha256) && fs.existsSync(path.join(bundle(),bloodFile())) ? b : undefined
}

export function bloodAvailable():boolean {
  try { return !!shippedBlood(runtimeManifest()) } catch { return false }
}

// A package update gets a new immutable cache directory. Never run a file
// from an old profile or a different launcher, even when reusing its data.
async function visualExecutable(program: Program, blood = false): Promise<string> {
  const info = runtimeManifest()
  const sha = program === 'visual-client' ? info.sha256 : info.preparation?.executable
  if (!sha || !/^[a-f0-9]{64}$/.test(sha)) throw new VError('engine.checksum')
  const name = program + (process.platform === 'win32' ? '.exe' : '')
  const dir = path.join(DATA_DIR, 'runtimes', 'visual-rust-' + sha)
  if (blood) {
    const module = shippedBlood(info)
    if (!module) throw new VError('blood.unavailable')
    await runtimeFile(dir, bloodFile(), module.sha256)
  }
  return runtimeFile(dir, name, sha)
}

async function runtimeFile(dir:string, name:string, sha:string):Promise<string> {
  const target = path.join(dir,name)
  if (fs.existsSync(target)) {
    if (!(await fs.promises.lstat(target)).isFile() || await hash(target) !== sha) throw new VError('engine.checksum')
    return target
  }
  const bytes = await bundledBytes(name, sha)
  await fs.promises.mkdir(path.dirname(target), { recursive: true })
  const temp = target + '.' + crypto.randomUUID() + '.tmp'
  try {
    await fs.promises.writeFile(temp, bytes, { mode: 0o755, flag: 'wx' })
    try {
      await fs.promises.rename(temp, target)
    } catch (error) {
      // Another profile may have started the identical file in the meantime.
      if (!fs.existsSync(target) || await hash(target) !== sha) throw error
    }
  } finally {
    await fs.promises.rm(temp, { force: true })
  }
  return target
}

function profileRoot(id: string): string {
  const profile = getProfile(id)
  if (!profile || !isNativeEngine(profile.engine) || profile.mcVersion !== '26.3' || !/^[a-zA-Z0-9-]+$/.test(id)) throw new VError('engine.invalid')
  return instanceDir(id)
}

export function rustModsDirectory(id: string): string {
  return path.join(profileRoot(id), 'horizon', 'horizon-mods')
}

export function listRustMods(id: string): string[] {
  const directory = rustModsDirectory(id)
  if (!fs.existsSync(directory)) return []
  return fs.readdirSync(directory, { withFileTypes: true })
    .filter(entry => (entry.isFile() && entry.name.toLowerCase().endsWith('.hmod')) ||
      (entry.isDirectory() && fs.existsSync(path.join(directory, entry.name, 'horizon-mod.toml'))))
    .map(entry => entry.name).sort((a, b) => a.localeCompare(b))
}

export function importRustMod(id: string, file: string): string {
  const directory = rustModsDirectory(id)
  const name = path.basename(file)
  try {
    if (path.extname(name).toLowerCase() !== '.hmod' ||
        !new AdmZip(file).getEntry('horizon-mod.toml')) throw new VError('engine.invalidMod')
  } catch {
    throw new VError('engine.invalidMod')
  }
  const target = path.join(directory, name)
  fs.mkdirSync(directory, { recursive: true })
  try {
    fs.copyFileSync(file, target, fs.constants.COPYFILE_EXCL)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') throw new VError('engine.modExists')
    throw err
  }
  return name
}

// Prepared game data is independent of the executable. Check old layouts
// without executing or downloading any of their original programs.
function existingResources(root: string, shared: string): string | undefined {
  const legacy = path.join(root, 'rust-engine', GAME)
  const dirs = [
    path.join(root, 'horizon-launcher', 'versions', GAME),
    path.join(legacy, 'horizon-windows-x64'),
    path.join(legacy, 'horizon-macos-arm64'),
    legacy
  ]
  const candidates = dirs.map(dir => path.join(dir, '.local', 'horizon-client', '26.3'))
  candidates.push(shared)
  return candidates.find(dir => fs.existsSync(path.join(dir, 'horizon-resources.json')))
}

async function unpackExporters(dir: string): Promise<void> {
  const sha = runtimeManifest().preparation?.exporters
  if (!sha || !/^[a-f0-9]{64}$/.test(sha)) throw new VError('engine.checksum')
  const zip = new AdmZip(await bundledBytes('visual-exporters.zip', sha))
  for (const entry of zip.getEntries()) {
    const name = entry.entryName
    if (name === 'research-lock.json' || name === 'exporters/manifest.json') continue
    if (!/^exporters\/(client|server)\/dev\/horizonlab\/parity\/[A-Za-z0-9_$]+\.class$/.test(name) &&
        !/^mods\/horizon\/src\/test\/java\/dev\/horizonlab\/parity\/[A-Za-z0-9_$]+\.java$/.test(name)) {
      throw new VError('engine.archive')
    }
  }
  await new Promise<void>((resolve, reject) =>
    zip.extractAllToAsync(dir, false, false, err => err ? reject(err) : resolve()))
}

let sharedPreparation: Promise<void> | undefined

async function prepare(id: string, status: StatusFn): Promise<{ resources: string; home: string }> {
  const root = profileRoot(id)
  const stage = (key: string, vars?: Record<string, string | number>): void => {
    setupLog(id, vars ? `${key} ${JSON.stringify(vars)}` : key)
    status(key, vars)
  }
  const home = path.join(root, 'horizon') // Preserve worlds, options, skins and mods.
  fs.mkdirSync(home, { recursive: true })
  const shared = path.join(DATA_DIR, 'runtimes', 'visual-assets-26.3-' + GAME)
  const existing = existingResources(root, shared)
  if (existing) return { resources: existing, home }

  setupLog(id, 'Preparing Rust resources', true)
  stage('engine.installing')
  // Only game resources are shared. Concurrent starts reuse the same export.
  sharedPreparation ??= prepareShared(id, shared, stage).finally(() => { sharedPreparation = undefined })
  await sharedPreparation
  return { resources: shared, home }
}

async function prepareShared(id: string, shared: string, stage: StatusFn): Promise<void> {
  const preparer = await visualExecutable('visual-prepare')
  const dir = await fs.promises.mkdtemp(path.join(path.dirname(shared), '.visual-prepare-'))
  try {
    stage('engine.extracting')
    await unpackExporters(dir)
    await exportResources(id, dir, preparer, stage)
    // Publish only after a successful exporter exit. A killed setup must
    // never turn a half-written resource manifest into an installed game.
    const resources = path.join(dir, '.local', 'horizon-client', '26.3')
    if (!fs.existsSync(path.join(resources, 'horizon-resources.json'))) throw new VError('engine.prepareFailed')
    await fs.promises.rename(resources, shared)
    setupLog(id, 'Rust resources ready')
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() =>
      setupLog(id, 'Temporary preparation files are still in use'))
  }
}

async function exportResources(id: string, dir: string, preparer: string, stage: StatusFn): Promise<void> {
  stage('engine.preparing')
  const pins = JSON.parse(fs.readFileSync(path.join(dir, 'research-lock.json'), 'utf8')).minecraft
  const source = path.join(dir,'vanilla')
  const manifestFile = await stageInput(source, 'versions/26.3/26.3.json',
    `https://piston-meta.mojang.com/v1/packages/${pins.manifest_sha1}/26.3.json`, pins.manifest_sha1, pins.accepted_manifest_sha1)
  const manifest = JSON.parse(await fs.promises.readFile(manifestFile, 'utf8'))
  await stageInput(source, 'versions/26.3/26.3.jar', manifest.downloads.client.url, pins.client_sha1)
  type Artifact = {path:string; url:string; sha1:string}
  const libraries = new Map<string, Artifact>()
  for (const library of manifest.libraries || []) {
    const artifact: Artifact | undefined = library.downloads?.artifact
    if (!artifact) continue
    const base = path.join(source,'libraries')
    if (!path.resolve(base,artifact.path).startsWith(base+path.sep)) throw new VError('engine.archive')
    libraries.set(artifact.path, artifact)
  }
  let installed = 0
  stage('engine.libraries',{completed:0,total:libraries.size,pct:0})
  await prepareBatch([...libraries.values()], async artifact => {
    await stageInput(source, path.join('libraries',artifact.path), artifact.url, artifact.sha1)
    installed++
    if (installed % 4 === 0 || installed === libraries.size) {
      stage('engine.libraries',{completed:installed,total:libraries.size,pct:Math.floor(100*installed/libraries.size)})
    }
  })
  const index = manifest.assetIndex
  if (!/^[a-zA-Z0-9_.-]+$/.test(index.id)) throw new VError('engine.archive')
  const indexFile = await stageInput(source, `assets/indexes/${index.id}.json`, index.url, index.sha1,
    pins.accepted_asset_index_sha1, [path.join(MC_ROOT,'assets','indexes','26.3.json')])
  const assets = Object.values(JSON.parse(fs.readFileSync(indexFile, 'utf8')).objects) as { hash: string }[]
  const objects = [...new Set(assets.map(entry => entry.hash))]
  let completed = 0
  let reported = -1
  const assetProgress = (): void => {
    const pct = objects.length ? Math.floor(100 * completed / objects.length) : 100
    if (reported === pct) return
    reported = pct
    if (pct % 10 === 0) setupLog(id, `Minecraft assets: ${completed}/${objects.length}`)
    stage('engine.assets', { completed, total: objects.length, pct })
  }
  setupLog(id, `Checking ${objects.length} Minecraft assets`)
  assetProgress()
  // Bound parallel downloads; objects are content-addressed and safe to reuse.
  await prepareBatch(objects, async asset => {
    if (typeof asset !== 'string' || !/^[a-f0-9]{40}$/.test(asset)) throw new VError('engine.archive')
    const key = asset.slice(0,2) + '/' + asset
    await stageInput(source, path.join('assets','objects',key), 'https://resources.download.minecraft.net/' + key, asset)
    completed++
    assetProgress()
  })
  const server = path.join(dir, 'server-26.3.jar')
  stage('engine.server')
  await verifiedDownload(manifest.downloads.server.url, server, pins.server_sha1)
  const { ensureJava } = await import('./launch')
  stage('engine.java')
  const java = await ensureJava(pins.java_major, stage)
  const javaHome = path.dirname(path.dirname(java))
  stage('engine.exporting')
  const preparation = exec(preparer, ['--root', dir, '--prepare', '--server-jar', server, '--minecraft-dir', source], {
    cwd: dir, env: { ...process.env, JAVA_HOME: javaHome, PATH: `${path.dirname(java)}${path.delimiter}${process.env.PATH || ''}` },
    windowsHide: true, timeout: 30 * 60 * 1000, maxBuffer: 32 * 1024 * 1024
  })
  const started = Date.now()
  let phase = 'engine.exportFiles'
  const progress = (): void => stage(phase, { seconds: Math.floor((Date.now() - started) / 1000) })
  const timer = setInterval(progress, 5000)
  preparation.child?.stdout?.on('data', chunk => {
    const text = String(chunk).trimEnd()
    setupLog(id, text)
    const previous = phase
    for (const line of text.split(/\r?\n/)) {
      if (/^Exporting (block states|model bindings|movement)/i.test(line)) phase = 'engine.exportBlocks'
      if (/^(Running vanilla|Writing the world|Exporting (block behavio|structure))/i.test(line)) phase = 'engine.exportWorld'
      if (/^Exporting (entity models|mob data|command|creative)/i.test(line)) phase = 'engine.exportModels'
    }
    if (previous !== phase) progress()
  })
  try {
    await preparation
  } finally {
    clearInterval(timer)
  }
}

export async function setupHorizon(id: string, status: StatusFn = () => {}): Promise<void> {
  if (busy.has(id)) throw new VError('engine.busy')
  busy.add(id)
  try {
    if (getProfile(id)?.engine === 'blood') await visualExecutable('visual-client',true)
    await prepare(id,status)
  }
  catch (err) { throw preparationError(err, id) }
  finally { busy.delete(id) }
}

interface RustLaunch {
  friend?:FriendLaunch
  lookDir?: string
  server?: string
  name?: string
  session?: () => ReturnType<typeof rustSession>
}

// Electron can read files in app.asar, but fs.cpSync's native opendir cannot
// walk it. Finish the manifest last so an interrupted copy can be resumed.
function copyShaderFiles(source: string, dest: string): void {
  const current = fs.lstatSync(dest, { throwIfNoEntry: false })
  if (current && !current.isDirectory()) throw new Error('Invalid shader directory')
  if (!current) fs.mkdirSync(dest)
  const manifest = 'horizon-shaders.toml'
  const entries = fs.readdirSync(source)
  for (const name of entries.sort((a, b) => Number(a === manifest) - Number(b === manifest))) {
    const from = path.join(source, name)
    const to = path.join(dest, name)
    const entry = fs.lstatSync(from)
    if (entry.isDirectory()) copyShaderFiles(from, to)
    else if (entry.isFile() && !fs.lstatSync(to, { throwIfNoEntry: false })) {
      fs.writeFileSync(to, fs.readFileSync(from), { flag: 'wx' })
    }
  }
}

function installBundledShaders(id: string, home: string): void {
  const directory = path.join(home, 'shaderpacks')
  for (const pack of ['VisualGoldenHour', 'VisualClearHorizon']) {
    try {
      const source = path.join(bundle(), 'shaderpacks', pack)
      const dest = path.join(directory, pack)
      if (!fs.existsSync(source)) continue
      const state = fs.lstatSync(directory, { throwIfNoEntry: false })
      if (state && !state.isDirectory()) return
      if (!state) fs.mkdirSync(directory)
      if (!fs.existsSync(path.join(dest, 'horizon-shaders.toml'))) copyShaderFiles(source, dest)
    } catch (error) {
      // Optional presets must never prevent the player from opening a world.
      setupLog(id, `Skipped bundled shader ${pack} (${(error as NodeJS.ErrnoException).code ?? 'unavailable'})`)
    }
  }
}

export async function playHorizon(id: string, status: StatusFn, onStarted: () => void = () => {}, language = 'en', localSkin?: string, player: RustLaunch = {}): Promise<void> {
  const server = serverAddress(player.server)
  if (player.server !== undefined && !server) throw new VError('engine.invalidServer')
  if (player.name !== undefined && !/^[a-zA-Z0-9_]{1,16}$/.test(player.name)) throw new VError('engine.invalidName')
  if (busy.has(id)) throw new VError('engine.busy')
  busy.add(id)
  try {
    const blood = getProfile(id)?.engine === 'blood'
    if (blood && !bloodAvailable()) throw new VError('blood.unavailable')
    const { resources, home } = await prepare(id, status)
    const executable = await visualExecutable('visual-client', blood)
    installBundledShaders(id, home)
    const graphics = path.join(home, 'horizon-graphics.txt')
    // Older launcher builds wrote an unused filename. Never replace real engine settings.
    const legacyGraphics = path.join(home, 'horizon.txt')
    if (!fs.existsSync(graphics) && fs.existsSync(legacyGraphics)) fs.copyFileSync(legacyGraphics, graphics)
    // Initial profile only: preserve deliberate graphics choices on subsequent starts.
    if (!fs.existsSync(graphics)) fs.writeFileSync(graphics, 'lodDistance:256\nfarDetail:reduced\ncaveCulling:true\nframePacing:efficient\n')
    // One-time clear-distance preference; later user choices remain untouched.
    const clearDistance = path.join(home, '.visual-clear-distance-v2')
    if (!fs.existsSync(clearDistance)) {
      const values = fs.readFileSync(graphics, 'utf8').split(/\r?\n/).filter(line => line && !line.startsWith('fog:'))
      fs.writeFileSync(graphics, [...values, 'fog:false', ''].join('\n'))
      fs.writeFileSync(clearDistance, '1')
    }
    const options = path.join(home, 'options.txt')
    const locale = ({ de: 'de_de', en: 'en_us', ru: 'ru_ru' } as Record<string, string>)[language] || 'en_us'
    const lines = (fs.existsSync(options) ? fs.readFileSync(options, 'utf8') : '').split(/\r?\n/).filter(line => line && !line.startsWith('lang:'))
    // Use the native unlimited step only where a Blood profile has no
    // preference yet. A chosen cap or VSync survives every restart.
    if (blood) {
      if (!lines.some(line => line.startsWith('maxFps:'))) lines.push('maxFps:260')
      if (!lines.some(line => line.startsWith('enableVsync:'))) lines.push('enableVsync:false')
    }
    fs.writeFileSync(options, [...lines, `lang:${locale}`, ''].join('\n'))
    const args = ['--resources', resources]
    if (server) args.push('--server', server)
    const session = await player.session?.().catch(() => undefined)
    if (player.session && !session) throw new VError('engine.sessionExpired')
    if (session) args.push('--visual-session-stdin')
    else if (player.name) args.push('--name', player.name)
    const env: NodeJS.ProcessEnv = { ...process.env, HORIZON_HOME: home, VISUAL_LOCAL_SKIN: localSkin, VISUAL_LOOK_DIR: player.lookDir }
    // Never inherit a renderer choice from a parent process or a different profile.
    if (blood) env.VISUAL_BLOOD = '1'
    else delete env.VISUAL_BLOOD
    delete env.VISUAL_FRIEND_HOST
    if (player.friend && !player.friend.active()) throw new VError('friends.invalid')
    if (player.friend?.signal) {
      env.VISUAL_FRIEND_HOST=player.friend.signal
      env.VISUAL_LOOPBACK_ONLY='1'
    }
    delete env.HORIZON_SESSION_FILE
    delete env.HORIZON_PLAYER_NAME
    status('engine.starting')
    await new Promise<void>((resolve, reject) => {
      const child = spawn(executable, args, {
        cwd: home, env, windowsHide: true, shell: false,
        stdio: [session ? 'pipe' : 'ignore', player.friend?.signal?'pipe':'ignore', 'ignore']
      })
      child.stdout?.on('data',chunk=>player.friend?.output(chunk.toString('utf8')))
      child.once('error', reject)
      // Only a private pipe to the verified process carries the Minecraft session.
      // No token in arguments, environment, renderer, profiles, or temporary files.
      child.stdin?.on('error', () => { /* An early child exit is reported by close. */ })
      child.once('spawn', () => {
        if (session) child.stdin!.end(JSON.stringify(session))
        touchLastPlayed(id)
        onStarted()
      })
      child.once('close', code => code === 0 ? resolve() : reject(new VError(blood && code === 76 ? 'blood.invalid' : 'engine.playFailed')))
    })
  } catch (err) { throw preparationError(err, id) }
  finally { busy.delete(id) }
}
