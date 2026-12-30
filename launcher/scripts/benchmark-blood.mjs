// Run from the launcher directory with prepared game data. Each run gets
// a fresh isolated world; the same executable serves both native profiles.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { revision } from './blood-revision.cjs'

const source = process.argv[2]
assert.ok(source && fs.existsSync(path.join(source, 'horizon-resources.json')),
  'node scripts/benchmark-blood.mjs <26.3 resources> [game executable] [--streaming] [--threaded] [--short]')
const exe = process.argv[3] && !process.argv[3].startsWith('--')
  ? path.resolve(process.argv[3])
  : path.resolve(import.meta.dirname, '../build/rust/visual-client' + (process.platform === 'win32' ? '.exe' : ''))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-comparison-'))
const scenarios = ['--benchmark', '--large-window']
if (process.argv.includes('--streaming')) scenarios.push('--streaming')
if (process.argv.includes('--threaded')) scenarios.push('--threaded')
const sequence = process.argv.includes('--short') ? 'rBBr' : 'rBBrBrrB'
const runs = []
const median = values => {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return (sorted[middle] + sorted[sorted.length - 1 - middle]) / 2
}
const round = value => Math.round(value * 1000) / 1000
const save = (name, data) =>
  fs.writeFileSync(path.join(root, name + '.json'), JSON.stringify(data, null, 2) + '\n')
console.log('Results', root)

for (const mode of sequence) {
  const args = [path.join(import.meta.dirname, 'test-visual-play.mjs'), path.resolve(source), exe, ...scenarios]
  if (mode === 'B') args.push('--blood')
  const result = spawnSync(process.execPath, args, { windowsHide:true, encoding:'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stdout + '\n' + result.stderr)
  const folder = /^Test files ([^\r\n]+)$/m.exec(result.stdout)?.[1]
  assert.ok(folder, 'Expected a benchmark data directory')
  const run = JSON.parse(fs.readFileSync(path.join(folder, 'benchmark.json'), 'utf8'))
  assert.equal(run.mode, mode === 'B' ? 'Blood' : 'Rust')
  assert.equal(run.revision, revision(), 'Stale or mismatched Blood build')
  assert.equal(run.bloodBatches[2], 0)
  assert.equal(run.bloodOrders > 0, mode === 'B')
  assert.equal(run.inFlight > 0, mode === 'B')
  if (!scenarios.includes('--streaming')) {
    assert.equal(run.start.target, run.start.sampled)
    assert.equal(run.start.pending, 0)
  }
  if (runs.length) {
    for (const key of ['gpu','backend','size','near','far','detail','threaded']) {
      assert.deepEqual(run[key], runs[0][key], 'Different settings for ' + key)
    }
  }
  runs.push(run)
  save('run-' + runs.length + '-' + run.mode, run)
  console.log(runs.length, run.mode, run.size, 'still / flight FPS',
    round(run.stationary.avg_fps), round(run.moving.avg_fps), 'terrain ms', run.sampleWaitMs)
}
const summary = []
for (const phase of ['stationary','moving']) {
  for (const mode of ['Rust','Blood']) {
    const set = runs.filter(r => r.mode === mode)
    const metric = f => round(median(set.map(r => f(r[phase]))))
    summary.push({
      phase, mode, runs:set.length,
      fps:metric(s => s.avg_fps), low1:metric(s => s.low_1pct_fps),
      p99ms:metric(s => s.p99_ms), cpuMs:metric(s => s.cpu.avg_ms), gpuMs:metric(s => s.gpu.avg_ms),
      terrainMs:phase==='stationary' && set.every(r=>Number.isFinite(r.sampleWaitMs))
        ? median(set.map(r=>r.sampleWaitMs)) : null
    })
  }
}
save('summary', { sequence, scenarios, summary })
console.table(summary)
