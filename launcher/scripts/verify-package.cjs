// Release gate for every platform. Reads the packaged files without launching a game.
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const crypto = require('node:crypto')
const asar = require('@electron/asar')
const AdmZip = require('adm-zip')
const expectedVersion = require('../package.json').version
const identity = require('../package.json').build

function verifyRustWindowsImage(image, ico, name) {
  for (const text of [identity.productName, expectedVersion, name + '.exe']) {
    assert.ok(image.includes(Buffer.from(text, 'utf16le')), name + ' missing Windows property ' + text)
  }
  const count = ico.readUInt16LE(4)
  assert.ok(count > 0)
  for (let i = 0; i < count; i++) {
    const entry = 6 + 16 * i
    const start = ico.readUInt32LE(entry + 12)
    const size = ico.readUInt32LE(entry + 8)
    assert.ok(size && start + size <= ico.length && image.includes(ico.subarray(start, start + size)),
      name + ' missing Visual icon size #' + (i + 1))
  }
}

function verifyPackage(file, platform) {
  const read = item => asar.extractFile(file, path.join(...item.split('/')))
  const files = asar.listPackage(file).map(f => f.replaceAll('\\','/').replace(/^\//,''))
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.version, expectedVersion)
  assert.equal(pkg.main,'out/main/index.js')
  assert.ok(['win32-x64','darwin-arm64','darwin-x64','linux-x64'].includes(platform))
  const {versions,validate}=require('./stage-visual-runtime.cjs')
  const manifest=JSON.parse(read('build/java-runtime/manifest.json'))
  const allowed=new Set(versions.map(v=>'build/java-runtime/'+v+'.jar'))
  for (const v of versions) {
    const bytes=read('build/java-runtime/'+v+'.jar')
    assert.deepEqual(validate(bytes,v),manifest[v], 'built-in Java runtime '+v)
  }
  const forbidden = files.filter(f => (/\.(jar|hmod|mrpack)$/i.test(f) && !allowed.has(f)) || /(^|\/)(__preview|\.env|profiles\.json|accounts?\.json|horizon-mod\.toml)(\/|$)/i.test(f))
  assert.deepEqual(forbidden, [], 'Unrelated mod files, previews and private data do not belong in the launcher')
  const friends = JSON.parse(read('build/friends/manifest.json'))
  const transport = read('build/friends/visual-friends'+(platform.startsWith('win32-')?'.exe':''))
  assert.equal(friends.platform,platform)
  assert.equal(friends.protocol,1)
  assert.equal(crypto.createHash('sha256').update(transport).digest('hex'),friends.sha256)
  assert.ok(!files.some(f=>/(^|\/)friend-hub\/|\.vault$/i.test(f)), 'Private friends data must stay local')
  const main = read(pkg.main).toString('utf8')
  for(const marker of ['launcher-look','appearance.json','-Dvisual.lookDir64=','VISUAL_LOOK_DIR'])assert.ok(main.includes(marker), 'Missing game look configuration '+marker)
  const preload = read('out/preload/index.js').toString('utf8')
  for (const script of [main,preload]) {
    assert.doesNotMatch(script, /\brequire\(["']\.{1,2}\//, 'local modules in the main and preload bundles must be statically linked')
    assert.doesNotMatch(script, /modcheck:|pack:install|perf:apply|visuals:install|oneconfig|visuals-fabric-/i)
    for (const channel of ['friends:get','friends:enable','friends:act','friends:changed','mods:install','update:check','update:apply','worlds:list','launch:start',
      'game-tools:get','game-tools:save','skins:local','skins:select','skins:save','skins:export','skins:apply','capes:setActive']) {
      assert.ok(script.includes(channel), 'missing IPC channel '+channel)
    }
  }
  assert.ok(main.includes('Visual-Local-Skin.zip') && main.includes('VISUAL_LOCAL_SKIN'), 'missing local skin support')
  assert.ok(files.some(f=>/^out\/renderer\/assets\/ClientCosmetics-.*\.js$/.test(f)), 'missing cosmetic shop')
  assert.ok(main.includes('Skylander-spec/visual-client'))
  assert.doesNotMatch(main, /visual-client-update\.cmd|\bping(?:\.exe)?\s+[-/]n\s+\d/i)
  assert.ok(main.includes('VISUAL_UPDATE_PLAN') && main.includes('UPDATE_TIMEOUT'), 'missing Windows updater')
  assert.ok(files.some(f=>/^out\/renderer\/assets\/sakura-.*\.png$/.test(f)))
  assert.ok(files.some(f => /^out\/renderer\/assets\/launcherPanorama\.worker-.*\.js$/.test(f)), 'missing panorama worker')
  for (const scene of ['sakura', 'sunset', 'village']) {
    const bytes = read('out/renderer/launcher-look/' + scene + '.png')
    assert.equal(bytes.readUInt32BE(16), 1440)
    assert.equal(bytes.readUInt32BE(20), 810)
    assert.ok(bytes.equals(fs.readFileSync(path.resolve(__dirname, '../src/renderer/public/launcher-look/' + scene + '.png'))))
  }
  for (const resource of ['build/icon.png','build/visual.ico','out/renderer/index.html','out/renderer/licenses/HORIZON-LICENSE.txt']) assert.ok(read(resource).length)
  const rust = ['darwin-arm64','win32-x64'].includes(platform)
  if (rust) {
    const binary = read('build/rust/visual-client' + (platform === 'win32-x64' ? '.exe' : ''))
    const manifest = JSON.parse(read('build/rust/build.json'))
    assert.equal(manifest.feature,'visual-client')
    const { libraries, revision, version } = require('./blood-revision.cjs')
    const blood = manifest.blood
    assert.equal(blood?.abi,3,'Missing Blood terrain backend')
    assert.equal(blood.version,version)
    assert.equal(blood.platform,platform)
    assert.equal(blood.source,revision(),'Stale Blood sources')
    assert.ok(binary.includes(blood.source),'Executable is missing the current Blood integration')
    assert.ok(binary.includes(blood.sha256),'Game and Blood library have different revisions')
    const terrain=read('build/rust/'+libraries[platform])
    assert.equal(crypto.createHash('sha256').update(terrain).digest('hex'),blood.sha256)
    assert.ok(['visual_blood_version','visual_columns','visual_tiles','visual_requests','visual_depth_order'].every(symbol=>terrain.includes(symbol)))
    assert.ok(read('build/rust/BLOOD-LICENSE.txt').includes('Anomaly'))
    assert.equal(manifest.version, pkg.version)
    assert.equal(manifest.appId, identity.appId)
    assert.equal(manifest.productName, identity.productName)
    assert.doesNotMatch(main, /github\.com\/horizon-rust\/horizon\/releases\/download/)
    const helper = read('build/rust/visual-prepare' + (platform === 'win32-x64' ? '.exe' : ''))
    const data = read('build/rust/visual-exporters.zip')
    assert.equal(crypto.createHash('sha256').update(helper).digest('hex'), manifest.preparation.executable)
    assert.equal(crypto.createHash('sha256').update(data).digest('hex'), manifest.preparation.exporters)
    const exporters = new AdmZip(data)
    const entries = exporters.getEntries().map(e => e.entryName)
    assert.equal(entries.length, 382)
    assert.ok(entries.includes('research-lock.json') && entries.includes('exporters/manifest.json'))
    assert.equal(entries.filter(n => /^exporters\/(client|server)\/dev\/horizonlab\/parity\/[A-Za-z0-9_$]+\.class$/.test(n)).length, 72)
    assert.equal(entries.filter(n => /^mods\/horizon\/src\/test\/java\/dev\/horizonlab\/parity\/[A-Za-z0-9_$]+\.java$/.test(n)).length, 308)
    if (platform === 'win32-x64') {
      const icon = read('build/visual.ico')
      verifyRustWindowsImage(binary, icon, 'visual-client')
      verifyRustWindowsImage(helper, icon, 'visual-prepare')
      assert.ok(binary.includes(identity.appId) && binary.includes('Visual Client taskbar identity verified'))
      assert.ok(main.includes(identity.appId))
    }
    // Optimized string comparisons may be divided across machine words.
    // These runtime messages and storage names stay intact. The game smoke
    // test exercises visual-status and both shortcuts through the actual binary.
    for (const marker of ['Visual: cannot read the launcher session', 'visual-tools.json', 'visual-markers', 'visual-scene.txt','VISUAL_LOOK_DIR','enabled.txt','Launcher-Look']) {
      assert.ok(binary.includes(marker), 'Rust executable missing ' + marker)
    }
    assert.ok(binary.includes('VISUAL_FRIEND_HOST'), 'Missing private Rust world support')
    assert.ok(binary.includes('VISUAL_LOCAL_SKIN'), 'Rust executable does not include visual-skin.patch')
    const multiplayer = crypto.createHash('sha256')
      .update(fs.readFileSync(path.resolve(__dirname, '../../rust-engine/visual-multiplayer.patch'), 'utf8').replace(/\r\n/g, '\n'))
      .digest('hex')
    assert.equal(manifest.multiplayerRevision, multiplayer, 'Mismatched multiplayer revision')
    assert.ok(binary.includes(multiplayer), 'Missing multiplayer revision in executable')
    const motionRevision = crypto.createHash('sha256')
      .update(fs.readFileSync(path.resolve(__dirname, '../../rust-engine/visual-motion.patch'), 'utf8').replace(/\r\n/g, '\n'))
      .digest('hex')
    assert.equal(manifest.motionRevision, motionRevision, 'Mismatched motion revision')
    assert.ok(binary.includes(motionRevision), 'Missing motion revision in executable')
    for (const asset of ['renderer/src/assets/visual-nightfall.png', 'shared/art/visual-motion.bin', 'shared/art/visual-grades.png']) {
      assert.ok(binary.includes(fs.readFileSync(path.resolve(__dirname,'../src',asset))), 'Missing Visual asset '+asset)
    }
    const loading = fs.readFileSync(path.resolve(__dirname, '../../rust-engine/art/visual-loading.png'))
    assert.ok(binary.includes(loading), 'Visual loading art missing from native client')
    for (const stage of ['Gegenstände werden geladen', 'Загрузка предметов']) {
      assert.ok(binary.includes(Buffer.from(stage)), 'Missing loading page translation: '+stage)
    }
    for (const file of ['VisualGoldenHour/sky.wgsl','VisualGoldenHour/post/glow.wgsl',
      'VisualGoldenHour/post/grade.wgsl', 'VisualClearHorizon/clear.wgsl',
      'VisualGoldenHour/horizon-shaders.toml', 'VisualClearHorizon/horizon-shaders.toml']) {
      assert.ok(read('build/rust/shaderpacks/'+file).length, 'Missing bundled shader file: '+file)
    }
    assert.equal(crypto.createHash('sha256').update(binary).digest('hex'),manifest.sha256)
    assert.ok(read('build/rust/UPSTREAM-LICENSE.txt').length)
    assert.equal(binary.readUInt16LE(0),platform === 'win32-x64' ? 0x5a4d : 0xfacf)
  } else {
    assert.ok(!files.some(f=>f.startsWith('build/rust/')), 'Java-only builds must not contain a foreign game executable')
  }
  console.log('Verified Visual Client', pkg.version, platform, files.length, 'entries, verified built-in runtimes and no additional mods')
}
module.exports = verifyPackage
if (require.main === module) verifyPackage(process.argv[2],process.argv[3])
