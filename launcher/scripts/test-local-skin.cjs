// Run real Electron PNG decoding in a private directory. No network, accounts or game install needed.
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const Zip = require('adm-zip')
const ts = require('typescript')

if (!process.versions.electron) {
  require('node:test').test('Offline skins, two accounts, library operations and Java pack lifecycle', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-local-skin-'))
    t.after(() => fs.rmSync(dir, {recursive:true,force:true}))
    const env = {...process.env, VC_SKIN_TEST:dir}
    delete env.ELECTRON_RUN_AS_NODE
    const run = require('node:child_process').spawnSync(require('electron'),[__filename],{
      env,timeout:45000,encoding:'utf8',windowsHide:true
    })
    assert.equal(run.status,0,String(run.error||'')+run.stdout+run.stderr)
    assert.equal(fs.readFileSync(path.join(dir,'passed'),'utf8'),'ok')
  })
} else {
  const {app,nativeImage} = require('electron')
  const dir = process.env.VC_SKIN_TEST
  app.setPath('userData',dir)
  app.disableHardwareAcceleration()
  function load(file,imports={}) {
    const source = fs.readFileSync(path.join(__dirname,'../src',file+'.ts'),'utf8')
    const js = ts.transpileModule(source,{compilerOptions:{
      target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true
    }}).outputText
    const exports = {}
    new Function('module','exports','require','fetch',js)({exports},exports,
      id=>Object.hasOwn(imports,id)?imports[id]:require(id),()=>{throw Error('Network forbidden')})
    return exports
  }
  app.whenReady().then(async()=>{
    const a = {type:'offline',id:'a',name:'TestA'}, b = {...a,id:'b',name:'TestB'}
    const ms = {type:'microsoft',id:'ms',name:'TestM'}
    let account = a
    const input = path.join(dir,'Mein Skin.png'), output = path.join(dir,'export.png')
    const layout = load('shared/skin-layout')
    const imports = {
      electron:{nativeImage,dialog:{
        showOpenDialog:async()=>({filePaths:[input]}),
        showSaveDialog:async()=>({filePath:output})
      }},
      '../shared/skin-layout':layout,
      './auth':{getActiveAccount:()=>account,getMsAccessToken(){throw Error('Login forbidden')}},
      './paths':{DATA_DIR:dir,COSMETICS_DIR:path.join(dir,'cosmetics')},
      './errors':load('main/errors')
    }
    const local = imports['./local-skin'] = load('main/local-skin',imports)
    const api = load('main/cosmetics',imports)
    const {skinSlot,prepareJavaSkin} = load('main/skin-pack',imports)
    function png(width=64,height=64) {
      const buf = Buffer.alloc(width*height*4,255)
      for (let i=0;i<buf.length;i+=4) {buf[i]=i%255;buf[i+1]=24;buf[i+2]=193}
      return nativeImage.createFromBitmap(buf,{width,height}).toPNG()
    }
    const png64 = png(), dataUrl = 'data:image/png;base64,'+png64.toString('base64')
    fs.writeFileSync(input,png(65,64))
    await assert.rejects(api.addSkin(null,''), /error.invalidSkin/)
    fs.writeFileSync(input,Buffer.from('bad PNG'))
    await assert.rejects(api.addSkin(null,''), /error.invalidSkin/)
    fs.writeFileSync(input,png64)
    const first = await api.addSkin(null,'test')
    assert.equal(first.dataUrl,dataUrl)
    const second = api.saveSkin(first.name,dataUrl,'slim')
    assert.equal(second.name,'Mein Skin (2)')
    assert.equal(api.listSkins().find(s=>s.name===second.name).variant,'slim')
    assert.throws(()=>api.saveSkin('X','data:image/png;base64,QQ==','classic'),/error.invalidSkin/)
    assert.throws(()=>api.removeSkin('../Mein Skin'), /error.skinMissing/)
    assert.throws(()=>api.selectSkin('b',first.name,'classic'),/error.accountChanged/)
    assert.throws(()=>api.selectSkin('a',first.name,'unknown'),/error.invalidSkin/)
    await assert.rejects(api.applySkin('a',first.name,'classic'), /error.accountChanged/)
    const skin = api.selectSkin('a',first.name,'classic')
    assert.equal((await api.profileTextures(a)).skin,dataUrl)
    assert.equal(local.currentSkin(b),null)
    account = b
    api.selectSkin('b',second.name,'slim')
    const renamed = api.renameSkin(second.name,'Луна')
    const restored = load('main/local-skin',imports)
    assert.equal(restored.currentSkin(b).name,renamed)
    assert.equal(restored.currentSkin(b).variant,'slim')
    assert.equal(restored.currentSkin(a).name,first.name)
    assert.equal((await api.profileTextures(b)).slim,true)
    assert.equal(api.currentSkin(ms),null)
    account=ms
    assert.throws(()=>api.selectSkin('ms',first.name,'classic'),/error.accountChanged/)
    api.removeSkin(renamed)
    assert.equal(api.currentSkin(b),null)
    assert.equal(api.currentSkin(a).name,first.name)
    assert.equal(await api.exportSkin(null,'Copy',dataUrl),true)
    assert.deepEqual(fs.readFileSync(output),png64)
    assert.deepEqual(fs.readFileSync(input),png64)
    fs.writeFileSync(input,png(64,32))
    const old = await api.addSkin(null,'test')
    account=b
    const legacy = api.selectSkin('b',old.name,'slim')
    assert.equal(legacy.variant,'classic')
    assert.equal(nativeImage.createFromBuffer(local.skinForModel(legacy,'classic')).getSize().height,64)
    assert.equal(api.selectSkin('b',null,'classic'),null)
    const uuid = '00000000-0000-0000-0000-000000000000'
    assert.match(skinSlot(uuid,'1.21.11').file,/player\/slim\/alex\.png$/)
    assert.match(skinSlot(uuid.slice(0,-1)+'f','26.3').file,/player\/wide\/steve\.png$/)
    assert.match(skinSlot('ffffffff000000000000000000000000','1.20.1').file,/wide\/zuri\.png$/)
    assert.match(skinSlot(uuid,'1.8.9').file,/entity\/steve\.png$/)
    const profile = path.join(dir,'profile')
    fs.mkdirSync(profile)
    const options = path.join(profile,'options.txt')
    const packs = path.join(profile,'resourcepacks')
    const pack = path.join(packs,'Visual-Local-Skin.zip')
    const original = 'lang:en_us\r\nresourcePacks:["vanilla","file/user.zip"]\r\nincompatibleResourcePacks:["other"]\r\n'
    fs.writeFileSync(options,original)
    prepareJavaSkin(profile,'1.21.11',uuid,null)
    assert.equal(fs.existsSync(packs),false)
    for (const version of ['1.8.9','1.16.5','1.20.1','1.21.11','26.3']) {
      prepareJavaSkin(profile,version,uuid,skin)
      prepareJavaSkin(profile,version,uuid,skin)
      const zip = new Zip(pack)
      assert.equal(zip.getEntries().length,2)
      const png = zip.readFile(skinSlot(uuid,version).file)
      assert.equal(nativeImage.createFromBuffer(png).getSize().height,64)
      const meta = JSON.parse(zip.readAsText('pack.mcmeta')).pack
      if (['1.21.11','26.3'].includes(version)) assert.ok(meta.min_format && meta.max_format)
      else assert.ok(meta.pack_format)
      const current = fs.readFileSync(options,'utf8')
      assert.equal(current.match(/Visual-Local-Skin/g).length,1)
      assert.ok(current.includes(version==='1.8.9'?'"Visual-Local-Skin.zip"':'"file/Visual-Local-Skin.zip"'))
      assert.equal(fs.existsSync(path.join(profile,'mods')),false)
    }
    prepareJavaSkin(profile,'1.21.11',uuid,null)
    assert.equal(fs.readFileSync(options,'utf8'),original)
    assert.equal(fs.existsSync(pack),false)
    fs.writeFileSync(options,'resourcePacks:wrong')
    assert.throws(()=>prepareJavaSkin(profile,'1.21.11',uuid,skin),/error.skinPack/)
    assert.equal(fs.readFileSync(options,'utf8'),'resourcePacks:wrong')
    fs.writeFileSync(pack,'user file')
    assert.throws(()=>prepareJavaSkin(profile,'1.21.11',uuid,skin),/error.skinPack/)
    prepareJavaSkin(profile,'1.21.11',uuid,null)
    assert.equal(fs.readFileSync(pack,'utf8'),'user file')
    const library = path.join(dir,'skins','local.json')
    const originalLibrary = fs.readFileSync(library)
    fs.writeFileSync(library,'{"broken":')
    assert.equal(local.currentSkin(a),null)
    assert.ok(api.listSkins().some(item=>item.name===first.name))
    assert.throws(()=>api.selectSkin('b',first.name,'classic'),/error.skinLibrary/)
    assert.throws(()=>api.renameSkin(first.name,'New'),/error.skinLibrary/)
    assert.throws(()=>api.removeSkin(first.name),/error.skinLibrary/)
    assert.throws(()=>api.saveSkin('New',dataUrl,'classic'),/error.skinLibrary/)
    assert.equal(fs.readFileSync(library,'utf8'),'{"broken":')
    assert.equal(fs.existsSync(path.join(dir,'skins','New.png')),false)
    fs.writeFileSync(library,originalLibrary)
    assert.equal(local.currentSkin(a).dataUrl,first.dataUrl)
    fs.writeFileSync(path.join(dir,'skins','Offline.PNG'),png64)
    assert.equal(api.selectSkin('b','Offline','classic').dataUrl,first.dataUrl)
    assert.equal(api.saveSkin('Offline',dataUrl,'slim').name,'Offline (2)')
    assert.equal(api.selectSkin('b',first.name,'classic').dataUrl,first.dataUrl)
    const shared = api.renameSkin(first.name,'Shared')
    assert.equal(local.currentSkin(a).name,shared)
    assert.equal(local.currentSkin(b).name,shared)
    api.removeSkin(shared)
    assert.equal(local.currentSkin(a),null)
    assert.equal(local.currentSkin(b),null)
    fs.writeFileSync(path.join(dir,'passed'),'ok')
    app.exit(0)
  }).catch(e=>{console.error(e);app.exit(1)})
}
