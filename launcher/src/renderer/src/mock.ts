import { isNativeEngine } from '../../shared/engines'
import { existingOfflineAccount, offlineNameOf } from '../../shared/local-account'
import { detectModel, expandLegacy } from '../../shared/skin-layout'
import { clientDefaults } from '../../shared/client-preferences'
import { normalizeTools } from '../../shared/game-tools'
import type { Profile,CosmeticFile,LocalSkin } from './env'

/**
 * Browser-Preview-Mock: läuft die Renderer-Seite außerhalb von Electron
 * (z. B. im Browser über den Vite-Devserver), wird window.visual hiermit
 * ersetzt. Profile liegen im localStorage, die Modrinth-Suche geht direkt
 * über fetch (API erlaubt CORS). Spielstart ist deaktiviert.
 */
export function installMockApi(): void {
  if (window.visual) return

  const store = {
    read(): Profile[] {
      try {
        return JSON.parse(localStorage.getItem('mock-profiles') ?? '[]')
      } catch {
        return []
      }
    },
    write(p: Profile[]) {
      localStorage.setItem('mock-profiles', JSON.stringify(p))
    }
  }

  const skinFiles = (): CosmeticFile[] => JSON.parse(localStorage.getItem('mock-skins') || '[]')
  const wear = (): Record<string,LocalSkin> => JSON.parse(localStorage.getItem('mock-worn') || '{}')
  function renameSkin(old:string, name:string|null) {
    const worn = wear()
    for (const [id,item] of Object.entries(worn)) if (item.name === old) {
      if (name) item.name=name
      else delete worn[id]
    }
    const next = skinFiles().flatMap(item=>item.name!==old?[item]:name?[{...item,name}]:[])
    localStorage.setItem('mock-skins',JSON.stringify(next))
    localStorage.setItem('mock-worn',JSON.stringify(worn))
  }
  window.visual = {
    platform: 'win32',
    friends: {
      enable: async()=>false,
      get: async()=>({status:'locked', mode:'lan', relay:false, error:'helper', contacts:[]}),
      act: async()=>({status:'locked', mode:'lan', relay:false, error:'helper', contacts:[]}),
      onChanged: ()=>()=>{}
    },
    arch: 'x64',
    openDataFolder: async () => '',
    gameTools: {
      get: async id => {
        const p = store.read().find(p => p.id === id)
        const native = isNativeEngine(p?.engine)
        return {settings: normalizeTools(JSON.parse(localStorage.getItem(native ? 'mock-tools-'+id : 'mock-client-preferences') || '{}')),
          support: native ? 'native' : p?.loader === 'fabric' ? 'fabric' : p?.loader==='vanilla'?'vanilla':'unsupported',legacy:false}
      },
      save: async (id,input) => {
        const key = isNativeEngine(store.read().find(p=>p.id === id)?.engine) ? 'mock-tools-'+id : 'mock-client-preferences'
        localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)||'{}'), ...input}))
        return input
      },
    },
    listWorlds: async () => ({ supported: true, worlds: [] }),
    clientPreferences: { get: async () => ({ ...clientDefaults, ...JSON.parse(localStorage.getItem('mock-client-preferences') || '{}') }), save: async (input) => { localStorage.setItem('mock-client-preferences', JSON.stringify(input)); return input } },
    panorama: async () => { try { const r = await fetch('/__preview/panorama.json'); return r.ok ? await r.json() : null } catch { return null } },
    shaders: { listZips: async () => [], copyZip: async () => {} },
    horizon: {
      bloodAvailable: async () => true,
      setup: async () => { throw new Error('Visual Rust requires the desktop launcher.') },
      mods: async () => [],
      catalog: async () => ({ entries: [], offline: true }),
      downloadMod: async () => { throw new Error('Downloads require the desktop launcher.') },
      importMod: async () => null
    },
    win: { minimize() {}, maximize() {}, close() {} },
    auth: {
      get: async () => {
        const list = JSON.parse(localStorage.getItem('mock-accounts') ?? '[]')
        const active = localStorage.getItem('mock-active')
        return list.find((a: { id: string }) => a.id === active) ?? list[0] ?? null
      },
      list: async () => JSON.parse(localStorage.getItem('mock-accounts') ?? '[]'),
      switch: async (id: string) => {
        localStorage.setItem('mock-active', id)
        const list = JSON.parse(localStorage.getItem('mock-accounts') ?? '[]')
        return list.find((a: { id: string }) => a.id === id) ?? null
      },
      remove: async (id: string) => {
        const list = JSON.parse(localStorage.getItem('mock-accounts') ?? '[]').filter(
          (a: { id: string }) => a.id !== id
        )
        localStorage.setItem('mock-accounts', JSON.stringify(list))
      },
      microsoft: async () => {
        throw new Error('Nur in der Desktop-App verfügbar')
      },
      offline: async (name: string) => {
        const list = JSON.parse(localStorage.getItem('mock-accounts') ?? '[]')
        const clean=offlineNameOf(name)
        if (!clean || existingOfflineAccount(list,clean)) throw new Error('Invalid or already saved local name')
        const account = { id: crypto.randomUUID(), type: 'offline' as const, name:clean }
        list.push(account)
        localStorage.setItem('mock-accounts', JSON.stringify(list))
        localStorage.setItem('mock-active', account.id)
        return account
      }
    },
    profiles: {
      list: async () => store.read(),
      save: async (p) => {
        const all = store.read()
        const existing = p.id ? all.find((x) => x.id === p.id) : undefined
        if (existing) {
          Object.assign(existing, p)
          store.write(all)
          return existing
        }
        const { id: _ignored, ...rest } = p as Profile
        const created: Profile = {
          ...rest,
          id: Math.random().toString(36).slice(2, 10),
          loader: rest.loader ?? 'forge',
          ramGb: (rest.ramGb as number) ?? 4,
          mods: rest.mods ?? [],
          createdAt: new Date().toISOString()
        }
        all.push(created)
        store.write(all)
        return created
      },
      remove: async (id) => store.write(store.read().filter((p) => p.id !== id)),
      copyNative: async (id) => {
        const all = store.read()
        const src = all.find(p => p.id === id)
        if (!src || !(src.engine === 'blood' || src.engine === 'horizon')) throw Error('engine.invalid')
        const engine = src.engine === 'blood' ? 'horizon' as const : 'blood' as const
        const copy = { ...src, id: Math.random().toString(36).slice(2, 10), engine, mods: [],
          name: src.name + (engine === 'blood' ? ' · Blood' : ' · Rust') }
        store.write([...all, copy])
        return copy
      },
      duplicate: async (id) => {
        const all = store.read()
        const src = all.find((p) => p.id === id)
        if (!src) return null
        const copy = { ...src, id: Math.random().toString(36).slice(2, 10), name: src.name + ' (Kopie)' }
        all.push(copy)
        store.write(all)
        return copy
      },
      openFolder: async () => {},
      openMods: async () => {},
      exportZip: async () => false,
      systemRamMb: async () => 16384,
      mcVersions: async () => {
        const res = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json')
        const data = await res.json()
        return data.versions
          .filter((v: { type: string }) => v.type === 'release')
          .map((v: { id: string }) => v.id)
      }
    },
    mods: {
      search: async (opts) => {
        const type = opts.projectType ?? 'mod'
        const facetList = [[`versions:${opts.mcVersion}`], [`project_type:${type}`]]
        if (type === 'mod') facetList.unshift([`categories:${opts.loader}`])
        if (opts.category) facetList.push([`categories:${opts.category}`])
        const facets = encodeURIComponent(JSON.stringify(facetList))
        const index = opts.sort ?? (opts.query ? 'relevance' : 'downloads')
        const res = await fetch(
          `https://api.modrinth.com/v2/search?query=${encodeURIComponent(opts.query)}&facets=${facets}&limit=20&offset=${opts.offset ?? 0}&index=${index}`
        )
        return res.json()
      },
      install: async () => {
        throw new Error('Installation nur in der Desktop-App')
      },
      uninstall: async () => {},
      updates: async () => [],
      importMrpack: async () => 0,
      installed: async () => [],
      removeFile: async () => {},
      toggleFile: async () => true
    },
    skins: {
      list: async () => skinFiles(),
      add: async () => {
        const input=document.createElement('input')
        input.type='file'
        input.accept='image/png'
        return new Promise<CosmeticFile|null>((resolve,reject)=>{
          input.oncancel=()=>resolve(null)
          input.onchange=async()=>{
            const file=input.files?.[0]
            if (!file) return resolve(null)
            try {
              if(file.size>1024*1024 || file.type!=='image/png') throw Error('error.invalidSkin')
              const pic=await createImageBitmap(file)
              try {
                if (pic.width!==64 || ![32,64].includes(pic.height)) throw Error('error.invalidSkin')
                const c=document.createElement('canvas')
                c.width=c.height=64
                const g=c.getContext('2d')!
                g.drawImage(pic,0,0)
                const raw=g.getImageData(0,0,64,pic.height).data
                const frame=g.createImageData(64,64)
                frame.data.set(expandLegacy(raw))
                g.putImageData(frame,0,0)
                resolve(await window.visual.skins.save(file.name.slice(0,-4),c.toDataURL(),detectModel(raw)))
              } finally { pic.close() }
            } catch(e){reject(e)}
          }
          input.click()
        })
      },
      remove: async name=>renameSkin(name,null),
      local: async id=>wear()[id]??null,
      select: async (id,name,variant)=>{
        const worn=wear(), item=skinFiles().find(s=>s.name===name)
        if (item) worn[id]={...item,variant}
        else delete worn[id]
        localStorage.setItem('mock-worn',JSON.stringify(worn))
        return worn[id] ?? null
      },
      save: async (title,dataUrl,variant)=>{
        const files=skinFiles()
        let name=title
        for(let i=2;files.some(f=>f.name===name);i++) name=title+' ('+i+')'
        const item={name,dataUrl,variant}
        localStorage.setItem('mock-skins',JSON.stringify([...files,item]))
        return item
      },
      export: async(name,data)=>{
        const link=document.createElement('a')
        link.href=data
        link.download=name+'.png'
        link.click()
        return true
      },
      apply: async()=>{ throw Error('Microsoft upload requires the desktop app') },
      rename: async (old,name)=>{ renameSkin(old,name);return name },
      textures: async()=>{
        const a=await window.visual.auth.get()
        const skin=a?.type==='offline'?wear()[a.id]:null
        const cape=(await window.visual.capes.list()).find(item=>item.name===localStorage.getItem('mock-cape-active'))
        return { skin:skin?.dataUrl??null, cape:cape?.dataUrl??null, slim:skin?.variant==='slim' }
      }
    },
    openExternal: async (url: string) => {
      window.open(url, '_blank')
    },
    settings: {
      get: async () => ({ discordEnabled: localStorage.getItem('mock-discord') !== '0' }),
      save: async (patch: { discordEnabled?: boolean }) => {
        if (patch.discordEnabled !== undefined)
          localStorage.setItem('mock-discord', patch.discordEnabled ? '1' : '0')
        return { discordEnabled: localStorage.getItem('mock-discord') !== '0' }
      }
    },
    appVersion: async () => '1.10.5-dev',
    update: {
      state: async () => ({ available: false, newer: false, justUpdated: false, timedOut: null, version: null, current: '1.10.5-dev' }),
      apply: async () => {},
      onProgress: () => () => {},
      onQuit: async () => {},
      check: async () => ({ available: false, newer: false, justUpdated: false, timedOut: null, version: null, current: '1.10.5-dev' }),
      versions: async () => [],
      pick: async () => ({ ok: false }),
      onAvailable: () => () => {}
    },
    capes: {
      list: async () => JSON.parse(localStorage.getItem('mock-capes') ?? '[]'),
      add: async () => null,
      savePreset: async (name: string, dataUrl: string) => {
        const capes = JSON.parse(localStorage.getItem('mock-capes') ?? '[]')
        if (!capes.some((c: { name: string }) => c.name === name)) capes.push({ name, dataUrl })
        localStorage.setItem('mock-capes', JSON.stringify(capes))
        return name
      },
      remove: async (name: string) => {
        const capes = JSON.parse(localStorage.getItem('mock-capes') ?? '[]')
        localStorage.setItem(
          'mock-capes',
          JSON.stringify(capes.filter((c: { name: string }) => c.name !== name))
        )
      },
      rename: async (_o: string, n: string) => n,
      setActive: async (name: string | null) => {
        if (name) localStorage.setItem('mock-cape-active', name)
        else localStorage.removeItem('mock-cape-active')
      },
      active: async () => localStorage.getItem('mock-cape-active')
    },
    launch: {
      start: async () => ({ ok: false, error: 'Spielstart nur in der Desktop-App (npm run dev)' }),
      instances: async () => 0,
      onStatus: () => () => {},
      onClosed: () => () => {},
      onInstances: () => () => {}
    }
  }
}
