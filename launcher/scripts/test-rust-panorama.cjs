const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');const vm=require('node:vm');const ts=require('typescript');const Zip=require('adm-zip');const {EventEmitter}=require('node:events');
function load(file,imports,globals={}){
  if (file !== '../shared/engines.ts') imports['../shared/engines'] = load('../shared/engines.ts',{})
  if (file === 'horizon.ts') imports['../shared/server-address'] = load('../shared/server-address.ts',{})
  const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/main',file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{module:m,exports:m.exports,process,URL,Buffer,console,...globals,require:id=>id in imports?imports[id]:require(id)});return m.exports;}
function temp(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'visual-engine-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
function panorama(root,version,size){const zip=new Zip();for(let i=0;i<6;i++){const b=Buffer.alloc(1200);Buffer.from('89504e470d0a1a0a','hex').copy(b);b.writeUInt32BE(size,16);b.writeUInt32BE(size,20);zip.addFile(`assets/minecraft/textures/gui/title/background/panorama_${i}.png`,b)}const dir=path.join(root,'versions',version);fs.mkdirSync(dir,{recursive:true});zip.writeZip(path.join(dir,`${version}.jar`));}
test('panorama accepts classic 256px faces and prefers higher resolution',t=>{const root=temp(t);panorama(root,'1.8.9',256);const api=()=>load('panorama.ts',{'electron':{app:{getPath:()=>root}},'./paths':{MC_ROOT:root}});assert.equal(api().panoramaFaces().length,6);panorama(root,'1.21.11',1024);assert.equal(Buffer.from(api().panoramaFaces()[0].split(',')[1],'base64').readUInt32BE(16),1024)});
test('missing panorama is retried after assets become available',t=>{const root=temp(t);const api=load('panorama.ts',{'electron':{app:{getPath:()=>root}},'./paths':{MC_ROOT:root}});assert.equal(api.panoramaFaces(),null);panorama(root,'1.8.9',256);assert.equal(api.panoramaFaces().length,6)});
test('prepared Rust starts the engine directly without a launcher or account call',async t=>{const root=temp(t);const bundled=path.join(root,'build/rust');fs.mkdirSync(bundled,{recursive:true});const binary=Buffer.from('visual fixture');fs.writeFileSync(path.join(bundled,process.platform==='win32'?'visual-client.exe':'visual-client'),binary);fs.writeFileSync(path.join(bundled,'build.json'),JSON.stringify({sha256:require('crypto').createHash('sha256').update(binary).digest('hex')}));const dir=path.join(root,'horizon-launcher/versions/v0.2.97');fs.mkdirSync(path.join(dir,'.local/horizon-client/26.3'),{recursive:true});fs.writeFileSync(path.join(dir,process.platform==='win32'?'horizon-client.exe':'horizon-client'),'fixture');fs.writeFileSync(path.join(dir,'.local/horizon-client/26.3/horizon-resources.json'),'{}');const calls=[];let played=false;const api=load('horizon.ts',{'electron':{app:{getAppPath:()=>root}},'child_process':{execFile:require('child_process').execFile,spawn:(exe,args,opts)=>{calls.push({exe,args,opts});const p=new EventEmitter();queueMicrotask(()=>{p.emit('spawn');p.emit('close',0)});return p}},'./paths':{DATA_DIR:root,MC_ROOT:root,instanceDir:()=>root},'./profiles':{getProfile:()=>({engine:'horizon',mcVersion:'26.3'}),touchLastPlayed:()=>{played=true}},'./modrinth':{downloadFile:()=>{throw Error('unexpected download')}},'./errors':{VError:Error}});await api.playHorizon('test',()=>{});assert.equal(calls.length,1);assert.match(calls[0].exe,/visual-client(?:\.exe)?$/);assert.deepEqual(Array.from(calls[0].args),['--resources',path.join(dir,'.local/horizon-client/26.3')]);assert.equal(played,true);assert.match(fs.readFileSync(path.join(root,'horizon/options.txt'),'utf8'),/lang:en_us/);assert.equal(calls[0].opts.cwd,path.join(root,'horizon'));assert.equal(calls[0].opts.env.HORIZON_HOME,path.join(root,'horizon'));
  assert.equal(calls[0].opts.env.VISUAL_LOCAL_SKIN,undefined)
  const lookDir = path.join(root,'Стили проекта')
  await api.playHorizon('test',()=>{},()=>{},'en','slim:Zml4dHVyZQ==',{lookDir})
  assert.equal(calls[1].opts.env.VISUAL_LOOK_DIR,lookDir)
  assert.equal(calls[1].opts.env.VISUAL_LOCAL_SKIN,'slim:Zml4dHVyZQ==')
  assert.deepEqual([...calls[1].args],[...calls[0].args])
  const graphics=path.join(root,'horizon/horizon-graphics.txt');assert.match(fs.readFileSync(graphics,'utf8'),/lodDistance:256/);assert.match(fs.readFileSync(graphics,'utf8'),/fog:false/);fs.writeFileSync(graphics,'lodDistance:64\nfarDetail:full\n');await api.playHorizon('test',()=>{});assert.equal(fs.readFileSync(graphics,'utf8'),'lodDistance:64\nfarDetail:full\n');fs.unlinkSync(path.join(root,'horizon/.visual-clear-distance-v2'));fs.writeFileSync(graphics,'lodDistance:96\nfog:true\n');fs.writeFileSync(path.join(root,'horizon/horizon.txt'),'lodDistance:512\n');await api.playHorizon('test',()=>{});assert.equal(fs.readFileSync(graphics,'utf8'),'lodDistance:96\nfog:false\n');fs.unlinkSync(graphics);fs.unlinkSync(path.join(root,'horizon/.visual-clear-distance-v2'));await api.playHorizon('test',()=>{});assert.equal(fs.readFileSync(graphics,'utf8'),'lodDistance:512\nfog:false\n')});
test('modern asset index supplies HD panorama even without a client JAR',t=>{const root=temp(t);const objects={};for(let i=0;i<6;i++){const hash=String(i+1).padStart(40,'0');const b=Buffer.alloc(1200);Buffer.from('89504e470d0a1a0a','hex').copy(b);b.writeUInt32BE(1024,16);b.writeUInt32BE(1024,20);objects[`minecraft/textures/gui/title/background/panorama_${i}.png`]={hash,size:b.length};const dir=path.join(root,'assets/objects',hash.slice(0,2));fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,hash),b)}fs.mkdirSync(path.join(root,'assets/indexes'),{recursive:true});fs.writeFileSync(path.join(root,'assets/indexes/34.json'),JSON.stringify({objects}));const api=load('panorama.ts',{'electron':{app:{getPath:()=>root}},'./paths':{MC_ROOT:root}});const faces=api.panoramaFaces();assert.equal(faces.length,6);assert.equal(Buffer.from(faces[0].split(',')[1],'base64').readUInt32BE(16),1024)});

test('packaged shader copies resume without native opendir or overwriting player files', async t => {
  const root = temp(t)
  const bundle = path.join(root, 'app.asar/build/rust')
  const shared = path.join(root, 'runtimes/visual-assets-26.3-v0.2.97')
  const target = path.join(root, 'horizon/shaderpacks')
  fs.mkdirSync(shared, {recursive:true})
  fs.writeFileSync(path.join(shared, 'horizon-resources.json'), '{}')
  fs.mkdirSync(path.join(target, 'VisualGoldenHour'), {recursive:true})
  fs.writeFileSync(path.join(target, 'VisualGoldenHour/sky.wgsl'), 'mine')
  for (const name of ['VisualGoldenHour', 'VisualClearHorizon']) {
    const dir = path.join(bundle, 'shaderpacks', name)
    fs.mkdirSync(path.join(dir, 'post'), {recursive:true})
    fs.writeFileSync(path.join(dir, 'sky.wgsl'), 'default')
    fs.writeFileSync(path.join(dir, 'post/glow.wgsl'), 'post')
    fs.writeFileSync(path.join(dir, 'horizon-shaders.toml'), name)
  }
  const binary = Buffer.from('visual fixture')
  fs.writeFileSync(path.join(bundle,process.platform==='win32'?'visual-client.exe':'visual-client'),binary)
  fs.writeFileSync(path.join(bundle,'build.json'),JSON.stringify({
    sha256:require('crypto').createHash('sha256').update(binary).digest('hex')
  }))
  let launches = 0
  const api = load('horizon.ts', {
    fs: {...fs, cpSync:()=>{throw new Error('opendir not available in ASAR')}},
    electron: {app:{getAppPath:()=>path.join(root,'app.asar')}},
    child_process: {execFile:require('child_process').execFile, spawn:()=>{
      launches++
      const child = new EventEmitter()
      queueMicrotask(()=>{child.emit('spawn');child.emit('close',0)})
      return child
    }},
    './paths':{DATA_DIR:root,MC_ROOT:root,instanceDir:()=>root},
    './profiles':{getProfile:()=>({engine:'horizon',mcVersion:'26.3'}),touchLastPlayed:()=>{}},
    './errors':{VError:Error}, './modrinth':{downloadFile:()=>assert.fail('download')}
  })
  await api.playHorizon('test',()=>{})
  const read = file=>fs.readFileSync(path.join(target,file),'utf8')
  assert.equal(read('VisualGoldenHour/sky.wgsl'),'mine')
  assert.equal(read('VisualGoldenHour/post/glow.wgsl'),'post')
  assert.equal(read('VisualGoldenHour/horizon-shaders.toml'),'VisualGoldenHour')
  assert.equal(read('VisualClearHorizon/sky.wgsl'),'default')
  fs.unlinkSync(path.join(target,'VisualGoldenHour/post/glow.wgsl'))
  fs.renameSync(path.join(target,'VisualClearHorizon'),path.join(target,'my-own-pack'))
  fs.writeFileSync(path.join(target,'VisualClearHorizon'),'keep')
  await api.playHorizon('test',()=>{})
  assert.equal(launches,2)
  assert.equal(read('VisualClearHorizon'),'keep')
  assert.equal(fs.existsSync(path.join(target,'VisualGoldenHour/post/glow.wgsl')),false)
  assert.match(fs.readFileSync(path.join(root,'rust-setup.log'),'utf8'), /Skipped bundled shader/)
})

function bundleForTest(root,pins,extra) {
  const dir=path.join(root,'build/rust')
  fs.mkdirSync(dir,{recursive:true})
  const program=Buffer.from('fixture')
  const archive=new Zip()
  archive.addFile('research-lock.json',Buffer.from(JSON.stringify({minecraft:pins})))
  if(extra)archive.addFile(extra,Buffer.from('fixture'))
  const exporters=archive.toBuffer()
  const sha=b=>require('crypto').createHash('sha256').update(b).digest('hex')
  fs.writeFileSync(path.join(dir,process.platform==='win32'?'visual-prepare.exe':'visual-prepare'),program)
  fs.writeFileSync(path.join(dir,'visual-exporters.zip'),exporters)
  fs.writeFileSync(path.join(dir,'build.json'),JSON.stringify({
    preparation:{executable:sha(program),exporters:sha(exporters)}
  }))
  return dir
}

for (const state of ['empty','shared','newer']) test('Visual prepares native resources with '+state+' Java cache', async t => {
  const root=temp(t);
  const sha = b => require('crypto').createHash('sha1').update(b).digest('hex');
  const client=Buffer.from('client'), server=Buffer.from('server'), asset=Buffer.from('asset');
  const index=Buffer.from(JSON.stringify({objects:{sample:{hash:sha(asset)},sameBytes:{hash:sha(asset)}}}));
  const manifest=Buffer.from(JSON.stringify({libraries:[{downloads:{artifact:{path:'test/library.jar',url:'https://libraries.minecraft.net/library.jar',sha1:sha(asset)}}}],downloads:{client:{url:'https://piston-data.mojang.com/client'},server:{url:'https://piston-data.mojang.com/server'}},assetIndex:{id:'34',url:'https://piston-meta.mojang.com/index',sha1:sha(index)}}));
  const copy=Buffer.concat([index,Buffer.from(' ')])
  const existing=new Map()
  const cached=p=>path.join(root,'minecraft',p)
  const local=(name,data)=>{
    existing.set(name,data)
    fs.mkdirSync(path.dirname(cached(name)),{recursive:true})
    fs.writeFileSync(cached(name),data)
  }
  if(state!=='empty'){
    local('versions/26.3/26.3.json',state==='shared'?manifest:Buffer.from('{"id":"26.3","preserve":true}'))
    local('versions/26.3/26.3.jar',state==='shared'?client:Buffer.from('different client'))
    local('libraries/test/library.jar',state==='shared'?asset:Buffer.from('other library'))
    local('assets/indexes/34.json',state==='shared'?copy:Buffer.from('{"objects":{}}'))
    local('assets/indexes/26.3.json',copy)
    local('assets/objects/'+sha(asset).slice(0,2)+'/'+sha(asset),asset)
  }
  bundleForTest(root,{manifest_sha1:sha(manifest),client_sha1:sha(client),server_sha1:sha(server),
    accepted_asset_index_sha1:[sha(copy)],java_major:25});
  const downloads=[]; let prepared=false;
  const api=load('horizon.ts',{
    electron:{app:{getAppPath:()=>root}},
    './paths':{DATA_DIR:root,MC_ROOT:path.join(root,'minecraft'),instanceDir:()=>root},
    './profiles':{getProfile:()=>({engine:'horizon',mcVersion:'26.3'})},
    './launch':{ensureJava:async()=> 'C:/java/bin/java.exe'},
    './errors':{VError:Error},
    './modrinth':{downloadFile:async(url,dest)=>{downloads.push(url); fs.writeFileSync(dest,url.includes('/packages/')?manifest:url.endsWith('/client')?client:url.endsWith('/server')?server:url.endsWith('/index')?index:asset)}},
    child_process:{execFile:Object.assign(()=>assert.fail('expected promisified execFile'), {
      [require('node:util').promisify.custom]:(exe,args,opts)=>{
      assert.match(exe,/visual-prepare/);
      const dir=opts.cwd
      assert.equal(opts.windowsHide,true)
      assert.equal(args[1],dir)
      assert.ok(fs.existsSync(path.join(dir,'research-lock.json')))
      assert.equal(fs.existsSync(path.join(root,'horizon-launcher')),false);
      const source=args[args.indexOf('--minecraft-dir')+1]
      assert.notEqual(source,path.join(root,'minecraft'))
      const staged=name=>fs.readFileSync(path.join(source,name))
      assert.deepEqual(staged('versions/26.3/26.3.jar'),client)
      assert.deepEqual(staged('versions/26.3/26.3.json'),manifest)
      assert.deepEqual(staged('assets/indexes/34.json'),state==='empty'?index:copy)
      assert.deepEqual(staged('assets/objects/'+sha(asset).slice(0,2)+'/'+sha(asset)),asset)
      const resources=path.join(dir,'.local/horizon-client/26.3'); fs.mkdirSync(resources,{recursive:true});fs.writeFileSync(path.join(resources,'horizon-resources.json'),'{}');
      assert.deepEqual(staged('libraries/test/library.jar'),asset)
      const stdout = new EventEmitter()
      const result=new Promise(resolve=>process.nextTick(() => {
        stdout.emit('data','Exporting block states (fixture)\n')
        stdout.emit('data','Running vanilla data generator\n')
        stdout.emit('data','Exporting entity models (fixture)\n')
        prepared=true
        resolve({stdout:'',stderr:''})
      }))
      return Object.assign(result,{child:{stdout}})
    }})}
  });
  const statuses = [];
  await Promise.all([
    api.setupHorizon('fresh', (key, vars) => statuses.push([key, vars?.pct])),
    api.setupHorizon('second')
  ])
  assert.equal(downloads.some(url=>url.includes('github.com')),false)
  assert.ok(fs.existsSync(path.join(root,'runtimes/visual-assets-26.3-v0.2.97/horizon-resources.json')))
  const expected={empty:6,shared:1,newer:4}[state]
  assert.equal(prepared,true)
  assert.equal(downloads.length,expected)
  for(const [name,bytes] of existing) assert.deepEqual(fs.readFileSync(cached(name)),bytes,name)
  if(state==='empty')assert.deepEqual(fs.readFileSync(cached('libraries/test/library.jar')),asset)
  assert.deepEqual(statuses.filter(([key])=>key==='engine.libraries').map(([,pct])=>pct),[0,100])
  assert.deepEqual(statuses.filter(([key]) => key.startsWith('engine.export')).map(([key]) => key),
    ['engine.exporting','engine.exportBlocks','engine.exportWorld','engine.exportModels'])
  assert.deepEqual(statuses.filter(([key]) => key === 'engine.assets'),
    [['engine.assets', 0], ['engine.assets', 100]]);
  assert.equal(fs.existsSync(path.join(root,'minecraft/assets/indexes/34.json')),true);
  const log = fs.readFileSync(path.join(root,'rust-setup.log'),'utf8');
  assert.match(log,/Checking 1 Minecraft assets/);
  assert.match(log,/engine.exporting/);
  assert.match(log,/Rust resources ready/);
  await api.setupHorizon('fresh'); assert.equal(downloads.length,expected);
  assert.equal(fs.readFileSync(path.join(root,'rust-setup.log'),'utf8'),log)
});

test('legacy assets work without any old game or installer executable', async t => {
  for (const folder of ['horizon-launcher/versions/v0.2.97', 'rust-engine/v0.2.97/horizon-windows-x64',
    'rust-engine/v0.2.97/horizon-macos-arm64', 'rust-engine/v0.2.97']) {
    const root=temp(t)
    const assets=path.join(root,folder,'.local/horizon-client/26.3')
    fs.mkdirSync(assets,{recursive:true})
    fs.writeFileSync(path.join(assets,'horizon-resources.json'),'{}')
    const api=load('horizon.ts',{
      electron:{app:{getAppPath:()=>assert.fail('preparer requested')}},
      './paths':{DATA_DIR:root,MC_ROOT:root,instanceDir:()=>root},
      './profiles':{getProfile:()=>({engine:'horizon',mcVersion:'26.3'})},
      './errors':{VError:Error},
      './modrinth':{downloadFile:async()=>assert.fail('download requested')}
    })
    await api.setupHorizon('old')
    assert.ok(fs.existsSync(path.join(assets,'horizon-resources.json')))
  }
})

test('setup rejects altered helpers, damaged exporters and unexpected payloads before any downloads', async t => {
  for (const part of ['helper','exporters','files']) {
    const root=temp(t)
    const dir=bundleForTest(root,{},part==='files'?'other/program.exe':null)
    if(part!=='files') fs.appendFileSync(path.join(dir,part==='exporters'?'visual-exporters.zip':
      process.platform==='win32'?'visual-prepare.exe':'visual-prepare'),'altered')
    const api=load('horizon.ts',{
      electron:{app:{getAppPath:()=>root}},'./paths':{DATA_DIR:root,MC_ROOT:root,instanceDir:()=>root},
      './profiles':{getProfile:()=>({engine:'horizon',mcVersion:'26.3'})},'./errors':{VError:Error},
      './modrinth':{downloadFile:async()=>assert.fail('download requested')}
    })
    await assert.rejects(api.setupHorizon('fresh'),part==='files'?/engine.archive/:/engine.checksum/)
    assert.equal(fs.existsSync(path.join(root,'runtimes/visual-assets-26.3-v0.2.97')),false)
    if (fs.existsSync(path.join(root,'runtimes')))
      assert.ok(fs.readdirSync(path.join(root,'runtimes')).every(x=>!x.startsWith('.visual-prepare-')))
  }
})

test('setup retains a diagnostic log and exposes unexpected failure details', async t => {
 const root=temp(t); class TestError extends Error {constructor(key,vars){super(key);this.key=key;this.vars=vars}}
 bundleForTest(root,{manifest_sha1:'a'.repeat(40)})
 const api=load('horizon.ts',{
  electron:{app:{getAppPath:()=>root}},'./paths':{DATA_DIR:root,MC_ROOT:root,instanceDir:()=>root},
  './profiles':{getProfile:()=>({engine:'horizon',mcVersion:'26.3'})},'./errors':{VError:TestError},
  './modrinth':{downloadFile:async()=>{throw Error('fixture connection closed')}}
 });
 await assert.rejects(api.setupHorizon('test'),err=>err.key==='engine.prepareDetail'&&err.vars.detail==='fixture connection closed');
 assert.match(fs.readFileSync(path.join(root,'rust-setup.log'),'utf8'),/fixture connection closed/);
});

test('Windows Java runtime is only installed after the archive is extracted', { skip: process.platform !== 'win32' }, async t => {
  const root = temp(t);
  const fakeFs = {
    ...fs,
    existsSync: file => !String(file).startsWith('C:\\Program Files\\') && fs.existsSync(file)
  };
  const archive = new Zip();
  archive.addFile('jre-25.0.1/bin/java.exe', Buffer.from('runtime fixture'));
  archive.addFile('jre-25.0.1/lib/modules', Buffer.from('modules fixture'));
  const statuses = [];
  const api = load('launch.ts', {
    './visual-runtime': { visualRuntimeArgs: () => [] },
    './skin-pack': { prepareJavaSkin() {} }, './local-skin': { currentSkin: () => null },
    fs: fakeFs, electron: {}, './paths': { DATA_DIR: root },
    './auth': {}, './profiles': {}, './fabric': {}, './neoforge': {}, './worlds': {},
    './repair': {}, './horizon': {}, './errors': { VError: Error },
    './modrinth': { downloadFile: async (_url, dest) => archive.writeZip(dest) }
  });
  const executable = await api.ensureJava(25, key => statuses.push(key));
  assert.match(executable, /jre-25.*java\.exe$/);
  assert.equal(fs.readFileSync(path.resolve(path.dirname(executable), '../lib/modules'), 'utf8'), 'modules fixture');
  assert.deepEqual(fs.readdirSync(path.join(root, 'java')), [path.basename(path.dirname(path.dirname(executable)))]);
  assert.deepEqual(statuses, ['launch.javaDownload', 'launch.javaExtract']);
});

test('Rust mod import uses the in-game folder and refuses collisions and Java mods', t => {
  const root = temp(t);
  const api = load('horizon.ts', {
    electron: { app: {} },
    './paths': { DATA_DIR: root, MC_ROOT: root, instanceDir: () => root },
    './profiles': { getProfile: id => id === 'rust' ? { engine: 'horizon', mcVersion: '26.3' } : { engine: 'java' } },
    './modrinth': {}, './errors': { VError: Error }
  });
  const source = path.join(root, 'test.hmod');
  const zip = new Zip();
  zip.addFile('horizon-mod.toml', Buffer.from('id = "fixture"'));
  zip.writeZip(source);
  assert.equal(api.importRustMod('rust', source), 'test.hmod');
  assert.deepEqual(Array.from(api.listRustMods('rust')), ['test.hmod']);
  assert.deepEqual(fs.readFileSync(path.join(root, 'horizon', 'horizon-mods', 'test.hmod')), fs.readFileSync(source));
  assert.throws(() => api.importRustMod('rust', source), /engine.modExists/);
  assert.throws(() => api.importRustMod('rust', path.join(root, 'wrong.jar')), /engine.invalidMod/);
  assert.throws(() => api.importRustMod('java', source), /engine.invalid/);
});

test('launcher ready never provisions profiles and retains only manual download APIs', async () => {
  const requests = []
  const handlers = new Map()
  class Window {
    webContents = { on() {}, setWindowOpenHandler() {}, isLoading: () => false, send(name) { requests.push(name) } }
    once() {}
    loadFile() {}
    loadURL() {}
  }
  const app = { isPackaged: false, whenReady: async () => {}, on() {}, getAppPath: () => __dirname }
  load('index.ts', {
    electron: { app, BrowserWindow: Window, ipcMain: { on() {}, handle: (name, fn) => handlers.set(name, fn) } },
    './paths': { ensureDirs() {} }, './profiles': {}, './modrinth': {}, './auth': { getActiveAccount:()=>null },
    './friend-hub': { FriendHub:class { activate(a){assert.equal(a,null)} shutdown(){} } }, './visual-runtime': {},
    './horizon': {}, './shaders': {}, './rust-catalog': {}, './panorama': {}, './worlds': {}, './launcher-look': {},
    './launch': { setInstanceListener() {} }, './client-preferences': {}, './game-tools': {},
    './native-copy': {}, './cosmetics': { mitgelieferteCapes() {} }, './settings': {}, './errors': {},
    './updater': { checkForUpdate: () => ({}), checkGithub: async () => ({}), setUpdateProgressListener() {} },
    './discord': { initDiscord() {} }
  }, { __dirname })
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(handlers.has('friends:get') && handlers.has('friends:act'))
  assert.deepEqual(requests, [])
  for (const id of ['profiles:copyNative', 'horizon:blood', 'mods:install', 'mods:importMrpack', 'horizon:downloadMod', 'launch:start', 'update:check', 'game-tools:get', 'game-tools:save']) assert.ok(handlers.has(id), id)
  for (const id of ['game-tools:pick', 'pack:install', 'visuals:install', 'perf:apply']) assert.ok(!handlers.has(id), id)
  assert.deepEqual(require('../package.json').build.files.filter(pattern => pattern.endsWith('.jar')), ['build/java-runtime/1.21.*.jar'])
})

test('five Java loaders leave empty, existing and disabled mod files alone even with old auto flags', async t => {
  const root = temp(t)
  const launches = [], requests = []
  class Client extends EventEmitter { async launch(args) { launches.push(args); return {} } }
  const fail = (...args) => { requests.push(args); throw Error('unrequested download') }
  const version = '1.21.11'
  const dir = path.join(root, 'versions', version)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, version + '.json'), JSON.stringify({ javaVersion: { majorVersion: 21 } }))
  fs.mkdirSync(path.join(root, 'forge-installers'))
  fs.writeFileSync(path.join(root, 'forge-installers', 'forge-1.21.11-42-installer.jar'), 'fixture')
  const profile = { id: 'old', name: 'World', autoVisuals: true, ramGb: 4, javaPath: process.execPath, forgeVersion: '42', mcVersion: version, mods: [] }
  const api = load('launch.ts', {
    './visual-runtime': { visualRuntimeArgs: p => p.loader==='fabric'?['-Dfabric.addMods=visual']:[] },
    './skin-pack': { prepareJavaSkin() {} }, './local-skin': { currentSkin: () => null },
    'minecraft-launcher-core': { Client }, './paths': { DATA_DIR: root, MC_ROOT: root, instanceDir: () => path.join(root, profile.loader) },
    './profiles': { getProfile: () => profile, touchLastPlayed() {} },
    './auth': { getActiveAccount: () => null, mclcAuth: async () => ({}) }, './modrinth': { downloadFile: fail, installMod: fail },
    './fabric': { ensureFabric: async () => 'fabric', ensureQuilt: async () => 'quilt' },
    './neoforge': { ensureNeoForge: async () => 'neoforge', neoforgeJvmArgs: () => [] },
    './errors': { VError: Error }, './horizon': {}, './repair': { entferneKaputteJars: () => [] },
    './worlds': load('worlds.ts', {})
  }, { fetch: fail })
  const win = { isDestroyed: () => false, webContents: { send() {} } }
  for (const loader of ['fabric', 'quilt', 'neoforge', 'forge', 'vanilla']) {
    profile.loader = loader
    const mods = path.join(root, loader, 'mods')
    const look = path.join(root,'Стили проекта')
    await api.launchProfile(win, profile.id, 'en',undefined,undefined,look)
    const opt = launches.at(-1).customArgs?.find(s => s.startsWith('-Dvisual.lookDir64='))
    if (loader === 'fabric') {
      assert.match(opt,/^-Dvisual\.lookDir64=[A-Za-z0-9_-]+$/)
      assert.equal(Buffer.from(opt.split('=')[1],'base64url').toString(),look)
    } else assert.equal(opt,undefined)
    assert.ok(!fs.existsSync(mods) || fs.readdirSync(mods).length === 0)
    fs.mkdirSync(mods, { recursive: true })
    const keep = ['visuals-fabric.jar', 'visual-branding.jar.disabled', 'fabric-api.jar.disabled', 'custom.jar']
    for (const file of keep) fs.writeFileSync(path.join(mods, file), 'unchanged')
    await api.launchProfile(win, profile.id, 'ru')
    assert.deepEqual(fs.readdirSync(mods).sort(), keep.sort())
    for (const file of keep) assert.equal(fs.readFileSync(path.join(mods, file), 'utf8'), 'unchanged')
  }
  assert.equal(launches.length, 10)
  assert.deepEqual(requests, [])
})

test('Launch uses the chosen outfit for offline Java and Rust only, with the original login UUID', async t => {
  const root = temp(t)
  const version = '1.21.11'
  const dir = path.join(root,'versions',version)
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,version+'.json'),JSON.stringify({javaVersion:{majorVersion:21}}))
  const profile = { id:'test', loader:'vanilla', engine:'java', mcVersion:version, ramGb:4, javaPath:process.execPath, mods:[] }
  const offline = { id:'one', type:'offline' }
  const login = { uuid:'00000000-0000-0000-0000-00000000000f' }
  const skin = {name:'Selected', variant:'slim'}
  let account = offline
  const java = [], rust = [], launches = []
  class Client extends EventEmitter { async launch(args) { launches.push(args); return {} } }
  const api = load('launch.ts', {
    './visual-runtime': { visualRuntimeArgs: () => [] },
    './skin-pack': {prepareJavaSkin(...args) {java.push(args)}},
    './local-skin': {currentSkin:a=>a===offline?skin:null, skinForModel:(f,model)=>{
      assert.equal(f,skin)
      assert.equal(model,'slim')
      return Buffer.from('fixture')
    }},
    './paths': {DATA_DIR:root,MC_ROOT:root,instanceDir:()=>root},
    './profiles': {getProfile:()=>profile,touchLastPlayed(){}},
    './auth': {getActiveAccount:()=>account,mclcAuth:async()=>login},
    './horizon': {playHorizon:async(id,status,onStarted,lang,data)=>{rust.push(data);onStarted()}},
    './repair': {entferneKaputteJars:()=>[]},
    './errors': {VError:Error},'./fabric':{},'./neoforge':{},'./modrinth':{},'./worlds':{},
    'minecraft-launcher-core': { Client }
  })
  const win = {isDestroyed:()=>false,webContents:{send(){}}}
  for (const a of [offline,{type:'microsoft',id:'two'}]) {
    account = a
    for (const engine of ['java','horizon']) {
      profile.engine = engine
      await api.launchProfile(win,profile.id,'de')
    }
  }
  assert.deepEqual(java,[[root,version,login.uuid,skin],[root,version,login.uuid,null]])
  assert.deepEqual(rust,['slim:Zml4dHVyZQ==',undefined])
  assert.equal(launches.length,2)
  for(const args of launches) assert.equal(args.authorization,login)
  assert.equal(fs.existsSync(path.join(root,'mods')),false)
})

test('explicit installation retrieves only selected file and reports other requirements', async t => {
  const root = temp(t)
  const profile = { loader: 'fabric', mcVersion: '1.21.11', mods: [] }
  const fetched = []
  const api = load('modrinth.ts', {
    './paths': { instanceDir: () => root },
    './profiles': { getProfile: () => profile, updateMods: (_, mods) => { profile.mods = mods } },
    './errors': { VError: Error }
  }, {
    AbortController, setTimeout, clearTimeout, fetch: async url => {
      fetched.push(url)
      if (url === 'https://example.invalid/selected.jar') return new Response('selected')
      if (url.includes('/version?')) return Response.json([{
        id: '1', files: [{ url: 'https://example.invalid/selected.jar', filename: 'selected.jar', primary: true }],
        dependencies: [{ project_id: 'dependency', dependency_type: 'required' }, { project_id: 'other', dependency_type: 'optional' }]
      }])
      return Response.json({ title: 'Selected' })
    }
  })
  const result = await api.installMod('old', 'selected')
  assert.equal(fetched.length, 3)
  assert.deepEqual([...result.missingDependencies], ['dependency'])
  assert.deepEqual(fs.readdirSync(path.join(root, 'mods')), ['selected.jar'])
  assert.equal(profile.mods.length, 1)
})

function managedContentFixture(t) {
  const root = temp(t)
  const mods = path.join(root, 'mods')
  fs.mkdirSync(mods)
  const record = (projectId, fileName, kind = 'mod') =>
    ({ name: projectId, projectId, fileName, kind, versionId: 'old' })
  const profile = { id: 'legacy', autoVisuals: true, loader: 'fabric', mcVersion: '1.21.11', mods: [
    record('removed', 'removed.jar'), record('disabled', 'off.jar'),
    record('alias', 'kept.jar'), record('kept', 'kept.jar'),
    record('other-kind', 'kept.jar', 'shader')
  ] }
  for (const file of ['kept.jar', 'off.jar.disabled', 'manual.jar']) fs.writeFileSync(path.join(mods, file), 'existing')
  const calls = []
  const hooks = {}
  const api = load('modrinth.ts', {
    './paths': { instanceDir: () => root },
    './profiles': { getProfile: () => profile, updateMods: (_, items) => { profile.mods = items } },
    './errors': { VError: Error }
  }, {
    AbortController, setTimeout, clearTimeout, fetch: async url => {
      calls.push(url)
      if (url.includes('/version?')) return Response.json([{
        id: 'new', version_number: '2', files: [{ url: 'https://example.invalid/new.jar', filename: 'new.jar', primary: true }],
        dependencies: ['disabled', 'removed'].map(project_id => ({ dependency_type: 'required', project_id }))
      }])
      if (url === 'https://example.invalid/new.jar') {
        hooks.download?.()
        return new Response('fresh')
      }
      hooks.metadata?.()
      return Response.json({ title: 'selected file' })
    }
  })
  return { api, mods, profile, calls, hooks, list: () => fs.readdirSync(mods).sort() }
}

test('legacy entries never count as installed unless the file exists, and checking updates only visits active files once', async t => {
  const { api, calls, list, profile } = managedContentFixture(t)
  const before = JSON.stringify(profile)
  const rows = api.listInstalledContent('legacy')
  assert.equal(rows.length, 3)
  assert.deepEqual([...rows.find(x => x.fileName === 'kept.jar').projectIds], ['alias', 'kept'])
  assert.equal(rows.find(x => x.fileName === 'off.jar.disabled').enabled, false)
  assert.equal(rows.find(x => x.fileName === 'manual.jar').projectId, undefined)
  assert.equal(calls.length, 0)
  const matches = await api.checkUpdates('legacy')
  assert.equal(matches.length, 1)
  assert.equal(matches[0].projectId, 'kept')
  assert.equal(calls.length, 1)
  assert.match(calls[0], /\/project\/kept\/version\?/)
  assert.equal(JSON.stringify(profile), before)
  assert.deepEqual(list(), ['kept.jar', 'manual.jar', 'off.jar.disabled'])
})

test('repair cannot request missing, disabled, manually added or mismatched files', async t => {
  const { api, calls, list } = managedContentFixture(t)
  for (const [id, file] of [['removed','removed.jar'], ['disabled','off.jar'], ['disabled','off.jar.disabled'],
    ['manual','manual.jar'], ['removed','kept.jar'], ['other-kind','kept.jar']]) {
    await assert.rejects(api.installMod('legacy', id, 'mod', file), /error.contentChanged/)
  }
  assert.equal(calls.length, 0)
  assert.deepEqual(list(), ['kept.jar', 'manual.jar', 'off.jar.disabled'])
})

test('repair only downloads the selected active file and reports dependencies without adding them', async t => {
  const { api, calls, list, mods } = managedContentFixture(t)
  const result = await api.installMod('legacy', 'kept', 'mod', 'kept.jar')
  assert.deepEqual([...result.missingDependencies], ['disabled', 'removed'])
  assert.equal(calls.length, 3)
  assert.deepEqual(list(), ['manual.jar', 'new.jar', 'off.jar.disabled'])
  assert.equal(fs.readFileSync(path.join(mods, 'new.jar'), 'utf8'), 'fresh')
  assert.equal(fs.readFileSync(path.join(mods, 'off.jar.disabled'), 'utf8'), 'existing')
})

test('a removal before transfer or a toggle during transfer wins over a repair', async t => {
  for (const phase of ['metadata', 'download']) {
    const { api, mods, calls, hooks, list } = managedContentFixture(t)
    const source = path.join(mods, 'kept.jar')
    hooks[phase] = () => phase === 'metadata' ? fs.unlinkSync(source) : fs.renameSync(source, source + '.disabled')
    await assert.rejects(api.installMod('legacy', 'kept', 'mod', 'kept.jar'), /error.contentChanged/)
    assert.equal(calls.filter(url => url.endsWith('.jar')).length, phase === 'metadata' ? 0 : 1)
    assert.deepEqual(list(), phase === 'metadata' ? ['manual.jar', 'off.jar.disabled'] :
      ['kept.jar.disabled', 'manual.jar', 'off.jar.disabled'])
  }
})

test('disabled files are removed by their actual filename and aliases stay scoped to the correct folder', t => {
  const { api, profile, list } = managedContentFixture(t)
  api.removeContentFile('legacy', 'mod', 'off.jar.disabled')
  api.removeContentFile('legacy', 'mod', 'kept.jar')
  assert.deepEqual(list(), ['manual.jar'])
  assert.deepEqual(profile.mods.map(mod => mod.projectId), ['removed', 'other-kind'])
})

test('updating a Java mod replaces the active jar only after a successful download', async t => {
  const root = temp(t);
  const modsDir = path.join(root, 'mods');
  fs.mkdirSync(modsDir);
  fs.writeFileSync(path.join(modsDir, 'old.jar'), 'old');
  const profile = { loader: 'fabric', mcVersion: '1.21.11', mods: [{ projectId: 'demo', fileName: 'old.jar', kind: 'mod' }] };
  let failed = true;
  const api = load('modrinth.ts', {
    './paths': { instanceDir: () => root },
    './profiles': { getProfile: () => profile, updateMods: (_, mods) => { profile.mods = mods } },
    './errors': { VError: Error }
  }, {
    AbortController, setTimeout, clearTimeout, fetch: async url => {
      if (url === 'https://example.invalid/new.jar') return new Response('new', { status: failed ? 503 : 200 });
      if (url.includes('/version?')) return Response.json([{ id: 'v2', files: [{ filename: 'new.jar', primary: true, url: 'https://example.invalid/new.jar' }] }]);
      return Response.json({ title: 'Demo' });
    }
  });
  await assert.rejects(api.installMod('java', 'demo'), /error.download/);
  assert.deepEqual(fs.readdirSync(modsDir), ['old.jar']);
  failed = false;
  await api.installMod('java', 'demo');
  assert.deepEqual(fs.readdirSync(modsDir), ['new.jar']);
  assert.equal(profile.mods[0].fileName, 'new.jar');
  const backups = path.join(root, 'content-backups');
  assert.equal(fs.readFileSync(path.join(backups, fs.readdirSync(backups)[0], 'old.jar'), 'utf8'), 'old');
});

test('classic shader ZIP transfers both ways without overwriting or copying invalid archives', async t => {
  const root = temp(t);
  const profiles = { java: { engine: 'java' }, rust: { engine: 'horizon' } };
  const api = load('shaders.ts', {
    './profiles': { getProfile: id => profiles[id] },
    './paths': { instanceDir: id => path.join(root, id) },
    './errors': { VError: Error }
  });
  const java = path.join(root, 'java', 'shaderpacks');
  const rust = path.join(root, 'rust', 'horizon', 'shaderpacks');
  fs.mkdirSync(java, { recursive: true });
  const archive = new Zip();
  archive.addFile('shaders/final.fsh', Buffer.from('void main() {}'));
  archive.writeZip(path.join(java, 'classic.zip'));
  assert.deepEqual(Array.from(await api.listShaderZips('java')), ['classic.zip']);
  assert.deepEqual(Array.from(await api.listShaderZips('rust')), []);
  await api.copyShaderZip('java', 'rust', 'classic.zip');
  assert.deepEqual(fs.readFileSync(path.join(rust, 'classic.zip')), fs.readFileSync(path.join(java, 'classic.zip')));
  await assert.rejects(api.copyShaderZip('rust', 'java', 'classic.zip'), /shaderShare.exists/);
  await assert.rejects(api.copyShaderZip('java', 'rust', '../classic.zip'), /shaderShare.invalid/);
  fs.renameSync(path.join(rust, 'classic.zip'), path.join(rust, 'other.zip'));
  await api.copyShaderZip('rust', 'java', 'other.zip');
  fs.writeFileSync(path.join(rust, 'broken.zip'), 'not a ZIP');
  await assert.rejects(api.copyShaderZip('rust', 'java', 'broken.zip'), /shaderShare.invalid/);
  assert.deepEqual(Array.from(await api.listShaderZips('java')), ['classic.zip', 'other.zip']);
});

test('Rust catalog selects compatible non-revoked releases and verifies downloads', async t => {
  const root = temp(t);
  const crypto = require('node:crypto');
  const bytes = Buffer.from('verified catalog fixture');
  const hash = crypto.createHash('sha256').update(bytes).digest('hex');
  const file = { name: 'example.hmod', size: bytes.length, sha256: hash, url: 'https://github.com/horizon-rust/horizon-mods/releases/download/example/example.hmod' };
  const version = { version: '1.0', api: '0.1', game: '26.3', file };
  const index = { schema: 1, revoked: [{ sha256: 'b'.repeat(64) }], projects: [
    { id: 'example', name: 'Example', kind: 'mod', versions: [{ ...version, file: { ...file, sha256: 'b'.repeat(64) } }, version] },
    { id: 'projecte', name: 'ProjectE content', kind: 'mod', versions: [version] },
    { id: 'engine', name: 'Native build', kind: 'native-mod', versions: [version] },
    { id: 'shader', name: 'New shader', kind: 'shader', versions: [{ ...version, file: { ...file, name: 'example.hshader' } }] }
  ] };
  let valid = false;
  const api = load('rust-catalog.ts', { './horizon': { rustModsDirectory: () => root }, './errors': { VError: Error } }, {
    AbortSignal, fetch: async url => url.endsWith('index.json') ? Response.json(index) : new Response(valid ? bytes : Buffer.alloc(bytes.length))
  });
  const { entries } = await api.listRustCatalog('test');
  assert.equal(entries.find(x => x.id === 'registry:example').downloadable, true);
  assert.equal(entries.find(x => x.id === 'registry:projecte').downloadable, false);
  assert.equal(entries.find(x => x.id === 'registry:engine').downloadable, false);
  assert.equal(entries.find(x => x.id === 'registry:shader').downloadable, false);
  await assert.rejects(api.downloadRustCatalogEntry('test', 'registry:engine'), /rustCatalog.unsupported/);
  await assert.rejects(api.downloadRustCatalogEntry('test', 'registry:example'), /rustCatalog.checksum/);
  assert.deepEqual(fs.readdirSync(root), []);
  valid = true;
  assert.equal(await api.downloadRustCatalogEntry('test', 'registry:example'), 'example.hmod');
  assert.deepEqual(fs.readFileSync(path.join(root, 'example.hmod')), bytes);
});
