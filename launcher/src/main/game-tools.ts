import { isNativeEngine } from '../shared/engines'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { INSTANCES_DIR } from './paths'
import { getProfile, type Profile } from './profiles'
import { clientPreferencePath } from './client-preferences'
import { runtimeState, setRuntime } from './visual-runtime'
import { VError } from './errors'
import { normalizeTools, type GameTools, type ToolsPanel } from '../shared/game-tools'

function selected(id:string): Profile {
  const profile = typeof id === 'string' && /^[a-z0-9-]+$/i.test(id) && getProfile(id)
  if (!profile || profile.id !== id) throw new VError('error.profileMissing')
  return profile
}
const home = (p:Profile) => path.join(INSTANCES_DIR, p.id, 'horizon')
const cfg = (p:Profile) => isNativeEngine(p.engine) ? path.join(home(p), 'visual-tools.json') : clientPreferencePath
const read = (file:string) => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
function json(file:string):Record<string,unknown> {
  const data = JSON.parse(read(file) || '{}')
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new VError('engine.invalidTools')
  return data
}
function line(file:string, key:string) {
  return read(file).split(/\r?\n/).reverse().find(s => s.startsWith(key + ':'))?.slice(key.length+1)
}
function values(p:Profile):GameTools {
  const obj = json(cfg(p))
  if (isNativeEngine(p.engine)) {
    const gfx = path.join(home(p),'horizon-graphics.txt')
    const older = path.join(home(p),'horizon.txt')
    const graphics = fs.existsSync(gfx) ? gfx : older
    obj.renderDistance = Number(line(path.join(home(p),'options.txt'),'renderDistance'))
    obj.far = Number(line(graphics, 'lodDistance'))
    obj.reduced = line(graphics, 'farDetail') !== 'full'
    obj.menuKey = true
  }
  return normalizeTools(obj)
}

export function gameTools(id:string):ToolsPanel {
  const profile = selected(id)
  const {support,enabled,legacy} = runtimeState(profile)
  return { settings:{...values(profile),builtIn:enabled}, support, legacy }
}
function write(file:string, data:string) {
  fs.mkdirSync(path.dirname(file),{recursive:true})
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(tmp, data, {flag:'wx'})
    fs.renameSync(tmp,file)
  } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp) }
}
function update(file:string, entries:Record<string,string|number>, initial='') {
  const old = fs.existsSync(file) ? read(file) : initial
  const lines = old.split(/\r?\n/).filter(s=>!Object.keys(entries).some(key=>s.startsWith(key+':')))
  if (!lines.at(-1)) lines.pop()
  write(file, [...lines, ...Object.entries(entries).map(([k,v])=>k+':'+v), ''].join('\n'))
}
export function saveGameTools(id:string, input:unknown):GameTools {
  const p = selected(id)
  if (!['native','fabric','vanilla'].includes(runtimeState(p).support)) throw new VError('engine.invalidTools')
  const {renderDistance,far,reduced,menuKey,builtIn,...tools} = normalizeTools(input, true)
  const current = json(cfg(p))
  if (isNativeEngine(p.engine)) {
    const graphics = path.join(home(p),'horizon-graphics.txt')
    const initial = read(path.join(home(p),'horizon.txt')) || 'caveCulling:true\nframePacing:efficient\n'
    update(graphics,{lodDistance:far,farDetail:reduced?'reduced':'full'},initial)
    update(path.join(home(p),'options.txt'), {renderDistance})
  } else {
    current.menuKey = menuKey
    setRuntime(p,builtIn)
  }
  write(cfg(p), JSON.stringify({...current,...tools}, null, 2))
  return gameTools(id).settings
}
