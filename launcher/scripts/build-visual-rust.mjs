import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { buildBlood } from './build-blood.mjs'
import { stagePreparation } from './stage-rust-preparation.mjs'
const root = path.resolve(import.meta.dirname, '..')
const source = process.env.VISUAL_RUST_SOURCE || path.join(os.homedir(), 'visual-rust-build', 'horizon')
const commit = 'a3acb5f0d2f59d2d5ff21a5aa000809ba1e35e2f'
const layers = ['visual-client.patch', 'visual-skin.patch', 'visual-menu.patch', 'visual-brand.patch', 'visual-prepare.patch', 'visual-loading.patch', 'visual-look.patch', 'visual-friend.patch', 'visual-multiplayer.patch', 'visual-motion.patch', 'visual-blood.patch', 'visual-clarity.patch']
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
function run(bin, args, cwd = source, capture = false) {
  const r = spawnSync(bin, args, { cwd, stdio: capture ? 'pipe' : 'inherit', encoding: 'utf8', shell: false })
  if (r.error || r.status !== 0) throw new Error(`${bin} ${args[0]} failed: ${r.error?.message || r.stderr || r.status}`)
  return r.stdout?.trim()
}
if (!fs.existsSync(source)) {
  fs.mkdirSync(path.dirname(source), { recursive: true })
  run('git', ['clone', '-c', 'core.autocrlf=false', '--depth', '1', '--branch', 'v0.2.97', 'https://github.com/horizon-rust/horizon.git', source], path.dirname(source))
}
if (run('git', ['rev-parse', 'HEAD'], source, true) !== commit) throw new Error('Unexpected source revision; preserving checkout')
// Later patches change earlier hunks. Check the stack backwards on a scratch copy,
// never reverse patches on a developer's checkout. Preflight every missing layer.
const check = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-rust-check-'))
try {
  // The same patch stack must work on Windows and Unix checkouts. Git for
  // Windows may have converted individual patch files to CRLF on checkout.
  const patches = layers.map(name => {
    const patch = path.join(check, name)
    fs.writeFileSync(patch, fs.readFileSync(path.join(root, '../rust-engine', name), 'utf8').replace(/\r\n/g, '\n'))
    return patch
  })
  for (const patch of patches) {
    const files = fs.readFileSync(patch, 'utf8').matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gm)
    for (const [, file, dest] of files) {
      if (file !== dest || !(file === 'Cargo.lock' || /^crates\/[a-zA-Z0-9._/-]+$/.test(file)) || file.includes('..')) throw new Error('Invalid patch path')
      if (!fs.existsSync(path.join(source, file))) continue
      fs.mkdirSync(path.dirname(path.join(check, file)), { recursive: true })
      fs.writeFileSync(path.join(check, file), fs.readFileSync(path.join(source, file), 'utf8').replace(/\r\n/g, '\n'))
    }
  }
  let applied = 0
  for (let i = patches.length - 1; i >= 0; i--) {
    const reverse = ['apply', '--reverse', patches[i]]
    const ok = spawnSync('git', [...reverse, '--check'], { cwd: check, stdio: 'ignore' }).status === 0
    if (!ok && !applied) continue
    run('git', reverse, check)
    if (!applied) applied = i + 1
  }
  for (const patch of patches) run('git', ['apply', patch], check)
  for (const patch of patches.slice(applied)) {
    run('git', ['apply', '--ignore-space-change', '--check', patch])
    run('git', ['apply', '--ignore-space-change', patch])
  }
} finally {
  fs.rmSync(check, { recursive: true, force: true })
}
// The menu uses the same artwork and translations as the launcher and Java edition.
// Embed the canonical patch revision in status and in the native build
// manifest. Short literals (e.g. a thread name) can disappear at link time.
const multiplayerRevision = crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(root, '../rust-engine/visual-multiplayer.patch'), 'utf8').replace(/\r\n/g, '\n'))
  .digest('hex')
const motionRevision = crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(root, '../rust-engine/visual-motion.patch'), 'utf8').replace(/\r\n/g, '\n'))
  .digest('hex')
process.env.VISUAL_MOTION_REVISION = motionRevision
process.env.VISUAL_MULTIPLAYER_REVISION = multiplayerRevision
process.env.VISUAL_CLIENT_VERSION = pkg.version
process.env.VISUAL_SETTINGS_LABELS = path.join(root, '../rust-engine/visual-settings.json')
process.env.VISUAL_LOADING_SOURCE = path.join(root, '../rust-engine/src/visual_loading.rs')
process.env.VISUAL_APP_ID = pkg.build.appId
process.env.VISUAL_ICON_ICO = path.join(root, 'build/visual.ico')
process.env.VISUAL_ICON_PNG = path.join(root, 'build/visual-256.png')
process.env.VISUAL_ART = path.join(root, 'src/shared/art')
process.env.VISUAL_SUMMIT = path.join(root, 'src/renderer/src/assets/visual-summit.png')
process.env.VISUAL_MODES = path.join(root, 'src/renderer/src/assets/visual-modes.png')
process.env.VISUAL_NIGHTFALL = path.join(root, 'src/renderer/src/assets/visual-nightfall.png')
process.env.VISUAL_STUDIO_ATLAS = path.join(root, 'src/renderer/src/assets/visual-studio.png')
process.env.VISUAL_STUDIO_CATALOG = path.join(root, 'src/shared/studio-catalog.json')
const dir = path.join(root, 'build', 'rust')
const blood = await buildBlood(dir)
process.env.VISUAL_BLOOD_SHA256 = blood.sha256
process.env.VISUAL_BLOOD_REVISION = blood.source
const cargo = path.join(os.homedir(), '.cargo', 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo')
run(fs.existsSync(cargo) ? cargo : 'cargo', ['build', '--locked', '--profile', 'fast', '-p', 'horizon-prepare', '--bin', 'horizon-prepare', '--features', 'visual-client'])
run(fs.existsSync(cargo) ? cargo : 'cargo', ['build', '--locked', '--profile', 'fast', '-p', 'horizon-client', '--bin', 'horizon-client', '--features', 'visual-client,mods'])
const ext = process.platform === 'win32' ? '.exe' : ''
fs.mkdirSync(dir, { recursive: true })
fs.cpSync(path.join(root, '../rust-engine/packs'), path.join(dir, 'shaderpacks'), { recursive: true })
const dest = path.join(dir, `visual-client${ext}`)
const bin = path.resolve(source, process.env.CARGO_TARGET_DIR || 'target', 'fast')
const preparation = await stagePreparation(source, bin, dir, ext)
fs.copyFileSync(path.join(bin, `horizon-client${ext}`), dest)
// Check the actual module next to the executable, including its digest and
// exported ABI. Fail before building a disk image if the two do not match.
const probe = run(dest, ['--verify-blood'], dir, true)
if (probe !== 'visual-blood/'+blood.abi+' '+blood.sha256) throw new Error('Blood module self-test mismatch')
console.log('Verified native Blood loader',blood.platform,blood.version)
fs.copyFileSync(path.join(source, 'LICENSE'), path.join(dir, 'UPSTREAM-LICENSE.txt'))
fs.writeFileSync(path.join(dir, 'build.json'), JSON.stringify({
  base: commit, feature: 'visual-client', nativeMods: true, multiplayerRevision, motionRevision, blood,
  version: pkg.version, productName: pkg.build.productName, appId: pkg.build.appId, preparation,
  sha256: crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex')
}, null, 2))
console.log('Visual Rust build staged:', dest)
