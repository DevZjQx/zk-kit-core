import { expect, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { normalizeConfig } from '../src/config/store.ts'
import { dreamNotebook, verifyMemoryClaim } from '../src/lib/dream.ts'
import { readMemoryVerifications } from '../src/lib/memory-verification.ts'
import { memoryLinkIssues } from '../src/lib/lint.ts'
import { buildMemoryPayload } from '../src/lib/memory.ts'
import { ensureNotebook } from '../src/lib/notebook.ts'
import { assembleRecall } from '../src/lib/recall.ts'
import { supersedeNote } from '../src/lib/zk.ts'

const wrong = 'Moon PokéCenter is EAST of Mt Moon; Mt Moon DONE.'
const correct = 'Moon PokéCenter is WEST of Mt Moon; re-enter the cave.'
const oldPath = 'notes/concepts/moon-wrong.md'
const newPath = 'notes/concepts/moon-correct.md'
const originalMemory = `# Memory\n\n- ${wrong} (2026-01-02) [[notes/concepts/moon-wrong]]\n`

test('Mt Moon: Dream surfaces contrary evidence, and retiring the note stops injecting the wrong claim', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-kit-moon-'))
  try {
    const cfg = normalizeConfig({ structure: 'layered', memoryBudgetWords: 5000 }, workspace)
    await ensureNotebook(cfg)
    const write = (rel: string, body: string) => fs.writeFileSync(path.join(cfg.notebook, rel), body)
    const sessionPath = 'raw/moon-session.jsonl'
    const observation = 'Observed map: PokéCenter is on the WEST entrance side of Mt Moon.'
    write(sessionPath, [
      { type: 'session', version: 3, id: 'moon-session' },
      { type: 'message', id: 'map-result', message: { role: 'toolResult', toolName: 'read_map', content: [{ type: 'text', text: observation }] } },
    ].map((record) => JSON.stringify(record)).join('\n') + '\n')
    write('notes/sources/moon-log.md', `# Mt Moon session log\n\n## Quotes\n\n- ${observation}\n- [[${sessionPath}#event=map-result|Map tool result]]\n`)
    write(oldPath, `# Mt Moon wrong route\n\n## Summary\n\n${wrong}\n\n## References\n\n- [[notes/sources/moon-log]]\n`)
    write('MEMORY.md', originalMemory)

    const report = await dreamNotebook(cfg)
    // `unverified` means evidence was found or not, not that the claim was proven.
    expect(report.evidence?.entries[0]).toMatchObject({ entry: expect.stringContaining(wrong), unverified: false })
    expect(report.evidence?.entries[0]?.sources).toContainEqual(expect.objectContaining({
      path: 'notes/sources/moon-log.md', hop: 2,
      quotes: [observation],
    }))
    const evidence = report.evidence?.entries[0]
    expect(evidence?.issues).toEqual([])
    expect(evidence?.locations).toEqual([{
      from: 'notes/sources/moon-log.md', path: sessionPath, line: 2, sessionId: 'moon-session',
      eventId: 'map-result', type: 'message', role: 'toolResult', toolName: 'read_map',
    }])
    const original = fs.readFileSync(path.join(cfg.notebook, sessionPath), 'utf8')
    const citedRecord = JSON.parse(original.split('\n')[evidence!.locations[0]!.line - 1]!)
    expect(citedRecord.message.content[0].text).toBe(observation)
    expect(evidence).toMatchObject({ verdict: 'pending', evidenceStatus: 'reachable', superseded: false, line: 3 })
    const review = await verifyMemoryClaim(cfg, evidence!.claimId, 'contradicted')
    expect(review).toMatchObject({ verdict: 'contradicted', evidenceStatus: 'reachable', superseded: false })
    expect(Number.isFinite(Date.parse(review.checkedAt))).toBe(true)
    expect(review.evidence).toContainEqual({
      target: sessionPath, anchor: 'event=map-result', from: 'notes/sources/moon-log.md', status: 'reachable',
    })
    expect(buildMemoryPayload(cfg).text).toContain(wrong)

    write(newPath, `# Mt Moon corrected route\n\n## Summary\n\n${correct}\n`)
    const retirement = await supersedeNote(cfg, { path: oldPath, by: newPath, reason: 'Map observation contradicts the claim', dryRun: false })
    expect(retirement.performed).toBe(true)
    const archivedEvidence = (await dreamNotebook(cfg)).evidence?.entries[0]
    expect(archivedEvidence).toMatchObject({
      claimId: review.claimId, verdict: 'contradicted', superseded: true, lastVerification: review,
    })
    const memoryPath = path.join(cfg.notebook, 'MEMORY.md')
    expect(fs.readFileSync(memoryPath, 'utf8')).toBe(originalMemory)
    expect(buildMemoryPayload(cfg).text).not.toContain(wrong)
    const recallAfterRetirement = await assembleRecall(cfg, { query: 'Moon' })
    expect(recallAfterRetirement.text).not.toContain(wrong)
    expect(recallAfterRetirement.entryPoints).toEqual([])
    expect(memoryLinkIssues(cfg, []).items).toContainEqual(expect.objectContaining({
      entry: expect.stringContaining(wrong), path: retirement.archivePath, replacementPath: newPath,
    }))

    write('MEMORY.md', `# Memory\n\n- ${correct} (2026-01-02) [[notes/concepts/moon-correct]]\n- [superseded 2026-01-02] ${wrong} → [[notes/concepts/moon-correct]]\n`)
    const payload = buildMemoryPayload(cfg)
    expect(payload.text).toContain(correct)
    expect(payload.text).not.toContain(wrong)
    const recall = await assembleRecall(cfg, { query: 'Moon' })
    expect(recall.text).toContain(correct)
    expect(recall.text).not.toContain(wrong)
    expect(recall.notes.map((note) => note.path)).toContain(newPath)
    expect(recall.notes.map((note) => note.path)).not.toContain(oldPath)
    expect(recall.entryPoints).toContainEqual(expect.objectContaining({ path: newPath }))
    const correctedEvidence = (await dreamNotebook(cfg)).evidence?.entries[0]
    expect(correctedEvidence).toMatchObject({ verdict: 'pending', evidenceStatus: 'none', superseded: false })
    await expect(verifyMemoryClaim(cfg, review.claimId, 'supported')).rejects.toThrow('entry changed')
    expect(readMemoryVerifications(cfg)).toEqual([review])
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})

test('Dream distinguishes broken evidence references from reviewable session events', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-kit-evidence-'))
  try {
    const cfg = normalizeConfig({ structure: 'layered' }, workspace)
    await ensureNotebook(cfg)
    const session = 'raw/session.jsonl'
    const write = (rel: string, text: string) => fs.writeFileSync(path.join(cfg.notebook, rel), text)
    write(session, [
      { type: 'session', id: 'fixture' },
      { type: 'message', id: 'first', message: { role: 'user' } },
      { type: 'message', id: 'second', message: { role: 'assistant' } },
    ].map((row) => JSON.stringify(row)).join('\r\n'))
    fs.symlinkSync(path.join(cfg.notebook, 'MEMORY.md'), path.join(cfg.notebook, 'raw/escape.jsonl'))
    write('notes/concepts/claim.md', `# Claim\n\n## References\n\n- [[${session}#event=gone|https://example.test]]\n- [[${session}#line=2]]\n\n\`\`\`md\n[[${session}#event=first]]\n\`\`\`\n`)
    write('notes/concepts/remote.md', '# Remote source\n\n## References\n\n- [Source](https://example.test/reference)\n')
    const memory = `# Memory\n\n- Broken evidence. [[notes/concepts/claim]] [[notes/concepts/missing]] [[raw/missing.jsonl#event=first]] [[raw/escape.jsonl#event=first]]\n- Reviewable evidence. [[${session}#event=first]] [[${session}#event=second]] [[${session}#event=first|Duplicate]]\n- Remote evidence. [[notes/concepts/remote]]\n`
    write('MEMORY.md', memory)
    const report = await dreamNotebook(cfg)
    const [broken, reviewable, remote] = report.evidence?.entries ?? []
    expect(remote).toMatchObject({ verdict: 'pending', evidenceStatus: 'unchecked', citations: [
      { from: 'notes/concepts/remote.md', target: 'https://example.test/reference', status: 'unchecked' },
    ] })
    expect(broken).toMatchObject({ unverified: true, locations: [], evidenceStatus: 'unreachable' })
    expect(broken?.issues).toEqual([
      { from: 'MEMORY.md', target: 'raw/missing.jsonl', anchor: 'event=first', reason: 'missing-file' },
      { from: 'MEMORY.md', target: 'raw/escape.jsonl', anchor: 'event=first', reason: 'outside-raw' },
      { from: 'notes/concepts/claim.md', target: session, anchor: 'event=gone', reason: 'missing-event' },
      { from: 'notes/concepts/claim.md', target: session, anchor: 'line=2', reason: 'invalid-anchor' },
      { from: 'MEMORY.md', target: 'notes/concepts/missing', reason: 'missing-note' },
    ])
    expect(reviewable).toMatchObject({ unverified: false, issues: [], evidenceStatus: 'reachable' })
    expect(reviewable?.locations.map(({ eventId, line }) => ({ eventId, line }))).toEqual([
      { eventId: 'first', line: 2 }, { eventId: 'second', line: 3 },
    ])
    expect(fs.readFileSync(path.join(cfg.notebook, 'MEMORY.md'), 'utf8')).toBe(memory)
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})
