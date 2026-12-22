import { app } from 'electron'
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { Vault } from './friend-vault'

export type Transport = {send:(command:Record<string,unknown>)=>void; close:()=>void}
export type Signal = {event:string;link:number;id:string;addresses?:string[];port:number;inbound:boolean;connected:boolean;index?:number;payload?:unknown}
const sha = (bytes:Buffer) => createHash('sha256').update(bytes).digest('hex')

// Switching network mode during the first ASAR extraction must not race
// a second rename over the already running executable on Windows.
let pending:Promise<string>|undefined
let closed = Promise.resolve()
function executable() {
  pending ??= extract().finally(()=>{pending=undefined})
  return pending
}
async function extract() {
  const base = path.join(app.getAppPath(),'build','friends')
  const manifest = JSON.parse(await fs.readFile(path.join(base,'manifest.json'),'utf8'))
  if (manifest.protocol !== 1 || manifest.platform !== process.platform+'-'+process.arch ||
      !/^[a-f0-9]{64}$/.test(manifest.sha256)) throw new Error('helper')
  const file = 'visual-friends' + (process.platform === 'win32'? '.exe':'')
  // Windows associates its network prompt with the absolute executable path.
  // Validate content on every launch, but do not change path on upgrades.
  const folder = path.join(app.getPath('userData'),'runtime','friends')
  const target = path.join(folder,file)
  const check = async () => {
    try {
      const info = await fs.lstat(target)
      return info.isFile() && info.size < 128*1024*1024 && sha(await fs.readFile(target)) === manifest.sha256
    } catch { return false }
  }
  if (!(await check())) {
    const bytes = await fs.readFile(path.join(base,file))
    if (sha(bytes) !== manifest.sha256) throw new Error('helper')
    await fs.mkdir(folder,{recursive:true,mode:0o700})
    const tmp = target+'.'+randomUUID()+'.tmp'
    try {
      await fs.writeFile(tmp,bytes,{flag:'wx',mode:0o700})
      try { await fs.rename(tmp,target) }
      catch (err) { if (!(await check())) throw err }
    } finally { await fs.rm(tmp,{force:true}).catch(()=>{}) }
    if (!(await check())) throw new Error('helper')
  }
  return target
}

/** Only the local, verified transport receives a device key, on a private
 * pipe. Never place the seed in a command line, log, IPC result or URL. */
export function transport(vault:Vault, onSignal:(event:Signal)=>void, onFailure:()=>void):Transport {
  let proc:ReturnType<typeof spawn>|undefined
  let stopped = false
  function close() {
    if (stopped) return
    stopped = true
    if (proc && proc.exitCode===null && !proc.signalCode) {
      // Let the endpoint send CONNECTION_CLOSE. Killing it immediately would
      // leave friends waiting for a transport timeout after every logout.
      const child=proc
      child.stdin?.end('{"op":"shutdown"}\n')
      const fallback=setTimeout(()=>{if(child.exitCode===null) child.kill()},3000)
      fallback.unref()
      child.once('exit',()=>clearTimeout(fallback))
    }
  }
  function failed() {
    if (stopped) return
    close()
    onFailure()
  }
  function send(command:Record<string,unknown>) {
    if (stopped || !proc?.stdin?.writable) return
    if (proc.stdin.writableLength > 256*1024) return failed()
    proc.stdin.write(JSON.stringify(command)+'\n')
  }
  // Mode switches and rapid reconnects wait for the previous helper to
  // release its port. A cancelled request never spawns a replacement.
  void closed.then(()=>stopped?undefined:executable()).then(file=>{
    if (stopped || !file) return
    const child = spawn(file, [], {stdio:['pipe','pipe','ignore'], windowsHide:true, shell:false, cwd:path.dirname(file)})
    proc = child
    closed = new Promise<void>(resolve=>{child.once('close',()=>resolve())})
    child.once('error',failed)
    child.once('exit',failed)
    child.stdin.on('error',failed)
    const reader = createInterface({input:child.stdout,crlfDelay:Infinity})
    reader.on('line',line=>{
      if (stopped) return
      try {
        if (line.length>16384) return failed()
        onSignal(JSON.parse(line))
      } catch { failed() }
    })
    send({op:'init',key:vault.key,online:vault.mode==='internet'})
  }).catch(failed)
  return {send,close}
}
