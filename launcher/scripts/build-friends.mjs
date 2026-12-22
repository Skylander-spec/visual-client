// Build the native Friend Hub transport for this launcher. No external runtime
// or additional game mods are installed on the player's machine.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cwd = path.join(root, '../rust-engine/friend-hub')
const destination = path.join(root, 'build/friends')
// Build the Intel package on an Apple Silicon runner with the matching Rust target.
const arch = process.env.VISUAL_FRIENDS_ARCH || process.arch
const cross = process.platform === 'darwin' && process.arch === 'arm64' && arch === 'x64'
if (!cross && arch !== process.arch) throw new Error('Unsupported Friend Hub target architecture')
const triple = cross ? 'x86_64-apple-darwin' : ''
const platform = process.platform + '-' + arch
const file = 'visual-friends' + (process.platform === 'win32' ? '.exe' : '')
const target = path.resolve(process.env.VISUAL_FRIENDS_TARGET || process.env.CARGO_TARGET_DIR || path.join(cwd, 'target'))
execFileSync('cargo', ['build', '--locked', '--release', '--target-dir', target, ...(triple ? ['--target',triple] : [])], {cwd, stdio:'inherit'})
const bytes = fs.readFileSync(path.join(target, triple, 'release', file))
const sha256 = createHash('sha256').update(bytes).digest('hex')
fs.mkdirSync(destination, {recursive:true})
fs.writeFileSync(path.join(destination, file), bytes, {mode:0o755})
for (const other of ['visual-friends.exe','visual-friends']) {
  if (other !== file && fs.existsSync(path.join(destination, other))) fs.unlinkSync(path.join(destination,other))
}
fs.writeFileSync(path.join(destination,'manifest.json'), JSON.stringify({platform, sha256, protocol:1},null,2)+'\n')
console.log('Friend Hub', platform, sha256.slice(0,12))
