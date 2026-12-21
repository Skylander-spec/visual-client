const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')
const { EventEmitter } = require('node:events')
const Zip = require('adm-zip')
const ts = require('typescript')

function load(name, replacements={}) {
  const {outputText}=ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src',name+'.ts'),'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
  })
  const exports={}
  new Function('exports','require',outputText)(exports,id=>id in replacements?replacements[id]:require(id))
  return exports
}
const catalog = require('../src/shared/studio-catalog.json')
const schema = load('shared/game-tools',{'./studio-catalog.json':catalog})
const { serverAddress } = load('shared/server-address')
const sha = bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
function dir(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'visual tools '))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  return root
}
function write(file,data){
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data))
}
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'))
function fixture(t) {
  const root=dir(t)
  const data=path.join(root,'data')
  const inst=path.join(data,'instances')
  const versions=path.join(root,'build/java-runtime')
  const bytes=Buffer.from('local test runtime')
  write(path.join(versions,'1.21.11.jar'),bytes)
  write(path.join(versions,'manifest.json'),{'1.21.11':{sha256:sha(bytes),size:bytes.length}})
  const p={id:'a-b-c',engine:'java',loader:'fabric',mcVersion:'1.21.11'}
  const profile=path.join(inst,p.id)
  const prefs=path.join(data,'visualsfabric.json')
  const shared={'electron':{app:{getAppPath:()=>root}},'./paths':{DATA_DIR:data,INSTANCES_DIR:inst},'./repair':load('main/repair'),
    '../shared/game-tools':schema,'./errors':load('main/errors'),'./profiles':{getProfile:id=>p.id===id?p:undefined}}
  const api=load('main/visual-runtime',shared)
  const tools=load('main/game-tools',{...shared,'./client-preferences':{clientPreferencePath:prefs},'./visual-runtime':api})
  const mods=path.join(profile,'mods')
  const jar=(name,id)=>{
    const zip=new Zip()
    zip.addFile('fabric.mod.json',Buffer.from(JSON.stringify({id})))
    write(path.join(mods,name),zip.toBuffer())
  }
  return {api,tools,p,profile,prefs,mods,jar,versions,bytes}
}

test('all six sections have matching translations, ranges, controls and presets',()=>{
  assert.equal(catalog.length,6)
  const cols=new Set()
  const check=values=>assert.ok(values.length===3&&values.every(v=>v.trim().length))
  for(const [i,page] of catalog.entries()){
    check(page.title); check(page.description)
    if(i===0)continue
    assert.equal(page.items.length,6)
    assert.equal(page.presets.length,3)
    for(const item of page.items) {
      check(item.name)
      assert.ok(!cols.has(item.key));cols.add(item.key)
      assert.ok(item.min<=item.initial && item.initial<=item.max)
      if(item.labels.length)assert.equal(item.labels.length,item.max-item.min+1)
      for(const row of item.labels)check(row)
      assert.equal(schema.toolDefaults[item.key],item.initial)
      for(const bad of [item.min-1,item.max+1,NaN,Infinity,'0',true,1.2]) {
        const input={...schema.toolDefaults,[item.key]:bad}
        assert.equal(schema.normalizeTools(input)[item.key],item.initial)
        assert.throws(()=>schema.normalizeTools(input,true),/invalidTools/)
      }
    }
    for(const preset of page.presets){
      check(preset.name)
      assert.equal(preset.values.length,page.items.length)
      for(const [i,v] of preset.values.entries()){
        const {min,max,step}=page.items[i]
        assert.ok(v>=min && v<=max && (v-min)%step===0)
      }
    }
    assert.deepEqual(page.presets.at(-1).values,page.items.map(i=>i.initial))
  }
  assert.equal(cols.size,30)
  const hud=schema.withPreset({...schema.toolDefaults,swordAngle:45,studioKill:2},'combat')
  assert.equal(hud.swordAngle,45)
  assert.equal(hud.studioKill,2)
  assert.deepEqual(schema.switches.map(k=>hud[k]),schema.presets.combat)
})

test('IPv4, IPv6, unicode DNS, LAN names, ports and hostile addresses',()=>{
  for(const [input,expected] of [
    [' mc.Example.org:25565 ','mc.example.org:25565'],['[::1]:25565','[::1]:25565'],['::1','[::1]'],
    ['localhost','localhost'],['192.168.10.2:1','192.168.10.2:1'],['münchen.de:65535','xn--mnchen-3ya.de:65535']
  ]) assert.equal(serverAddress(input),expected)
  for(const input of [null,4,{},'', '::409678','a..b','user@host','/etc/passwd','127.1','0x7f000001','[abc]:44',
    'foo:0','foo:65536','foo:','foo:12.1','--server','0.0.0.257','bad host','bad\nname','https://server','a'.repeat(301)]){
    assert.equal(serverAddress(input),undefined,String(input))
  }
})

test('Fabric loads the built-in runtime from local app data without touching mods',t=>{
  const {api,tools,p,mods,bytes,prefs}=fixture(t)
  assert.equal(tools.gameTools(p.id).settings.builtIn,true)
  const args=api.visualRuntimeArgs(p)
  assert.equal(args.length,1)
  assert.match(args[0],/^-Dfabric.addMods=/)
  const file=args[0].slice('-Dfabric.addMods='.length)
  assert.deepEqual(fs.readFileSync(file),bytes)
  assert.equal(fs.existsSync(mods),false)
  write(file,'truncated')
  api.visualRuntimeArgs(p)
  assert.deepEqual(fs.readFileSync(file),bytes)
  write(prefs,{miniMe:true,other:{value:42}})
  tools.saveGameTools(p.id,{...schema.toolDefaults,swordAngle:15,builtIn:false})
  assert.deepEqual(api.visualRuntimeArgs(p),[])
  assert.deepEqual(read(prefs).other,{value:42})
  assert.equal(read(prefs).miniMe,true)
  assert.equal(read(prefs).swordAngle,15)
  assert.equal(read(prefs).builtIn,undefined)
  assert.equal(fs.existsSync(mods),false)
  p.id='fresh'
  assert.equal(tools.gameTools(p.id).settings.swordAngle,15)
  assert.equal(tools.gameTools(p.id).settings.builtIn,true)
})
test('Vanilla is opt-in and does not load a dormant mods directory',t=>{
  const {api,p,tools,mods,jar}=fixture(t)
  p.loader='vanilla'
  jar('not-active.jar','custom')
  assert.equal(tools.gameTools(p.id).settings.builtIn,false)
  assert.deepEqual(api.visualRuntimeArgs(p),[])
  tools.saveGameTools(p.id,schema.toolDefaults)
  const [empty,added]=api.visualRuntimeArgs(p)
  assert.match(empty,/^-Dfabric.modsFolder=/)
  assert.match(added,/^-Dfabric.addMods=/)
  assert.doesNotMatch(added,/not-active/)
  assert.deepEqual(fs.readdirSync(mods),['not-active.jar'])
})
test('respect disabled Visual, active third-party modules and old Visual files',t=>{
  const {api,tools,p,mods,jar}=fixture(t)
  jar('old visual.jar.disabled','visualsfabric')
  assert.deepEqual(api.visualRuntimeArgs(p),[])
  jar('custom choice.jar','custom')
  jar('sleep.jar.disabled','sleep')
  jar('old visual.jar','visualsfabric')
  const before=fs.readdirSync(mods).map(f=>sha(fs.readFileSync(path.join(mods,f))))
  assert.equal(tools.gameTools(p.id).legacy,true)
  const args=api.visualRuntimeArgs(p)
  const files=fs.readFileSync(args[1].slice('-Dfabric.addMods=@'.length),'utf8').trim().split('\n')
  assert.equal(files.length,2)
  assert.equal(files[1],path.join(mods,'custom choice.jar'))
  assert.deepEqual(fs.readdirSync(mods).map(f=>sha(fs.readFileSync(path.join(mods,f)))),before)
})
test('never override custom paths, unrelated engines or broken bundles',t=>{
  const {api,p,tools,versions}=fixture(t)
  p.javaArgs='-Xms1G -Dfabric.addMods=test.jar'
  assert.equal(tools.gameTools(p.id).support,'custom')
  assert.deepEqual(api.visualRuntimeArgs(p),[])
  delete p.javaArgs
  p.loader='forge'
  assert.deepEqual(api.visualRuntimeArgs(p),[])
  assert.throws(()=>tools.saveGameTools(p.id,schema.toolDefaults),/invalidTools/)
  assert.throws(()=>tools.gameTools('../path'),/profileMissing/)
  p.loader='fabric'
  const file=path.join(versions,'1.21.11.jar')
  fs.writeFileSync(file,Buffer.alloc(fs.statSync(file).size))
  assert.throws(()=>api.visualRuntimeArgs(p),/runtimeDamaged/)
  fs.unlinkSync(file)
  assert.equal(tools.gameTools(p.id).support,'unavailable')
})
test('native studio edits preserve settings, migrate old graphics and bound distances',t=>{
  const {tools,p,profile}=fixture(t)
  Object.assign(p,{engine:'horizon',mcVersion:'26.3'})
  const f=name=>path.join(profile,'horizon',name)
  write(f('visual-tools.json'),{future:true,studioHat:2})
  write(f('options.txt'),'renderDistance:2\nrenderDistance:16\nlang:ru_ru\n')
  write(f('horizon.txt'),'lodDistance:64\nfog:false\n')
  const r=tools.gameTools(p.id)
  assert.equal(r.settings.renderDistance,16)
  assert.equal(r.settings.studioHat,2)
  const next=tools.saveGameTools(p.id,{...r.settings,studioTrail:3,renderDistance:48,far:1_000_000,reduced:false})
  assert.equal(next.studioTrail,3)
  assert.equal(next.reduced,false)
  assert.equal(next.far,1_000_000)
  assert.equal(read(f('visual-tools.json')).future,true)
  assert.equal(fs.readFileSync(f('options.txt'),'utf8'),'lang:ru_ru\nrenderDistance:48\n')
  assert.match(fs.readFileSync(f('horizon-graphics.txt'),'utf8'),/fog:false/)
  for(const patch of [{renderDistance:1},{renderDistance:65},{far:3_750_001},{swordAngle:91},{zoom:1}]) {
    assert.throws(()=>tools.saveGameTools(p.id,{...next,...patch}),/invalidTools/)
  }
  assert.deepEqual(tools.gameTools(p.id).settings,next)
})

test('Rust direct join uses a private session pipe, not argv, env or files', async t=>{
  const root=dir(t)
  const name=process.platform==='win32'?'visual-client.exe':'visual-client'
  const bundled=path.join(root,'build/rust')
  const bytes=Buffer.from('local test executable')
  write(path.join(bundled,name),bytes)
  write(path.join(bundled,'build.json'),{sha256:sha(bytes)})
  const prepared=path.join(root,'horizon-launcher/versions/v0.2.97')
  write(path.join(prepared,process.platform==='win32'?'horizon-client.exe':'horizon-client'),'local test')
  write(path.join(prepared,'.local/horizon-client/26.3/horizon-resources.json'),{})
  const calls=[]
  let started=0
  const api=load('main/horizon',{
    'electron':{app:{getAppPath:()=>root}},
    'child_process':{execFile:require('node:child_process').execFile,spawn(exe,args,opts){
      const call={exe,args,opts}
      calls.push(call)
      const p=new EventEmitter()
      p.stdin=Object.assign(new EventEmitter(),{end:data=>{call.input=JSON.parse(data)}})
      queueMicrotask(()=>{p.emit('spawn');p.emit('close',0)})
      return p
    }},
    './paths':{DATA_DIR:root,MC_ROOT:root,instanceDir:()=>root},
    './profiles':{getProfile:()=>({engine:'horizon',mcVersion:'26.3'}),touchLastPlayed(){}},
    './modrinth':{downloadFile:()=>assert.fail('download called')},
    './errors':load('main/errors'),
    '../shared/server-address':{serverAddress}
  })
  const run=options=>api.playHorizon('test',()=>{},()=>{started++},'ru',undefined,options)
  const session={name:'LocalTest',uuid:'0'.repeat(32),access_token:crypto.randomUUID(),user_type:'msa'}
  await run({server:'[::1]:25565',session:async()=>session})
  assert.equal(calls.length,1)
  const [{args,opts,input}]=calls
  assert.deepEqual(input,session)
  assert.deepEqual(args.slice(-3),['--server','[::1]:25565','--visual-session-stdin'])
  assert.equal(opts.stdio[0],'pipe')
  assert.equal(opts.env.HORIZON_SESSION_FILE,undefined)
  assert.ok(!JSON.stringify({args,opts}).includes(session.access_token))
  for(const entry of fs.readdirSync(root,{recursive:true,withFileTypes:true})){
    if(entry.isFile())assert.ok(!fs.readFileSync(path.join(entry.parentPath,entry.name)).includes(session.access_token))
  }
  assert.match(fs.readFileSync(path.join(root,'horizon/options.txt'),'utf8'),/lang:ru_ru/)
  await run({name:'Guest_1',server:'localhost'})
  assert.deepEqual(calls.at(-1).args.slice(-4),['--server','localhost','--name','Guest_1'])
  assert.equal(calls.at(-1).opts.stdio[0],'ignore')
  await assert.rejects(run({server:'@host'}),/invalidServer/)
  await assert.rejects(run({name:'bad name'}),/invalidName/)
  await assert.rejects(run({server:'localhost',session:async()=>undefined}),/sessionExpired/)
  await assert.rejects(run({server:'localhost',session:async()=>{throw Error('expired')}}),/sessionExpired/)
  assert.equal(started,2)
  assert.equal(calls.length,2)
})
