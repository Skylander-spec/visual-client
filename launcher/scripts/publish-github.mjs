// Veroeffentlicht eine neue Fassung als GitHub-Release.
//
// Ablauf fuer ein Update:
//   1. Version in package.json erhoehen (z. B. 1.4.2 -> 1.4.3)
//   2. npm run publish
//
// Danach sieht jeder Launcher beim naechsten Start "Update verfuegbar" und
// kann es nach Bestätigung einspielen. Ersetzt wird ausschliesslich
// die app.asar in der Installation — Profile, Konten, Welten, selbst
// installierte Mods, Skins und Capes liegen unter %APPDATA%/.visualclient
// und bleiben unangetastet.
import { execSync, spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const asar = require('@electron/asar')

const ROOT = path.resolve(import.meta.dirname, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const version = pkg.version
const tag = `v${version}`
const REPO = 'Skylander-spec/visual-client'

// Rust is shipped in app.asar so the existing updater also updates the game build.
const rustDir = path.join(ROOT, 'build', 'rust')
const rustManifest = JSON.parse(fs.readFileSync(path.join(rustDir, 'build.json'), 'utf8'))
const rustHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(rustDir, 'visual-client.exe'))).digest('hex')
if (rustManifest.feature !== 'visual-client' || rustManifest.nativeMods !== true || rustHash !== rustManifest.sha256) {
  throw new Error('Visual Rust build is missing or stale. Run npm run build:rust first.')
}

const OUT = 'C:/Users/maxim/VisualClientApp'
const BUILT_ASAR = path.join(OUT, 'win-unpacked/resources/app.asar')
const INSTALLER = path.join(OUT, pkg.build.nsis.artifactName.replace('${ext}', 'exe'))

// gh ist optional: ohne die CLI wird alles gebaut und der Rest erklaert.
const gh = spawnSync('gh', ['--version'], { shell: true }).status === 0

console.log(`> Baue ${version} …`)
execSync('npx electron-vite build && npx electron-builder --win', {
  stdio: 'inherit',
  cwd: ROOT
})

if (!fs.existsSync(BUILT_ASAR)) {
  console.error('app.asar nicht gefunden:', BUILT_ASAR)
  process.exit(1)
}

// latest.json neben die asar legen — der Launcher prueft damit den Download
require('./verify-package.cjs')(BUILT_ASAR, 'win32-x64')
const rustEntry = path.join('build', 'rust', 'visual-client.exe')
if (asar.statFile(BUILT_ASAR, rustEntry).unpacked ||
    crypto.createHash('sha256').update(asar.extractFile(BUILT_ASAR, rustEntry)).digest('hex') !== rustHash) {
  throw new Error('Rust binary must be embedded intact in app.asar for automatic updates.')
}
const hash = crypto.createHash('sha256').update(fs.readFileSync(BUILT_ASAR)).digest('hex')
const metaFile = path.join(OUT, 'latest.json')
fs.writeFileSync(
  metaFile,
  JSON.stringify({ version, hash, published: new Date().toISOString() }, null, 2)
)
console.log(`> app.asar  sha256 ${hash.slice(0, 16)}…`)

if (!fs.existsSync(INSTALLER)) throw new Error(`Windows installer missing: ${INSTALLER}`)
const dateien = [BUILT_ASAR, metaFile, INSTALLER]

if (!gh) {
  console.log('')
  console.log('GitHub CLI (gh) fehlt — einmalig einrichten:')
  console.log('  winget install --id GitHub.cli -e')
  console.log('  gh auth login')
  console.log('')
  console.log('Danach reicht kuenftig "npm run publish". Diesmal von Hand:')
  console.log(`  gh release create ${tag} --repo ${REPO} --title "Visual Client ${version}"`)
  console.log(`    ${dateien.map((f) => `"${f}"`).join(' ')}`)
  process.exit(0)
}

console.log(`> Lege Release ${tag} an …`)
const vorhanden =
  spawnSync('gh', ['release', 'view', tag, '--repo', REPO], { shell: true }).status === 0
if (vorhanden) {
  execSync(
    `gh release upload ${tag} --repo ${REPO} --clobber ${dateien.map((f) => `"${f}"`).join(' ')}`,
    { stdio: 'inherit' }
  )
} else {
  execSync(
    `gh release create ${tag} --repo ${REPO} --title "Visual Client ${version}" ` +
      `--latest --notes "Automatisches Update. Alle Spielerdateien bleiben erhalten." ` +
      dateien.map((f) => `"${f}"`).join(' '),
    { stdio: 'inherit' }
  )
}
console.log(`\u2713 ${tag} veroeffentlicht \u2192 https://github.com/${REPO}/releases/tag/${tag}`)
