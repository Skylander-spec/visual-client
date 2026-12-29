// Optional local integration test using the engine's own control API.
// node scripts/test-visual-play.mjs <prepared 26.3 resources> [visual-client binary]
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'

const resources=path.resolve(process.argv[2]||'')
const exe=process.argv[3] || path.resolve(import.meta.dirname,'../build/rust/visual-client'+(process.platform==='win32'?'.exe':''))
assert.ok(fs.existsSync(path.join(resources,'horizon-resources.json')), 'Need prepared resources')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'visual-play-'))
console.log('Test files',root)
const clients=[]
async function until(get,ok,what,ms=105_000){
  const limit=Date.now()+ms
  let value
  do {
    value=await get()
    if(ok(value)) return value
    await delay(120)
  } while(Date.now()<limit)
  throw new Error('Timed out waiting for '+what+' ('+JSON.stringify(value)?.slice(0,200)+')')
}
async function start(name,args) {
  const cwd=path.join(root,name)
  fs.mkdirSync(cwd)
  const endpoint=path.join(cwd,'control.json')
  const env={...process.env,VISUAL_LOOK_DIR:path.join(root,'Стили проекта'),VISUAL_LOOPBACK_ONLY:'1',HORIZON_NO_AUDIO:'1',HORIZON_LAUNCHER_NO_SELF_UPDATE:'1'}
  for(const key of ['HORIZON_HOME','HORIZON_LAUNCHER_HOME','XDG_DATA_HOME','XDG_CONFIG_HOME','HORIZON_LAUNCHER_TRASH','HORIZON_LAUNCHER_CLIPBOARD','HORIZON_LAUNCHER_DESKTOP']) env[key]=cwd
  for(const key of ['HORIZON_SESSION_FILE','HORIZON_COMMAND_SCRIPT','HORIZON_NET_REPORT','VISUAL_LOCAL_SKIN']) delete env[key]
  fs.writeFileSync(path.join(cwd,'options.txt'),'lang:'+(name==='VisualHost'?'de_de':'ru_ru')+'\nmaxFps:60\n')
  fs.writeFileSync(path.join(cwd,'horizon-graphics.txt'),'lodDistance:64\nfarDetail:reduced\nfog:false\n')
  const log=fs.openSync(path.join(cwd,'engine.log'),'w')
  const child=spawn(exe,['--resources',resources,'--name',name,'--control-socket',endpoint,
    '--no-pause','--offscreen','--width','960','--height','540','--render-distance','4',
    '--frames','400000','--timeout-seconds','340',...args],{cwd,env,windowsHide:true,stdio:['ignore',log,log]})
  fs.closeSync(log)
  const c={child,cwd}
  clients.unshift(c)
  c.end=new Promise(resolve=>child.once('exit',resolve))
  const info=await until(()=>{
    if(child.exitCode!==null) throw Error(name+' exited '+child.exitCode+' (check log)')
    try{return JSON.parse(fs.readFileSync(endpoint,'utf8'))}catch{return null}
  },x=>x?.port,'local test control')
  const socket=c.socket=net.connect({host:'127.0.0.1',port:info.port})
  socket.setTimeout(240000,()=>socket.destroy())
  socket.on('error',()=>socket.destroy())
  const lines=createInterface({input:socket})[Symbol.asyncIterator]()
  const run=c.run=async text=>{
    socket.write(text+'\n')
    const {value}=await lines.next()
    if(!value) throw Error(name+' stopped before replying')
    const result=JSON.parse(value)
    if(result.error) throw Error(name+' '+text.split(' ')[0]+': '+result.error)
    return result
  }
  assert.equal((await run('auth '+info.token)).ok,true)
  const status=await until(()=>run('status'),v=>v.screen==='playing'&&v.player&&(!v.server || v.server.loaded),name+' playable world')
  const logText=fs.readFileSync(path.join(cwd,'engine.log'),'utf8')
  assert.match(logText,/^Visual Client \d+\.\d+\.\d+/m)
  if(process.platform==='win32') {
    const pkg=JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname,'../package.json'),'utf8'))
    assert.ok(logText.includes('Visual Client taskbar identity verified: '+pkg.build.appId))
  }
  console.log(name,'in world',status.server?.joined,status.server?.name,status.server?.chunks)
  c.shot=async label=>{
    await run('screenshot '+path.join(cwd,label+'.png'))
    await until(()=>fs.existsSync(path.join(cwd,label+'.png')),Boolean,'screenshot')
  }
  return c
}

// Regression check for remote profiles and scoreboard collision rules.
// Run with --contacts as the fourth argument to skip the unrelated menu tour.
async function playerContacts(host) {
  const h=host.run
  const command=async line=>{await h('chat /'+line);await delay(180)}
  await command('fill -8 140 -12 8 140 12 stone')
  await command('time set noon')
  await command('tp @s 0.5 141 0.5')
  const {port}=await h('lan open 0 commands')
  assert.ok(port>0)
  const guest=await start('VisualVisitor',['--server','127.0.0.1:'+port])
  const g=guest.run
  const read=()=>g('status')
  const ready=await until(read,s=>s.server?.player_equipment?.length===1,'remote player model',20000)
  assert.equal(ready.server.entities['minecraft:player'],1)
  await until(read,s=>s.server?.player_equipment?.[0]?.skin_bound,'player skin bound',6000)
  assert.match(ready.server.multiplayer_revision,/^[0-9a-f]{64}$/)
  await command('tp VisualVisitor 0.5 141 -4.5')
  await g('look 0 7')
  await delay(1100)
  await guest.shot('players')
  await command('team add Lobby')
  await command('team modify Lobby collisionRule never')
  await command('team join Lobby VisualHost')
  await command('team join Lobby VisualVisitor')
  await delay(400)
  const overlap=async()=>{
    await command('tp VisualVisitor 0.82 141 0.5')
    await delay(1100)
    const s=await read()
    assert.equal(s.server.player_equipment.length,1)
    assert.ok(Math.abs(s.player.position[1]-141)<0.001)
    return s.player.position[0]
  }
  const stationary=await overlap()
  await command('tp VisualVisitor 0.5 141 -4.5')
  await g('look 0 7')
  await delay(450)
  const path=[]
  await g('key w down')
  try {
    for(let i=0;i<32;i++) {
      await delay(100)
      const s=await read()
      path.push(s.player.position)
      if(s.player.position[2]>2) break
    }
  } finally {await g('key w up')}
  await command('team modify Lobby collisionRule always')
  await delay(400)
  const pushed=await overlap()
  console.log('Player contact', {stationary,pushed,steps:path.length,first:path[0],last:path.at(-1)})
  assert.ok(Math.abs(stationary-0.82)<0.001,'team collisionRule never must prevent drift')
  assert.ok(pushed>0.85,'team collisionRule always must keep normal contact')
  assert.ok(path.every(([x,y,z],i)=>Math.abs(y-141)<0.001 && Math.abs(x-0.5)<0.001 &&
    (i===0||z>=path[i-1][2]-0.001)),'correction while walking through the host')
  assert.ok(path.at(-1)[2]>2,'visitor must walk past the host')
  // Test a direct transfer, including when only the visitor has collisions
  // disabled and the previous team sorts after the new one on the host.
  await command('team add Remote')
  await command('team join Remote VisualVisitor')
  await command('team modify Lobby collisionRule never')
  await command('team join Lobby VisualVisitor')
  await command('team join Remote VisualHost')
  assert.ok(Math.abs((await overlap())-0.82)<0.001,'direct team transfer lost the visitor collision rule')
  await command('team remove Lobby')
  assert.ok((await overlap())>0.85,'team removal must restore ordinary contact')
  console.log('Player model, team transfers, collisions and uninterrupted movement OK')
}

async function exercise() {
  const host=await start('VisualHost',['--test-terrain','--world','MenuTest','--seed','128','--creative','--in-frame'])
  if (process.argv.includes('--contacts')) return playerContacts(host)
  const h=host.run
  await h('key f3 tap')
  await delay(350)
  await host.shot('debug')
  await h('key f3 tap')
  await h('key rshift tap')
  assert.equal((await h('status')).screen,'visual')
  await h('key rshift repeat')
  assert.equal((await h('status')).screen,'visual')
  await host.shot('menu')
  const base=(await h('visual-status')).hud
  const flag=path.join(root,'Стили проекта','enabled.txt')
  assert.equal((await h('visual-status')).launcherLook,false)
  await h('key l tap')
  await h('key l repeat')
  assert.equal((await h('visual-status')).launcherLook,true)
  assert.equal(fs.readFileSync(flag,'utf8'),'1')
  assert.deepEqual((await h('visual-status')).hud,base)
  await host.shot('launcher-look')
  for(const n of [1,2,3,4,6]) await h('key '+n+' tap')
  assert.deepEqual((await h('visual-status')).hud,Array(6).fill(true))
  for (const [page, keys] of [[1,[1,2,3,5,6]],[2,[1,1,1,2,6]],[3,[1,2,3,4,6]]]) {
    await h('key tab tap')
    assert.equal((await h('visual-status')).page,page)
    for (const n of keys) await h('key '+n+' tap')
    await host.shot(['menu','style','sword','effects'][page])
  }
  const studio=(await h('visual-status')).studio
  assert.deepEqual(studio,[[1,1,1,2,1,1],[15,105,0,0,0,1],[1,1,1,1,50,1],[100,100,100,100,0,0],[1,0,0,0,0,16]])
  await h('key tab tap')
  assert.equal((await h('visual-status')).page,4)
  await h('key 1 tap')
  await h('key 6 tap')
  assert.deepEqual((await h('visual-status')).gain,[1.05,1.05])
  await host.shot('focus')
  await h('key tab tap')
  assert.equal((await h('visual-status')).page,5)
  await h('key e tap')
  assert.equal((await h('status')).screen,'playing')
  await h('key b tap')
  assert.equal((await h('visual-status')).pins,1)
  await h('key rshift tap')
  await h('key 1 tap')
  await host.shot('map')
  await h('key l tap')
  assert.equal((await h('visual-status')).launcherLook,false)
  assert.equal(fs.readFileSync(flag,'utf8'),'0')
  await h('key l tap')
  assert.equal((await h('visual-status')).launcherLook,true)
  await h('key rshift tap')
  assert.equal((await h('status')).screen,'playing')
  assert.equal(JSON.parse(fs.readFileSync(path.join(host.cwd,'visual-tools.json'))).cps,true)
  await h('key t tap')
  await h('key rshift tap')
  assert.equal((await h('status')).screen,'chat')
  await h('key esc tap')
  await h('key esc tap')
  assert.equal((await h('status')).screen,'paused')
  await h('key rshift tap')
  assert.equal((await h('status')).screen,'visual')
  await h('key esc tap')
  assert.equal((await h('status')).screen,'paused')
  await h('resume')
  await delay(1100)
  await host.shot('hud')
  await h('chat /item replace entity @s weapon.mainhand with minecraft:diamond_sword')
  await delay(700)
  await host.shot('blade')
  await h('key f5 tap')
  await h('key f5 tap')
  await delay(600)
  await host.shot('hat')
  await h('key f5 tap')
  console.log('Right Shift, held key, Escape, chat, pause, HUD and persistence OK')
  const {port}=await h('lan open 0 commands')
  assert.ok(port>0)
  const guest=await start('VisualVisitor',['--server','127.0.0.1:'+port])
  const g=guest.run
  const joined=await g('status')
  assert.equal(joined.server.name,'VisualVisitor')
  assert.ok(joined.server.loaded&&joined.server.joined&&joined.server.chunks>0)
  await g('key rshift tap')
  assert.equal((await g('status')).screen,'visual')
  assert.equal((await g('visual-status')).launcherLook,true)
  await guest.shot('online')
  await g('key esc tap')
  await g('render-distance 32')
  const limited=await g('visual-status')
  console.log('Server view',limited)
  assert.equal(limited.target,32)
  assert.ok(limited.near<32 && limited.near>=2)
  assert.equal(limited.far,64)
  await delay(900)
  await g('chat /tp @s 180 95 8')
  const moved=await until(()=>g('visual-status'),v=>v.history>0 && v.tiles?.[0]>0,'server terrain history',12000)
  console.log('Server terrain after moving',moved)
  await delay(1000)
  await g('look 90 18')
  await guest.shot('distant')
  await g('key b tap')
  assert.equal((await g('visual-status')).pins,1)
  await g('disconnect')
  await until(()=>g('visual-status'),v=>v.history===0,'history cleared')
  await until(()=>g('status'),v=>v.screen==='title','back to title')
  await delay(350)
  assert.equal((await g('visual-status')).pins,0)
  await guest.shot('servers')
  await g('key esc tap')
  await delay(500)
  await guest.shot('title')
  console.log('Direct join, server limit, visited terrain and disconnect OK')
  for (const client of [host,guest]) {
    // Window requests are logical pixels. Compare against an ordinary shot
    // from this renderer, including the OS display scale (e.g. 150% on Windows).
    const reference = fs.readFileSync(path.join(client.cwd,client===host ? 'debug.png' : 'title.png'))
    const viewport = [reference.readUInt32BE(16),reference.readUInt32BE(20)]
    const pictures = new Set()
    for (const stage of ['boot','items','open','save','join','terrain']) {
      const capture = await client.run('visual-loading '+stage)
      assert.equal(capture.ok, true)
      assert.deepEqual(capture.size, viewport)
      assert.equal(capture.language, client===host ? 'de_de' : 'ru_ru')
      const png = fs.readFileSync(path.join(client.cwd,'loading-'+stage+'.png'))
      assert.equal(png.subarray(1,4).toString('ascii'), 'PNG')
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],capture.size)
      assert.ok(png.length > 100_000, 'Loading artwork missing from '+stage)
      pictures.add(createHash('sha256').update(png).digest('hex'))
    }
    assert.equal(pictures.size, 6, 'The loading frames must be distinct')
    for (const page of ['main','horizon','extras','graphics','graphics-advanced','mods','shader-packs']) {
      await client.run('options '+page)
      await delay(175)
      await client.shot('settings-'+(page==='horizon'?'visual':page))
    }
  }
  console.log('12 loading frames, Visual settings, graphics, extras, mods and shaders captured for DE and RU')
}

try {
  await exercise()
} finally {
  for (const c of clients) {
    if(c.child.exitCode===null){
      try { c.socket?.write('quit\n') } catch {}
      const timed=await Promise.race([c.end.then(()=>false),delay(5000,true,{ref:false})])
      if(timed) c.child.kill()
      await c.end
    }
    c.socket?.destroy()
  }
}
