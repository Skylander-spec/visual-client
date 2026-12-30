import { isNativeEngine } from '../shared/engines'
import { app, BrowserWindow, ipcMain, dialog, shell, clipboard } from 'electron'
import { FriendHub, type FriendLaunch } from './friend-hub'
import type { HubAction, FriendStart } from '../shared/friends'
import { runtimeState, setRuntime } from './visual-runtime'
import fs from 'fs'
import path from 'path'
import { DATA_DIR, ensureDirs, instanceDir } from './paths'
import { listWorlds } from './worlds'
import * as profiles from './profiles'
import * as modrinth from './modrinth'
import * as auth from './auth'
import * as launch from './launch'
import { copyNativeProfile } from './native-copy'
import { bloodAvailable, setupHorizon, rustModsDirectory, listRustMods, importRustMod } from './horizon'
import { listShaderZips, copyShaderZip } from './shaders'
import { listRustCatalog, downloadRustCatalogEntry } from './rust-catalog'
import { prepareLauncherLook } from './launcher-look'
import type { LauncherLook } from '../shared/launcher-look'
import { panoramaFaces } from './panorama'
import { clientPreferences, saveClientPreferences } from './client-preferences'
import { gameTools, saveGameTools } from './game-tools'
import * as cosmetics from './cosmetics'
import { getSettings, saveSettings } from './settings'
import {
  checkForUpdate, checkGithub, checkLauncherUpdate, updateState, applyUpdate, hasPending, beimBeenden,
  listeVersionen, holeVersion, installerDownload, setUpdateProgressListener
} from './updater'
import { VError, toPayload } from './errors'
import {
  initDiscord,
  refreshDiscord,
  setDiscordIdle,
  setDiscordPlaying,
  stopDiscord
} from './discord'

let win: BrowserWindow | null = null
const friends = new FriendHub(state=>{
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('friends:changed',state)
}, value=>clipboard.writeText(value))
app.on('before-quit',()=>friends.shutdown())

async function accountChanged<T>(operation:()=>T|Promise<T>):Promise<T> {
  const result=await operation()
  friends.activate(auth.getActiveAccount())
  return result
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1120,
    height: 720,
    minWidth: 940,
    minHeight: 620,
    frame: false,
    backgroundColor: '#101018',
    show: false,
    // Taskbar-Icon des laufenden Fensters (sonst Electron-Standard-Icon)
    icon: path.join(app.getAppPath(), 'build', process.platform === 'win32' ? 'visual.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // Rechtschreibprüfung lädt Wörterbücher nach und bringt hier nichts,
      // die Entwicklerwerkzeuge braucht im fertigen Paket niemand.
      spellcheck: false,
      devTools: !app.isPackaged,
      backgroundThrottling: true
    }
  })
  win.once('ready-to-show', () => win?.show())
  win.webContents.on('will-navigate', event=>event.preventDefault())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

// AUMID nur setzen, wenn als gepackte "Visual Client.exe" gestartet.
// Im Dev-Modus (electron.exe) würde ein expliziter Wert das Taskbar-
// Grouping mit der Verknüpfung stören.
if (app.isPackaged) {
  app.setAppUserModelId('dev.visual.client')
}

function restoreLegacyWindowsIcon(): void {
  if (process.platform !== 'win32' || !app.isPackaged) return
  const destination = path.join(path.dirname(process.execPath), 'visual.ico')
  if (fs.existsSync(destination)) return
  try {
    fs.copyFileSync(path.join(app.getAppPath(), 'build', 'visual.ico'), destination, fs.constants.COPYFILE_EXCL)
  } catch (error) {
    // Read-only installs can still launch and use the icon embedded in the executable.
    console.warn('Could not restore the legacy shortcut icon', error)
  }
}

// Nur EINE Launcher-Instanz zulassen. Sonst würden zwei Fenster gleichzeitig
// profiles.json/settings.json schreiben und sich gegenseitig überschreiben
// ("Einstellungen wechseln ständig"). Eine zweite Instanz beendet sich sofort
// und holt das bestehende Fenster in den Vordergrund.
const gotLock = app.isPackaged ? app.requestSingleInstanceLock() : true
if (!gotLock) {
  app.quit()
} else {
  restoreLegacyWindowsIcon()
  app.on('second-instance', () => {
    // Zweiter Start (Doppelklick auf Verknüpfung) -> bestehendes Fenster
    // SICHTBAR nach vorne holen. Reines focus() reicht unter Windows nicht
    // (Vordergrund-Sperre) und ein verstecktes Fenster bliebe unsichtbar –
    // sonst wirkt es, als würde "nichts starten".
    if (win) {
      if (win.isMinimized()) win.restore()
      if (!win.isVisible()) win.show()
      win.setAlwaysOnTop(true)
      win.show()
      win.focus()
      win.setAlwaysOnTop(false)
    }
  })
}

app.whenReady().then(() => {
  if (!gotLock) return
  ensureDirs()
  cosmetics.mitgelieferteCapes()
  registerIpc()
  friends.activate(auth.getActiveAccount())
  createWindow()
  setUpdateProgressListener(value => {
    if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('update:progress', value)
  })

  // Discord Rich Presence: Status an laufende Instanzen koppeln
  launch.setInstanceListener((count, last) => {
    if (count > 0 && last) setDiscordPlaying(last.version, last.profile)
    else setDiscordIdle()
  })
  initDiscord()

  // Erst der lokale Kanal (sofort), dann GitHub (Netz, darf dauern).
  // Die Abfrage laeuft nebenher — ohne Verbindung startet der Launcher
  // genauso schnell wie vorher.
  const melden = (version?: string): void => {
    if (!win) return
    if (win.webContents.isLoading()) {
      win.webContents.once('did-finish-load', () =>
        win?.webContents.send('update:available', { version })
      )
    } else {
      win.webContents.send('update:available', { version })
    }
  }
  const upd = checkForUpdate()
  if (upd.available && updateState().newer) melden(upd.version)
  void checkGithub().then((r) => {
    if (r.available && r.version !== upd.version && updateState().newer) melden(r.version)
  })
})

app.on('window-all-closed', async () => {
  friends.shutdown()
  stopDiscord()
  // Ausstehendes Update beim Schließen einspielen (nächstes Öffnen = neu)
  if (hasPending()) await applyUpdate(false)
  app.quit()
})

function registerIpc(): void {
  // Fenster-Steuerung (frameless Titlebar)
  ipcMain.on('win:minimize', () => win?.minimize())
  ipcMain.on('win:maximize', () => (win?.isMaximized() ? win.unmaximize() : win?.maximize()))
  ipcMain.on('win:close', () => win?.close())

  // Account
  ipcMain.handle('auth:get', () => auth.getActiveAccount())
  ipcMain.handle('auth:list', () => auth.listAccounts())
  ipcMain.handle('auth:switch', (_e, id: string) => accountChanged(()=>auth.setActiveAccount(id)))
  ipcMain.handle('auth:remove', (_e, id: string) => accountChanged(()=>auth.removeAccount(id)))
  ipcMain.handle('auth:microsoft', () => accountChanged(()=>auth.loginMicrosoft()))
  ipcMain.handle('auth:offline', (_e, name: string) => accountChanged(()=>auth.loginOffline(name)))

  ipcMain.handle('friends:get', (event) => {
    if (event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame) throw new Error('Invalid sender')
    return friends.state()
  })
  ipcMain.handle('friends:act', (event, action:HubAction) => {
    if (event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame) throw new Error('Invalid sender')
    // A user click can submit a code from the clipboard. Clipboard contents
    // are never returned to the renderer or read on page/account changes.
    if (action?.action==='paste') {
      const code=clipboard.readText().trim()
      return friends.act({action:'pair',code:code.startsWith('VC1-') && code.length<=160?code:''})
    }
    return friends.act(action)
  })

  // Profile
  ipcMain.handle('profiles:list', () => profiles.listProfiles())
  ipcMain.handle('data:open', () => shell.openPath(DATA_DIR))
  ipcMain.handle('worlds:list', (_event, id: string) => {
    const profile = profiles.getProfile(id)
    if (!profile || isNativeEngine(profile.engine) || !/^[a-zA-Z0-9-]+$/.test(profile.id)) {
      throw new Error('error.profileMissing')
    }
    return listWorlds(instanceDir(profile.id), profile.mcVersion)
  })
  ipcMain.handle('panorama:faces', () => panoramaFaces())
  ipcMain.handle('client-preferences:get', () => clientPreferences())
  ipcMain.handle('game-tools:get', (_e, id: string) => gameTools(id))
  const requireIdle = () => {
    if (launch.runningInstances() > 0) throw new Error('engine.toolsBusy')
  }
  ipcMain.handle('friends:enable', (event, id:string) => {
    if (event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame) throw new Error('Invalid sender')
    requireIdle()
    const p=profiles.getProfile(id)
    if (!p || !/^[a-z0-9-]+$/i.test(id) || !['fabric','vanilla'].includes(runtimeState(p).support)) return false
    setRuntime(p,true)
    return runtimeState(p).enabled
  })
  ipcMain.handle('game-tools:save', (_e, id: string, input: unknown) => {
    requireIdle()
    return saveGameTools(id, input)
  })
  ipcMain.handle('client-preferences:save', (_e, input) => { if (launch.runningInstances() > 0) throw new Error('Bitte zuerst laufende Spiele schließen.'); return saveClientPreferences(input) })
  ipcMain.handle('horizon:blood', () => bloodAvailable())
  ipcMain.handle('horizon:setup', (event, id: string) => setupHorizon(id, (key, vars) => {
    if (!event.sender.isDestroyed()) event.sender.send('horizon:setup-status', id, key, vars)
  }))
  ipcMain.handle('horizon:mods', (_e, id: string) => listRustMods(id))
  ipcMain.handle('horizon:catalog', (_e, id: string, refresh: boolean) => listRustCatalog(id, refresh))
  ipcMain.handle('horizon:downloadMod', (_e, id: string, entryId: string) => downloadRustCatalogEntry(id, entryId))
  ipcMain.handle('shaders:listZips', (_e, id: string) => listShaderZips(id))
  ipcMain.handle('shaders:copyZip', (_e, from: string, to: string, name: string) => copyShaderZip(from, to, name))
  ipcMain.handle('horizon:importMod', async (_e, id: string) => {
    rustModsDirectory(id)
    const result = await dialog.showOpenDialog(win!, {
      filters: [{ name: 'Visual .hmod', extensions: ['hmod'] }],
      properties: ['openFile']
    })
    return result.canceled || !result.filePaths[0] ? null : importRustMod(id, result.filePaths[0])
  })
  ipcMain.handle('profiles:save', (_e, p) => profiles.saveProfile(p))
  ipcMain.handle('profiles:delete', (_e, id: string) => profiles.deleteProfile(id))
  ipcMain.handle('profiles:copyNative', (_e, id: string) => copyNativeProfile(id))
  ipcMain.handle('profiles:duplicate', (_e, id: string) => profiles.duplicateProfile(id))
  ipcMain.handle('profiles:openFolder', (_e, id: string) => {
    return shell.openPath(instanceDir(id))
  })
  /**
   * Den mods-Ordner eines Profils oeffnen, damit man von Hand etwas
   * hineinlegen kann.
   *
   * Angelegt wird er notfalls: bei einem frisch erstellten Profil, das
   * noch nie gestartet wurde, gibt es ihn nicht, und shell.openPath
   * wuerde wortlos nichts tun.
   */
  ipcMain.handle('profiles:openMods', (_e, id: string) => {
    const ordner = isNativeEngine(profiles.getProfile(id)?.engine)
      ? rustModsDirectory(id)
      : path.join(instanceDir(id), 'mods')
    fs.mkdirSync(ordner, { recursive: true })
    return shell.openPath(ordner)
  })
  ipcMain.handle('profiles:export', async (_e, id: string) => {
    const profile = profiles.getProfile(id)
    if (!profile) return false
    const res = await dialog.showSaveDialog(win!, {
      title: 'Profil exportieren',
      defaultPath: `${profile.name.replace(/[^\w\- ]/g, '')}.zip`,
      filters: [{ name: 'ZIP-Archiv', extensions: ['zip'] }]
    })
    if (res.canceled || !res.filePath) return false
    const AdmZip = (require('adm-zip') as typeof import('adm-zip'))
    const zip = new AdmZip()
    if (isNativeEngine(profile.engine)) {
      for (const name of profiles.HORIZON_PORTABLE_PATHS) {
        const source = path.join(instanceDir(id), 'horizon', name)
        if (!fs.existsSync(source)) continue
        if (fs.statSync(source).isDirectory()) zip.addLocalFolder(source, `horizon/${name}`)
        else zip.addLocalFile(source, 'horizon')
      }
    } else zip.addLocalFolder(instanceDir(id))
    zip.writeZip(res.filePath)
    return true
  })
  ipcMain.handle('mc:versions', () => launch.listMcVersions())

  // Version + Selbst-Update
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('update:state', () => updateState())
  ipcMain.handle('update:apply', async (_event, requested?: string) => {
    if (!updateState().available) throw new Error('update.unavailable')
    if (process.platform !== 'win32') {
      const url = installerDownload()
      if (url) await shell.openExternal(url)
      return
    }
    if (launch.runningInstances() > 0) throw new Error('update.gameRunning')
    if (!(await applyUpdate(true, requested))) throw new Error('update.prepareFailed')
    setImmediate(() => app.quit())
  })
  ipcMain.handle('update:onQuit', (_e, erlauben: boolean) => beimBeenden(erlauben))
  ipcMain.handle('update:versions', () => listeVersionen())
  ipcMain.handle('update:pick', async (event, version: string) => {
    const result = await holeVersion(version)
    if (result.ok && !event.sender.isDestroyed()) {
      // Older versions are applied explicitly from the history, never from the update banner.
      event.sender.send('update:available', {version: updateState().newer ? result.version : null})
    }
    return result
  })
  ipcMain.handle('update:check', async (event, readyVersion?: string) => {
    const result = await checkLauncherUpdate(readyVersion)
    if (result.newer && !event.sender.isDestroyed()) event.sender.send('update:available', { version: result.version })
    return result
  })

  // App-Einstellungen (Discord Rich Presence)
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:save', async (_e, patch) => {
    const s = saveSettings(patch)
    await refreshDiscord()
    return s
  })
  ipcMain.handle('sys:ramMb', () => {
    const os = require('os') as typeof import('os')
    return Math.floor(os.totalmem() / 1024 / 1024)
  })

  // Modrinth
  ipcMain.handle('mods:search', (_e, opts: modrinth.SearchOpts) => modrinth.searchMods(opts))
  ipcMain.handle('mods:install', (_e, profileId: string, projectId: string, kind?: string, replaceFile?: string) =>
    modrinth.installMod(profileId, projectId, (kind as modrinth.ProjectType) ?? 'mod', replaceFile)
  )
  ipcMain.handle('mods:uninstall', (_e, profileId: string, projectId: string) =>
    modrinth.uninstallMod(profileId, projectId)
  )
  ipcMain.handle('mods:updates', (_e, profileId: string) => modrinth.checkUpdates(profileId))
  ipcMain.handle('mods:installed', (_e, profileId: string) =>
    modrinth.listInstalledContent(profileId)
  )
  ipcMain.handle('mods:removeFile', (_e, profileId: string, kind: string, fileName: string) =>
    modrinth.removeContentFile(profileId, kind as modrinth.ProjectType, fileName)
  )
  ipcMain.handle('mods:toggleFile', (_e, profileId: string, kind: string, fileName: string) =>
    modrinth.toggleContentFile(profileId, kind as modrinth.ProjectType, fileName)
  )
  ipcMain.handle('mods:importMrpack', async (_e, profileId: string) => {
    const res = await dialog.showOpenDialog(win!, {
      title: 'Modrinth-Modpack importieren',
      filters: [{ name: 'Modrinth Modpack', extensions: ['mrpack'] }],
      properties: ['openFile']
    })
    if (res.canceled || !res.filePaths[0]) return 0
    return modrinth.importMrpack(profileId, res.filePaths[0])
  })

  // Skins & Capes
  ipcMain.handle('skins:list', () => cosmetics.listSkins())
  ipcMain.handle('skins:add', (_e, titel: string) => cosmetics.addSkin(win!, titel))
  ipcMain.handle('skins:remove', (_e, name: string) => cosmetics.removeSkin(name))
  ipcMain.handle('skins:local', (_e, id: string) =>
    cosmetics.currentSkin(auth.listAccounts().find(a => a.id === id) ?? null)
  )
  ipcMain.handle('skins:select', (_e, id: string, name: string | null, variant: 'classic' | 'slim') =>
    cosmetics.selectSkin(id, name, variant)
  )
  ipcMain.handle('skins:save', (_e, name: string, data: string, variant: 'classic' | 'slim') =>
    cosmetics.saveSkin(name, data, variant)
  )
  ipcMain.handle('skins:export', (_e, name: string, data: string) =>
    cosmetics.exportSkin(win!, name, data)
  )
  ipcMain.handle('skins:apply', (_e, id: string, name: string, variant: 'classic' | 'slim') =>
    cosmetics.applySkin(id, name, variant)
  )
  ipcMain.handle('skins:rename', (_e, oldName: string, newName: string) =>
    cosmetics.renameSkin(oldName, newName)
  )
  ipcMain.handle('capes:list', () => cosmetics.listCapes())
  ipcMain.handle('capes:add', (_e, titel: string) => cosmetics.addCape(win!, titel))
  ipcMain.handle('capes:savePreset', (_e, name: string, dataUrl: string) =>
    cosmetics.saveCapePreset(name, dataUrl)
  )
  ipcMain.handle('capes:remove', (_e, name: string) => cosmetics.removeCape(name))
  ipcMain.handle('capes:rename', (_e, oldName: string, newName: string) =>
    cosmetics.renameCape(oldName, newName)
  )
  ipcMain.handle('sys:openExternal', (_e, url: string) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
  })
  ipcMain.handle('capes:setActive', (_e, name: string | null) => cosmetics.setActiveCape(name))
  ipcMain.handle('capes:active', () => cosmetics.activeCape())
  ipcMain.handle('skins:textures', () => {
    const acc = auth.getActiveAccount()
    return cosmetics.profileTextures(acc)
  })

  ipcMain.handle('launch:start', (event, profileId: string, lang?: string, worldId?: string, server?: string, look?: LauncherLook, friend?: FriendStart) => {
    if (friend && (event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame)) throw new Error('Invalid sender')
    return launchProfileSafe(profileId, lang, worldId, server, look, friend)
  }
  )
  ipcMain.handle('launch:instances', () => launch.runningInstances())
}

async function launchProfileSafe(profileId: string, lang?: string, worldId?: string, server?: string, look?: LauncherLook, friend?: FriendStart): Promise<{
  ok: boolean
  errorKey?: string
  errorVars?: Record<string, string | number>
}> {
  let session:FriendLaunch|undefined
  try {
    if (friend!==undefined) {
      const profile=profiles.getProfile(profileId)
      friends.activate(auth.getActiveAccount())
      if (!profile || !friend || server!==undefined || (friend.role==='guest' && worldId!==undefined) ||
          !/^[a-z0-9-]+$/i.test(profileId) || !runtimeState(profile).enabled) throw new VError('friends.invalid')
      session=await friends.prepare(profile,friend)
    }
    const assets = process.env.ELECTRON_RENDERER_URL ? '../../src/renderer/public' : '../renderer'
    const lookDir = look ? await prepareLauncherLook(look, path.join(__dirname, assets, 'launcher-look')) : undefined
    await launch.launchProfile(win!, profileId, lang, worldId, server, lookDir,session)
    return { ok: true }
  } catch (err) {
    session?.close()
    // Nur Schlüssel + Werte über die Grenze — übersetzt wird im Fenster.
    return { ok: false, ...toPayload(err) }
  }
}
