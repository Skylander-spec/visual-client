// Launcher's on-disk contract with both games. Never use a real profile here.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const ts = require('typescript')

function load(name, deps = {}) {
  const src = fs.readFileSync(path.resolve(__dirname, '../src', name + '.ts'), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true
  }}).outputText
  const exports = {}
  new Function('exports', 'require', js)(exports, id => deps[id] ?? require(id))
  return exports
}

const palette = load('shared/launcher-look')
const scenesDir = path.resolve(__dirname, '../src/renderer/public/launcher-look')
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'Visual Design Тест '))
  t.after(() => fs.rmSync(root, { force: true, recursive: true }))
  const api = load('main/launcher-look', { './paths': { DATA_DIR: root }, '../shared/launcher-look': palette })
  const dir = path.join(root, 'launcher-look')
  const read = () => JSON.parse(fs.readFileSync(path.join(dir, 'appearance.json'), 'utf8'))
  return { root, dir, read, prepare: prefs => api.prepareLauncherLook(prefs, scenesDir) }
}

test('all launcher accents can change while the game keeps its own switch', async t => {
  const { dir, read, prepare } = fixture(t)
  assert.equal(await prepare(), dir)
  const toggle = path.join(dir, 'enabled.txt')
  assert.equal(fs.existsSync(toggle), false)
  fs.writeFileSync(toggle, '1')
  for (const [accent, base, bright] of palette.accents) {
    await prepare({ accent, scene: 'village', motion: false })
    assert.deepEqual(read(), {
      accent: parseInt(base.slice(1),16), bright: parseInt(bright.slice(1),16), scene: 'village', motion: false
    })
    assert.equal(fs.readFileSync(toggle, 'utf8'), '1')
  }
  fs.writeFileSync(toggle,'0')
  await prepare({ accent: 'teal', scene: 'panorama', motion: true })
  assert.equal(read().scene, 'panorama')
  assert.equal(read().motion, true)
  assert.equal(fs.readFileSync(toggle, 'utf8'), '0')
})

test('bundled scenes work before the renderer has painted, including the panorama fallback', async t => {
  const { dir, prepare } = fixture(t)
  for (const scene of ['sunset', 'village', 'sakura', 'panorama']) {
    await prepare({ accent: 'teal', scene, motion: true })
    const actual = fs.readFileSync(path.join(dir, scene + '.png'))
    const picture = scene === 'panorama' ? 'sakura' : scene
    assert.ok(actual.equals(fs.readFileSync(path.join(scenesDir, picture + '.png'))))
    assert.equal(actual.readUInt32BE(16), 1440)
    assert.equal(actual.readUInt32BE(20), 810)
  }
})

test('fixed output names, bounded dimensions and only complete snapshots', async t => {
  const { root, dir, read, prepare } = fixture(t)
  const png = Buffer.alloc(40)
  Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(png)
  png.writeUInt32BE(1440,16)
  png.writeUInt32BE(810,20)
  const prefs = { accent: 'red', scene: 'sunset', motion: true, png: new Uint8Array(png) }
  await prepare(prefs)
  const file = path.join(dir, 'sunset.png')
  const bundled = fs.readFileSync(path.join(scenesDir, 'sunset.png'))
  assert.ok(fs.readFileSync(file).equals(bundled))
  const strip = Buffer.from(png)
  strip.writeUInt32BE(3840,16)
  await prepare({ ...prefs, png: strip })
  assert.ok(fs.readFileSync(file).equals(bundled))
  await prepare({ ...prefs, scene: 'panorama', png: strip })
  assert.deepEqual(fs.readFileSync(path.join(dir, 'panorama.png')), strip)
  const bad = Buffer.from(png)
  bad.writeUInt32BE(90000,20)
  await prepare({ ...prefs, scene: 'panorama', png: bad })
  await prepare({ ...prefs, scene: 'panorama', png: undefined })
  assert.deepEqual(fs.readFileSync(path.join(dir, 'panorama.png')), strip)
  await prepare({ ...prefs, accent: 'secret', scene: '../bad', png: new Uint8Array(8) })
  assert.equal(fs.existsSync(path.join(root,'bad.png')), false)
  assert.deepEqual(read(), { accent: 0xad82ff, bright: 0xd2b7ff, scene: 'sakura', motion: true })
  await Promise.all(['village','sakura','sunset','panorama'].map(scene => prepare({ ...prefs, scene })))
  assert.equal(read().accent, 0xef4444)
  assert.equal(fs.readdirSync(dir).filter(f => f.endsWith('.tmp')).length, 0)
})

test('unwritable theme directory never prevents the Play action', async t => {
  const { dir, prepare } = fixture(t)
  fs.writeFileSync(dir, 'not a directory')
  await prepare({ accent: 'teal', scene: 'village', motion: true })
  assert.equal(fs.readFileSync(dir, 'utf8'), 'not a directory')
})
