const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const vm = require('node:vm')
const crypto = require('node:crypto')
const { gzipSync } = require('node:zlib')
const ts = require('typescript')

function moduleFor(file, imports = {}, globals = {}) {
  const name = path.join(__dirname, '../src', file + '.ts')
  const src = ts.transpileModule(fs.readFileSync(name,'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  }).outputText
  const exports = {}
  vm.runInNewContext(src, {
    exports, module: { exports }, Buffer, setImmediate, AbortSignal, URL, ...globals,
    require: id => id.endsWith('/shared/engines') ? moduleFor('shared/engines') : Object.hasOwn(imports,id) ? imports[id] : require(id)
  }, { filename: name })
  return exports
}

function temporary(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-launcher-test-'))
  t.after(() => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()))
    assert.match(path.basename(root), /^visual-launcher-test-/)
    fs.rmSync(root,{ recursive:true, force:true })
  })
  return root
}

test('Windows and Linux retain their data roots and isolated test installs reject relative paths', () => {
  const {dataDirectory} = moduleFor('main/platform-paths')
  assert.equal(dataDirectory('win32','home','fallback','appData'), path.join('appData','.visualclient'))
  assert.equal(dataDirectory('linux','home','fallback'), path.join('home','.visualclient'))
  assert.equal(dataDirectory('darwin','home','appData'), path.join('appData','.visualclient'))
  assert.throws(() => dataDirectory('linux','home','data',undefined,'relative'))
  assert.equal(dataDirectory('win32','home','data','appData',os.tmpdir()),os.tmpdir())
})

test('library searches grouped profiles, keeps favourite order, and separates Rust from vanilla', () => {
  const {selectLibraryProfiles,readProfileFavorites,writeProfileFavorites} = moduleFor('renderer/src/lib/profileLibrary')
  const profiles = [
    {id:'a', engine:'java', loader:'vanilla', name:'Welt 11', mcVersion:'1.21.11', group:'Frühling'},
    {id:'b', engine:'horizon', loader:'vanilla', name:'Beta', mcVersion:'26.3'},
    {id:'c', loader:'fabric', name:'Welt 2', mcVersion:'1.21', lastPlayed:'2026-03-10'}
  ]
  let json = 'not-json'
  const storage = { getItem:()=>json, setItem:(_,value)=>{json=value} }
  assert.equal(readProfileFavorites(storage).length,0)
  assert.ok(writeProfileFavorites(['a','a',null,42,''],storage))
  const favorites = readProfileFavorites(storage)
  assert.deepEqual([...favorites],['a'])
  const ids = opts => Array.from(selectLibraryProfiles(profiles, {query:'',sort:'favorites',loader:'all',favorites,...opts}), p => p.id)
  assert.deepEqual(ids({}), ['a','c','b'])
  assert.deepEqual(ids({loader:'vanilla'}), ['a'])
  assert.deepEqual(ids({loader:'java',sort:'name'}), ['c','a'])
  assert.deepEqual(ids({loader:'horizon',query:'rust 26.3'}), ['b'])
  assert.deepEqual(ids({query:'fruhling 11'}), ['a'])
  assert.deepEqual(ids({favoritesOnly:true}), ['a'])
  assert.deepEqual(profiles.map(p=>p.id),['a','b','c'])
  profiles.push({id:'d',engine:'blood',loader:'vanilla',name:'Aurora',mcVersion:'26.3'})
  assert.deepEqual(ids({loader:'blood'}), ['d'])
  assert.deepEqual(ids({query:'blood 26.3'}), ['d'])
  assert.deepEqual(ids({loader:'horizon'}), ['b'])
  assert.deepEqual(ids({loader:'vanilla'}), ['a'])
  assert.deepEqual(ids({loader:'java',sort:'name'}), ['c','a'])
})

test('Blood diagnostics, setup, profile copies and native status render in all three languages', () => {
  const {translate}=moduleFor('renderer/src/lib/i18n')
  const {errorText}=moduleFor('renderer/src/lib/fehler')
  for(const lang of ['de','en','ru']){
    const t=(key,vars)=>translate(lang,key,vars,'blood')
    assert.match(t('engine.starting'),/Blood/)
    for(const key of ['blood.invalid','blood.unavailable','engine.copySpace','engine.copyLink','engine.copyFailed']){
      const msg=errorText('IPC error: '+key,t)
      assert.equal(msg,t(key))
      assert.ok(msg&&!msg.includes(key)&&!msg.includes('{'))
    }
    const note=t('profiles.copyHint',{destination:'Blood',name:'Island'})
    assert.ok(note.includes('Blood')&&note.includes('Island')&&!note.includes('{'))
    assert.match(translate(lang,'engine.starting',undefined,'horizon'),/Rust/)
  }
})

function levelData(version) {
  const field = s => {
    const b = Buffer.from(s)
    const length = Buffer.alloc(2)
    length.writeUInt16BE(b.length)
    return Buffer.concat([length,b])
  }
  return gzipSync(Buffer.concat([
    Buffer.from([10,0,0,10]),field('Data'),Buffer.from([8]),field('LevelName'),field('§dKirschblütental'),
    Buffer.from([10]),field('Version'),Buffer.from([8]),field('Name'),field(version),Buffer.from([0,0,0])
  ]))
}

test('world shortcuts do not convert worlds or launch old, unreadable, missing or linked saves',async t=>{
  const dir = temporary(t)
  const {listWorlds, quickPlayArguments, supportsQuickPlay} = moduleFor('main/worlds')
  assert.equal((await listWorlds(dir,'1.21')).worlds.length,0)
  const write = (id, data) => {
    const folder = path.join(dir,'saves',id)
    fs.mkdirSync(folder,{recursive:true})
    fs.writeFileSync(path.join(folder,'level.dat'),data)
    return folder
  }
  const bytes = levelData('1.21.11')
  const folder = write('World 1',bytes)
  write('Old',levelData('1.21.4'))
  write('Bad',Buffer.from('bad gzip'))
  write('TooLarge',Buffer.alloc(2*1024*1024+1))
  fs.symlinkSync(folder,path.join(dir,'saves','Linked'),process.platform === 'win32'?'junction':'dir')
  const {worlds,supported} = await listWorlds(dir,'1.21.11')
  assert.ok(supported)
  assert.equal(worlds.length,3)
  assert.equal(worlds.find(w=>w.canQuickPlay).name,'Kirschblütental')
  assert.equal(worlds.filter(w=>w.canQuickPlay).length,1)
  assert.equal(supportsQuickPlay('1.19.4'),false)
  assert.equal(supportsQuickPlay('26.3'),true)
  assert.equal(supportsQuickPlay('snapshot'),false)
  assert.deepEqual([...quickPlayArguments(dir,'1.21.11','World 1')],['--quickPlaySingleplayer','World 1'])
  for(const id of ['Bad','TooLarge','Linked','Old','missing','../World 1','..','--demo','x/y','a\\b','-invalid',undefined])
    assert.throws(()=>quickPlayArguments(dir,'1.21.11',id))
  assert.deepEqual(fs.readFileSync(path.join(folder,'level.dat')), bytes)
  write('World 1',levelData('26.3'))
  assert.throws(()=>quickPlayArguments(dir,'1.21.11','World 1'))
})

test('skin and cape imports never overwrite names or lose the active cape on a failed rename', async t=>{
  const dir = temporary(t)
  const source = path.join(dir,'Мой скин.png')
  fs.writeFileSync(source,'initial')
  const api = moduleFor('main/cosmetics', {
    electron:{dialog:{showOpenDialog:async()=>({filePaths:[source]})}},
    './paths':{DATA_DIR:dir,COSMETICS_DIR:dir}, './auth':{}, './errors':moduleFor('main/errors'),
    '../shared/skin-layout':moduleFor('shared/skin-layout'),
    // This test deals with file naming only. test-local-skin.cjs covers the real PNG decoder.
    './local-skin':{SKINS_DIR:path.join(dir,'skins'), models:()=>({}), moveSelections(){},
      readSkin:fs.readFileSync, fileIn:(root,name)=>path.join(root,name+'.png')}
  })
  const a = await api.addSkin(null,'test')
  fs.writeFileSync(source,'next')
  const b = await api.addSkin(null,'test')
  assert.equal(a.name,'Мой скин')
  assert.equal(b.name,'Мой скин (2)')
  assert.equal(fs.readFileSync(path.join(dir,'skins',a.name+'.png'),'utf8'),'initial')
  assert.throws(()=>api.renameSkin(a.name,b.name),/error.nameTaken/)
  const data = 'data:image/png;base64,'+Buffer.from('cape').toString('base64')
  assert.equal(api.saveCapePreset('Nacht',data),'Nacht')
  assert.equal(api.saveCapePreset('Nacht',data),'Nacht (2)')
  api.setActiveCape('Nacht')
  assert.throws(()=>api.renameCape('Nacht','Nacht (2)'),/error.nameTaken/)
  assert.equal(api.activeCape(),'Nacht')
  assert.equal(api.renameCape('Nacht','Stern ✦'),'Stern ✦')
  assert.equal(api.activeCape(),'Stern ✦')
  api.removeCape('Stern ✦')
  assert.equal(api.activeCape(),null)
  assert.equal(fs.existsSync(path.join(dir,'cape.png')),false)
})

const digest = data => crypto.createHash('sha256').update(data).digest('hex')
function updater(t, {platform='win32', arch='x64', current='1.9.22', version='1.10.0', bad, apiStatus, assets, spawn, parent=process.pid} = {}) {
  const dir = temporary(t)
  const installed = path.join(dir,'app.asar')
  const release = path.join(dir,'release')
  fs.writeFileSync(installed,'installed')
  const calls = []
  const payload = Buffer.alloc(131079,0x71)
  const files = assets ?? ['app.asar','latest.json']
  const api = moduleFor('main/updater',{
    './windows-update.cjs?raw':fs.readFileSync(path.join(__dirname,'../src/main/windows-update.cjs'),'utf8'),
    electron:{app:{isPackaged:true,getVersion:()=>current,getAppPath:()=>installed,getPath:()=>process.execPath}},
    child_process:{spawn:spawn ?? (()=>{throw Error('unexpected updater process')})},
    './paths':{DATA_DIR:dir}
  },{
    setTimeout, clearTimeout, process:{platform,arch,pid:parent,env:process.env},
    fetch: async url => {
      calls.push(url)
      if (bad==='offline') throw Error('offline')
      if (apiStatus && url.startsWith('https://api.github.com/')) return new Response('unavailable',{status:apiStatus})
      if (url.endsWith('latest.json')) return Response.json({version:bad==='version'?'1.10.1':version,hash:digest(payload)})
      if (url.endsWith('app.asar')) return new Response(bad==='digest'?'truncated':payload, {headers:{'content-length':String(payload.length)}})
      return Response.json({tag_name:'v'+version,assets:files.map(name=>({name,browser_download_url:'https://github.com/Skylander-spec/visual-client/releases/download/v'+version+'/'+name}))})
    }
  })
  return {api,calls,installed,payload,release}
}

test('a 1.9.22 update streams exactly one ASAR, stays opt-in and does not redownload a pending update', async t=>{
  const {api,calls,installed,payload,release} = updater(t)
  const [a,b] = await Promise.all([api.checkGithub(),api.checkGithub()])
  assert.ok(a.available && b.available)
  assert.equal(api.updateState().version,'1.10.0')
  assert.equal(api.hasPending(),false)
  api.beimBeenden(true)
  assert.equal(api.hasPending(),true)
  api.beimBeenden(false)
  assert.equal(api.hasPending(),false)
  assert.equal(calls.length,3)
  await api.checkGithub()
  assert.equal(calls.length,4)
  assert.deepEqual(fs.readFileSync(path.join(release,'app.asar')),payload)
  assert.equal(fs.readFileSync(installed,'utf8'),'installed')
  fs.writeFileSync(path.join(release,'app.asar'),'damaged')
  assert.equal(api.checkForUpdate().available,false)
  assert.equal(api.updateState().available,false)
})

test('direct updates reuse a verified download offline, replace missing cache files and report real byte counts', async t=>{
  const {api,calls,release,payload} = updater(t)
  const events=[]
  api.setUpdateProgressListener(p=>events.push(p))
  const [first,second] = await Promise.all([api.checkGithub(),api.checkLauncherUpdate()])
  assert.equal(first.version,second.version)
  assert.equal(second.newer,true)
  assert.equal(second.progress,undefined)
  assert.equal(events.at(-1).stage,'verifying')
  const last = events.filter(p=>p.stage==='downloading').at(-1)
  assert.equal(last.received,payload.length)
  assert.equal(last.total,payload.length)
  assert.equal(calls.length,3)
  assert.equal((await api.checkLauncherUpdate(first.version)).newer,true)
  assert.equal(calls.length,3)
  for (const file of ['app.asar','latest.json']) {
    fs.unlinkSync(path.join(release,file))
    assert.equal(api.checkForUpdate().available,false)
    assert.equal(api.updateState().version,null)
    assert.equal((await api.checkLauncherUpdate(first.version)).newer,true)
    assert.deepEqual(fs.readFileSync(path.join(release,'app.asar')),payload)
  }
  assert.equal(calls.filter(u=>u.endsWith('app.asar')).length,3)
})

test('a late file lock gives a single-launch warning and never schedules a second installation', t=>{
  for (const [notice,expected] of [['1.10.3','1.10.3'],['1.10.2',null],['invalid',null]]) {
    const {api,release}=updater(t,{current:'1.10.2'})
    fs.mkdirSync(release)
    const marker=path.join(release,'update-timeout.txt')
    fs.writeFileSync(marker,notice)
    assert.equal(api.updateState().timedOut,expected)
    assert.equal(api.updateState().timedOut,expected)
    assert.equal(api.hasPending(),false)
    assert.equal(fs.existsSync(marker),false)
  }
})

test('a direct click cannot apply a stale version, silently downgrade or act as a manual rollback', async t=>{
  const {api} = updater(t)
  await api.checkGithub()
  assert.equal(await api.applyUpdate(true,'1.10.1'),false)
  const prior = updater(t,{current:'1.10.3',version:'1.10.2'})
  assert.ok((await prior.api.holeVersion('1.10.2')).ok)
  assert.equal(prior.api.updateState().newer,false)
  assert.equal(await prior.api.applyUpdate(true,'1.10.2'),false)
  const checked = await prior.api.checkLauncherUpdate('1.10.2')
  assert.equal(checked.available,false)
  assert.equal(prior.api.hasPending(),false)
})

function clickFixture(overrides={}) {
  const {directUpdate} = moduleFor('renderer/src/lib/directUpdate')
  const stages=[], applied=[], candidates=[], scheduled=[], listeners=new Set()
  const state={available:true,version:'1.10.3',current:'1.10.2',newer:true}
  const api={
    onProgress(listener){ listeners.add(listener);return ()=>listeners.delete(listener) },
    onQuit:async value=>scheduled.push(value),
    check:async ()=>state,
    apply:async version=>applied.push(version),
    ...overrides
  }
  let busy=false
  const controller=directUpdate(api,view=>stages.push(view.stage),v=>candidates.push(v),()=>busy)
  return {api,controller,stages,applied,candidates,scheduled,listeners,state,setBusy:v=>busy=v}
}

test('one explicit click checks, awaits confirmation from the worker and triggers exactly one restart',async ()=>{
  const c=clickFixture()
  assert.deepEqual(c.applied,[])
  await Promise.all([c.controller.start(),c.controller.start()])
  await c.controller.start()
  assert.deepEqual(c.scheduled,[false])
  assert.deepEqual(c.applied,['1.10.3'])
  assert.deepEqual(c.stages,['checking','preparing'])
  assert.equal(c.listeners.size,0)
  assert.equal(c.controller.cancel(),false)
})

test('Later invalidates pending checks even after immediately reopening the dialog',async ()=>{
  const pending=[]
  const c=clickFixture({check:()=>new Promise(resolve=>pending.push(resolve))})
  const first=c.controller.start()
  await new Promise(setImmediate)
  assert.equal(pending.length,1)
  assert.equal(c.controller.cancel(),true)
  assert.equal(c.listeners.size,0)
  const next=c.controller.start()
  await new Promise(setImmediate)
  assert.equal(pending.length,2)
  pending[0](c.state)
  await first
  assert.deepEqual(c.applied,[])
  pending[1]({available:false,newer:false})
  await next
  assert.equal(c.stages.at(-1),'current')
  assert.equal(c.listeners.size,0)
})

test('a running game blocks restart even mid-check, errors are retryable, and offline is distinct from current',async ()=>{
  const c=clickFixture()
  c.setBusy(true)
  await c.controller.start()
  assert.equal(c.stages.at(-1),'busy')
  c.setBusy(false)
  c.api.check=async()=>{c.setBusy(true);return c.state}
  await c.controller.start()
  assert.equal(c.stages.at(-1),'busy')
  c.setBusy(false)
  c.api.check=async()=>({available:false,failed:true})
  await c.controller.start()
  assert.equal(c.stages.at(-1),'checkFailed')
  c.api.check=async()=>({...c.state,newer:false})
  await c.controller.start()
  assert.equal(c.stages.at(-1),'current')
  assert.deepEqual(c.applied,[])
  c.api.check=async()=>c.state
  c.api.apply=async()=>{throw Error('locked')}
  await c.controller.start()
  assert.equal(c.stages.at(-1),'installFailed')
  c.api.apply=async v=>c.applied.push(v)
  await c.controller.start()
  assert.deepEqual(c.applied,['1.10.3'])
  assert.equal(c.listeners.size,0)
})

test('Windows can get a pinned update from the official download when the API is unavailable', async t=>{
  for (const apiStatus of [403,429,503]) {
    const {api,calls,installed,payload,release}=updater(t,{apiStatus,version:'1.10.2'})
    const [a,b]=await Promise.all([api.checkGithub(),api.checkGithub()])
    assert.ok(a.available && b.available)
    assert.equal(a.version,'1.10.2')
    assert.deepEqual(calls,[
      'https://api.github.com/repos/Skylander-spec/visual-client/releases/latest',
      'https://github.com/Skylander-spec/visual-client/releases/latest/download/latest.json',
      'https://github.com/Skylander-spec/visual-client/releases/download/v1.10.2/app.asar'
    ])
    assert.deepEqual(fs.readFileSync(path.join(release,'app.asar')),payload)
    assert.equal(fs.readFileSync(installed,'utf8'),'installed')
    assert.equal(api.hasPending(),false)
    await api.checkGithub()
    assert.equal(calls.filter(u=>u.endsWith('.asar')).length,1)
  }
})

test('direct updates respect current versions and reject invalid metadata or broken files',async t=>{
  for (const opts of [{version:'1/../../2'}, {bad:'digest'}, {platform:'darwin'}, {platform:'linux'}]) {
    const {api,installed,calls,release}=updater(t,{apiStatus:429,...opts})
    assert.equal((await api.checkGithub()).failed,true)
    assert.equal(api.updateState().available,false)
    assert.deepEqual(fs.readdirSync(release),['updater.log'])
    assert.equal(fs.readFileSync(installed,'utf8'),'installed')
    assert.equal(calls.length,opts.platform?1:opts.bad?3:2)
  }
  const {api,calls}=updater(t,{apiStatus:403,current:'1.10.2',version:'1.10.1'})
  const state=await api.checkGithub()
  assert.equal(state.available,false)
  assert.ok(!state.failed)
  assert.equal(calls.length,2)
})

test('broken release metadata, interrupted downloads and missing files cannot be reported as current', async t=>{
  for (const opts of [{bad:'offline'},{bad:'digest'},{bad:'version'},{assets:['latest.json']}]) {
    const {api, release} = updater(t,opts)
    assert.equal((await api.checkGithub()).failed,true)
    assert.equal(api.updateState().available,false)
    assert.deepEqual(fs.readdirSync(release),['updater.log'])
  }
  for(const current of ['1.10.0','1.10.1']){
    const {api,calls} = updater(t,{current})
    assert.equal((await api.checkGithub()).available,false)
    assert.equal(calls.length,1)
  }
})

test('macOS and Linux offer only the matching installer, never a Windows ASAR', async t=>{
  for(const [platform,arch,name] of [
    ['darwin','arm64','Visual-Client-macOS-arm64.dmg'],
    ['darwin','x64','Visual-Client-macOS-x64.dmg'],
    ['linux','x64','Visual-Client-Linux-x64.tar.gz']
  ]){
    const {api,calls} = updater(t,{platform,arch,assets:['app.asar',name]})
    assert.equal((await api.checkGithub()).version,'1.10.0')
    assert.equal(api.installerDownload(),'https://github.com/Skylander-spec/visual-client/releases/download/v1.10.0/'+name)
    assert.equal(api.hasPending(),false)
    assert.equal(calls.length,1)
  }
  const {api} = updater(t,{platform:'darwin',arch:'arm64',assets:['Visual-Client-macOS-x64.dmg']})
  assert.equal((await api.checkGithub()).failed,true)
  assert.equal(api.installerDownload(),null)
})

test('one shell-free updater waits for the parent, swaps the verified copy, and ignores duplicate clicks',async t=>{
  const {spawn}=require('node:child_process')
  const {once}=require('node:events')
  const parent=spawn(process.execPath,['-e','process.stdin.resume()'],{windowsHide:true,stdio:['pipe','ignore','ignore']})
  const parentExit=once(parent,'exit')
  t.after(()=>parent.stdin.end())
  let launched=0, exit
  const {api,installed,payload}=updater(t,{parent:parent.pid,spawn:(program,args,opts)=>{
    launched++
    assert.equal(program,process.execPath)
    assert.equal(args.join(' '),'-')
    assert.equal(opts.windowsHide,true)
    assert.equal(opts.shell,false)
    const worker=spawn(program,args,opts)
    exit=once(worker,'exit')
    return worker
  }})
  await api.checkGithub()
  const first=api.applyUpdate(false)
  assert.equal(first,api.applyUpdate(false))
  assert.equal(await first,true)
  assert.equal(launched,1)
  assert.equal(fs.readFileSync(installed,'utf8'),'installed')
  parent.stdin.end()
  await parentExit
  // The actual launcher unrefs the child. Keep a test handle open until its exit.
  const alive=setInterval(()=>{},1000)
  try { assert.equal((await exit)[0],0) } finally { clearInterval(alive) }
  assert.deepEqual(fs.readFileSync(installed),payload)
  assert.deepEqual(fs.readdirSync(path.dirname(installed)).sort(),['app.asar','release'])
})

test('damage after download and a failed helper start leave the old installation intact and allow a retry',async t=>{
  const {spawn}=require('node:child_process')
  let calls=0
  const {api,installed,release}=updater(t,{spawn:(program,args,opts)=>{
    if (++calls===1) throw Error('cannot start')
    return spawn(program,args,opts)
  }})
  await api.checkGithub()
  api.beimBeenden(true)
  assert.equal(await api.applyUpdate(false),false)
  assert.equal(api.hasPending(),false)
  fs.writeFileSync(path.join(release,'app.asar'),'changed after validation')
  assert.equal(await api.applyUpdate(false),false)
  assert.equal(calls,2)
  assert.equal(fs.readFileSync(installed,'utf8'),'installed')
  assert.deepEqual(fs.readdirSync(path.dirname(installed)).sort(),['app.asar','release'])
})

async function runWorker(t,{locks=0,parentBusy=false,changed=false,relaunch=true}={}){
  const root=temporary(t)
  const installed=path.join(root,'app.asar')
  const source=path.join(root,'release/app.asar')
  fs.mkdirSync(path.dirname(source))
  fs.writeFileSync(source,'verified')
  fs.writeFileSync(installed,'original')
  const proc=new (require('node:events').EventEmitter)()
  let retries=0, swaps=0
  const launches=[]
  Object.assign(proc,{
    connected:true,execPath:path.join(root,'Visual Client.exe'),
    env:{ELECTRON_RUN_AS_NODE:'1',ELECTRON_NO_ASAR:'1',VISUAL_UPDATE_PLAN:JSON.stringify({
      source,installed,expected:digest('verified'),version:'1.10.3',parent:1234,relaunch
    })},
    send(value,callback){
      assert.equal(value,'staged')
      if(changed)fs.writeFileSync(installed,'different installation')
      callback(null)
      proc.emit('message','commit')
    },
    disconnect(){proc.connected=false},
    kill(pid,signal){
      assert.equal(pid,1234)
      assert.equal(signal,0)
      if(!parentBusy)throw Object.assign(Error(),{code:'ESRCH'})
    }
  })
  const deps={
    'node:fs':{...fs, renameSync(from,to){
      if(swaps++ < locks)throw Object.assign(Error(),{code:'EBUSY'})
      fs.renameSync(from,to)
    }},
    'node:timers/promises':{setTimeout:async ms=>{assert.equal(ms,250);retries++}},
    'node:child_process':{spawn:(program,args,opts)=>{
      launches.push({program,args,opts})
      return {once(){},unref(){}}
    }}
  }
  await vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/main/windows-update.cjs'),'utf8'),{
    process:proc, setTimeout, clearTimeout, require:id=>deps[id]??require(id)
  })
  assert.equal(fs.readdirSync(root).some(n=>n.endsWith('.tmp')),false)
  assert.equal(proc.connected,false)
  const marker=path.join(path.dirname(source),'update-timeout.txt')
  if (retries===120) assert.equal(fs.readFileSync(marker,'utf8'),'1.10.3')
  else assert.equal(fs.existsSync(marker),false)
  return {installed:fs.readFileSync(installed,'utf8'),retries,swaps,launches,status:proc.exitCode||0}
}

test('temporary Windows locks use timers and relaunch only the actual client once',async t=>{
  const {installed,retries,launches,status}=await runWorker(t,{locks:3})
  assert.equal(status,0)
  assert.equal(retries,3)
  assert.equal(installed,'verified')
  assert.equal(launches.length,1)
  assert.equal(path.basename(launches[0].program),'Visual Client.exe')
  assert.equal(launches[0].opts.shell,false)
  assert.equal(launches[0].opts.env.ELECTRON_RUN_AS_NODE,undefined)
  assert.equal(launches[0].opts.env.VISUAL_UPDATE_PLAN,undefined)
  assert.equal(launches[0].opts.env.VISUAL_CLIENT_UPDATED_TO,'1.10.3')
})

test('permanent locks, a running parent or a concurrent reinstall never overwrite or relaunch',async t=>{
  for(const opts of [{locks:Infinity},{parentBusy:true},{changed:true}]){
    const r=await runWorker(t,opts)
    assert.equal(r.status,1)
    assert.equal(r.launches.length,0)
    assert.equal(r.installed,opts.changed?'different installation':'original')
    assert.equal(r.retries,opts.changed?0:120)
    assert.ok(r.swaps<=120)
  }
})
