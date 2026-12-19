'use strict'
// Written to stdin of the bundled Electron runtime in Node mode. The installation
// paths are data, never shell commands. This process must not open the live ASAR.
process.noAsar = true
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const { spawn } = require('node:child_process')

const plan = JSON.parse(process.env.VISUAL_UPDATE_PLAN)
delete process.env.VISUAL_UPDATE_PLAN
const { source, installed, expected, parent, relaunch } = plan
const log = (message) => {
  try {
    fs.appendFileSync(path.join(path.dirname(source), 'updater.log'),
      new Date().toISOString() + '  ' + message + '\n')
  } catch { /* a missing log must not interrupt the swap */ }
}
function failure(code) {
  return Object.assign(new Error(code), { code })
}

function parentRunning() {
  // Signal 0 only queries whether this one process still exists.
  try { process.kill(parent, 0); return true }
  catch (error) { if (error.code === 'ESRCH') return false; throw error }
}

async function confirmHandoff() {
  if (!process.connected) throw failure('NO_PARENT')
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(failure('NO_CONFIRMATION')), 15000)
    const stop = () => { clearTimeout(timeout); reject(failure('DISCONNECTED')) }
    process.once('disconnect', stop)
    process.once('message', value => {
      process.off('disconnect', stop)
      clearTimeout(timeout)
      if (value === 'commit') resolve()
      else reject(failure('CANCELLED'))
    })
    process.send('staged', error => { if (error) stop() })
  })
}

async function update() {
  if (!Number.isSafeInteger(parent) || parent <= 0 || !/^[0-9a-f]{64}$/.test(expected) ||
      !path.isAbsolute(installed) || !path.isAbsolute(source) || path.basename(installed) !== 'app.asar' ||
      path.basename(source) !== 'app.asar' || installed === source) throw failure('INVALID_PLAN')
  const original = fs.lstatSync(installed)
  if (!original.isFile() || !fs.lstatSync(source).isFile()) throw failure('INVALID_FILE')

  // Copy on the installation volume, then verify that exact copy. Renaming it
  // never truncates the running version, even if a lock persists or the disk fills.
  const staged = path.join(path.dirname(installed), '.visual-update-' + crypto.randomUUID() + '.tmp')
  let stagedHere = false
  try {
    fs.copyFileSync(source, staged, fs.constants.COPYFILE_EXCL)
    stagedHere = true
    const hash = crypto.createHash('sha256')
    for await (const chunk of fs.createReadStream(staged)) hash.update(chunk)
    if (hash.digest('hex') !== expected) throw failure('INVALID_HASH')
    await confirmHandoff()

    // Bounded in-process timers only. Wait for the old launcher and briefly
    // tolerate a remaining file lock. No other process is started on retry.
    for (let i = 0; i < 120; i++) {
      if (!parentRunning()) {
        const current = fs.lstatSync(installed)
        if (!current.isFile() || current.ino !== original.ino || current.size !== original.size ||
            current.mtimeMs !== original.mtimeMs) throw failure('INSTALL_CHANGED')
        try {
          fs.renameSync(staged, installed)
          stagedHere = false
          break
        } catch (error) {
          if (!['EBUSY', 'EACCES', 'EPERM'].includes(error.code)) throw error
        }
      }
      await delay(250)
    }
    if (stagedHere) {
      if (/^\d+\.\d+\.\d+$/.test(plan.version)) {
        try {
          fs.writeFileSync(path.join(path.dirname(source), 'update-timeout.txt'), plan.version, { flag: 'wx' })
        } catch { /* The original installation is still intact. */ }
      }
      throw failure('UPDATE_TIMEOUT')
    }
  } finally {
    if (stagedHere) {
      try { fs.unlinkSync(staged) } catch { log('Could not remove temporary update file') }
    }
  }
  log('Visual Client update installed')
  if (relaunch === true) {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    delete env.ELECTRON_NO_ASAR
    delete env.NODE_CHANNEL_FD
    if (/^\d+\.\d+\.\d+$/.test(plan.version)) env.VISUAL_CLIENT_UPDATED_TO = plan.version
    const child = spawn(process.execPath, [], {
      cwd: path.dirname(process.execPath), env, detached: true, stdio: 'ignore', shell: false
    })
    child.once('error', () => log('Please reopen Visual Client manually'))
    child.unref()
  }
}

update().catch(error => {
  log('Visual Client update failed (' + (error.code || 'UNKNOWN') + ')')
  process.exitCode = 1
}).finally(() => {
  if (process.connected) process.disconnect()
})
