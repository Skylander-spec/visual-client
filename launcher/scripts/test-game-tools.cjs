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
  new Function('exports','require',outputText)(exports,id=>id === '../shared/engines' ? load('shared/engines') : id in replacements?replacements[id]:require(id))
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

test('all nine sections have matching translations, ranges, controls and presets',()=>{
  assert.equal(catalog.length,9)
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
  assert.equal(cols.size,48)
  const hud=schema.withPreset({...schema.toolDefaults,swordAngle:45,studioKill:2},'combat')
  assert.equal(hud.swordAngle,45)
  assert.equal(hud.studioKill,2)
  assert.deepEqual(schema.switches.map(k=>hud[k]),schema.presets.combat)
})

test('both overlays share all 54 controls, keyboard search and stable favourites',()=>{
  const modules=catalog[0].modules
  // The bit index is persisted across versions. Append new entries instead of rearranging old ones.
  const keys=modules.map(m=>m.page?catalog[m.page].items[m.slots[0]].key:schema.switches[m.slots[0]])
  assert.deepEqual(keys.slice(0,29),['studioHat','worldGrade','swordSwing','studioHit','studioTrail','studioKill','studioOrbit','studioSteps','worldAura','motionEcho','nearMode','worldHotbar','fps','cps','keystrokes','coords','crosshair','studioMarker','worldStatus','focusCompass','zoom','focusBase','focusIndicator','motionMenu','studioHitSound','studioKillSound','navTracker','navBoundary','navDeath'])
  assert.ok(keys.length<=31)
  const used=new Set()
  for(const m of modules){
    assert.ok(m.tab>=0&&m.tab<4)
    for(const text of [m.name,m.hint])assert.ok(text.length===3&&text.every(s=>s.trim()))
    assert.equal(new Set(m.slots).size,m.slots.length)
    for(const index of m.slots){
      assert.ok(index>=0&&index<6);used.add(m.page*6+index)
    }
    if(m.page&&m.on){
      const o=catalog[m.page].items[m.slots[0]]
      assert.ok(o.min===0&&m.on<=o.max&&o.labels.length)
    }
  }
  assert.equal(used.size,54)
  assert.ok(modules.find(m=>m.tags.includes('better near')).name.includes('Nähe'))
})

test('old settings keep their meaning and both games round-trip the new controls without adding a mod',t=>{
  for(const kind of ['java','horizon','blood']){
    const {tools,p,profile,prefs,mods}=fixture(t)
    const native=kind!=='java'
    if(native)Object.assign(p,{engine:kind,mcVersion:'26.3'})
    const file=native?path.join(profile,'horizon','visual-tools.json'):prefs
    write(file,{studioKill:3,studioTrail:4,miniMe:true,studioStars:524321,studioSize:2,other:{value:42}})
    const initial=tools.gameTools(p.id).settings
    assert.deepEqual([initial.nearMode,initial.motionEcho,initial.studioKill,initial.studioTrail],[0,0,3,4])
    const selected={...initial}
    for(const i of [1,3,6,7,8]) {
      const section=catalog[i]
      section.items.forEach(({key},index)=>{selected[key]=section.presets[0].values[index]})
    }
    const saved=tools.saveGameTools(p.id,selected)
    const stored=read(file)
    for(const item of catalog.slice(1).flatMap(page=>page.items)) {
      assert.equal(saved[item.key],selected[item.key],item.key)
      assert.equal(stored[item.key],selected[item.key],item.key)
    }
    assert.equal(stored.other.value,42)
    assert.deepEqual([stored.studioStars,stored.studioSize],[524321,2])
    assert.equal(stored.miniMe,true)
    assert.equal(fs.existsSync(mods),false)
    assert.deepEqual(tools.gameTools(p.id).settings,saved)
  }
})

test('all 25 shared motion clips interpolate valid colored quads and IDs 1–17 stay byte-compatible',async()=>{
  const bytes=fs.readFileSync(path.resolve(__dirname,'../src/shared/art/visual-motion.bin'))
  const assets=load('renderer/src/lib/studio-motion',{'../../../shared/art/visual-motion.bin?url':'data:application/octet-stream;base64,'+bytes.toString('base64')})
  const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  const { clips }=assets.parseMotion(data)
  assert.equal(clips.length,26)
  assert.equal(sha(bytes.subarray(5,clips[18].offset-2)), '2b0c5ed67d88416a643a5e6acc21e424f63d094bf920496d5ced4c87b9fab38e')
  assert.throws(()=>assets.parseMotion(data.slice(0,-1)),/VFX1/)
  const bad=data.slice(0);new Uint8Array(bad)[4]=17
  assert.throws(()=>assets.parseMotion(bad),/header/)
  const motion=await assets.makeMotion()
  const geo=motion.mesh.geometry
  try {
    for(let i=1;i<=25;++i){
      let visible=0
      for(let frame=.5;frame<motion.duration(i);frame++){
        motion.draw(i,frame,0x88ccff,.2,.3,.4,1.25)
        motion.finish()
        const count=geo.drawRange.count
        assert.ok(count%6===0&&count<=clips[i].count*6)
        if(count>0)visible++
        for(const name of ['position','color']){
          const a=geo.attributes[name]
          const used=a.array.subarray(0,count/6*4*a.itemSize)
          assert.ok(used.every(Number.isFinite))
          if(name==='color')assert.ok(used.every(x=>x>=0&&x<=1))
        }
      }
      assert.ok(visible>0,'empty effect #'+i)
      motion.draw(i,motion.duration(i),0,0,0,0,1)
      motion.finish()
      assert.equal(geo.drawRange.count,0)
    }
  }finally{motion.dispose()}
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

test('Rust and Blood select the right native renderer and use a private session pipe', async t=>{
  let engine='horizon'
  let exitStatus=0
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
      queueMicrotask(()=>{p.emit('spawn');p.emit('close',exitStatus)})
      return p
    }},
    './paths':{DATA_DIR:root,MC_ROOT:root,instanceDir:()=>root},
    './profiles':{getProfile:()=>({engine,mcVersion:'26.3'}),touchLastPlayed(){}},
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
  assert.equal(opts.env.VISUAL_BLOOD,undefined)
  const gameOptions=path.join(root,'horizon/options.txt')
  assert.doesNotMatch(fs.readFileSync(gameOptions,'utf8'),/^(?:enableVsync|maxFps):/m)
  engine='blood'
  const platform=process.platform+'-'+process.arch
  const moduleName=require('./blood-revision.cjs').libraries[platform]
  if (!moduleName) return
  const moduleBytes=Buffer.from('native visibility test')
  const metadata={sha256:sha(bytes),blood:{platform,abi:3,sha256:sha(moduleBytes)}}
  const join={server:'localhost',session:async()=>session}
  assert.equal(api.bloodAvailable(),false)
  await assert.rejects(run(join),/blood.unavailable/)
  write(path.join(bundled,'build.json'),metadata)
  await assert.rejects(run(join),/blood.unavailable/)
  write(path.join(bundled,moduleName),'incomplete')
  await assert.rejects(run(join),/checksum/)
  assert.equal(calls.length,2)
  write(path.join(bundled,moduleName),moduleBytes)
  assert.equal(api.bloodAvailable(),true)
  await run(join)
  const actual=calls.at(-1)
  assert.equal(actual.opts.env.VISUAL_BLOOD,'1')
  assert.match(fs.readFileSync(gameOptions,'utf8'),/^maxFps:260$/m)
  assert.match(fs.readFileSync(gameOptions,'utf8'),/^enableVsync:false$/m)
  fs.writeFileSync(gameOptions,'maxFps:90\nenableVsync:true\ngamma:0.6\n')
  await run({name:'Guest_1'})
  assert.equal(fs.readFileSync(gameOptions,'utf8'),'maxFps:90\nenableVsync:true\ngamma:0.6\nlang:ru_ru\n')
  assert.deepEqual(actual.input,session)
  assert.ok(!JSON.stringify({args:actual.args,opts:actual.opts}).includes(session.access_token))
  const library=path.join(path.dirname(actual.exe),moduleName)
  assert.deepEqual(fs.readFileSync(library),moduleBytes)
  exitStatus=76
  await assert.rejects(run({name:'Guest_1'}),/blood.invalid/)
  exitStatus=0
  write(library,'changed')
  await assert.rejects(run(join),/checksum/)
  engine='horizon'
  const inherited=process.env.VISUAL_BLOOD
  try {
    process.env.VISUAL_BLOOD='1'
    await run({name:'Guest_1'})
    assert.equal(calls.at(-1).opts.env.VISUAL_BLOOD,undefined)
  } finally {
    if (inherited===undefined) delete process.env.VISUAL_BLOOD
    else process.env.VISUAL_BLOOD=inherited
  }
})

test('native copies publish only complete worlds, stay separate and never copy accounts or mods', async t=>{
  const root=dir(t)
  const INSTANCES_DIR=path.join(root,'instances'), PROFILES_FILE=path.join(root,'profiles.json')
  const paths={INSTANCES_DIR, PROFILES_FILE, instanceDir:id=>path.join(INSTANCES_DIR,id)}
  const data={id:'rust',name:'Lake',group:'Survival',engine:'horizon',mcVersion:'26.3',mods:[],loader:'vanilla'}
  write(PROFILES_FILE,[data,{id:'j',name:'Other',engine:'java',mcVersion:'26.3'}])
  const profiles=load('main/profiles',{'./paths':paths})
  const errors=load('main/errors')
  const native=load('main/horizon',{
    'electron':{app:{getAppPath:()=>root}},
    './paths':paths,'./profiles':profiles,'./errors':errors,
    './modrinth':{},'../shared/server-address':{serverAddress}
  })
  let available=true, full=false
  const files={...fs,promises:{...fs.promises,async cp(file,...args){
    if(full && path.basename(file)==='resourcepacks') throw Object.assign(new Error('disk full'),{code:'ENOSPC'})
    return fs.promises.cp(file,...args)
  }}}
  const {copyNativeProfile:copy}=load('main/native-copy',{
    fs:files,'./paths':paths,'./errors':errors,'./profiles':profiles,
    './horizon':{...native,bloodAvailable:()=>available}
  })
  const folder=id=>path.join(INSTANCES_DIR,id,'horizon')
  const portable=['saves/Island/level.dat','saves/Island/region/r.0.0.mca','options.txt','horizon-graphics.txt','visual-tools.json','resourcepacks/pack.zip','shaderpacks/pack.zip','.visual-clear-distance-v2']
  const omit=['session.json','saves/Island/session.lock','horizon-mods/example.hmod','smoke.json','accounts.json']
  for(const name of [...portable,...omit]) write(path.join(folder('rust'),name),Buffer.from('test '+name))
  await assert.rejects(copy('j'),/engine.invalid/)
  await assert.rejects(copy('unknown'),/engine.invalid/)
  await native.withIdleNativeProfile('rust', async()=>assert.rejects(copy('rust'),/engine.busy/))
  available=false
  await assert.rejects(copy('rust'),/blood.unavailable/)
  available=true
  full=true
  await assert.rejects(copy('rust'),/engine.copySpace/)
  full=false
  assert.deepEqual(fs.readdirSync(INSTANCES_DIR),['rust'])
  assert.deepEqual(profiles.listProfiles().map(p=>p.id),['rust','j'])
  const blood=await copy('rust')
  assert.equal(blood.engine,'blood')
  assert.equal(blood.name,'Lake · Blood')
  assert.equal(blood.group,'Survival')
  assert.deepEqual(blood.mods,[])
  assert.equal(blood.autoVisuals,false)
  for(const name of portable) assert.equal(fs.readFileSync(path.join(folder(blood.id),name),'utf8'),'test '+name)
  for(const name of omit) assert.equal(fs.existsSync(path.join(folder(blood.id),name)),false)
  const level=portable[0]
  write(path.join(folder(blood.id),level),'updated')
  assert.equal(fs.readFileSync(path.join(folder('rust'),level),'utf8'),'test '+level)
  const second=await copy('rust')
  assert.equal(second.name,'Lake · Blood (2)')
  const again=await copy(blood.id)
  assert.equal(again.engine,'horizon')
  assert.equal(again.name,'Lake · Rust')
  assert.equal(fs.readFileSync(path.join(folder(again.id),level),'utf8'),'updated')
  fs.symlinkSync(path.join(folder('rust'),'resourcepacks'),path.join(folder('rust'),'saves','linked'),'junction')
  await assert.rejects(copy('rust'),/engine.copyLink/)
  assert.equal(profiles.listProfiles().length,5)
  assert.equal(fs.readdirSync(INSTANCES_DIR).length,4)
})
