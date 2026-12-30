import { isNativeEngine } from '../shared/engines'
import fs from 'fs'
import path from 'path'
import { createHash, randomUUID } from 'crypto'
import { app } from 'electron'
import { DATA_DIR, INSTANCES_DIR } from './paths'
import type { Profile } from './profiles'
import { leseAusZip } from './repair'
import { VError } from './errors'
import { builtInVersions, type Support } from '../shared/game-tools'

const matchesJava = (p:Profile) => !isNativeEngine(p.engine) && (p.loader === 'fabric' || p.loader === 'vanilla') && builtInVersions.includes(p.mcVersion)
const root = (p:Profile) => path.join(INSTANCES_DIR, p.id)
const activation = (p:Profile) => path.join(root(p),'config','visual-runtime.json')
const sha = (bytes:Buffer|string) => createHash('sha256').update(bytes).digest('hex')

function atomic(file:string, data:string|Buffer) {
  fs.mkdirSync(path.dirname(file),{recursive:true})
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(tmp, data, {flag:'wx'})
    fs.renameSync(tmp,file)
  } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp) }
}

export function setRuntime(p:Profile,enabled:boolean) {
  if (!matchesJava(p)) throw new VError('engine.invalidTools')
  atomic(activation(p),JSON.stringify({enabled}))
}

function bundle(version:string) {
  const base = path.join(app.getAppPath(),'build','java-runtime')
  const file = path.join(base,version+'.jar')
  try {
    const entry = JSON.parse(fs.readFileSync(path.join(base,'manifest.json'),'utf8'))[version]
    if (/^[a-f0-9]{64}$/.test(entry?.sha256) && fs.statSync(file).size === entry.size) {
      return {file, digest:entry.sha256 as string}
    }
  } catch { /* Older builds and development trees may not have been staged yet. */ }
}

function inspect(p:Profile) {
  const others:string[]=[]
  let legacy=false, disabled=false
  const folder=path.join(root(p),'mods')
  if (p.loader==='fabric' && fs.existsSync(folder)) {
    for (const entry of fs.readdirSync(folder,{withFileTypes:true})) {
      if ((!entry.isFile() && !entry.isSymbolicLink()) || !/\.jar(?:\.disabled)?$/i.test(entry.name) || entry.name.startsWith('.')) continue
      const file=path.join(folder,entry.name)
      const off=entry.name.toLowerCase().endsWith('.disabled')
      let id=''
      try { id=JSON.parse(leseAusZip(file,'fabric.mod.json') || '{}').id } catch { /* Leave unrelated packages alone. */ }
      if (id==='visualsfabric') {
        if (off) disabled=true
        else legacy=true
      } else if (!off) others.push(file)
    }
  }
  let enabled = p.loader==='fabric' && (!disabled || legacy)
  if (fs.existsSync(activation(p))) {
    try { enabled=JSON.parse(fs.readFileSync(activation(p),'utf8')).enabled===true } catch { enabled=false }
  }
  return {legacy,others,enabled}
}

type Runtime = { support:Support; enabled:boolean; legacy:boolean; others?:string[] }
export function runtimeState(p:Profile):Runtime {
  if (isNativeEngine(p.engine) && p.mcVersion==='26.3') return { support:'native', enabled:true, legacy:false }
  const off={enabled:false,legacy:false}
  if (!matchesJava(p)) return { ...off,support:'unsupported' }
  if (/(?:^|\s)-Dfabric\.(?:addMods|modsFolder)=/.test(p.javaArgs||'')) return { ...off,support:'custom' }
  if (!bundle(p.mcVersion)) return { ...off,support:'unavailable' }
  return {support:p.loader==='vanilla'?'vanilla':'fabric',...inspect(p)}
}

/** No network and no writes to the player's mods directory. The VM can't open
 * Electron's ASAR itself, so give it one verified, content-addressed runtime. */
export function visualRuntimeArgs(p:Profile):string[] {
  if (!matchesJava(p)) return []
  if (!/^[a-z0-9-]+$/i.test(p.id)) throw new VError('error.profileMissing')
  const state=runtimeState(p)
  if (!state.enabled) return []
  const packaged=bundle(p.mcVersion)
  if (!packaged) throw new VError('engine.runtimeDamaged')
  const {file,digest}=packaged
  const cache=path.join(DATA_DIR,'runtime','visual',p.mcVersion)
  const jar=path.join(cache,digest+'.jar')
  if (!fs.existsSync(jar) || sha(fs.readFileSync(jar))!==digest) {
    const bytes=fs.readFileSync(file)
    if (sha(bytes)!==digest) throw new VError('engine.runtimeDamaged')
    atomic(jar,bytes)
  }
  const args:string[]=[]
  // A vanilla profile can have an old mods directory. Leave it out completely.
  // For a Fabric profile with an older Visual module, supply all its other
  // active JARs explicitly. No rename, update or deletion of the user's files.
  const paths=[jar]
  if (p.loader==='vanilla'||state.legacy) {
    const empty=path.join(cache,'empty')
    fs.mkdirSync(empty,{recursive:true})
    args.push('-Dfabric.modsFolder='+empty)
    if (state.legacy) paths.push(...state.others||[])
  }
  if (paths.some(f=>/[\r\n]/.test(f))) throw new VError('engine.invalidTools')
  if (paths.length>1 || jar.includes(path.delimiter)) {
    const body=paths.join('\n')+'\n'
    const list=path.join(cache,sha(body)+'.txt')
    if (!fs.existsSync(list) || fs.readFileSync(list,'utf8')!==body) atomic(list,body)
    args.push('-Dfabric.addMods=@'+list)
  } else args.push('-Dfabric.addMods='+jar)
  return args
}
