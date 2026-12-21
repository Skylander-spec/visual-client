// Release gate for every platform. Reads the packaged files without launching a game.
const assert = require('node:assert/strict')
const path = require('node:path')
const crypto = require('node:crypto')
const asar = require('@electron/asar')
const expectedVersion = require('../package.json').version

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
  const main = read(pkg.main).toString('utf8')
  const preload = read('out/preload/index.js').toString('utf8')
  for (const script of [main,preload]) {
    assert.doesNotMatch(script, /\brequire\(["']\.{1,2}\//, 'local modules in the main and preload bundles must be statically linked')
    assert.doesNotMatch(script, /modcheck:|pack:install|perf:apply|visuals:install|oneconfig|visuals-fabric-/i)
    for (const channel of ['mods:install','update:check','update:apply','worlds:list','launch:start',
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
  for (const resource of ['build/icon.png','build/visual.ico','out/renderer/index.html','out/renderer/licenses/HORIZON-LICENSE.txt']) assert.ok(read(resource).length)
  const rust = ['darwin-arm64','win32-x64'].includes(platform)
  if (rust) {
    const binary = read('build/rust/visual-client' + (platform === 'win32-x64' ? '.exe' : ''))
    const manifest = JSON.parse(read('build/rust/build.json'))
    assert.equal(manifest.feature,'visual-client')
    // Optimized string comparisons may be divided across machine words.
    // These runtime messages and storage names stay intact. The game smoke
    // test exercises visual-status and both shortcuts through the actual binary.
    for (const marker of ['Visual: cannot read the launcher session', 'visual-tools.json', 'visual-markers', 'visual-scene.txt']) {
      assert.ok(binary.includes(marker), 'Rust executable missing ' + marker)
    }
    assert.ok(binary.includes('VISUAL_LOCAL_SKIN'), 'Rust executable does not include visual-skin.patch')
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
