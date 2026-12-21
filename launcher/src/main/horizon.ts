import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { spawn, execFile } from 'child_process'
import { promisify } from 'util'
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

function visualExecutable(): string {
  const bundled = path.join(app.getAppPath(), 'build', 'rust')
  const name = process.platform === 'win32' ? 'visual-client.exe' : 'visual-client'
  const manifest = path.join(bundled, 'build.json')
  if (!fs.existsSync(manifest) || !fs.existsSync(path.join(bundled, name))) throw new VError('engine.visualBuildMissing')
  const info = JSON.parse(fs.readFileSync(manifest, 'utf8'))
  if (!/^[a-f0-9]{64}$/.test(info.sha256)) throw new VError('engine.checksum')
  const target = path.join(DATA_DIR, 'runtimes', `visual-rust-${info.sha256}`, name)
  if (!fs.existsSync(target)) {
    const binary = fs.readFileSync(path.join(bundled, name))
    if (crypto.createHash('sha256').update(binary).digest('hex') !== info.sha256) throw new VError('engine.checksum')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target + '.tmp', binary, { mode: 0o755 })
    fs.renameSync(target + '.tmp', target)
  } else if (crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex') !== info.sha256) {
    throw new VError('engine.checksum')
  }
  return target
}

function profileRoot(id: string): string {
  const profile = getProfile(id)
  if (!profile || profile.engine !== 'horizon' || profile.mcVersion !== '26.3' || !/^[a-zA-Z0-9-]+$/.test(id)) throw new VError('engine.invalid')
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

/** Direct engine distribution: no Horizon launcher process or second account store. */
async function engine(root: string, status: StatusFn): Promise<string> {
  const prior = path.join(root, 'horizon-launcher', 'versions', GAME)
  const binary = process.platform === 'win32' ? 'horizon-client.exe' : 'horizon-client'
  if (fs.existsSync(path.join(prior, binary))) return prior
  const dir = path.join(root, 'rust-engine', GAME)
  const platform = process.platform === 'win32' && process.arch === 'x64'
    ? { folder: 'horizon-windows-x64', sha256: '29d3cef224aecdafea314cf6a3acb5caf8228edef9a3c5d73a0b4fe3b2696fca' }
    : process.platform === 'darwin' && process.arch === 'arm64'
      ? { folder: 'horizon-macos-arm64', sha256: '587fb8a653324e6f1b3bf59f1f2227ad99201ccaaf3f31024db25ccd4f37c63e' }
      : null
  if (!platform) throw new VError('engine.directPlatform')
  const unpacked = path.join(dir, platform.folder)
  const preparer = process.platform === 'win32' ? 'horizon-prepare.exe' : 'horizon-prepare'
  const installed = fs.existsSync(path.join(unpacked, binary)) ? unpacked : dir
  if (fs.existsSync(path.join(dir, '.visual-ready')) && fs.existsSync(path.join(installed, binary))) return installed
  fs.mkdirSync(dir, { recursive: true })
  const archive = path.join(dir, 'engine.zip')
  await downloadFile(`https://github.com/horizon-rust/horizon/releases/download/${GAME}/${platform.folder}.zip`, archive)
  if (await hash(archive) !== platform.sha256) throw new VError('engine.checksum')
  status('engine.extracting')
  const zip = new AdmZip(await fs.promises.readFile(archive))
  for (const entry of zip.getEntries()) {
    const target = path.resolve(dir, entry.entryName)
    if (!target.startsWith(path.resolve(dir) + path.sep)) throw new VError('engine.archive')
  }
  await new Promise<void>((resolve, reject) =>
    zip.extractAllToAsync(dir, true, false, err => err ? reject(err) : resolve()))
  if (!fs.existsSync(path.join(unpacked, binary)) || !fs.existsSync(path.join(unpacked, preparer)) || !fs.existsSync(path.join(unpacked, 'research-lock.json'))) throw new VError('engine.archive')
  if (process.platform === 'darwin') fs.chmodSync(path.join(unpacked, preparer), 0o755)
  fs.writeFileSync(path.join(dir, '.visual-ready'), GAME)
  return unpacked
}

async function prepare(id: string, status: StatusFn): Promise<{ dir: string; resources: string; home: string }> {
  const root = profileRoot(id)
  const stage = (key: string, vars?: Record<string, string | number>): void => {
    setupLog(id, vars ? `${key} ${JSON.stringify(vars)}` : key)
    status(key, vars)
  }
  setupLog(id, 'Preparing Rust resources', true)
  stage('engine.installing')
  const dir = await engine(root, stage)
  const resources = path.join(dir, '.local', 'horizon-client', '26.3')
  const home = path.join(root, 'horizon') // Preserve existing worlds.
  fs.mkdirSync(home, { recursive: true })
  if (fs.existsSync(path.join(resources, 'horizon-resources.json'))) return { dir, resources, home }
  stage('engine.preparing')
  const pins = JSON.parse(fs.readFileSync(path.join(dir, 'research-lock.json'), 'utf8')).minecraft
  // Bootstrap an isolated vanilla installation from Mojang's pinned manifest.
  // A fresh Visual installation must not depend on a prior Horizon/Java launch.
  const pinnedManifest = path.join(dir, '.local', 'minecraft', '26.3', 'manifest.json')
  await verifiedDownload(`https://piston-meta.mojang.com/v1/packages/${pins.manifest_sha1}/26.3.json`, pinnedManifest, pins.manifest_sha1)
  const manifest = JSON.parse(fs.readFileSync(pinnedManifest, 'utf8'))
  const vanilla = path.join(MC_ROOT, 'versions', '26.3')
  await verifiedDownload(manifest.downloads.client.url, path.join(vanilla, '26.3.jar'), pins.client_sha1)
  fs.copyFileSync(pinnedManifest, path.join(vanilla, '26.3.json'))
  // The resource exporter needs the Java client classpath as well as its JAR.
  // Install all declared main artifacts, including dependencies used by exporters.
  const libraryRoot = path.resolve(MC_ROOT, 'libraries')
  for (const library of manifest.libraries || []) {
    const artifact = library.downloads?.artifact
    if (!artifact) continue
    const destination = path.resolve(libraryRoot, artifact.path)
    if (!destination.startsWith(libraryRoot + path.sep)) throw new VError('engine.archive')
    await verifiedDownload(artifact.url, destination, artifact.sha1)
  }
  const index = manifest.assetIndex
  if (!/^[a-zA-Z0-9_.-]+$/.test(index.id)) throw new VError('engine.archive')
  const indexFile = path.join(MC_ROOT, 'assets', 'indexes', `${index.id}.json`)
  await verifiedDownload(index.url, indexFile, index.sha1)
  const assets = Object.values(JSON.parse(fs.readFileSync(indexFile, 'utf8')).objects) as { hash: string }[]
  const objects = [...new Set(assets.map(entry => entry.hash))]
  let next = 0
  let completed = 0
  let reported = -1
  const assetProgress = (): void => {
    const pct = objects.length ? Math.floor(100 * completed / objects.length) : 100
    if (reported === pct) return
    reported = pct
    if (pct % 10 === 0) setupLog(id, `Minecraft assets: ${completed}/${objects.length}`)
    status('engine.assets', { completed, total: objects.length, pct })
  }
  setupLog(id, `Checking ${objects.length} Minecraft assets`)
  assetProgress()
  // Bound parallel downloads; objects are content-addressed and safe to reuse.
  const workers = await Promise.allSettled(Array.from({ length: 6 }, async () => {
    while (next < objects.length) {
      const asset = objects[next++]
      if (typeof asset !== 'string' || !/^[a-f0-9]{40}$/.test(asset)) throw new VError('engine.archive')
      const key = `${asset.slice(0, 2)}/${asset}`
      await verifiedDownload(`https://resources.download.minecraft.net/${key}`, path.join(MC_ROOT, 'assets', 'objects', key), asset)
      completed++
      assetProgress()
    }
  }))
  const failed = workers.find(r => r.status === 'rejected')
  if (failed?.status === 'rejected') throw failed.reason
  const server = path.join(dir, 'server-26.3.jar')
  stage('engine.server')
  await verifiedDownload(manifest.downloads.server.url, server, pins.server_sha1)
  const { ensureJava } = await import('./launch')
  stage('engine.java')
  const java = await ensureJava(pins.java_major, status)
  const javaHome = path.dirname(path.dirname(java))
  const preparer = path.join(dir, process.platform === 'win32' ? 'horizon-prepare.exe' : 'horizon-prepare')
  stage('engine.exporting')
  const preparation = exec(preparer, ['--root', dir, '--prepare', '--server-jar', server, '--minecraft-dir', MC_ROOT], {
    cwd: dir, env: { ...process.env, JAVA_HOME: javaHome, PATH: `${path.dirname(java)}${path.delimiter}${process.env.PATH || ''}` },
    windowsHide: true, timeout: 30 * 60 * 1000, maxBuffer: 32 * 1024 * 1024
  })
  preparation.child?.stdout?.on('data', chunk => setupLog(id, String(chunk).trimEnd()))
  const output = await preparation
  if (!fs.existsSync(path.join(resources, 'horizon-resources.json'))) {
    setupLog(id, `${output.stdout}\n${output.stderr}`)
    throw new VError('engine.prepareFailed')
  }
  setupLog(id, 'Rust resources ready')
  return { dir, resources, home }
}

export async function setupHorizon(id: string, status: StatusFn = () => {}): Promise<void> {
  if (busy.has(id)) throw new VError('engine.busy')
  busy.add(id)
  try { await prepare(id, status) }
  catch (err) { throw preparationError(err, id) }
  finally { busy.delete(id) }
}

interface RustLaunch {
  server?: string
  name?: string
  session?: () => ReturnType<typeof rustSession>
}

export async function playHorizon(id: string, status: StatusFn, onStarted: () => void = () => {}, language = 'en', localSkin?: string, player: RustLaunch = {}): Promise<void> {
  const server = serverAddress(player.server)
  if (player.server !== undefined && !server) throw new VError('engine.invalidServer')
  if (player.name !== undefined && !/^[a-zA-Z0-9_]{1,16}$/.test(player.name)) throw new VError('engine.invalidName')
  if (busy.has(id)) throw new VError('engine.busy')
  busy.add(id)
  try {
    const { resources, home } = await prepare(id, status)
    const executable = visualExecutable()
    for (const pack of ['VisualGoldenHour', 'VisualClearHorizon']) {
      const bundledShader = path.join(app.getAppPath(), 'build', 'rust', 'shaderpacks', pack)
      const profileShader = path.join(home, 'shaderpacks', pack)
      if (fs.existsSync(bundledShader) && !fs.existsSync(profileShader)) {
        fs.cpSync(bundledShader, profileShader, { recursive: true })
      }
    }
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
    fs.writeFileSync(options, [...lines, `lang:${locale}`, ''].join('\n'))
    const args = ['--resources', resources]
    if (server) args.push('--server', server)
    const session = await player.session?.().catch(() => undefined)
    if (player.session && !session) throw new VError('engine.sessionExpired')
    if (session) args.push('--visual-session-stdin')
    else if (player.name) args.push('--name', player.name)
    const env: NodeJS.ProcessEnv = { ...process.env, HORIZON_HOME: home, VISUAL_LOCAL_SKIN: localSkin }
    delete env.HORIZON_SESSION_FILE
    delete env.HORIZON_PLAYER_NAME
    status('engine.starting')
    await new Promise<void>((resolve, reject) => {
      const child = spawn(executable, args, {
        cwd: home, env, windowsHide: true, shell: false,
        stdio: [session ? 'pipe' : 'ignore', 'ignore', 'ignore']
      })
      child.once('error', reject)
      // Only a private pipe to the verified process carries the Minecraft session.
      // No token in arguments, environment, renderer, profiles, or temporary files.
      child.stdin?.on('error', () => { /* An early child exit is reported by close. */ })
      child.once('spawn', () => {
        if (session) child.stdin!.end(JSON.stringify(session))
        touchLastPlayed(id)
        onStarted()
      })
      child.once('close', code => code === 0 ? resolve() : reject(new VError('engine.playFailed')))
    })
  } catch (err) { throw preparationError(err, id) }
  finally { busy.delete(id) }
}
