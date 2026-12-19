import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { app } from 'electron'
import { spawn } from 'child_process'
import { DATA_DIR } from './paths'
import windowsUpdateWorker from './windows-update.cjs?raw'
import type { LauncherUpdateState, UpdateProgress } from '../shared/launcher-update'

/**
 * Selbst-Update in zwei Stufen.
 *
 * Unter Windows liegen app.asar und latest.json im Ordner
 * %APPDATA%/.visualclient/release. Erst der Klick auf Update oder die
 * ausdrückliche Auswahl "Beim Schließen" erlaubt den Austausch.
 * Der Hintergrundabruf legt nur den geprüften Download bereit.
 *
 * Darueber liegt GitHub: beim Start fragt der Launcher das neueste Release
 * des Repos ab, und wenn dessen Version hoeher ist als die laufende, laedt
 * er app.asar und latest.json in genau diesen Kanal. Danach greift wieder
 * die Logik von unten. Zwei getrennte Stufen, damit ein Netzproblem nie
 * mehr kaputtmachen kann als "kein Update gefunden".
 *
 * Was ein Update NICHT anfasst: alles, was dem Spieler gehoert. Ersetzt
 * wird ausschliesslich die app.asar in der Installation. Profile, Konten,
 * Welten, selbst installierte Mods, Skins, Capes und Ressourcenpakete
 * liegen unter %APPDATA%/.visualclient bzw. in den Instanzordnern und
 * werden hier nirgends geschrieben oder geloescht.
 */
const RELEASE_DIR = path.join(DATA_DIR, 'release')
const RELEASE_ASAR = path.join(RELEASE_DIR, 'app.asar')
const RELEASE_JSON = path.join(RELEASE_DIR, 'latest.json')
const TIMEOUT_NOTICE = path.join(RELEASE_DIR, 'update-timeout.txt')

/** Oeffentliches Repo — bewusst ohne Token, der Feed ist frei lesbar. */
const REPO = 'Skylander-spec/visual-client'
const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`
const RELEASES = `https://github.com/${REPO}/releases`

let pendingVersion: string | null = null
let applying: Promise<boolean> | undefined
let pendingHash: string | null = null
let picking = false
let pendingDownload: string | null = null
const updatedTo = process.env.VISUAL_CLIENT_UPDATED_TO
delete process.env.VISUAL_CLIENT_UPDATED_TO
let progress: UpdateProgress | undefined
let progressListener: ((value: UpdateProgress) => void) | undefined
let timedOut: string | null | undefined

// A persistent file lock can outlive the launcher. Explain the last attempt
// on the next launch without relaunching a locked or changed installation.
function interruptedUpdate(): string | null {
  if (timedOut !== undefined) return timedOut
  timedOut = null
  try {
    if (process.platform !== 'win32' || !app.isPackaged || !fs.existsSync(TIMEOUT_NOTICE)) return null
    const version = fs.readFileSync(TIMEOUT_NOTICE, 'utf8')
    if (/^\d+\.\d+\.\d+$/.test(version) && istNeuer(version, app.getVersion())) timedOut = version
    fs.unlinkSync(TIMEOUT_NOTICE)
  } catch { /* an optional status message must never prevent startup */ }
  return timedOut
}

export function setUpdateProgressListener(listener: (value: UpdateProgress) => void): void {
  progressListener = listener
}

function report(value: UpdateProgress): void {
  progress = value
  progressListener?.(value)
}

// Only Windows uses the app.asar channel. The other packages contain native,
// architecture-specific files, so they must be installed as a whole.
function desktopPackage(): string | null {
  if (process.platform === 'darwin' && ['arm64', 'x64'].includes(process.arch)) {
    return 'Visual-Client-macOS-' + process.arch + '.dmg'
  }
  if (process.platform === 'linux' && process.arch === 'x64') return 'Visual-Client-Linux-x64.tar.gz'
  return null
}

export function installerDownload(): string | null {
  return pendingDownload
}

type Release = {
  tag_name?: string
  name?: string
  prerelease?: boolean
  draft?: boolean
  published_at?: string
  assets?: { name: string; browser_download_url: string; size?: number }[]
}

/** "1.4.10" ist neuer als "1.4.9" — deshalb Zahl fuer Zahl, nicht als Text. */
function istNeuer(kandidat: string, laufend: string): boolean {
  const zahlen = (v: string): number[] =>
    v.replace(/^v/i, '').split('.').map((t) => parseInt(t, 10) || 0)
  const a = zahlen(kandidat)
  const b = zahlen(laufend)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x > y
  }
  return false
}

/**
 * Kurzes Protokoll neben dem Kanal. Auf Windows sieht man die Ausgaben des
 * Hauptprozesses nirgends — ohne diese Datei scheitert die Abfrage stumm,
 * und genau das hat schon einmal Stunden gekostet.
 */
function protokoll(text: string): void {
  try {
    fs.mkdirSync(RELEASE_DIR, { recursive: true })
    const datei = path.join(RELEASE_DIR, 'updater.log')
    // Nicht endlos wachsen lassen
    if (fs.existsSync(datei) && fs.statSync(datei).size > 64_000) fs.rmSync(datei)
    fs.appendFileSync(datei, `${new Date().toISOString()}  ${text}
`)
  } catch {
    /* Protokoll ist Beiwerk */
  }
}

async function holen(url: string, ms: number): Promise<Response> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(ms),
    headers: {
      // GitHub weist Anfragen ohne User-Agent ab.
      'User-Agent': 'visual-client-updater',
      Accept: 'application/vnd.github+json'
    }
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res
}

/**
 * Neuestes Release abfragen und bei Bedarf in den Kanal legen.
 *
 * Geladen wird erst in eine Datei daneben und nur nach Hash-Pruefung
 * umbenannt: ein abgebrochener Download darf nie als fertiges Update im
 * Kanal liegen bleiben, sonst kopiert die Stufe darunter Bruchstuecke
 * ueber die Installation.
 */
async function vonGithub(): Promise<boolean> {
  let rel: Release
  try {
    rel = (await (await holen(RELEASE_API, 10_000)).json()) as Release
  } catch (error) {
    if (process.platform !== 'win32') throw error
    // The public API can be rate limited even when release downloads work.
    // Pin the ASAR to the validated version, never follow a URL from the manifest.
    protokoll('GitHub-API nicht erreichbar. Prüfe den direkten Windows-Download.')
    const { version, hash } = await readManifest(RELEASES + '/latest/download/latest.json')
    if (!istNeuer(version, app.getVersion()) || (pendingVersion && !istNeuer(version, pendingVersion))) return false
    return cacheWindowsUpdate(RELEASES + '/download/v' + version + '/app.asar', version, hash)
  }
  if (rel.draft || rel.prerelease) {
    protokoll(`Release ${rel.tag_name} ist Entwurf/Vorab — uebersprungen`)
    return false
  }
  const version = (rel.tag_name ?? rel.name ?? '').replace(/^v/i, '')
  const laufend = app.getVersion()
  protokoll(`Release ${version} gefunden, laufend ${laufend}`)
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Ungültige Release-Version')
  if (!istNeuer(version, laufend) || (pendingVersion && !istNeuer(version, pendingVersion))) return false
  if (process.platform !== 'win32') {
    const name = desktopPackage()
    if (!name || !rel.assets?.some(a => a.name === name)) throw new Error('Kein passendes Installationspaket')
    pendingDownload = RELEASES + '/download/v' + version + '/' + name
    pendingVersion = version
    return false
  }
  return inDenKanal(rel, version)
}

/**
 * Laedt die app.asar eines Releases in den Kanal — ohne jede Frage, ob
 * die Nummer hoeher ist. Genau das braucht es fuer "zurueck auf eine alte
 * Fassung"; die Pruefung, ob sich das lohnt, trifft der Aufrufer.
 */
async function inDenKanal(rel: Release, version: string): Promise<boolean> {
  const asar = rel.assets?.find((a) => a.name === 'app.asar')
  const meta = rel.assets?.find((a) => a.name === 'latest.json')
  if (!asar || !meta) throw new Error('app.asar oder latest.json fehlt im Release')

  const info = await readManifest(meta.browser_download_url)
  if (info.version !== version) throw new Error('Falsche Update-Version')
  return cacheWindowsUpdate(asar.browser_download_url, version, info.hash, asar.size)
}

async function readManifest(url: string): Promise<{version: string; hash: string}> {
  const info = await (await holen(url, 10_000)).json() as {version?: unknown; hash?: unknown}
  if (typeof info?.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(info.version) ||
      typeof info.hash !== 'string' || !/^[a-f0-9]{64}$/.test(info.hash)) {
    throw new Error('Unvollständige Update-Metadaten')
  }
  return { version: info.version, hash: info.hash }
}

async function cacheWindowsUpdate(url: string, version: string, expected: string, size?: number): Promise<boolean> {
  fs.mkdirSync(RELEASE_DIR, { recursive: true })
  const teil = RELEASE_ASAR + '.' + crypto.randomUUID() + '.teil'
  const manifest = teil + '.json'
  const digest = crypto.createHash('sha256')
  try {
    const res = await holen(url, 300_000)
    if (!res.body) throw new Error('Leerer Update-Download')
    const length = Number(res.headers.get('content-length')) || size || 0
    const total = Number.isSafeInteger(length) && length > 0 ? length : undefined
    let received = 0
    let lastReport = Date.now()
    report({ stage: 'downloading', version, received, total })
    const reader = res.body.getReader()
    const output = await fs.promises.open(teil, 'wx')
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        digest.update(value)
        await output.writeFile(value)
        received += value.byteLength
        if (Date.now() - lastReport >= 150) {
          report({ stage: 'downloading', version, received, total })
          lastReport = Date.now()
        }
      }
    } finally {
      reader.releaseLock()
      await output.close()
    }
    report({ stage: 'downloading', version, received, total })
    report({ stage: 'verifying', version })
    const hash = digest.digest('hex')
    if (hash !== expected) throw new Error('Prüfsumme des Downloads stimmt nicht')
    await fs.promises.writeFile(manifest, JSON.stringify({ version, hash, source: REPO }, null, 2))
    ohneAsar(() => fs.renameSync(teil, RELEASE_ASAR))
    pendingVersion = null
    pendingHash = null
    fs.renameSync(manifest, RELEASE_JSON)
    pendingHash = hash
  } finally {
    await Promise.all([teil, manifest].map(file => fs.promises.rm(file, {force:true}).catch(() => {})))
  }
  return true
}

/** Alle veroeffentlichten Fassungen, neueste zuerst. */
export async function listeVersionen(): Promise<
  { version: string; datum: string; laufend: boolean }[]
> {
  if (process.platform !== 'win32') return []
  try {
    const liste = (await (
      await holen(`https://api.github.com/repos/${REPO}/releases?per_page=50`, 10_000)
    ).json()) as Release[]
    return liste
      .filter((r) => !r.draft && !r.prerelease && r.assets?.some((a) => a.name === 'app.asar'))
      .map((r) => ({
        version: (r.tag_name ?? r.name ?? '').replace(/^v/i, ''),
        datum: (r.published_at ?? '').slice(0, 10),
        laufend: (r.tag_name ?? r.name ?? '').replace(/^v/i, '') === app.getVersion()
      }))
      .filter((r) => r.version)
  } catch (err) {
    protokoll(`Fassungsliste nicht abrufbar: ${err instanceof Error ? err.message : String(err)}`)
    return []
  }
}

/**
 * Eine bestimmte Fassung in den Kanal legen — auch eine aeltere. Danach
 * steht sie wie jedes Update bereit und wird auf denselben Wegen
 * eingespielt (jetzt neu starten oder beim Schliessen).
 */
export async function holeVersion(version: string): Promise<{ ok: boolean; version?: string }> {
  if (process.platform !== 'win32' || !app.isPackaged || applying || picking || !/^\d+\.\d+\.\d+$/.test(version)) return { ok: false }
  picking = true
  try {
    await inFlight
    const rel = (await (
      await holen(`https://api.github.com/repos/${REPO}/releases/tags/v${version}`, 10_000)
    ).json()) as Release
    const nummer = (rel.tag_name ?? rel.name ?? '').replace(/^v/i, '')
    if (nummer !== version || rel.draft || rel.prerelease) return { ok: false }
    protokoll(`Fassung ${nummer} wird geholt (laufend ${app.getVersion()})`)
    if (!(await inDenKanal(rel, nummer))) return { ok: false }
    // Direkt als wartend setzen: checkForUpdate() wuerde eine aeltere
    // Nummer als Rueckschritt abweisen — hier ist sie aber gewollt.
    beimBeendenErlaubt = false
    pendingVersion = nummer
    return { ok: true, version: nummer }
  } catch (err) {
    protokoll(`Fassung ${version} nicht ladbar: ${err instanceof Error ? err.message : String(err)}`)
    return { ok: false }
  } finally {
    picking = false
    progress = undefined
  }
}

/**
 * GitHub abfragen. Wirft nie — ohne Netz, ohne Repo oder bei einem
 * kaputten Download bleibt es schlicht bei der laufenden Fassung.
 */
type UpdateCheck = { available: boolean; version?: string; failed?: boolean }
let inFlight: Promise<UpdateCheck> | undefined
export function checkGithub(): Promise<UpdateCheck> {
  if (applying || picking) return Promise.resolve({ available: !!pendingVersion, version: pendingVersion ?? undefined, failed: true })
  if (!inFlight) {
    report({ stage: 'checking' })
    inFlight = fetchLatest().finally(() => { inFlight = undefined; progress = undefined })
  } else if (progress) {
    // A click can join the automatic check half way through the same download.
    report(progress)
  }
  return inFlight
}

async function fetchLatest(): Promise<UpdateCheck> {
  protokoll(`Suche nach Updates … (isPackaged=${app.isPackaged}, Version ${app.getVersion()})`)
  if (!app.isPackaged) return { available: false }
  try {
    if (await vonGithub()) {
      protokoll('Neue Fassung in den Kanal gelegt')
      const state = checkForUpdate()
      return state.available ? state : { available:false, failed:true }
    }
  } catch (err) {
    protokoll(`Abfrage fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`)
    return { available: !!pendingVersion, version: pendingVersion ?? undefined, failed: true }
  }
  return { available: !!pendingVersion, version: pendingVersion ?? undefined }
}

/**
 * Electron behandelt jede .asar als VERZEICHNIS, sobald fs darauf zugreift —
 * readFileSync wirft ENOENT, statSync meldet isDirectory(). Genau daran ist
 * die Update-Pruefung lautlos gescheitert: das Hashen der installierten
 * app.asar warf, der catch schluckte es, und es gab nie ein Update.
 *
 * process.noAsar schaltet diesen Abfang fuer die Dauer des Aufrufs ab.
 */
function ohneAsar<T>(tun: () => T): T {
  const vorher = process.noAsar
  process.noAsar = true
  try {
    return tun()
  } finally {
    process.noAsar = vorher
  }
}

function sha256(file: string): string {
  return ohneAsar(() => {
    const fd = fs.openSync(file, 'r')
    try {
      const part = Buffer.allocUnsafe(512 * 1024)
      const digest = crypto.createHash('sha256')
      let n: number
      while ((n = fs.readSync(fd, part)) > 0) digest.update(part.subarray(0, n))
      return digest.digest('hex')
    } finally { fs.closeSync(fd) }
  })
}

/**
 * Vergleicht die installierte app.asar mit der im Release-Kanal per Hash.
 * Ist die Kanal-Datei anders, gilt ein Update als verfuegbar — unabhaengig
 * von der Versionsnummer, damit auch ein von Hand gefuellter Kanal greift.
 */
export function checkForUpdate(): { available: boolean; version?: string } {
  if (process.platform !== 'win32' || !app.isPackaged) return { available: false }
  if (applying) return { available: !!pendingVersion, version: pendingVersion ?? undefined }
  // A removed, replaced or interrupted download must not suppress a fresh download.
  pendingVersion = null
  pendingHash = null
  try {
    if (!ohneAsar(() => fs.existsSync(RELEASE_ASAR))) return { available: false }
    const latest = JSON.parse(fs.readFileSync(RELEASE_JSON, 'utf8')) as {
      version?: string
      hash?: string
    }
    // Erst die Versionsnummer — sie ist das ehrliche Kriterium fuer
    // "es gibt etwas Neueres". Der Hash sagt nur, dass die Dateien sich
    // unterscheiden, und faengt zusaetzlich den Fall ab, dass der Kanal von
    // Hand mit derselben Nummer gefuellt wurde (Entwicklung).
    // Ist die Nummer im Kanal aelter als die installierte, ist es kein
    // Update, sondern ein Rueckschritt. Ohne diese Zeile griff darunter der
    // reine Hash-Vergleich, und ein liegengebliebener Kanal bot an, eine
    // frisch gebaute Fassung still auf eine alte zurueckzudrehen.
    if (latest.version && istNeuer(app.getVersion(), latest.version)) {
      protokoll(`Kanal ist aelter (${latest.version} gegen ${app.getVersion()}) - kein Update`)
      return { available: false }
    }
    if (!latest.version || !/^\d+\.\d+\.\d+$/.test(latest.version) || !latest.hash) return { available:false }
    if (latest.version === app.getVersion() && sha256(app.getAppPath()) === latest.hash) return { available:false }
    if (sha256(RELEASE_ASAR) !== latest.hash) {
      pendingVersion = null
      protokoll('Datei im Updatekanal ist unvollständig')
      return { available:false }
    }
    pendingHash = latest.hash
    pendingVersion = latest.version
    protokoll(`Kanal hat ${latest.version}, installiert ist ${app.getVersion()}`)
    return { available: true, version: pendingVersion }
  } catch (err) {
    protokoll(`Kanal nicht lesbar: ${err instanceof Error ? err.message : String(err)}`)
  }
  return { available: false }
}

export function updateState(): LauncherUpdateState {
  const current = app.getVersion()
  return { available: !!pendingVersion, version: pendingVersion, current, progress,
    newer: !!pendingVersion && istNeuer(pendingVersion, current),
    justUpdated: process.platform === 'win32' && updatedTo === current, timedOut: interruptedUpdate() }
}

export async function checkLauncherUpdate(readyVersion?: string): Promise<LauncherUpdateState & {failed?: boolean}> {
  if (applying || picking) return { ...updateState(), failed: true }
  if (!inFlight) {
    const cached = checkForUpdate()
    // The banner identifies an exact, previously downloaded package. Verify
    // it locally and allow installation even without a network connection.
    if (readyVersion && readyVersion === cached.version && updateState().newer) return updateState()
  }
  const { failed } = await checkGithub()
  return { ...updateState(), failed }
}

// An application update is opt-in. The child confirms a verified, writable
// replacement before we close the launcher. Concurrent clicks share one handoff.
export function applyUpdate(relaunch: boolean, requested?: string): Promise<boolean> {
  // Only an explicit selection in the version history can install an older build.
  if (requested !== undefined && (requested !== pendingVersion || !istNeuer(requested, app.getVersion()))) {
    return Promise.resolve(false)
  }
  if (applying) return applying
  if (process.platform !== 'win32' || !app.isPackaged || !pendingVersion || !pendingHash || picking) {
    return Promise.resolve(false)
  }
  report({ stage: 'preparing', version: pendingVersion })
  const task = startWindowsUpdate(pendingHash, pendingVersion, relaunch).catch(err => {
    protokoll('Update konnte nicht vorbereitet werden: ' + (err instanceof Error ? err.message : 'unbekannt'))
    return false
  })
  applying = task
  void task.then(ok => {
    if (!ok) {
      applying = undefined
      progress = undefined
      beimBeendenErlaubt = false
    }
  })
  return task
}

function startWindowsUpdate(expected: string, version: string, relaunch: boolean): Promise<boolean> {
  const installed = app.getAppPath()
  const exe = app.getPath('exe')
  const plan = JSON.stringify({source: RELEASE_ASAR, installed, expected, version, parent: process.pid, relaunch})
  protokoll('Windows-Update wird vorbereitet')
  return new Promise((resolve, reject) => {
    // The program text comes exclusively from this build and is supplied on
    // stdin. No executable files are created in a shared temporary folder.
    const child = spawn(exe, ['-'], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', ELECTRON_NO_ASAR: '1', VISUAL_UPDATE_PLAN: plan },
      cwd: path.dirname(exe),
      stdio: ['pipe', 'ignore', 'ignore', 'ipc'],
      detached: true,
      windowsHide: true,
      shell: false
    })
    let done = false
    const finish = (error?: Error): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (child.connected) child.disconnect()
      child.unref()
      if (error) reject(error)
      else {
        protokoll('Geprüftes Update bereit. Warte auf das Beenden des Launchers.')
        resolve(true)
      }
    }
    const timer = setTimeout(() => finish(new Error('Zeitüberschreitung bei der Vorbereitung')), 60_000)
    child.on('error', finish)
    child.once('exit', () => finish(new Error('Aktualisierung nicht vorbereitet')))
    child.once('disconnect', () => finish(new Error('Aktualisierung abgebrochen')))
    child.once('message', message => {
      if (done) return
      if (message !== 'staged' || !child.connected) {
        finish(new Error('Unerwartete Antwort des Updaters'))
        return
      }
      child.send('commit', error => finish(error ?? undefined))
    })
    if (!child.stdin) return finish(new Error('Updateprozess nicht verfügbar'))
    child.stdin.on('error', finish)
    child.stdin.end(windowsUpdateWorker)
  })
}

/** Der Nutzer hat "Beim Schließen" gewählt - sonst wird nichts erzwungen. */
let beimBeendenErlaubt = false

/** Schaltet das Einspielen beim Beenden frei (oder wieder ab). */
export function beimBeenden(erlauben: boolean): void {
  beimBeendenErlaubt = erlauben
  protokoll(`Einspielen beim Beenden: ${erlauben ? 'an' : 'aus'}`)
}

/** Ob beim Beenden eingespielt werden soll - nur nach ausdrücklicher Wahl. */
export function hasPending(): boolean {
  return !!applying || (!!pendingVersion && beimBeendenErlaubt)
}
