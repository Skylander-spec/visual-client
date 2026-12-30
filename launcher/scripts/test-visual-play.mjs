// Optional local integration test using the engine's own control API.
// node scripts/test-visual-play.mjs <prepared 26.3 resources> [visual-client binary]
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { compareTerrain, measureFrame } from './measure-frame.mjs'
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
  fs.mkdirSync(cwd,{recursive:true})
  const endpoint=path.join(cwd,'control-'+clients.length+'.json')
  const blood=process.argv.includes('--blood') ||
    process.argv.includes('--blood-host') && name==='VisualHost' ||
    process.argv.includes('--blood-guest') && name!=='VisualHost'
  const env={...process.env,VISUAL_LOOK_DIR:path.join(root,'Стили проекта'),VISUAL_LOOPBACK_ONLY:'1',HORIZON_NO_AUDIO:'1',HORIZON_LAUNCHER_NO_SELF_UPDATE:'1'}
  if (blood) env.VISUAL_BLOOD='1'
  else delete env.VISUAL_BLOOD
  for(const key of ['HORIZON_HOME','HORIZON_LAUNCHER_HOME','XDG_DATA_HOME','XDG_CONFIG_HOME','HORIZON_LAUNCHER_TRASH','HORIZON_LAUNCHER_CLIPBOARD','HORIZON_LAUNCHER_DESKTOP']) env[key]=cwd
  for(const key of ['HORIZON_SESSION_FILE','HORIZON_COMMAND_SCRIPT','HORIZON_NET_REPORT','VISUAL_LOCAL_SKIN']) delete env[key]
  const measuring=process.argv.includes('--benchmark')
  const paced=measuring&&process.argv.includes('--paced')
  const cap=process.argv.includes('--cap60')?60:260
  if(paced) assert.ok(process.platform==='win32'&&process.argv.includes('--present'),'Pacing test needs the hidden Windows surface')
  const surface=process.argv.includes('--surface-zoom')||process.argv.includes('--depth-visibility')
  if(process.argv.includes('--depth-visibility')) env.HORIZON_GPU_CULL=process.argv.includes('--shader-depth')?'shader':'all'
  const exploring=process.argv.includes('--distances')
  const large=(measuring||exploring)&&process.argv.includes('--large-window')
  // Offscreen windows use logical units. Record the actual Vulkan size in the result.
  const qhd=measuring&&process.argv.includes('--qhd')
  if(measuring&&process.argv.includes('--present')) env.VISUAL_TEST_PRESENT='1'
  else delete env.VISUAL_TEST_PRESENT
  const farDetail=process.argv.includes('--reduced')?'reduced':'full'
  const distance=process.argv.includes('--streaming')?256:0
  if(process.argv.includes('--fps-quick')) {
    // The restart reads the settings persisted by the first native process.
    if(!fs.existsSync(path.join(cwd,'options.txt'))) {
      const language=process.argv.includes('--russian')?'ru_ru':process.argv.includes('--english')?'en_us':'de_de'
      fs.writeFileSync(path.join(cwd,'options.txt'),'lang:'+language+'\nmaxFps:240\nenableVsync:true\n')
      fs.writeFileSync(path.join(cwd,'horizon-graphics.txt'),'lodDistance:64\nfarDetail:reduced\nfog:false\npresentMode:fifo\nbatteryMode:true\n')
    }
  } else {
    fs.writeFileSync(path.join(cwd,'options.txt'),'lang:'+(name==='VisualHost'?(process.argv.includes('--english')?'en_us':process.argv.includes('--russian')?'ru_ru':'de_de'):'ru_ru')+(measuring?'\nmaxFps:'+cap+'\nenableVsync:false\n':'\nmaxFps:60\n'))
    fs.writeFileSync(path.join(cwd,'horizon-graphics.txt'),measuring?'lodDistance:'+distance+'\nfarDetail:'+farDetail+'\nfog:false\n':'lodDistance:64\nfarDetail:reduced\nfog:false\n')
  }
  if(exploring) fs.writeFileSync(path.join(cwd,'horizon-graphics.txt'),
    'lodDistance:1000000\nfarDetail:full\nfog:false\n'+(process.argv.includes('--no-shader')?'':'pickedShaderPack:VisualGoldenHour\n'))
  if(surface)fs.writeFileSync(path.join(cwd,'horizon-graphics.txt'),'lodDistance:256\nfarDetail:reduced\nfog:false\n')
  if(process.argv.includes('--sight')&&process.argv.includes('--shader-sight')){
    const pack='VisualGoldenHour'
    fs.cpSync(path.join(path.dirname(exe),'shaderpacks',pack),path.join(cwd,'shaderpacks',pack),{recursive:true})
    fs.appendFileSync(path.join(cwd,'horizon-graphics.txt'),'pickedShaderPack:'+pack+'\n')
  }
  const log=fs.openSync(path.join(cwd,'engine.log'),'a')
  const child=spawn(exe,['--resources',resources,'--name',name,'--control-socket',endpoint,
    '--no-pause','--offscreen','--width',qhd?'2048':large?'1536':'960','--height',qhd?'1152':large?'864':'540','--render-distance',(measuring||surface)?'12':'4',
    ...(paced?[]:['--frames','400000']),'--timeout-seconds','340',...args],{cwd,env,windowsHide:true,stdio:['ignore',log,log]})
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
  if (blood || process.argv.includes('--blood-host') || process.argv.includes('--blood-guest')) {
    const {blood:enabled,bloodBatches:batches,rendererName,bloodRevision}=await until(()=>run('visual-status'),
      s=>!blood||s.bloodBatches?.[0]>0,'native terrain batches',20000)
    assert.equal(enabled,blood,name+' renderer selection')
    assert.equal(rendererName,blood?'Blood':'Rust',name+' renderer label')
    assert.match(bloodRevision,/^[a-f0-9]{64}$/)
    assert.equal(batches[2],0,name+' Blood fallback')
    if (!blood) assert.deepEqual(batches,[0,0,0])
    console.log(name,blood?'Blood':'Rust','near/far/fallback',batches)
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
  if (path.some(([x,y,z],i)=>Math.abs(y-141)>=.001 || Math.abs(x-.5)>=.001 || i>0 && z<path[i-1][2]-.001)) {
    const status=await read()
    console.error('Movement mismatch',JSON.stringify({path,entities:status.server?.entities, yaw:status.player?.yaw}))
  }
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

// Optional follow-up tour. All state belongs to this loopback fixture.
// Exercise the real options input handlers with a local, off-screen test world.
async function dockTest(host) {
  const h=host.run, state=()=>h('visual-status'), key=k=>h('key '+k+' tap')
  const pointer=(x,y,op='click')=>h('visual-pointer '+x+' '+y+' '+op)
  const shot=async label=>{await delay(340);await host.shot(label)}
  await h('chat /gamerule minecraft:send_command_feedback false')
  await h('chat /time set 11500')
  await h('chat /tp @s 0.5 124 0.5')
  await h('chat /setblock 0 123 0 stone')
  await h('look 119 11')
  await delay(800)
  await key('rshift')
  const first=await state()
  assert.equal(first.visible,true)
  assert.equal(first.dock.compact,true)
  assert.equal(first.blurred,false)
  assert.equal(first.paused,false)
  assert.equal(first.page,1)
  await pointer(58,167)
  await shot('dock-hud')
  assert.ok((await state()).ticks>first.ticks,'world ticks advance')
  await pointer(50,119)
  assert.equal((await state()).dock.tab,0)
  await shot('dock-visuals')
  await pointer(489,107)
  assert.equal((await state()).studio[0][0],1)
  await pointer(521,111)
  await shot('dock-hat')
  assert.equal((await state()).dock.expanded,0)
  await pointer(516,194)
  assert.equal((await state()).studio[0][0],2)
  await pointer(486,106);assert.equal((await state()).studio[0][0],0)
  await pointer(486,106);assert.equal((await state()).studio[0][0],2)
  await pointer(444,111)
  assert.equal((await state()).dock.stars,1)
  await pointer(521,111);await delay(240)
  await pointer(521,205)
  await shot('dock-hand')
  const hand=await state()
  assert.equal(hand.dock.expanded,2)
  // Precision slider. Changes should be visible before release and saved once on release.
  const row=180+88+45+22-hand.dock.offset
  await pointer(345,row,'down')
  assert.ok((await state()).studio[1][0]<-70)
  await pointer(500,row,'move')
  await pointer(500,row,'up')
  assert.ok((await state()).studio[1][0]>50)
  await shot('dock-angle')
  await pointer(76,385,'down')
  assert.equal((await state()).dock.peeking,true)
  await host.shot('dock-peek')
  await pointer(300,192,'up')
  assert.equal((await state()).dock.peeking,false)
  assert.equal((await state()).dock.expanded,2)
  await pointer(500,350,'wheel -5')
  await delay(210)
  assert.ok((await state()).dock.offset>0)
  await shot('dock-scroll')
  await pointer(49,326)
  assert.equal((await state()).dock.matches,1)
  await shot('dock-favourites')
  for(const q of ['Игроки рядом','Nähe','Better Near']) {
    await pointer(616,35,'right')
    await h('type '+q)
    const result=await state()
    assert.equal(result.dock.matches,1,q)
    assert.equal(result.dock.typing,true)
  }
  await shot('dock-search')
  await key('esc')
  assert.equal((await state()).visible,true)
  await key('f')
  await h('type NO_MATCH')
  assert.equal((await state()).dock.matches,0)
  await shot('dock-empty')
  await key('esc')
  await pointer(72,167)
  await pointer(520,110)
  await shot('dock-near')
  await pointer(484,110)
  assert.equal((await state()).studio[5][0],1)
  await pointer(268,32,'down')
  await pointer(68,-40,'move')
  await pointer(268,32,'up')
  const moved=await state()
  assert.ok(moved.dock.origin[0]<first.dock.origin[0]-10)
  await shot('dock-moved')
  await pointer(260,30,'right')
  await pointer(832,33)
  assert.ok((await state()).dock.scale>first.dock.scale)
  await shot('dock-larger')
  await pointer(832,33)
  await shot('dock-smaller')
  await pointer(832,33)
  await pointer(76,506)
  assert.equal((await state()).dock.compact,false)
  await shot('dock-studio')
  await key('v')
  assert.equal((await state()).dock.compact,true)
  await pointer(80,270)
  await shot('dock-markers')
  await pointer(315,305)
  assert.equal((await state()).pins,1)
  await pointer(62,222)
  await shot('dock-tools')
  await pointer(50,119)
  await pointer(753,305)
  assert.equal((await h('status')).screen,'playing')
  await delay(380)
  await host.shot('dock-preview')
  assert.equal((await state()).studio[2][1],0,'preview must not enable an effect')
  await key('rshift')
  await key('e')
  assert.equal((await h('status')).screen,'playing')
  await key('rshift')
  await pointer(890,31)
  assert.equal((await h('status')).screen,'playing')
  await key('esc')
  await delay(280)
  assert.equal((await h('status')).screen,'paused')
  assert.equal((await state()).paused,true)
  await key('rshift')
  await delay(180)
  assert.equal((await state()).paused,true)
  await key('rshift')
  assert.equal((await h('status')).screen,'paused')
  const saved=JSON.parse(fs.readFileSync(path.join(host.cwd,'visual-tools.json'),'utf8'))
  assert.equal(saved.studioStars,1)
  assert.equal(saved.studioSize,0)
  assert.equal(saved.swordAngle,(await state()).studio[1][0])
  console.log('Compact menu, live HUD, pause, dragging, size, search DE/EN/RU, favourites, toggles, slider, scrolling, markers, presets and studio OK')
}

async function nightfall(host) {
  const h=host.run
  const key=(run,k)=>run('key '+k+' tap')
  const cmd=async text=>{await h('chat /'+text);await delay(250)}
  const state=run=>run('visual-status')
  await cmd('gamerule minecraft:send_command_feedback false')
  const expectCount=async(run,n,label)=>{
    await until(()=>state(run),v=>v.nearby===n,label,10000)
    await delay(240)
    assert.equal((await state(run)).nearby,n,label)
  }
  await cmd('fill -8 140 -12 8 140 12 stone')
  await cmd('time set noon')
  await cmd('tp @s 0.5 141 0.5')
  await h('look 180 0')
  await key(h,'rshift')
  await key(h,'q')
  await delay(440)
  await host.shot('hud-menu')
  const version=await state(h)
  const patch=path.resolve(import.meta.dirname,"../../rust-engine/visual-motion.patch")
  const revision=createHash("sha256").update(fs.readFileSync(patch,"utf8").replace(/\r\n/g,"\n")).digest("hex")
  assert.equal(version.motionRevision,revision)
  const initial=version.studio
  assert.deepEqual(initial[5],[0,48,3,1,1,0])
  assert.deepEqual(initial[6],[2,100,2,70,100,0])
  assert.deepEqual(initial[7],[0,70,0,1,1,2])
  await key(h,'q')
  assert.equal((await state(h)).page,8)
  await key(h,'8')
  assert.deepEqual((await state(h)).studio[7],[0,70,0,0,0,0])
  await key(h,'esc')
  await h('look 124 17')
  await delay(350)
  await host.shot('world-off')
  await key(h,'rshift')
  await key(h,'7')
  assert.deepEqual((await state(h)).studio[7],[2,90,1,2,2,2])
  await key(h,'e')
  await delay(350)
  await host.shot('world-on')
  for(const slot of [3,5,7]){await key(h,String(slot));await delay(60)}
  await host.shot('world-glide')
  await key(h,'1')
  await key(h,'rshift')
  await delay(460)
  await host.shot('world-menu')
  for(const grade of [3,4,0,1]){
    await key(h,'1')
    assert.equal((await state(h)).studio[7][0],grade)
  }
  await key(h,'9')
  assert.deepEqual((await state(h)).studio[7],initial[7])
  await key(h,'e')
  await delay(300)
  await host.shot('world-default')
  await h('look 180 0')
  await key(h,'rshift')
  await key(h,'q')
  assert.equal((await state(h)).page,7)
  await key(h,'1')
  await key(h,'3')
  await key(h,'6')
  await key(h,'6')
  await key(h,'6')
  await delay(405)
  await host.shot('motion-phoenix')
  await delay(350)
  await host.shot('motion-wingbeat')
  await key(h,'1')
  await delay(250)
  await host.shot('motion-off')
  await key(h,'8')
  assert.deepEqual((await state(h)).studio[6],[0,80,4,0,85,0])
  await key(h,'9')
  assert.deepEqual((await state(h)).studio[6],initial[6])
  await key(h,'7')
  assert.deepEqual((await state(h)).studio[6],[3,110,3,100,125,3])
  await key(h,'k')
  await delay(435)
  await host.shot('epic')
  await key(h,'h')
  await delay(185)
  await host.shot('arc-slash')
  assert.equal((await h('status')).screen,'visual')
  await key(h,'l')
  await key(h,'tab')
  assert.equal((await state(h)).page,8)
  await key(h,'tab')
  assert.equal((await state(h)).page,0)
  for(const name of ['style','sword','fx']){
    await key(h,'tab')
    if(name==='style'){for(let i=0;i<5;i++)await key(h,'2')}
    if(name==='fx'){
      for(let i=0;i<5;i++){await key(h,'1');await key(h,'2')}
    }
    await delay(420)
    await host.shot(name)
  }
  await key(h,'2')
  await delay(640)
  await host.shot('starfall')
  await key(h,'2')
  assert.equal((await state(h)).studio[2][1],0)
  for(let i=0;i<4;i++)await key(h,'2')
  await delay(475)
  await host.shot('eclipse')
  await key(h,'7')
  assert.deepEqual((await state(h)).studio[2],[6,5,4,1,40,1])
  await key(h,'k')
  assert.equal((await h('status')).screen,'playing')
  await delay(430)
  await host.shot('phoenix-world')
  await key(h,'rshift')
  assert.equal((await state(h)).page,3)
  await key(h,'8')
  await key(h,'h')
  assert.equal((await h('status')).screen,'playing')
  await delay(215)
  await host.shot('prism-world')
  await key(h,'rshift')
  await key(h,'k')
  await delay(460)
  await host.shot('eclipse-world')
  await key(h,'rshift')
  for(let i=0;i<3;i++)await key(h,'tab')
  assert.equal((await state(h)).page,6)
  await delay(380)
  await host.shot('near-default')
  for(let i=0;i<3;i++)await key(h,'1')
  await delay(380)
  await host.shot('near-on')
  await key(h,'down')
  await key(h,'left')
  assert.equal((await state(h)).studio[5][1],44)
  await key(h,'right')
  assert.equal((await state(h)).studio[5][1],48)
  await key(h,'e')
  assert.equal((await h('status')).screen,'playing')
  const prefs=JSON.parse(fs.readFileSync(path.join(host.cwd,'visual-tools.json'),'utf8'))
  assert.deepEqual([prefs.nearMode,prefs.motionMenu,prefs.motionEcho,prefs.studioKill],[3,3,3,4])
  const {port}=await h('lan open 0 commands')
  assert.ok(port>0)
  const guest=await start('VisualVisitor',['--server','127.0.0.1:'+port])
  const g=guest.run
  await cmd('tp VisualVisitor 0.5 141 -5.5')
  await g('look 0 7')
  await until(()=>g('status'),v=>v.server?.player_equipment?.[0]?.skin_bound,'skin',15000)
  await expectCount(g,0,'guest default is off')
  await expectCount(h,1,'host sees the guest')
  await key(g,'rshift');await key(g,'q');await key(g,'q');await delay(430)
  await guest.shot('world-ru')
  await key(g,'q');await delay(510)
  await guest.shot('motion-ru')
  await key(g,'q')
  assert.equal((await state(g)).page,6)
  for(let i=0;i<3;i++)await key(g,'1')
  await delay(410)
  await guest.shot('near-ru')
  await key(g,'esc')
  await expectCount(g,1,'guest sees host')
  assert.equal((await state(h)).nearHeads,1,'host uses the actual guest texture')
  assert.equal((await state(g)).nearHeads,1,'guest uses the actual host texture')
  await guest.shot('near-clear')
  await host.shot('near-clear')
  // A full scoreboard competes for the same right edge as Near at compact GUI sizes.
  await cmd('scoreboard objectives add VisualHUD dummy')
  for(let n=1;n<=15;n++)await cmd('scoreboard players set Platz'+n+' VisualHUD '+n)
  await cmd('scoreboard objectives setdisplay sidebar VisualHUD')
  await until(()=>h('status'),v=>Object.keys(v.sidebar?.scores??{}).length===15,'full sidebar',7000)
  await expectCount(h,1,'near remains active with full scoreboard')
  await host.shot('near-sidebar')
  await cmd('scoreboard objectives remove VisualHUD')
  await until(()=>h('status'),v=>!v.sidebar,'sidebar cleared',7000)
  // Only the visitor changes radius. Keep the host at 48 m to detect a stale
  // cross-player setting or an entity unload masquerading as a range filter.
  await key(g,'rshift');await key(g,'8')
  assert.deepEqual((await state(g)).studio[5],[1,32,2,1,0,0])
  await key(g,'2')
  for(let i=0;i<7;i++)await key(g,'left')
  assert.equal((await state(g)).studio[5][1],8)
  await key(g,'esc')
  await cmd('tp VisualVisitor 0.5 141 -7.5')
  await expectCount(g,1,'inclusive range at 8 m')
  await cmd('tp VisualVisitor 0.5 141 -8.0')
  await expectCount(g,0,'outside range at 8.5 m')
  await expectCount(h,1,'independent radius on host')
  await cmd('tp VisualVisitor 0.5 141 -5.5')
  await expectCount(g,1,'back in range')
  await key(g,'rshift');await key(g,'7');await key(g,'esc')
  assert.deepEqual((await state(g)).studio[5],[3,64,4,1,1,0])
  await cmd('gamemode spectator VisualVisitor')
  await expectCount(h,0,'no spectator in the list')
  await expectCount(g,0,'spectator HUD disabled')
  await cmd('gamemode creative VisualVisitor')
  await cmd('tp VisualVisitor 0.5 141 -5.5')
  await expectCount(g,1,'guest returned from spectator')
  await expectCount(h,1,'host sees returned player')
  await cmd('fill -4 141 -3 4 145 -3 stone')
  await expectCount(g,0,'opaque wall blocks line of sight')
  await expectCount(h,0,'wall also blocks host view')
  await guest.shot('near-wall')
  await cmd('fill -4 141 -3 4 145 -3 air')
  await expectCount(g,1,'wall removed')
  await cmd('effect give @s minecraft:invisibility 20 0 true')
  await expectCount(g,0,'invisibility must not be detected')
  await guest.shot('near-invisible')
  await cmd('effect clear @s minecraft:invisibility')
  await expectCount(g,1,'visible again')
  await key(g,'rshift');await key(g,'6');await key(g,'esc')
  await expectCount(g,0,'team-only with no assigned team')
  await cmd('team add TeamNear')
  await cmd('team join TeamNear VisualVisitor')
  await cmd('team join TeamNear VisualHost')
  await expectCount(g,1,'teammates')
  await cmd('team modify TeamNear nametagVisibility never')
  await expectCount(g,0,'hidden name tag')
  await cmd('team modify TeamNear nametagVisibility always')
  await expectCount(g,1,'visible name restored')
  await key(g,'rshift');await key(g,'5');await key(g,'esc')
  await expectCount(g,1,'anonymous row')
  assert.equal((await state(g)).nearHeads,0,'anonymous mode must discard skin keys')
  await guest.shot('near-private')
  await key(g,'rshift');await key(g,'1');await key(g,'rshift')
  await expectCount(g,0,'disabled')
  console.log('Nightfall',process.argv.includes('--english')?'EN/RU':'DE/RU','saved state, 9 pages, 3D clips, both Near directions, scoreboard, radius, spectator, walls, invisibility, teams and privacy OK')
}

// Optional, silent capture of the live game for release review. Records the isolated
// off-screen test instance only. No desktop capture, clocks or players from a real profile.
async function showcase(host) {
  const h=host.run
  const key=k=>h('key '+k+' tap')
  const state=()=>h('visual-status')
  const pointer=(x,y,op='click')=>h('visual-pointer '+x+' '+y+' '+op)
  const cmd=async text=>{await h('chat /'+text);await delay(200)}
  const out=path.join(host.cwd,'frames')
  fs.mkdirSync(out)
  await cmd('gamerule minecraft:send_command_feedback false')
  // A small sunset lookout gives the other player a visible path past the open menu.
  await cmd('fill -7 123 -9 6 123 2 spruce_planks')
  await cmd('fill -7 123 -9 -7 123 2 dark_oak_log')
  await cmd('fill -7 123 -9 6 123 -9 dark_oak_log')
  await cmd('fill -7 124 -9 6 124 -9 spruce_fence')
  await cmd('fill -7 124 -9 -7 124 2 spruce_fence')
  for(const [x,z] of [[-7,1],[-7,-4],[-7,-9],[-2,-9],[3,-9],[6,-9]]){
    await cmd('setblock '+x+' 124 '+z+' stripped_spruce_log')
    await cmd('setblock '+x+' 125 '+z+' lantern')
  }
  await cmd('item replace entity @s hotbar.0 with minecraft:diamond_sword 1')
  await cmd('tp @s 0.5 124 0.5')
  const {port}=await h('lan open 0 commands')
  assert.ok(port>0)
  const guest=await start('VisualVisitor',['--server','127.0.0.1:'+port])
  const g=guest.run
  await cmd('tp VisualVisitor -0.5 124 -6.5')
  await g('look 0 0')
  await h('look 104 5')
  await key('rshift')
  await key('q');await key('q')
  assert.equal((await state()).page,8)
  await key('8')
  await key('esc')
  // Let the join message and recipe toasts clear before filming the UI.
  await delay(9900)
  await cmd('time set 11930')
  await delay(360)
  const frames=[]
  const shot=async(duration,name,during)=>{
    const start=performance.now()
    const first=frames.length
    for(let i=0;performance.now()-start<duration;i++){
      const label=String(frames.length).padStart(4,'0')+'.png'
      const stamp=performance.now()
      const progress=Math.min(1,(stamp-start)/duration)
      if(during) await during(progress*progress*(3-2*progress))
      await h('screenshot '+path.join(out,label))
      frames.push({label,stamp,name})
      const rest=1000/28-(performance.now()-stamp)
      if(rest>1)await delay(rest)
    }
    console.log(name,frames.length-first)
  }
  await host.shot('world-off')
  await shot(870,'Original')
  await key('rshift')
  await pointer(58,116)
  await shot(1450,'Visuals')
  await key('7')
  await shot(680,'Ronin')
  await pointer(521,205)
  await shot(700,'Schwerthand')
  const hand=await state()
  assert.equal(hand.dock.expanded,2)
  const row=180+88+45+22-hand.dock.offset
  await pointer(358,row,'down')
  await shot(905,'Winkel',t=>pointer(358+t*138,row,'move'))
  await pointer(496,row,'up')
  await shot(420,'Schwert')
  await key('8')
  await shot(310,'Duell')
  await pointer(76,385,'down')
  assert.equal((await state()).dock.peeking,true)
  await shot(720,'Freier Blick')
  await pointer(76,385,'up')
  await shot(400,'Zurück')
  await pointer(616,35,'right')
  for(const letter of ['B','et','t','er',' N','ea','r']){
    await h('type '+letter)
    await shot(115,'Suche')
  }
  assert.equal((await state()).dock.matches,1)
  await shot(515,'Better Near')
  await pointer(520,110)
  await shot(440,'Nähe')
  await key('7')
  await g('key d down')
  try {await shot(905,'Umkreis')} finally {await g('key d up')}
  assert.equal((await state()).nearHeads,1)
  await pointer(444,111)
  await g('key space down')
  try {await shot(340,'Herz')} finally {await g('key space up')}
  await shot(410,'Herz')
  await pointer(55,330)
  assert.equal((await state()).dock.matches,1)
  await shot(790,'Favorit')
  await key('e')
  await shot(1000,'Umdrehen',t=>h('look '+(104+76*t)+' 5'))
  await g('key a down')
  try {await shot(1350,'Mitspieler')} finally {await g('key a up')}
  await shot(580,'Nähe live')
  await key('rshift')
  await pointer(58,116)
  await shot(550,'Farben')
  await pointer(876,109)
  assert.equal((await state()).page,8)
  await shot(530,'Welt')
  await key('7')
  await shot(970,'Kino')
  await key('esc')
  await host.shot('world-on')
  await shot(1000,'Abendlicht',t=>h('look '+(180-76*t)+' 5'))
  for(const n of [2,3,7,9,1]){
    await key(String(n))
    await shot(270,'Hotbar')
  }
  await key('rshift')
  await key('q')
  await key('7')
  assert.equal((await state()).page,7)
  await key('v')
  assert.equal((await state()).dock.compact,false)
  await shot(1720,'Dynamik')
  await key('h')
  await shot(720,'Blitzschnitt')
  await key('q')
  await shot(1250,'Studio')
  await key('esc')
  await key('rshift')
  for(let j=0;j<3;j++)await key('q')
  assert.equal((await state()).page,3)
  await key('7')
  await shot(1060,'Inferno')
  await key('k')
  await shot(1830,'Phönix')
  await key('rshift')
  await key('v')
  await key('8')
  await shot(1340,'Kosmos')
  await key('k')
  await shot(1930,'Eklipse')
  await until(()=>fs.existsSync(path.join(out,frames.at(-1).label)),Boolean,'final frame',4000)
  fs.writeFileSync(path.join(out,'frames.json'),JSON.stringify(frames))
  console.log('Showcase',frames.length,'frames')
}

// A regular world with an integrated server, without the flat test world or
// the single-threaded shortcut. Reuse its isolated profile after exiting.
async function playAndReload() {
  const args=['--world','VisualWorld','--seed','128','--creative']
  const first=await start('VisualHost',args)
  const run=first.run
  const read=()=>run('status')
  const ready=await until(read,s=>s.renderer?.drawn_sections>0&&s.chunks>8,'generated terrain')
  console.log('Normal world',ready.player.position,ready.dimension,ready.renderer.gpu,ready.lod.source)
  assert.equal(ready.creative,true)
  await run('chat /time set noon')
  await run('chat /weather clear')
  await delay(500)
  await first.shot('spawn')
  for (const [key,expected] of [['e','creative'],['esc','playing'],['rshift','visual'],['esc','playing'],['esc','paused'],['esc','playing']]) {
    await run('key '+key+' tap')
    await until(read,s=>s.screen===expected,expected,3000)
    if(expected==='visual') {await delay(400);await first.shot('visual-menu')}
  }
  await run('chat /tp @s 0.5 141 0.5')
  await until(read,s=>Math.abs(s.player.position[0]-.5)<.2&&s.player.position[1]>130,'teleport',5000)
  await run('chat /fill -8 140 -12 8 140 12 stone')
  await run('chat /tp @s 0.5 141 0.5')
  await run('look 0 0')
  await run('key w down')
  await until(read,s=>s.player.position[2]>1.7,'moving forward',5000)
  await run('key w up')
  const aim=async cmd=>{
    await cmd('chat /tp @s 0.5 141 0.5')
    await delay(450)
    await cmd('look 0 42')
  }
  await aim(run)
  const stone=await until(read,s=>s.target?.block==='minecraft:stone','stone platform',5000)
  await run('hotbar 1')
  await run('give diamond_block 4')
  await until(read,s=>s.held?.item==='minecraft:diamond_block','diamond block in hand',4000)
  await run('mouse right click')
  const target=await until(read,s=>s.target?.block==='minecraft:diamond_block','placed block',4000)
  await delay(350)
  await run('mouse left click')
  await until(read,s=>s.target?.block==='minecraft:stone','breaking the block',4000)
  await delay(350)
  await run('mouse right click')
  const restored=await until(read,s=>s.target?.block==='minecraft:diamond_block','second placement',4000)
  assert.deepEqual(restored.target,target.target)
  await first.shot('placed')
  await run('save')
  console.log('Block interaction',stone.target,target.target,'saved')
  const before=await run('visual-status')
  assert.equal(before.bloodBatches[2],0)
  if (before.blood) {
    assert.ok(before.bloodBatches[0]>0 && before.bloodBatches[1]>0)
    assert.ok(before.bloodOrders>0,'Blood must schedule new terrain')
  } else assert.equal(before.bloodOrders,0)
  await run('key rshift tap')
  await until(()=>run('visual-status'),s=>s.visible,'open the night switch',5000)
  await run('key n tap')
  assert.equal((await run('visual-status')).nightSight,!before.nightSight)
  await run('key escape tap')
  first.socket.write('quit\n')
  assert.equal(await first.end,0)
  const second=await start('VisualHost',['--world','VisualWorld'])
  assert.equal((await second.run('visual-status')).nightSight,!before.nightSight,'night switch survives a full restart')
  await aim(second.run)
  const after=await until(()=>second.run('status'),s=>s.target?.block==='minecraft:diamond_block','reloaded diamond block',8000)
  assert.deepEqual(after.target,target.target)
  assert.equal(after.creative,true)
  await second.shot('restored')
  await second.run('chat /gamemode survival')
  await until(()=>second.run('status'),s=>!s.creative,'survival mode',4000)
  await second.run('key e tap')
  await until(()=>second.run('status'),s=>s.screen==='inventory','survival inventory',4000)
  await second.run('key esc tap')
  await until(()=>second.run('status'),s=>s.screen==='playing','survival resume',4000)
  assert.equal((await second.run('visual-status')).bloodBatches[2],0)
  console.log('World generation, menus, movement, place/break, save, reopen, survival and inventory OK')
}

// Same seed, input, window and graphics on both paths. Run with --benchmark
// and add --blood on alternating runs. Never read or write a real profile.
async function benchmark() {
  const threaded=process.argv.includes('--threaded')
  const host=await start('VisualHost',['--world','Flight','--seed','128','--creative',...(threaded?[]:['--in-frame'])])
  const run=host.run
  await run('time 6000')
  await run('fly -8 158 -32 -8 158 -24 1 19')
  const warm=await until(()=>run('status'),s=>s.renderer?.drawn_sections>0&&s.chunks>100,'visible geometry',60000)
  console.log('Warm-up',warm.renderer.gpu,warm.chunks,warm.lod.active_tiles,threaded?'integrated':'in-frame')
  const flight='fly -8 158 -24 -8 158 24 '
  await run(flight+'3 19')
  await run('fly -8 158 24 -8 158 -24 3 19')
  await run('look 0 19')
  let sampleWaitMs=null
  if(!process.argv.includes('--streaming')) {
    // Start the LOD planner at one exact pose after the near chunks are ready.
    // Otherwise its hysteresis can retain a different set of tiles from spawn.
    await until(()=>run('status'),s=>s.pending_chunks===0&&s.chunks>500,'near loading',30000)
    const sampleStart=performance.now()
    await run(process.argv.includes('--reduced')?'lod-distance 256':'lod-distance 128')
    const ready=await until(()=>run('status'),s=>s.pending_chunks===0&&s.lod.target_tiles>0&&
      s.lod.sampled_target_tiles===s.lod.target_tiles,'all requested terrain samples',105000)
    sampleWaitMs=Math.round(performance.now()-sampleStart)
    console.log('Samples ready',ready.lod.sampled_target_tiles,ready.lod.target_tiles,sampleWaitMs+' ms')
  }
  await delay(3500)
  const before=await run('status')
  const counts=await run('visual-status')
  const stationary=await run('bench 6')
  const still=await run('visual-status')
  const moving=await run(flight+'6 19')
  const after=await run('status')
  const {blood,bloodBatches,bloodCached,bloodOrders,bloodReordered}=await run('visual-status')
  assert.equal(blood,process.argv.includes('--blood'))
  assert.equal(bloodBatches[2],0)
  const inFlight=bloodReordered-still.bloodReordered
  assert.equal(inFlight>0,blood,'Moving-camera ordering should run in Blood only')
  if (blood) {
    assert.ok(bloodBatches[0]>0 && bloodBatches[1]>0 && bloodOrders>0)
  } else {
    assert.deepEqual(bloodBatches,[0,0,0])
    assert.equal(bloodOrders,0)
  }
  for (const summary of [stationary,moving]) assert.ok(summary.frames>0&&summary.avg_fps>0&&summary.seconds>=5.8)
  if (threaded) assert.equal(before.lod.source,'integrated')
  const geometry=s=>({chunks:s.chunks,pending:s.pending_chunks,resident:s.renderer.resident_sections,
    drawn:s.renderer.drawn_sections,tiles:s.lod.active_tiles,target:s.lod.target_tiles,sampled:s.lod.sampled_target_tiles,quads:s.lod.resident_quads})
  const stillCache=still.bloodCached.map((n,i)=>n-counts.bloodCached[i])
  if(process.argv.includes('--present')) assert.equal(after.renderer.presenting,true,'Window surface required')
  if(process.argv.includes('--paced')) {
    assert.equal(after.renderer.paced,true,'Regular frame limiter required')
    assert.equal(after.renderer.vsync,false,'Honour settings in options.txt')
    const limit=process.argv.includes('--cap60')?60:260
    assert.equal(after.renderer.limit,limit)
    if(limit===60) for(const sample of [stationary,moving]) assert.ok(sample.avg_fps<62,'Frame cap was ignored')
  }
  const result={mode:blood?'Blood':'Rust',threaded,bloodBatches,bloodCached,bloodOrders,bloodReordered,inFlight,sampleWaitMs,stillCache,revision:still.bloodRevision,gpu:after.renderer.gpu,backend:after.renderer.backend,
    presenting:after.renderer.presenting,present:after.renderer.present_mode,
    paced:after.renderer.paced,limit:after.renderer.limit,vsync:after.renderer.vsync,
    size:after.renderer.size,near:after.render_distance,far:after.lod.effective_distance,detail:after.lod.far_detail,
    start:geometry(before),end:geometry(after),stationary,moving}
  console.log('Benchmark',result.mode,result.size,result.start,result.end,'cache hits',bloodCached)
  console.log('Average FPS / 1% lows, stationary, moving',...[stationary,moving].map(s=>[s.avg_fps.toFixed(2),s.low_1pct_fps.toFixed(2)]))
  fs.writeFileSync(path.join(root,'benchmark.json'),JSON.stringify(result,null,2)+'\n')
}

// Run an actual integrated world across dimensions. High distance is a
// surface/LOD setting; requiring every far tile to be resident would be wrong.
async function distances() {
  const who='VisualHost', folder=path.join(root,who)
  const shader='VisualGoldenHour'
  const bundled=path.join(path.dirname(exe),'shaderpacks',shader)
  fs.cpSync(bundled,path.join(folder,'shaderpacks',shader),{recursive:true})
  const client=await start(who,['--world','Explorer','--seed','128','--creative'])
  const h=client.run, read=()=>h('status'), visual=()=>h('visual-status')
  const world=async (id,point,angle,zoom,label=id)=>{
    if (point) await h('chat /execute in minecraft:'+id+' run tp @s '+point)
    const expectedHeight=point ? Number(point.split(' ')[1]) : null
    const shown=await until(read,s=>s.dimension==='minecraft:'+id&&s.screen==='playing'&&
      s.chunks>30&&(expectedHeight==null ? s.renderer.drawn_sections>0 :
        Math.abs(s.player.position[1]-expectedHeight)<1),'arrived in '+id,50000)
    await delay(350)
    await h('look 0 '+angle)
    await delay(800)
    await client.shot('land-'+label)
    const initial=await visual()
    await h('key c down')
    const factor=await h('visual-zoom '+zoom)
    assert.equal(factor.factor,zoom)
    await until(visual,s=>s.zoom.active&&s.zoom.factor===zoom,'optical zoom '+label,4000)
    await delay(650)
    const detail=label.startsWith('high')
      ? await until(read,s=>s.renderer.drawn_sections>0,'End island from '+expectedHeight,8000)
      : await read()
    console.log('Zoom',label,detail.player.position[1],detail.renderer.drawn_sections,detail.lod.active_tiles)
    await client.shot('zoom-'+label)
    if (label==='high-orbit-128') {
      // Frame the entire island with a margin, including the outer pillars.
      // Capture the actual game image separately from the diagnostic HUD.
      await h('visual-zoom 100000')
      await h('key f1 tap')
      await delay(500)
      await client.shot('end-island')
      await h('key f1 tap')
    }
    await h('key c up')
    await until(visual,s=>!s.zoom.active,'zoom released '+label,2500)
    await h('look 90 14')
    await delay(350)
    await h('look -135 21')
    const later=await visual()
    assert.equal(later.bloodBatches[2],0)
    if(later.blood)assert.ok(later.bloodBatches[0]>initial.bloodBatches[0])
    console.log(id,shown.chunks,shown.lod.distance,shown.lod.effective_distance,zoom,later.bloodBatches)
  }
  await h('time 6000')
  await world('overworld',null,10,12)
  const status=await until(read,s=>s.lod.active_tiles>0&&s.lod.resident_quads>0,'distant surfaces',45000)
  assert.equal(status.lod.distance,1000000)
  assert.ok(status.lod.effective_distance>0)
  const check=await visual()
  if (check.blood) assert.ok(check.bloodOrders>0&&check.bloodBatches[1]>0)
  const log=fs.readFileSync(path.join(folder,'engine.log'),'utf8')
  if (!process.argv.includes('--no-shader')) assert.match(log,/shader pack golden_hour 1\.0\.0:/i)
  assert.doesNotMatch(log,/shader pack .*refused/i)
  // Exercise the same +/- controls a player uses via Right Shift and V.
  // The offscreen pointer receives compact coordinates, even in Studio.
  // This fresh profile has its default, centered anchor.
  await h('key rshift tap')
  await until(visual,v=>v.visible&&v.dock.compact,'open range picker',4000)
  await h('key v tap')
  const studio=await until(visual,v=>v.visible&&!v.dock.compact,'open Studio',4000)
  const {origin,scale}=studio.dock
  const w=2*origin[0]+920*scale, height=2*origin[1]+550*scale
  const k=Math.min(w/1450,height/818)
  const clickRange=async (up,expected)=>{
    const x=(w-802*k)*.5+(up ? 648 : 384)*k
    const y=(height-692*k)*.5+569*k
    await h('visual-pointer '+((x-origin[0])/scale)+' '+((y-origin[1])/scale)+' click')
    const s=await until(read,p=>p.lod.distance===expected,'distance button '+expected,5000)
    assert.equal(s.render_distance,status.render_distance,'far button changed the near radius')
    assert.ok(s.lod.effective_distance===expected || s.lod.effective_distance===128)
  }
  await clickRange(false,100000)
  await clickRange(false,10000)
  await clickRange(true,100000)
  await clickRange(true,1000000)
  await clickRange(true,3750000)
  await clickRange(true,3750000)
  await delay(390)
  await client.shot('menu-range')
  await h('key v tap')
  await h('key esc tap')
  await until(read,s=>s.screen==='playing','close range picker',5000)
  assert.match(fs.readFileSync(path.join(folder,'horizon-graphics.txt'),'utf8'),/^lodDistance:3750000\r?$/m)
  console.log('Right Shift, Studio distance steps, maximum and persistence OK')
  for (const range of [10000, 1000000, 3750000]) {
    await h('lod-distance '+range)
    const v=await until(read,s=>s.lod.distance===range,'distance '+range,7000)
    assert.ok(v.lod.effective_distance===range||v.lod.effective_distance===128)
    console.log('Far setting / effective',range,v.lod.effective_distance)
  }
  await assert.rejects(h('lod-distance 3750001'),/3750000/)
  await h('lod-distance 0')
  await until(read,s=>s.lod.distance===0,'disable LOD',8000)
  await h('lod-distance 128')
  await until(read,s=>s.lod.distance===128&&s.lod.active_tiles>0,'reenable LOD',45000)
  await h('render-distance 8')
  await until(read,s=>s.render_distance===8,'change render distance',10000)
  await h('chat /gamemode spectator')
  await world('the_nether','-20 76 25',10,8)
  await world('the_end','0 260 0',85,4)
  await world('the_end','0 135 0',80,3,'low')
  await world('the_end','0 10000 0',90,64,'high')
  await h('lod-distance 10000')
  await world('the_end','0 10000 0',90,64,'high-far')
  if (process.argv.includes('--extreme')) {
    // The game accepts teleports up to Y=19,999,999 inclusive.
    await h('lod-distance 1000000')
    await world('the_end','0 19999999 0',90,131072,'high-orbit')
    await h('lod-distance 128')
    await world('the_end','0 19999999 0',90,131072,'high-orbit-128')
  }
  await h('lod-distance 128')
  await world('overworld','-1024 148 -384',30,24,'return')
  await h('chat /gamemode creative')
  await h('key rshift tap')
  await until(read,s=>s.screen==='visual','Visual menu after world change',6000)
  await h('key esc tap')
  await until(read,s=>s.screen==='playing','close overlay',6000)
  assert.equal((await visual()).bloodBatches[2],0)
  console.log('LOD changes, zoom, three dimensions and negative coordinates OK. Shader',process.argv.includes('--no-shader')?'off':shader)
}

// Verify the executable independently of the launcher. All test files and
// logs stay under the fresh smoke-test root, away from installed runtimes.
async function moduleCheck() {
  const name=process.platform==='win32'?'visual_blood.dll':
    process.platform==='darwin'?'libvisual_blood.dylib':'libvisual_blood.so'
  const dir=path.join(root,'module-test')
  fs.mkdirSync(dir)
  const copy=path.join(dir,path.basename(exe)), library=path.join(dir,name)
  fs.copyFileSync(exe,copy)
  const check=async (label,blood,expected)=>{
    const cwd=path.join(root,label)
    fs.mkdirSync(cwd)
    const env={...process.env,HORIZON_HOME:cwd,HORIZON_LAUNCHER_HOME:cwd,
      VISUAL_LOOPBACK_ONLY:'1',HORIZON_NO_AUDIO:'1',HORIZON_LAUNCHER_NO_SELF_UPDATE:'1'}
    for(const key of ['HORIZON_SESSION_FILE','HORIZON_COMMAND_SCRIPT','HORIZON_NET_REPORT','VISUAL_LOCAL_SKIN','VISUAL_BLOOD']) delete env[key]
    if (blood) env.VISUAL_BLOOD='1'
    const log=fs.openSync(path.join(cwd,'engine.log'),'w')
    try {
      const code=await new Promise((resolve,reject)=>{
        const child=spawn(copy,['--resources',resources,'--name','VisualHost','--offscreen','--width','640',
          '--height','360','--render-distance','4','--frames','4','--timeout-seconds','35'],
          {cwd,env,timeout:60000,windowsHide:true,stdio:['ignore',log,log]})
        child.once('error',reject)
        child.once('exit',resolve)
      })
      assert.equal(code,expected,label)
      console.log(label,code)
    } finally { fs.closeSync(log) }
  }
  await check('missing-blood',true,76)
  fs.writeFileSync(library,'incomplete test fixture')
  await check('incomplete-blood',true,76)
  await check('ordinary-rust',false,0)
  fs.copyFileSync(path.join(path.dirname(exe),name),library)
  await check('restored-blood',true,0)
  console.log('Missing and damaged Blood module rejected. Rust and restored Blood started.')
}

// Check lightmap controls in an unlit room, independent of world seed/weather.
async function nightSight(host) {
  const h=host.run, state=()=>h('visual-status'), key=k=>h('key '+k+' tap')
  const shot=async label=>{await delay(400);await host.shot(label)}
  const prefs=path.join(host.cwd,'visual-tools.json')
  if(process.argv.includes('--shader-sight')) {
    const log=fs.readFileSync(path.join(host.cwd,'engine.log'),'utf8')
    assert.match(log,/shader pack golden_hour 1\.0\.0:/i)
    assert.doesNotMatch(log,/shader pack .*refused/i)
  }
  await h('chat /gamerule minecraft:send_command_feedback false')
  await h('time 18000')
  await h('chat /fill -8 146 -8 8 155 9 stone hollow')
  await h('chat /fill -2 147 5 0 151 6 oak_planks')
  await h('chat /fill 1 147 6 3 149 6 bricks')
  await h('chat /tp @s 0.5 147 0.5')
  await delay(500)
  await h('look 0 3')
  const first=await state()
  assert.equal(first.nightSight,first.blood,'Blood starts with shadow lift on')
  await key('rshift')
  await until(state,s=>s.visible&&s.dock.compact,'compact night control',4000)
  if (first.nightSight) await key('n')
  assert.equal((await state()).nightSight,false)
  await shot('sight-menu-off')
  await key('escape')
  await shot('sight-off')
  await key('rshift')
  await h('visual-pointer 460 35 click')
  assert.equal((await state()).nightActive,true)
  assert.equal(JSON.parse(fs.readFileSync(prefs,'utf8')).nightSight,true)
  await shot('sight-menu-on')
  await key('v')
  await shot('sight-studio-on')
  assert.equal((await state()).dock.compact,false)
  await key('e')
  await shot('sight-on')
  for (const id of ['blindness','darkness']) {
    await h('chat /effect give @s minecraft:'+id+' 20')
    await until(state,s=>s.nightActive===false&&s.nightSight,'vision limited by '+id,5000)
    await h('chat /effect clear @s')
    await until(state,s=>s.nightActive,'vision restored after '+id,5000)
  }
  // Wait for the ordinary darkness transition before comparing pixels.
  await delay(1450)
  await key('rshift')
  await key('v')
  await key('n')
  assert.equal((await state()).nightSight,false)
  assert.equal(JSON.parse(fs.readFileSync(prefs,'utf8')).nightSight,false)
  await key('escape')
  await shot('sight-restored')
  const light=['off','on','restored'].map(s=>measureFrame(path.join(host.cwd,'sight-'+s+'.png')).luma)
  assert.ok(light[1]>light[0]+22, 'visible lightmap change in the dark room')
  assert.ok(Math.abs(light[2]-light[0])<3, 'switching off restores the original light')
  console.log('Night sight, both menus, blindness, darkness and persisted toggle OK',light)
}

// A real local server with a deliberately short range. We never raise its
// radius. A visible landmark must disappear/reappear with the display range.
async function serverSight(host) {
  const h=host.run
  await h('chat /gamerule minecraft:send_command_feedback false')
  await h('time 6000')
  await h('chat /fill 0 134 -16 7 165 15 red_concrete')
  const {port}=await h('lan open 0 commands')
  assert.ok(port>0)
  const guest=await start('VisualVisitor',['--server','127.0.0.1:'+port])
  const g=guest.run, state=()=>g('visual-status'), status=()=>g('status')
  const go=async x=>{
    await g('chat /tp @s '+x+' 148 0.5')
    await until(status,s=>s.player&&Math.abs(s.player.position[0]-x)<1&&
      s.chunks>12&&s.pending_chunks===0,'new local server viewpoint '+x,18000)
    await g('look 90 0')
    await delay(700)
  }
  await g('chat /gamemode spectator')
  await g('render-distance 32')
  await g('lod-distance 256')
  await g('key f1 tap')
  await go(36)
  const near=await state()
  console.log('Server limit / near / distant',near.serverDistance,near.near,near.far)
  assert.ok(near.near<32 && near.near>=2 && near.far===256)
  const shot=async label=>{
    await guest.shot(label)
    const result=measureFrame(path.join(guest.cwd,label+'.png'),[0.39,0.38,0.61,0.62])
    const v=await state()
    assert.equal(v.near,near.near)
    assert.equal(v.serverDistance,near.serverDistance)
    console.log(label,'red pixels / chunks / bytes',result.red,v.history,v.historyBytes)
    return result.red
  }
  const close=await shot('server-near')
  assert.ok(close>500,'red wall at the starting point')
  await go(352)
  await until(state,s=>s.history>0&&s.historyPending===0&&s.tiles?.[0]>0,'compressed terrain',16000)
  await delay(550)
  assert.equal((await status()).lod.source,'history')
  // This landmark floats above the terrain. A one-column gap test can
  // otherwise fill its entire interior down to ground level with dirt.
  function checkOpening(label, box) {
    const file=path.join(guest.cwd,label+'.png')
    const under=measureFrame(file,box).luma
    const sky=measureFrame(file,[0.22,box[1],0.26,box[3]]).luma
    console.log(label,'light under bridge / open sky',under,sky)
    assert.ok(sky>100 && Math.abs(under-sky)<sky*0.2,'open air remains below the raised wall')
  }
  const far=await shot('server-far')
  checkOpening('server-far',[0.492,0.55,0.508,0.59])
  assert.ok(far>80,'landmark remains once 22 chunks away')
  await g('lod-distance 6')
  await delay(650)
  assert.ok(await shot('server-hidden')<far*0.1,'outside selected local range')
  await g('lod-distance 256')
  await delay(700)
  assert.ok(await shot('server-again')>far*0.8,'reappears from history')
  await g('key c down')
  await g('visual-zoom 17.2')
  await delay(1100)
  assert.ok((await state()).zoom.active)
  assert.ok(await shot('server-zoom')>far*2,'view magnifies actual server geography')
  await g('key c up')
  await g('key rshift tap')
  await g('key v tap')
  await delay(450)
  await guest.shot('server-menu')
  await g('key esc tap')
  await go(36)
  await h('chat /fill 0 134 -16 7 165 15 lime_concrete')
  await delay(1100)
  assert.ok(await shot('server-live')<close*0.1,'fresh blocks take precedence')
  await go(352)
  await until(state,s=>s.history>0&&s.historyPending===0,'updated server summary',16000)
  await delay(750)
  assert.ok(await shot('server-updated')<far*0.1,'old red geometry replaced')
  assert.ok(measureFrame(path.join(guest.cwd,'server-updated.png'),[0.39,0.38,0.61,0.62]).green>80,
    'updated green blocks retained')
  if (process.argv.includes('--long-route')) {
    // Bridge a run of disjoint 4-chunk server windows, farther than the
    // old 1,024-entry FIFO could hold. Revisit no part of the origin.
    for(let i=3;i<=15;i++) await go(176*i)
    const travelled=await until(state,s=>s.history>1024&&s.historyPending===0,
      'retain more than the old FIFO',18000)
    assert.ok(travelled.historyBytes<128*1024*1024)
    await g('key c down')
    await g('visual-zoom 42')
    await delay(1050)
    await guest.shot('long-route')
    checkOpening('long-route',[0.46,0.77,0.54,0.9])
    const green=measureFrame(path.join(guest.cwd,'long-route.png'),[0.4,0.38,0.6,0.62]).green
    console.log('Long route, 165 chunks / retained / bytes / green pixels',
      travelled.history,travelled.historyBytes,green)
    assert.ok(green>100,'first visited wall still visible at 165 chunks')
    await g('key c up')
  }
  await g('disconnect')
  await until(state,s=>s.history===0&&s.historyBytes===0,'server buffer released')
  if (process.argv.includes('--server-transition')) {
    // Do not hold two server worlds and a client open simultaneously.
    host.socket.write('quit\n')
    assert.equal(await Promise.race([host.end, delay(25000, 'timeout', {ref:false})]),0)
    // A LAN host only serves its own dimension. Open another private test
    // world already in the End, then reuse the same client and profile.
    const other=await start('SecondHost',['--world','Second','--seed','128','--creative','--in-frame'])
    const o=other.run
    await o('chat /gamemode spectator')
    await o('chat /execute in minecraft:the_end run tp @s 0 174 0')
    await until(()=>o('status'),s=>s.dimension==='minecraft:the_end'&&s.player&&s.chunks>12&&
      s.screen==='playing','End world ready on second host',45000)
    const next=await o('lan open 0 commands')
    assert.ok(next.port>0)
    await g('connect 127.0.0.1:'+next.port)
    await until(async()=>{
      const s=await status()
      return {world:s.dimension,chunks:s.chunks,player:!!s.player,screen:s.screen}
    },s=>s.world==='minecraft:the_end'&&s.player&&s.chunks>12&&s.screen==='playing',
      'same client joined another server in the End',30000)
    const clean=await state()
    assert.ok(clean.history<=32,'a new server cannot keep the old terrain')
    assert.equal(clean.serverDistance,near.serverDistance)
    console.log('New End host, starting history',clean.history)
    await g('disconnect')
    await until(state,s=>s.history===0&&s.historyBytes===0,'second session released')
  }
  console.log('Real local radius, compressed far geometry, zoom, updated terrain and disconnect OK')
}

// Check the intermediate zoom values seen from normal player height. The
// previous orbit-only optimization skipped both. Use a fixed test seed.
async function surfaceZoom() {
  const who='VisualHost', folder=path.join(root,who)
  const client=await start(who,['--world','Foothills','--seed','128','--creative'])
  const h=client.run, status=()=>h('status'), visual=()=>h('visual-status')
  await h('time 6000')
  await h('chat /gamemode spectator')
  await h('chat /tp @s -34 150 62')
  await until(status,s=>s.player&&Math.abs(s.player.position[1]-150)<1&&
    s.screen==='playing'&&s.pending_chunks===0&&s.chunks>480,'zoom start',50000)
  await h('look 119 9')
  const base=await until(status,s=>s.lod.target_tiles>0&&s.lod.sampled_target_tiles===s.lod.target_tiles,
    'first terrain pass',70000)
  for(const [yaw,pitch,factor] of [[119,9,17.2],[-84,4.8,24.8]]) {
    await h('look '+yaw+' '+pitch)
    await delay(320)
    await client.shot('initial-'+factor)
    await h('key c down')
    await h('visual-zoom '+factor)
    const result=await until(visual,v=>v.zoom.active&&Math.abs(v.zoom.factor-factor)<0.001&&
      v.zoom.detail?.[1]===1,'target reached block resolution at '+factor,23000)
    const after=await status()
    assert.equal(after.render_distance,base.render_distance)
    assert.equal(after.lod.effective_distance,base.lod.effective_distance)
    assert.ok(after.lod.target_tiles<base.lod.target_tiles+3600,'bounded narrow refinement')
    assert.ok(after.lod.target_tiles>base.lod.target_tiles,'additional detail was requested')
    await delay(1350)
    await client.shot('aimed-'+factor)
    assert.notEqual(createHash('sha256').update(fs.readFileSync(path.join(folder,'initial-'+factor+'.png'))).digest('hex'),
      createHash('sha256').update(fs.readFileSync(path.join(folder,'aimed-'+factor+'.png'))).digest('hex'))
    await h('key c up')
    await until(visual,s=>!s.zoom.active,'released zoom',2500)
    console.log('Zoom / active target / tile count',factor,result.zoom.detail,after.lod.target_tiles)
  }
  assert.equal((await visual()).bloodBatches[2],0)
  console.log('Surface zoom, detail and release OK')
}

// Compare identical cameras with the same-frame depth pass off / on / off.
// Test both forward motion and sudden turns. Never reuse old depth as truth.
async function depthVisibility() {
  const name='VisualHost', folder=path.join(root,name)
  const host=await start(name,['--world','Depth','--seed','128','--creative'])
  const h=host.run, status=()=>h('status')
  await h('chat /gamerule minecraft:send_command_feedback false')
  await h('time 6000')
  await h('chat /gamemode spectator')
  await h('chat /tp @s -34 150 62')
  await until(status,s=>s.screen==='playing'&&s.pending_chunks===0&&s.chunks>480,'ground ready',50000)
  await h('look 119 9')
  await h('key f1 tap')
  let hidden=0
  for (const [label,yaw,pitch,factor] of [['forward',119,9,1],['behind',-61,10,1],
      ['focus',-84,4.8,24.8],['swing',119,9,17.2],['return',0,19,1]]) {
    await h('look '+yaw+' '+pitch)
    if(factor>1) {
      await h('key c down')
      await h('visual-zoom '+factor)
      await until(()=>h('visual-status'),s=>s.zoom.active&&s.zoom.detail?.[1]===1,'fine tiles',30000)
    } else await h('key c up')
    await delay(350)
    await until(status,s=>s.lod.target_tiles>0&&s.lod.sampled_target_tiles===s.lod.target_tiles,
      'settled depth test world',100000)
    await delay(720)
    const capture=async (suffix,on)=>{
      assert.equal((await h('section-cull '+(on?'on':'off'))).cull,on)
      await delay(on?130:55)
      const file=label+'-'+suffix
      await host.shot(file)
      return path.join(folder,file+'.png')
    }
    const before=await capture('before',false)
    const tested=await capture('tested',true)
    const counts=(await status()).renderer.culled_sections
    hidden=Math.max(hidden,counts?.[0]?.[0]??0)
    const after=await capture('after',false)
    const stats=compareTerrain(before,tested,after)
    console.log('Depth pass',label,stats,counts)
    assert.ok(stats.stable>stats.total*0.65,'control view was not stable')
    assert.ok(stats.changed<stats.stable*0.0015,'visible depth mismatch at '+label)
    if(factor>1)await h('key c up')
  }
  assert.ok(hidden>0,'no geometry rejected in test')
  console.log('Depth rejection and fresh visibility OK')
}

// An off-screen drop must come back into view with the current item,
// including a model change in a slot that just used a cached block.
async function groundItems(host) {
  const h=host.run
  const send=message=>h('chat /'+message)
  await send('gamerule minecraft:send_command_feedback false')
  await h('time 6000')
  await send('fill -8 146 -8 8 146 9 smooth_stone')
  await send('tp @s 0.5 147 0.5')
  await h('key f1 tap')
  await h('look 0 16')
  await delay(600)
  const capture=async (name,yaw)=>{
    await h('look '+yaw+' 16')
    await delay(240)
    await host.shot('drop-'+name)
    return measureFrame(path.join(host.cwd,'drop-'+name+'.png'),[0.40,0.445,0.60,0.7])
  }
  const empty=await capture('empty',0)
  const add=async (color,n=64)=>send('summon minecraft:item 0.5 147.1 4.5 {Item:{id:"minecraft:'+color+'_concrete",count:'+n+'},PickupDelay:32767s}')
  await add('red')
  const red=await capture('red',0)
  const away=await capture('back',180)
  const back=await capture('return',0)
  await send('kill @e[type=item]')
  await add('lime',1)
  await delay(350)
  const green=await capture('green',0)
  console.log('Visible stacks, turn and replacement', empty.red,red.red,away.red,back.red,green.green,green.red)
  assert.ok(red.red-empty.red>80 && back.red-empty.red>80, 'visible thrown stack missing')
  assert.ok(away.red<red.red/3,'old item stayed in view')
  assert.ok(green.green-empty.green>55 && green.red<red.red/3,'old model retained')
  console.log('Static ground items, camera turns and stack replacement OK')
}

// Real quick controls, including opening the same world twice and restoring
// the previous frame limit. All settings are in the test instance.
async function frameLimitTest(first) {
  const open=async host=>{
    const run=host.run, state=()=>run('visual-status')
    const key=k=>run('key '+k+' tap')
    await key('rshift')
    await until(state,s=>s.visible&&s.dock.compact,'open FPS dock',4500)
    return {key,state,run}
  }
  const {key,state,run}=await open(first)
  const prior=await state()
  const check=(s,max)=>{
    assert.deepEqual([s.frameLimit,s.frameVsync,s.frameMode,s.frameBattery],
      max?[260,false,'auto',false]:[240,true,'fifo',true])
    assert.equal(s.nightSight,prior.nightSight)
    assert.equal(s.near,prior.near)
    assert.equal(s.far,prior.far)
  }
  check(prior,false)
  await key('f')
  await key('u')
  check(await state(),false)
  await key('escape')
  await run('visual-pointer 365 35 right')
  check(await state(),false)
  await run('visual-pointer 365 35 click')
  check(await state(),true)
  await run('visual-pointer 270 35 move')
  await delay(400)
  await first.shot('fps-compact')
  await key('v')
  const studio=await state()
  const {origin,scale}=studio.dock
  const w=2*origin[0]+920*scale,h=2*origin[1]+550*scale
  const k=Math.min(w/1450,h/818)
  const x=((w-802*k)*.5+490*k-origin[0])/scale
  const y=((h-692*k)*.5+30*k-origin[1])/scale
  await run('visual-pointer '+x+' '+y+' click')
  check(await state(),false)
  await key('u')
  check(await state(),true)
  await run('visual-pointer 270 35 move')
  await delay(400)
  await first.shot('fps-studio')
  await key('e')
  assert.equal((await state()).visible,false)
  const prefs=path.join(first.cwd,'visual-tools.json')
  assert.equal(JSON.parse(fs.readFileSync(prefs)).previousFrameLimit.maxFps,240)
  assert.match(fs.readFileSync(path.join(first.cwd,'options.txt'),'utf8'),/^maxFps:260$/m)
  first.socket.write('quit\n')
  assert.equal(await first.end,0)
  const second=await start('VisualHost',['--test-terrain','--world','MenuTest','--in-frame'])
  const next=await open(second)
  check(await next.state(),true)
  await next.key('u')
  check(await next.state(),false)
  assert.equal(JSON.parse(fs.readFileSync(prefs)).previousFrameLimit,undefined)
  await next.key('escape')
  assert.equal((await next.state()).visible,false)
  console.log('Both FPS buttons, shortcut, search, restart, exact VSync, battery and cap restoration OK')
}

async function exercise() {
  if (process.argv.includes('--depth-visibility')) return depthVisibility()
  if (process.argv.includes('--surface-zoom')) return surfaceZoom()
  if (process.argv.includes('--module-check')) return moduleCheck()
  if (process.argv.includes('--distances')) return distances()
  if (process.argv.includes('--benchmark')) return benchmark()
  if (process.argv.includes('--play-reload')) return playAndReload()
  const host=await start('VisualHost',['--test-terrain','--world','MenuTest','--seed','128','--creative','--in-frame'])
  if (process.argv.includes('--fps-quick')) return frameLimitTest(host)
  if (process.argv.includes('--ground-items')) return groundItems(host)
  if (process.argv.includes('--sight')) return nightSight(host)
  if (process.argv.includes('--server-sight')) return serverSight(host)
  if (process.argv.includes('--dock')) return dockTest(host)
  if (process.argv.includes('--showcase')) return showcase(host)
  if (process.argv.includes('--contacts')) return playerContacts(host)
  if (process.argv.includes('--nightfall')) return nightfall(host)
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
  await h('key q tap')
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
  assert.deepEqual(studio,[[1,1,1,2,1,1],[15,105,0,0,0,1],[1,1,1,1,50,1],[100,100,100,100,0,0],[1,0,0,0,0,16],[0,48,3,1,1,0],[2,100,2,70,100,0],[0,70,0,1,1,2]])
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
