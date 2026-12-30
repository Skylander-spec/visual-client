/// <reference types="vite/client" />
import type { HubAction, HubState, FriendStart } from '../../shared/friends'
import type { LauncherLook } from '../../shared/launcher-look'
import type { SkinModel } from '../../shared/skin-layout'
import type { LauncherUpdateState, UpdateProgress } from '../../shared/launcher-update'

export interface Account {
  id: string
  type: 'microsoft' | 'offline'
  name: string
  uuid?: string
}

export interface InstalledMod {
  projectId: string
  versionId: string
  fileName: string
  name: string
  iconUrl?: string
  kind?: string
}

export type ProjectType = 'mod' | 'resourcepack' | 'shader'

export interface InstalledItem {
  name: string
  fileName: string
  kind: ProjectType
  projectId?: string
  projectIds?: string[]
  iconUrl?: string
  enabled: boolean
}

export interface CosmeticFile {
  name: string
  dataUrl: string
  variant?: SkinModel
}
export type LocalSkin = CosmeticFile & { variant: SkinModel }

export type Loader = 'forge' | 'fabric' | 'neoforge' | 'quilt' | 'vanilla'

export interface Profile {
  engine?: import('../../shared/engines').Engine
  id: string
  name: string
  mcVersion: string
  loader: Loader
  forgeVersion?: string
  ramGb: number
  ramMb?: number
  javaPath?: string
  javaArgs?: string
  winWidth?: number
  winHeight?: number
  fullscreen?: boolean
  group?: string
  autoVisuals?: boolean
  lastPlayed?: string
  mods: InstalledMod[]
  createdAt: string
}

export interface SearchOpts {
  query: string
  mcVersion: string
  loader: string
  projectType?: ProjectType
  offset?: number
  sort?: 'relevance' | 'downloads' | 'newest' | 'follows'
  category?: string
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

export interface UpdateInfo {
  projectId: string
  name: string
  currentVersionId: string
  latestVersionId: string
  latestName: string
}

declare global {
  interface Window {
    visual: {
      platform: string
      arch: string
      openDataFolder(): Promise<string>
      listWorlds(id: string): Promise<{ supported: boolean; worlds: import('../../main/worlds').LocalWorld[] }>
      clientPreferences: { get(): Promise<import('../../shared/client-preferences').ClientPreferences>; save(input: import('../../shared/client-preferences').ClientPreferences): Promise<import('../../shared/client-preferences').ClientPreferences> }
      panorama(): Promise<string[] | null>
      gameTools: {
        get(id:string): Promise<import('../../shared/game-tools').ToolsPanel>
        save(id:string,input:import('../../shared/game-tools').GameTools): Promise<import('../../shared/game-tools').GameTools>
      }
      horizon: {
        bloodAvailable(): Promise<boolean>
        setup(id: string, onStatus?: (key: string, vars?: Record<string, string | number>) => void): Promise<void>
        mods(id: string): Promise<string[]>
        importMod(id: string): Promise<string | null>
        catalog(id: string, refresh?: boolean): Promise<{ offline: boolean; entries: RustCatalogEntry[] }>
        downloadMod(id: string, entryId: string): Promise<string>
      }
      shaders: { listZips(id: string): Promise<string[]>; copyZip(from: string, to: string, name: string): Promise<void> }
      win: { minimize(): void; maximize(): void; close(): void }
      auth: {
        get(): Promise<Account | null>
        list(): Promise<Account[]>
        switch(id: string): Promise<Account | null>
        remove(id: string): Promise<void>
        microsoft(): Promise<Account>
        offline(name: string): Promise<Account>
      }
      profiles: {
        list(): Promise<Profile[]>
        save(p: Partial<Profile>): Promise<Profile>
        remove(id: string): Promise<void>
        copyNative(id: string): Promise<Profile>
        duplicate(id: string): Promise<Profile | null>
        openFolder(id: string): Promise<void>
        openMods(id: string): Promise<string | void>
        exportZip(id: string): Promise<boolean>
        mcVersions(): Promise<string[]>
        systemRamMb(): Promise<number>
      }
      mods: {
        search(opts: SearchOpts): Promise<{ hits: SearchHit[]; total_hits: number }>
        install(profileId: string, projectId: string, kind?: ProjectType, replaceFile?: string): Promise<InstalledMod & { missingDependencies?: string[] }>
        uninstall(profileId: string, projectId: string): Promise<void>
        updates(profileId: string): Promise<UpdateInfo[]>
        importMrpack(profileId: string): Promise<number>
        installed(profileId: string): Promise<InstalledItem[]>
        removeFile(profileId: string, kind: string, fileName: string): Promise<void>
        toggleFile(profileId: string, kind: string, fileName: string): Promise<boolean>
      }
      skins: {
        list(): Promise<CosmeticFile[]>
        add(dialogTitel: string): Promise<CosmeticFile | null>
        remove(name: string): Promise<void>
        local(id: string): Promise<LocalSkin | null>
        select(id: string, name: string | null, variant: SkinModel): Promise<LocalSkin | null>
        save(name: string, data: string, variant: SkinModel): Promise<CosmeticFile>
        export(name: string, data: string): Promise<boolean>
        apply(id: string, name: string, variant: SkinModel): Promise<string>
        rename(oldName: string, newName: string): Promise<string>
        textures(): Promise<{ skin: string | null; cape: string | null; slim: boolean }>
      }
      openExternal(url: string): Promise<void>
      settings: {
        get(): Promise<{ discordEnabled: boolean }>
        save(patch: { discordEnabled?: boolean }): Promise<{ discordEnabled: boolean }>
      }
      appVersion(): Promise<string>
      update: {
        state(): Promise<LauncherUpdateState>
        apply(version?: string): Promise<void>
        onProgress(cb: (progress: UpdateProgress) => void): () => void
        onQuit(erlauben: boolean): Promise<void>
        check(readyVersion?: string): Promise<LauncherUpdateState & { failed?: boolean }>
        versions(): Promise<{ version: string; datum: string; laufend: boolean }[]>
        pick(version: string): Promise<{ ok: boolean; version?: string }>
        onAvailable(cb: (info: { version: string | null }) => void): () => void
      }
      capes: {
        list(): Promise<CosmeticFile[]>
        add(dialogTitel: string): Promise<CosmeticFile | null>
        savePreset(name: string, dataUrl: string): Promise<string>
        remove(name: string): Promise<void>
        rename(oldName: string, newName: string): Promise<string>
        setActive(name: string | null): Promise<void>
        active(): Promise<string | null>
      }
      friends: {
        get():Promise<HubState>
        enable(id:string):Promise<boolean>
        act(action:HubAction):Promise<HubState>
        onChanged(cb:(state:HubState)=>void):()=>void
      }
      launch: {
        start(profileId: string, lang: string, worldId?: string, server?: string, look?: LauncherLook, friend?: FriendStart): Promise<{
          ok: boolean
          errorKey?: string
          errorVars?: Record<string, string | number>
        }>
        instances(): Promise<number>
        onStatus(cb: (s: { key: string; vars?: Record<string, string | number>; progress: number }) => void): () => void
        onClosed(cb: (info: { code: number }) => void): () => void
        onInstances(cb: (info: { count: number }) => void): () => void
      }
    }
  }
}
export interface RustCatalogEntry {
  id: string
  name: string
  summary: string
  version: string
  kind: 'mod' | 'shader' | 'native-mod' | 'resourcepack'
  downloadable: boolean
  nativeBuild?: boolean
  installed: boolean
}
