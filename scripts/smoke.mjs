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
  const sessionPath = 'raw/smoke.jsonl'
  const session = path.join(initialized.notebook, sessionPath)
  fs.mkdirSync(path.dirname(session), { recursive: true })
  fs.writeFileSync(session, [
    { type: 'session', id: 'smoke-session' },
    { type: 'message', id: 'map', message: { role: 'toolResult', toolName: 'read_map' } },
  ].map((row) => JSON.stringify(row)).join('\n') + '\n')
  fs.appendFileSync(memoryPath, `- Waypoint is on the west side. [[${sessionPath}#event=map]]\n`)
  const before = json('dream').evidence.entries[1]
  assert.equal(before.verdict, 'pending')
  assert.equal(before.evidenceStatus, 'reachable')
  const review = json('verify', before.claimId, '--verdict', 'supported')
  assert.deepEqual(review.evidence, [
    { target: sessionPath, anchor: 'event=map', from: 'MEMORY.md', status: 'reachable' },
  ])
  fs.unlinkSync(session)
  const after = json('dream').evidence.entries[1]
  assert.equal(after.evidenceStatus, 'unreachable')
  assert.equal(after.verdict, 'supported')
  assert.deepEqual(after.lastVerification, review)
  assert.match(cli('dream'), /supported · evidence unreachable/)
  const secondReview = json('verify', before.claimId, '--verdict', 'insufficient')
  assert.equal(secondReview.evidenceStatus, 'unreachable')
  assert.deepEqual(json('verify', '--history'), [review, secondReview])
  const sidecar = path.join(initialized.notebook, '.zk', 'memory-verifications.json')
  fs.writeFileSync(sidecar, '{broken')
  assert.throws(() => json('verify', before.claimId, '--verdict', 'pending'), /Invalid memory verification history/)
  assert.equal(fs.readFileSync(sidecar, 'utf8'), '{broken')
  assert.match(json('dream').evidence.verificationError, /Invalid memory verification history/)
  const replacement = `- Waypoint is on the east side. [[${note.path}]]`
  const original = fs.readFileSync(memoryPath, 'utf8')
  const preview = json('correct', before.claimId, '--replacement', replacement)
  assert.equal(preview.dryRun, true)
  assert.equal(preview.impact.complete, false)
  assert.equal(fs.readFileSync(memoryPath, 'utf8'), original)
  const applied = json('correct', before.claimId, '--replacement', replacement, '--confirm')
  assert.equal(applied.memoryChanged, true)
  assert.deepEqual(applied.recall, { checked: true, foundReplacement: true, staleClaimPresent: false })
  const corrected = fs.readFileSync(memoryPath, 'utf8')
  assert.ok(corrected.includes(replacement))
  assert.match(corrected, /\[superseded \d{4}-\d{2}-\d{2}\] Waypoint is on the west side/)
  assert.equal(json('correct', before.claimId, '--replacement', replacement, '--confirm').memoryChanged, false)
  assert.equal(fs.readFileSync(memoryPath, 'utf8'), corrected)
  console.log(`Packaged zk-kit CLI passed on ${process.version}: help, init, new, search, recall, lint, dream, verify, correct`)
} finally {
  fs.rmSync(workspace, { recursive: true, force: true })
}
