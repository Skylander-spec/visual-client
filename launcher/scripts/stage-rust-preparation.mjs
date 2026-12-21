// Only the MIT exporter classes from the pinned distribution are needed.
// They are platform independent. Neither a game executable nor any game
// resources from the archive may enter a Visual Client package.
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import AdmZip from 'adm-zip'

const RELEASE = 'v0.2.97'
const SHA = '29d3cef224aecdafea314cf6a3acb5caf8228edef9a3c5d73a0b4fe3b2696fca'
const PREFIX = 'horizon-windows-x64/exporters/'
const PARITY = 'mods/horizon/src/test/java/dev/horizonlab/parity'
const digest = value => crypto.createHash('sha256').update(value).digest('hex')

async function verifiedArchive() {
  let bytes
  if (process.env.VISUAL_EXPORTER_ARCHIVE) {
    bytes = fs.readFileSync(process.env.VISUAL_EXPORTER_ARCHIVE)
  } else {
    const url = 'https://github.com/horizon-rust/horizon/releases/download/' + RELEASE + '/horizon-windows-x64.zip'
    const response = await fetch(url, { signal: AbortSignal.timeout(180_000) })
    if (!response.ok) throw new Error('Exporter build input unavailable (HTTP ' + response.status + ')')
    bytes = Buffer.from(await response.arrayBuffer())
  }
  assert.equal(digest(bytes), SHA, 'Unexpected exporter build input')
  return new AdmZip(bytes)
}

export async function stagePreparation(source, bin, dir, ext) {
  const bundle = new AdmZip()
  const archive = await verifiedArchive()
  const manifest = archive.readFile(PREFIX + 'manifest.json')
  const { classes } = JSON.parse(manifest)
  assert.equal(Object.keys(classes).length, 72)
  bundle.addFile('exporters/manifest.json', manifest)
  for (const [file, hash] of Object.entries(classes)) {
    assert.match(file, /^(client|server)\/dev\/horizonlab\/parity\/[A-Za-z0-9_$]+\.class$/)
    const bytes = archive.readFile(PREFIX + file)
    assert.equal(digest(bytes), hash, 'Unexpected exporter ' + file)
    bundle.addFile('exporters/' + file, bytes)
  }
  // The verifier derives its cache key from the source files and the pins.
  // Read these directly from the pinned tree, never from a player's installation.
  const readSource = file => Buffer.from(fs.readFileSync(path.join(source, file), 'utf8').replace(/\r\n/g, '\n'))
  bundle.addFile('research-lock.json', readSource('research-lock.json'))
  const files = fs.readdirSync(path.join(source, PARITY), { recursive: true })
    .map(file => file.replaceAll('\\', '/')).filter(file => file.endsWith('.java')).sort()
  assert.equal(files.length, 308)
  for (const file of files) {
    assert.match(file, /^[a-zA-Z0-9_$/]+\.java$/)
    bundle.addFile(PARITY + '/' + file, readSource(PARITY + '/' + file))
  }
  for (const entry of bundle.getEntries()) entry.header.time = new Date(2026, 0, 1)
  const data = bundle.toBuffer()
  const program = fs.readFileSync(path.join(bin, 'horizon-prepare' + ext))
  fs.writeFileSync(path.join(dir, 'visual-prepare' + ext), program, { mode: 0o755 })
  fs.writeFileSync(path.join(dir, 'visual-exporters.zip'), data)
  return { executable: digest(program), exporters: digest(data) }
}
