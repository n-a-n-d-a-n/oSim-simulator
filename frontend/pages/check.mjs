// Exercise the exact WebAssembly bundle uploaded by the Pages workflow.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadPyodide } from 'pyodide'

const python = await loadPyodide({ indexURL: 'dist/engine/' })
await python.loadPackage(['fastapi', 'idna'])
python.unpackArchive(new Uint8Array(await readFile('dist/engine/osim.zip')), 'zip')
const request = python.runPython('from bridge import request\nrequest')

function call(path, data, expected = 200) {
  const [status, result] = JSON.parse(request('/api/v1/' + path, data ? 'POST' : 'GET', JSON.stringify(data ?? {})))
  assert.equal(status, expected, path + ': ' + JSON.stringify(result.detail))
  return result
}

for (const prefix of ['', 'memory/', 'virtual-memory/', 'deadlock/']) {
  const presets = call(prefix + 'workloads')
  assert.ok(presets.length > 0)
  const first = presets[0]
  assert.deepEqual(call(prefix + 'workloads/' + first.id), first)
}
const job = { pid: 'P1', arrival: 0, frames: 2, bursts: [6], pages: [1, 2, 1, 3, 1, 3] }
const input = { memory: 2, processes: [job] }
assert.equal(call('integrated/simulate', input).metrics.ticks, 14)
const rows = call('integrated/compare?dimension=pager', input)
assert.deepEqual(rows.map(r => [r.policy, r.metrics.faults]), [['FIFO', 4], ['LRU', 3], ['Clock', 4]])
call('integrated/simulate', { ...input, processes: [job, job] }, 422)
call('live/snapshot', undefined, 404)
console.log('Browser engine checks passed')
