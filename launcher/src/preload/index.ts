import type { HubAction, HubState, FriendStart } from '../shared/friends'
import type { LauncherLook } from '../shared/launcher-look'
import { contextBridge, ipcRenderer } from 'electron'
import type { UpdateProgress } from '../shared/launcher-update'

const api = {
  platform: process.platform,
  arch: process.arch,
  openDataFolder: () => ipcRenderer.invoke('data:open'),
  listWorlds: (id: string) => ipcRenderer.invoke('worlds:list', id),
  clientPreferences: { get: () => ipcRenderer.invoke('client-preferences:get'), save: (input: unknown) => ipcRenderer.invoke('client-preferences:save', input) },
  panorama: () => ipcRenderer.invoke('panorama:faces'),
  gameTools: {
    get: (id: string) => ipcRenderer.invoke('game-tools:get',id),
    save: (id: string, input: unknown) => ipcRenderer.invoke('game-tools:save',id,input),
  },
  shaders: {
    listZips: (id: string) => ipcRenderer.invoke('shaders:listZips', id),
    copyZip: (from: string, to: string, name: string) => ipcRenderer.invoke('shaders:copyZip', from, to, name)
  },
  horizon: {
    bloodAvailable: () => ipcRenderer.invoke('horizon:blood'),
    setup: async (id: string, onStatus?: (key: string, vars?: Record<string, string | number>) => void) => {
      const listener = (_: unknown, profileId: string, key: string, vars?: Record<string, string | number>): void => {
        if (profileId === id) onStatus?.(key, vars)
      }
      ipcRenderer.on('horizon:setup-status', listener)
      try { await ipcRenderer.invoke('horizon:setup', id) }
      finally { ipcRenderer.removeListener('horizon:setup-status', listener) }
    },
    mods: (id: string) => ipcRenderer.invoke('horizon:mods', id),
    catalog: (id: string, refresh = false) => ipcRenderer.invoke('horizon:catalog', id, refresh),
    downloadMod: (id: string, entryId: string) => ipcRenderer.invoke('horizon:downloadMod', id, entryId),
    importMod: (id: string) => ipcRenderer.invoke('horizon:importMod', id)
  },
  win: {
    minimize: () => ipcRenderer.send('win:minimize'),
    maximize: () => ipcRenderer.send('win:maximize'),
    close: () => ipcRenderer.send('win:close')
  },
  auth: {
    get: () => ipcRenderer.invoke('auth:get'),
    list: () => ipcRenderer.invoke('auth:list'),
    switch: (id: string) => ipcRenderer.invoke('auth:switch', id),
    remove: (id: string) => ipcRenderer.invoke('auth:remove', id),
    microsoft: () => ipcRenderer.invoke('auth:microsoft'),
    offline: (name: string) => ipcRenderer.invoke('auth:offline', name)
  },
  profiles: {
    list: () => ipcRenderer.invoke('profiles:list'),
    save: (p: unknown) => ipcRenderer.invoke('profiles:save', p),
    remove: (id: string) => ipcRenderer.invoke('profiles:delete', id),
    copyNative: (id: string) => ipcRenderer.invoke('profiles:copyNative', id),
    duplicate: (id: string) => ipcRenderer.invoke('profiles:duplicate', id),
    openFolder: (id: string) => ipcRenderer.invoke('profiles:openFolder', id),
    openMods: (id: string) => ipcRenderer.invoke('profiles:openMods', id),
    exportZip: (id: string) => ipcRenderer.invoke('profiles:export', id),
    mcVersions: () => ipcRenderer.invoke('mc:versions'),
    systemRamMb: () => ipcRenderer.invoke('sys:ramMb')
  },
  mods: {
    search: (opts: {
      query: string
      mcVersion: string
      loader: string
      projectType?: string
      offset?: number
      sort?: string
      category?: string
    }) => ipcRenderer.invoke('mods:search', opts),
    install: (profileId: string, projectId: string, kind?: string, replaceFile?: string) =>
      ipcRenderer.invoke('mods:install', profileId, projectId, kind, replaceFile),
    uninstall: (profileId: string, projectId: string) =>
      ipcRenderer.invoke('mods:uninstall', profileId, projectId),
    updates: (profileId: string) => ipcRenderer.invoke('mods:updates', profileId),
    importMrpack: (profileId: string) => ipcRenderer.invoke('mods:importMrpack', profileId),
    installed: (profileId: string) => ipcRenderer.invoke('mods:installed', profileId),
    removeFile: (profileId: string, kind: string, fileName: string) =>
      ipcRenderer.invoke('mods:removeFile', profileId, kind, fileName),
    toggleFile: (profileId: string, kind: string, fileName: string) =>
      ipcRenderer.invoke('mods:toggleFile', profileId, kind, fileName)
  },
  skins: {
    list: () => ipcRenderer.invoke('skins:list'),
    add: (titel: string) => ipcRenderer.invoke('skins:add', titel),
    remove: (name: string) => ipcRenderer.invoke('skins:remove', name),
    local: (id: string) => ipcRenderer.invoke('skins:local', id),
    select: (id: string, name: string | null, variant: string) => ipcRenderer.invoke('skins:select', id, name, variant),
    save: (name: string, data: string, variant: string) => ipcRenderer.invoke('skins:save', name, data, variant),
    export: (name: string, data: string) => ipcRenderer.invoke('skins:export', name, data),
    apply: (id: string, name: string, variant: string) => ipcRenderer.invoke('skins:apply', id, name, variant),
    rename: (oldName: string, newName: string) =>
      ipcRenderer.invoke('skins:rename', oldName, newName),
    textures: () => ipcRenderer.invoke('skins:textures')
  },
  openExternal: (url: string) => ipcRenderer.invoke('sys:openExternal', url),
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    save: (patch: { discordEnabled?: boolean }) => ipcRenderer.invoke('settings:save', patch)
  },
  appVersion: () => ipcRenderer.invoke('app:version'),
  update: {
    state: () => ipcRenderer.invoke('update:state'),
    apply: (version?: string) => ipcRenderer.invoke('update:apply', version),
    onProgress: (cb: (progress: UpdateProgress) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, progress: UpdateProgress) => cb(progress)
      ipcRenderer.on('update:progress', listener)
      return () => ipcRenderer.removeListener('update:progress', listener)
    },
    onQuit: (erlauben: boolean) => ipcRenderer.invoke('update:onQuit', erlauben),
    check: (readyVersion?: string) => ipcRenderer.invoke('update:check', readyVersion),
    versions: () => ipcRenderer.invoke('update:versions'),
    pick: (version: string) => ipcRenderer.invoke('update:pick', version),
    onAvailable: (cb: (info: { version: string | null }) => void) => {
      const listener = (_e: unknown, info: { version: string | null }) => cb(info)
      ipcRenderer.on('update:available', listener)
      return () => ipcRenderer.removeListener('update:available', listener)
    }
  },
  capes: {
    list: () => ipcRenderer.invoke('capes:list'),
    add: (titel: string) => ipcRenderer.invoke('capes:add', titel),
    savePreset: (name: string, dataUrl: string) =>
      ipcRenderer.invoke('capes:savePreset', name, dataUrl),
    remove: (name: string) => ipcRenderer.invoke('capes:remove', name),
    rename: (oldName: string, newName: string) =>
      ipcRenderer.invoke('capes:rename', oldName, newName),
    setActive: (name: string | null) => ipcRenderer.invoke('capes:setActive', name),
    active: () => ipcRenderer.invoke('capes:active')
  },
  friends: {
    get: ()=>ipcRenderer.invoke('friends:get'),
    enable: (id:string)=>ipcRenderer.invoke('friends:enable',id),
    act: (action:HubAction)=>ipcRenderer.invoke('friends:act',action),
    onChanged: (cb:(state:HubState)=>void)=>{
      const listener=(_e:unknown,state:HubState)=>cb(state)
      ipcRenderer.on('friends:changed',listener)
      return ()=>ipcRenderer.removeListener('friends:changed',listener)
    }
  },
  launch: {
    start: (profileId: string, lang: string, worldId?: string, server?: string, look?: LauncherLook, friend?: FriendStart) =>
      ipcRenderer.invoke('launch:start', profileId, lang, worldId, server, look, friend),
    instances: () => ipcRenderer.invoke('launch:instances'),
    onStatus: (cb: (s: { key: string; vars?: Record<string, string | number>; progress: number }) => void) => {
      const listener = (_e: unknown, s: { key: string; vars?: Record<string, string | number>; progress: number }) => cb(s)
      ipcRenderer.on('launch:status', listener)
      return () => ipcRenderer.removeListener('launch:status', listener)
    },
    onClosed: (cb: (info: { code: number }) => void) => {
      const listener = (_e: unknown, info: { code: number }) => cb(info)
      ipcRenderer.on('launch:closed', listener)
      return () => ipcRenderer.removeListener('launch:closed', listener)
    },
    onInstances: (cb: (info: { count: number }) => void) => {
      const listener = (_e: unknown, info: { count: number }) => cb(info)
      ipcRenderer.on('launch:instances', listener)
      return () => ipcRenderer.removeListener('launch:instances', listener)
    }
  }
}

contextBridge.exposeInMainWorld('visual', api)

export type VisualApi = typeof api
