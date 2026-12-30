// Run from launcher with the project's Electron after building both the
// native backend and the UI. Supply the app folder (or app.asar) and,
// optionally, the folder containing prepared 26.3 game resources.
// Example: electron scripts/smoke-native.cjs . <resources>
// Integration fixture for our own compiled Electron app. Everything runs in a
// fresh test directory with no external service, accounts, or profile data.
const {app,session}=require('electron')
const {revision}=require('./blood-revision.cjs')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const cp=require('node:child_process'),assert=require('node:assert/strict')
const net=require('node:net'), readline=require('node:readline')
const {setTimeout:delay}=require('node:timers/promises')
const pkg=path.resolve(process.argv[2]||process.cwd())
const resources=process.argv[3]&&path.resolve(process.argv[3])
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'visual-ui-blood-'))
const sandbox=path.join(scratch,'Launcher')
const report=(...a)=>console.log('[Smoke]',...a)
report('Artifacts',scratch)
const games=[]
const fixture=path.join(sandbox,'runtimes','visual-assets-26.3-v0.2.97')
let child,win,finished=false,paint
const electron=require('electron'),Window=electron.BrowserWindow
class HiddenWindow extends Window {
  constructor(options) {
    super({...options,show:false,webPreferences:{...options.webPreferences,offscreen:true,backgroundThrottling:false}})
    this.webContents.on('paint',(_e,_dirty,img)=>{paint=img})
    this.webContents.setFrameRate(24)
    this.webContents.startPainting()
  }
  show(){}
}
const testElectron=Object.create(electron,{BrowserWindow:{value:HiddenWindow}})
fs.mkdirSync(sandbox,{recursive:true})
fs.writeFileSync(path.join(sandbox,'settings.json'),JSON.stringify({discordEnabled:false}))
if(resources){
  assert.ok(fs.existsSync(path.join(resources,'horizon-resources.json')))
  fs.mkdirSync(path.join(sandbox,'runtimes'))
  // A failed migration or resource check must never touch a real game cache.
  fs.cpSync(resources,fixture,{recursive:true,filter:f=>!fs.lstatSync(f).isSymbolicLink()})
}
app.disableHardwareAcceleration()
app.setPath('userData',scratch)
app.setPath('sessionData',scratch)
if (typeof app.setAppPath==='function') app.setAppPath(pkg)
else app.getAppPath=()=>pkg
app.setVersion(JSON.parse(fs.readFileSync(path.join(pkg,'package.json'),'utf8')).version)
process.env.VISUAL_CLIENT_DATA_DIR=sandbox
for (const k of ['APPDATA','LOCALAPPDATA','XDG_DATA_HOME','XDG_CONFIG_HOME','HORIZON_LAUNCHER_HOME','HORIZON_HOME']) process.env[k]=scratch
for (const k of ['ELECTRON_RENDERER_URL','HORIZON_SESSION_FILE','HORIZON_COMMAND_SCRIPT','HORIZON_NET_REPORT','VISUAL_BLOOD','VISUAL_LOCAL_SKIN']) delete process.env[k]
process.env.HORIZON_NO_AUDIO='1'
process.env.VISUAL_LOOPBACK_ONLY='1'
globalThis.fetch=async()=>{throw new Error('test is offline')}
const original=cp.spawn
cp.spawn=function(program,args,opts){
  if(/^visual-client(\.exe)?$/i.test(path.basename(program))){
    assert.ok(resources && program.startsWith(path.join(sandbox,'runtimes')+path.sep))
    assert.ok(opts.cwd.startsWith(path.join(sandbox,'instances')+path.sep))
    assert.equal(args.includes('--visual-session-stdin'),false)
    const endpoint=path.join(opts.cwd,'smoke.json')
    const blood=opts.env.VISUAL_BLOOD==='1'
    assert.ok(blood||!opts.env.VISUAL_BLOOD)
    const log=fs.openSync(path.join(opts.cwd,'smoke.log'),'w')
    const actual=[...args,'--no-pause','--offscreen','--width','960','--height','540','--render-distance','4','--control-socket',endpoint,'--timeout-seconds','120','--frames','250000']
    child=original.call(cp,program,actual,{...opts,stdio:['ignore',log,log]})
    fs.closeSync(log)
    games.push({child,endpoint,blood,cwd:opts.cwd})
    report('Started',blood?'Blood':'Rust',path.basename(program))
    return child
  }
  return original.apply(cp,arguments)
}
const run=code=>win.webContents.executeJavaScript(code,true)
async function wait(get,check,label,timeout=14000) {
  const end=Date.now()+timeout
  do {
    const x=await get()
    if(check(x)) return x
    await delay(100)
  }while(Date.now()<end)
  throw new Error('Timeout: '+label)
}
const ready=selector=>wait(()=>run('!!document.querySelector('+JSON.stringify(selector)+')'),Boolean,selector)
const click=async selector=>{
  await ready(selector)
  assert.equal(await run('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e||e.disabled)return false;e.click();return true})()'),true)
}
const shot=async label=>{
  await delay(450)
  win.webContents.invalidate()
  await delay(120)
  if(!paint){report('no paint',label);return}
  const img=paint
  fs.writeFileSync(path.join(scratch,label+'.png'),img.toPNG())
}
async function inspectGame(index,blood){
  const game=await wait(()=>games[index],Boolean,'native process',25000)
  assert.equal(game.blood,blood)
  const info=await wait(()=>{
    if (game.child.exitCode!=null) throw new Error('game stopped: '+game.child.exitCode)
    try{return JSON.parse(fs.readFileSync(game.endpoint,'utf8'))}catch{return null}
  },x=>x?.port,'control',90000)
  const s=net.connect({host:'127.0.0.1',port:info.port})
  s.setTimeout(80000,()=>s.destroy())
  const lines=readline.createInterface({input:s})[Symbol.asyncIterator]()
  const op=async cmd=>{
    s.write(cmd+'\n')
    const {value}=await lines.next()
    const result=JSON.parse(value)
    assert.equal(result.error,undefined)
    return result
  }
  assert.equal((await op('auth '+info.token)).ok,true)
  await wait(()=>op('status'),v=>v.screen==='title','title menu',35000)
  report('Native main menu ready')
  await delay(400)
  await op('screenshot '+path.join(game.cwd,'title.png'))
  await delay(320)
  await op(index===2?'open Smoke':'open Smoke 128 creative')
  const state=await wait(()=>op('status'),v=>v.screen==='playing'&&v.player&&v.renderer?.drawn_sections>0,'play',70000)
  const v=await op('visual-status')
  assert.equal(v.blood,blood)
  assert.equal(v.rendererName,blood?'Blood':'Rust')
  assert.equal(v.editionLabel,blood?'Blood  /  26.3  /  Beta':'Rust  /  26.3')
  assert.equal(v.bloodRevision,revision(),'game does not match local Blood sources')
  assert.equal(v.bloodBatches[2],0)
  if (blood) assert.ok(v.bloodBatches[0]>0)
  else assert.deepEqual(v.bloodBatches,[0,0,0])
  report('Playable',state.dimension,state.chunks,'chunks',v.bloodBatches)
  await op('key rshift tap')
  assert.equal((await op('status')).screen,'visual')
  await op('key esc tap')
  assert.equal((await op('status')).screen,'playing')
  await op('save')
  s.write('quit\n')
  assert.equal(await wait(()=>game.child.exitCode,x=>x!==null,'game exit',30000),0)
  s.destroy()
  await delay(650)
}
async function reload(lang){
  await run("localStorage.setItem('lang',"+JSON.stringify(lang)+")")
  const loaded=new Promise(resolve=>win.webContents.once('did-finish-load',resolve))
  win.webContents.reload()
  await loaded
  await ready('.play-cta')
  await wait(()=>run('document.documentElement.lang'),x=>x===lang,lang)
}
async function create(engine,label,lang){
  await click(await run("document.querySelector('.dock-new')?'.dock-new':'.play-cta'"))
  await ready('button[data-engine="blood"]:not([disabled])')
  const rows=await run("[...document.querySelectorAll('.engine-tile')].map(e=>[e.dataset.engine,e.disabled,e.innerText])")
  assert.deepEqual(rows.map(x=>x[0]),['java','horizon','blood'])
  assert.ok(rows.every(x=>!x[1]&&!x[2].includes('{engine}')))
  assert.doesNotMatch(rows.find(x=>x[0]==='horizon')[2],/beta/i)
  assert.match(rows.find(x=>x[0]==='blood')[2],/beta/i)
  const clipped=await run("[...document.querySelectorAll('.engine-tile')].filter(e=>e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2).map(e=>e.dataset.engine)")
  assert.deepEqual(clipped,[],lang+' selection must fit')
  report('Engine selector',lang,rows[2][2].replace(/\n/g,' '))
  await shot('choose-'+lang)
  await click('button[data-engine="'+engine+'"]')
  const input='.profile-settings .form-grid input'
  await ready(input)
  await run('(()=>{const e=document.querySelector('+JSON.stringify(input)+'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,'+JSON.stringify(label)+');e.dispatchEvent(new Event("input",{bubbles:true}))})()')
  await delay(120)
  await shot('profile-'+lang)
  const text=await run('document.querySelector(".profile-settings").innerText')
  assert.ok(!text.includes('{engine}')&&!text.includes('blood.'))
  if(engine==='horizon') assert.doesNotMatch(text,/beta/i)
  if(engine==='blood') {
    assert.match(text,/Blood/)
    assert.match(text,/26\.3/)
  }
  await click('.profile-settings button.btn.primary')
  const p=await wait(()=>run('window.visual.profiles.list()'),x=>x.some(p=>p.name===label),'saved '+engine)
  const item=p.find(p=>p.name===label)
  assert.equal(item.engine??'java',engine)
  if(engine!=='java') assert.equal(item.mcVersion,'26.3')
  await wait(()=>run('document.querySelector(".page-home")?.innerText'),s=>s?.includes(label),'selection')
  if(engine==='horizon'){
    assert.doesNotMatch(await run('document.querySelector(".hero-edition").innerText'),/beta/i)
    assert.doesNotMatch(await run('document.querySelector(".page-home").innerText'),/Rust[ ·/\s]*Beta/i)
  }
  await shot('home-'+lang)
  return item
}
async function exercise(){
  const health=await run('window.visual.horizon.bloodAvailable()')
  report('Packaged module',health)
  assert.equal(health,true)
  await run("window.visual.auth.offline('VisualUITest').then(()=>true)")
  await reload('de')
  const blood=await create('blood','Aurora','de')
  if(resources){
    await click('.play-cta')
    await inspectGame(0,true)
  }
  await reload('en')
  const rust=await create('horizon','Ridge','en')
  if(resources){
    await click('.play-cta')
    await inspectGame(1,false)
    assert.notEqual(games[0].cwd,games[1].cwd)
  }
  await reload('de')
  await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'2',ctrlKey:true,bubbles:true}))")
  await click('.profile-card.selected .profile-actions button[aria-expanded]')
  await ready('button.copy-native')
  await shot('menu-copy')
  await click('button.copy-native')
  await ready('.confirm-copy')
  await shot('copy-confirm')
  await click('[aria-modal="true"] button.primary')
  await ready('.page-home .play-cta')
  const cloned=(await run('window.visual.profiles.list()')).find(p=>p.name==='Ridge · Blood')
  assert.equal(cloned?.engine,'blood')
  if(resources){
    const level=id=>path.join(sandbox,'instances',id,'horizon','saves','Smoke','level.dat')
    const original=fs.readFileSync(level(rust.id))
    assert.deepEqual(fs.readFileSync(level(cloned.id)),original)
    await click('.play-cta')
    await inspectGame(2,true)
    assert.deepEqual(fs.readFileSync(level(rust.id)),original)
    report('Copy playable. Original level.dat unchanged')
  }
  await reload('ru')
  const java=await create('java','Breeze','ru')
  await reload('de')
  const all=await run('window.visual.profiles.list()')
  for (const profile of [blood,rust,java,cloned]){
    const p=all.find(p=>p.id===profile.id)
    assert.equal(p?.name,profile.name)
    assert.equal(p?.engine??'java',profile.engine??'java')
  }
  if(resources) fs.rmSync(fixture,{recursive:true,force:true})
  report('PASS three editions and copied profile, localized picker, shared engine isolated',all.length)
}
function finish(code,error){
  if(finished) return
  finished=true
  if(error) console.error(error.stack||error)
  if(child&&child.exitCode===null) child.kill()
  app.exit(code)
}
process.on('uncaughtException',e=>finish(1,e))
process.on('unhandledRejection',e=>finish(1,e))
setTimeout(()=>finish(1,Error('UI timeout')),260000)
app.on('browser-window-created',(_,w)=>{
  w.show=()=>{}
  report('Offscreen',w.webContents.isOffscreen(), w.getBounds())
  if(win)return
  win=w
  win.webContents.on('did-fail-load',(_,code,msg)=>report('Load error',code,msg))
  win.webContents.on('render-process-gone',(_,details)=>report('Renderer exited',details.reason))
  win.webContents.once('did-finish-load',async()=>{
    try{await exercise();finish(0)}catch(e){
      try{report('Screen',await run("document.body.innerText.slice(0,480)"));await shot('failed')}catch{}
      finish(1,e)
    }
  })
})
app.whenReady().then(()=>{
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_details,done)=>done({cancel:true}))
  const entry=path.join(pkg,'out','main','index.js')
  const load=require('node:module').createRequire(entry)
  const local=(id)=>id==='electron'?testElectron:load(id)
  const m={exports:{}}
  new Function('require','exports','module','__filename','__dirname',fs.readFileSync(entry,'utf8'))(local,m.exports,m,entry,path.dirname(entry))
})
