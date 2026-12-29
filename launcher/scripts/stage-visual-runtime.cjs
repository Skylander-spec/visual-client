// Stage the first-party Java bridge produced by the ten Fabric builds.
// node scripts/stage-visual-runtime.cjs [path-to-fabricmod-build-libs]
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const Zip = require('adm-zip')
const versions = Array.from({length:10},(_,i)=>'1.21.'+(i+2))
const root = path.join(__dirname,'..')
const sha = data => crypto.createHash('sha256').update(data).digest('hex')
function validate(bytes,version) {
  const zip = new Zip(bytes)
  assert.ok(!zip.getEntries().some(file=>file.entryName.startsWith('dev/visual/qa/')), 'test code in production archive')
  const meta = JSON.parse(zip.readAsText('fabric.mod.json'))
  assert.equal(meta.id,'visualsfabric')
  assert.equal(meta.depends.minecraft,version)
  assert.equal(meta.environment,'client')
  assert.equal(meta.jars.length,1)
  assert.ok(/^META-INF\/jars\/fabric-api-[0-9.]+\+1\.21\.\d+\.jar$/.test(meta.jars[0].file))
  const api = new Zip(zip.readFile(meta.jars[0].file))
  const apiInfo=JSON.parse(api.readAsText('fabric.mod.json'))
  assert.equal(apiInfo.id,'fabric-api')
  assert.ok(apiInfo.version.endsWith('+'+version))
  assert.ok(api.getEntries().some(file=>/LICENSE/i.test(file.entryName)))
  assert.deepEqual(zip.getEntries().filter(entry=>entry.entryName.endsWith('.jar')).map(e=>e.entryName),[meta.jars[0].file])
  const mask=zip.readFile('assets/visualsfabric/textures/gui/visual-triangle.png')
  assert.ok(mask?.readUInt32BE(16)===128 && mask?.readUInt32BE(20)===128,'Motion preview missing from '+version)
  const look = zip.readFile('dev/visual/fabric/ui/LauncherLook.class')
  assert.ok(look?.includes('visual.lookDir64') && look.includes('enabled.txt'), 'Launcher look missing from '+version)
  const mixins = JSON.parse(zip.readAsText('visualsfabric.mixins.json')).client
  for (const name of ['CameraMixin','FriendWorldAccess','StudioNetworkMixin','MenuKeyboardMixin','ZoomFovMixin','VisualMouseMixin','HeldItemRendererMixin','StudioHeadingMixin','StudioPauseMixin','StudioMouseLookMixin','PressableWidgetMixin','LauncherContainerMixin','LauncherContainerTitleMixin','LauncherChatRowsMixin','LauncherChatInputMixin','LauncherLoadingMixin','LauncherTerrainMixin','StudioTextureMixin']) {
    assert.ok(mixins.includes(name))
    assert.ok(zip.getEntry('dev/visual/fabric/mixin/'+name+'.class'))
  }
  // Camera.update changes its first parameter from BlockView to World in 1.21.11.
  // Both versions share one mixin. Capturing the wrong arguments only fails at runtime.
  if (version === '1.21.10' || version === '1.21.11') {
    const camera = zip.readFile('dev/visual/fabric/mixin/CameraMixin.class')
    assert.ok(camera.includes('visualsfabric$adjust') &&
      camera.includes('(Lorg/spongepowered/asm/mixin/injection/callback/CallbackInfo;)V'),
      'Incompatible Camera.update callback in '+version)
  }
  for(const name of ['FriendWorld','StudioEffects','StudioMotion','StudioSettings','ui/StudioCanvas','ui/StudioBasis','ui/VisualQuickMenu','ui/StudioDock','ui/StudioInputScreen','ui/StudioPlayerFace','ui/StudioNear','ui/NearLayout','ui/StudioMotionView','ui/StudioWorldView','mixin/StudioGradeMixin','ui/StudioHat','NavigationData','ui/StudioNavigation','ui/StudioNavDraw','ui/StudioWidgets','ui/VisualTitleScreen']) {
    assert.ok(zip.getEntry('dev/visual/fabric/'+name+'.class'))
  }
  assert.equal(sha(zip.readFile('assets/visualsfabric/textures/gui/visual-studio.png')),
    sha(fs.readFileSync(path.join(root,'src/renderer/src/assets/visual-studio.png'))))
  for (const entry of ['visual-face.png','visual-grades.png','visual-face.json','visual-motion.bin','Manrope-OFL.txt','sounds.json',
      'sounds/crystal.ogg','sounds/bell.ogg','sounds/chime.ogg','sounds/click.ogg','visual-summit.png','visual-modes.png','visual-nightfall.png']) {
    const source=['visual-summit.png','visual-modes.png','visual-nightfall.png'].includes(entry)?'src/renderer/src/assets':'src/shared/art'
    const asset='assets/visualsfabric/'+(entry.endsWith('.png')?'textures/gui/':'')+entry
    assert.ok(zip.getEntry(asset),asset)
    assert.equal(sha(zip.readFile(asset)),sha(fs.readFileSync(path.join(root,source,entry))),asset)
  }
  assert.ok(zip.getEntry('assets/visualsfabric/shaders/post/visual_grade.fsh'))
  for(let mode=1;mode<=4;mode++)for(let level=1;level<=10;level++) {
    const grade=JSON.parse(zip.readAsText('assets/visualsfabric/post_effect/grade/'+(100*mode+level)+'.json'))
    assert.equal(grade.passes.length,2)
    assert.equal(grade.passes[1].output,'minecraft:main')
  }
  assert.deepEqual(JSON.parse(zip.readAsText('assets/visualsfabric/studio-catalog.json')),
    require('../src/shared/studio-catalog.json'))
  for (const lang of ['en_us','de_de','ru_ru']) {
    const messages=JSON.parse(zip.readAsText('assets/visualsfabric/lang/'+lang+'.json'))
    for(const key of ['vc.friends.ready','vc.quick.tryKill','vc.nav.refresh','vc.nav.request','vc.nav.radius','vc.studio.menu','vc.studio.launcherLook','vc.studio.lookError','vc.studio.nextGrade','vc.studio.presets','vc.studio.worldPreview','vc.studio.viewWorld','vc.motion.duo','vc.motion.example','vc.motion.off','vc.motion.enable','vc.motion.sight','vc.motion.still','vc.motion.phoenix','vc.motion.slash','vc.motion.bindings','vc.motion.controls','vc.motion.hud']) assert.ok(messages[key],lang+' '+key)
  }
  return {size:bytes.length,sha256:sha(bytes),version:meta.version,api:apiInfo.version}
}
function stage(input) {
  const target=path.join(root,'build/java-runtime')
  const manifest={}
  fs.mkdirSync(target,{recursive:true})
  const release=fs.readFileSync(path.join(root,'../fabricmod/build.gradle'),'utf8').match(/^version = '([^']+)'/m)[1]
  for (const v of versions) {
    const file=path.join(input,'visuals-fabric-'+v+'-'+release+'.jar')
    const bytes=fs.readFileSync(file)
    manifest[v]=validate(bytes,v)
    assert.equal(manifest[v].version,release)
  }
  for(const v of versions){
    const bytes=fs.readFileSync(path.join(input,'visuals-fabric-'+v+'-'+release+'.jar'))
    assert.equal(sha(bytes),manifest[v].sha256)
    fs.writeFileSync(path.join(target,v+'.jar'),bytes)
  }
  fs.writeFileSync(path.join(target,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
  console.log('Validated and staged',versions.length,'built-in Java clients')
}
module.exports={versions,validate}
if(require.main===module)stage(process.argv[2]||path.join(root,'../fabricmod/build/libs'))
