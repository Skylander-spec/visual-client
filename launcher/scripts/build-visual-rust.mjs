import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
const root = path.resolve(import.meta.dirname, '..')
const source = process.env.VISUAL_RUST_SOURCE || path.join(os.homedir(), 'visual-rust-build', 'horizon')
const commit = 'a3acb5f0d2f59d2d5ff21a5aa000809ba1e35e2f'
const patches = ['visual-client.patch', 'visual-skin.patch', 'visual-menu.patch']
  .map(name => path.join(root, '../rust-engine', name))
function run(bin, args, cwd = source, capture = false) {
  const r = spawnSync(bin, args, { cwd, stdio: capture ? 'pipe' : 'inherit', encoding: 'utf8', shell: false })
  if (r.error || r.status !== 0) throw new Error(`${bin} ${args[0]} failed: ${r.error?.message || r.stderr || r.status}`)
  return r.stdout?.trim()
}
if (!fs.existsSync(source)) {
  fs.mkdirSync(path.dirname(source), { recursive: true })
  run('git', ['clone', '--depth', '1', '--branch', 'v0.2.97', 'https://github.com/horizon-rust/horizon.git', source], path.dirname(source))
}
if (run('git', ['rev-parse', 'HEAD'], source, true) !== commit) throw new Error('Unexpected source revision; preserving checkout')
// Later patches change earlier hunks. Check the stack backwards on a scratch copy,
// never reverse patches on a developer's checkout. Preflight every missing layer.
const check = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-rust-check-'))
try {
  for (const patch of patches) {
    const files = fs.readFileSync(patch, 'utf8').matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gm)
    for (const [, file, dest] of files) {
      if (file !== dest || !/^crates\/[a-zA-Z0-9._/-]+$/.test(file) || file.includes('..')) throw new Error('Invalid patch path')
      if (!fs.existsSync(path.join(source, file))) continue
      fs.mkdirSync(path.dirname(path.join(check, file)), { recursive: true })
      fs.copyFileSync(path.join(source, file), path.join(check, file))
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
    run('git', ['apply', '--check', patch])
    run('git', ['apply', patch])
  }
} finally {
  fs.rmSync(check, { recursive: true, force: true })
}
// The menu uses the same artwork and translations as the launcher and Java edition.
process.env.VISUAL_ART = path.join(root, 'src/shared/art')
process.env.VISUAL_SUMMIT = path.join(root, 'src/renderer/src/assets/visual-summit.png')
process.env.VISUAL_MODES = path.join(root, 'src/renderer/src/assets/visual-modes.png')
process.env.VISUAL_STUDIO_ATLAS = path.join(root, 'src/renderer/src/assets/visual-studio.png')
process.env.VISUAL_STUDIO_CATALOG = path.join(root, 'src/shared/studio-catalog.json')
const cargo = path.join(os.homedir(), '.cargo', 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo')
run(fs.existsSync(cargo) ? cargo : 'cargo', ['build', '--locked', '--profile', 'fast', '-p', 'horizon-client', '--bin', 'horizon-client', '--features', 'visual-client,mods'])
const ext = process.platform === 'win32' ? '.exe' : ''
const dir = path.join(root, 'build', 'rust')
fs.mkdirSync(dir, { recursive: true })
fs.cpSync(path.join(root, '../rust-engine/packs'), path.join(dir, 'shaderpacks'), { recursive: true })
const dest = path.join(dir, `visual-client${ext}`)
fs.copyFileSync(path.resolve(source, process.env.CARGO_TARGET_DIR || 'target', 'fast', `horizon-client${ext}`), dest)
fs.copyFileSync(path.join(source, 'LICENSE'), path.join(dir, 'UPSTREAM-LICENSE.txt'))
fs.writeFileSync(path.join(dir, 'build.json'), JSON.stringify({ base: commit, feature: 'visual-client', nativeMods: true, sha256: crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex') }, null, 2))
console.log('Visual Rust build staged:', dest)
