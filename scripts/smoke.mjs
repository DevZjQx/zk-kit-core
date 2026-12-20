import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const bin = process.argv[2]
assert.ok(bin, 'Usage: node scripts/smoke.mjs <installed zk-kit executable>')
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-kit-smoke-'))
try {
  const cli = (...args) => execFileSync(path.resolve(bin), args, {
    cwd: workspace,
    env: { ...process.env, DSH_HOME: path.join(workspace, 'dsh'), DSH_WORKSPACE: workspace },
    encoding: 'utf8',
    timeout: 15_000,
  })
  const json = (...args) => JSON.parse(cli(...args, '--json'))
  assert.match(cli('--help'), /zk-kit/)
  const initialized = json('init')
  assert.equal(initialized.initialized, true)
  assert.equal(json('init').initialized, false)
  const body = '月见山 Moon waypointwest'
  const note = json('new', '--title', 'Smoke route', '--body', body, '--tags', 'navigation')
  assert.equal(note.created, true)
  assert.ok(json('search', '月见山 Moon').some((result) => result.path === note.path))
  const recall = json('recall', 'waypointwest', '--budget', '80')
  assert.ok(recall.text.includes('waypointwest'))
  assert.ok(recall.used <= 80)
  const archived = path.join(initialized.notebook, 'archive/notes/old.md')
  fs.mkdirSync(path.dirname(archived), { recursive: true })
  fs.writeFileSync(archived, `---\nstatus: superseded\nsuperseded-by: [[${note.path}]]\n---\n`)
  const memory = '- Stale waypointwest claim [[notes/old]]\n'
  const memoryPath = path.join(initialized.notebook, 'MEMORY.md')
  fs.writeFileSync(memoryPath, memory)
  assert.equal(json('lint').memoryLinks.items[0].replacementPath, note.path)
  assert.deepEqual(json('recall', 'waypointwest').entryPoints, [])
  assert.equal(fs.readFileSync(memoryPath, 'utf8'), memory)
  console.log(`Packaged zk-kit CLI passed on ${process.version}: help, init, new, search, recall, lint`)
} finally {
  fs.rmSync(workspace, { recursive: true, force: true })
}
