import { expect, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { normalizeConfig } from '../src/config/store.ts'
import { dreamNotebook } from '../src/lib/dream.ts'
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
    write('notes/sources/moon-log.md', '# Mt Moon session log\n\n## Quotes\n\n- Observed map: PokéCenter is on the WEST entrance side of Mt Moon.\n')
    write(oldPath, `# Mt Moon wrong route\n\n## Summary\n\n${wrong}\n\n## References\n\n- [[notes/sources/moon-log]]\n`)
    write('MEMORY.md', originalMemory)

    const report = await dreamNotebook(cfg)
    // `unverified` means evidence was found or not, not that the claim was proven.
    expect(report.evidence?.entries[0]).toMatchObject({ entry: expect.stringContaining(wrong), unverified: false })
    expect(report.evidence?.entries[0]?.sources).toContainEqual(expect.objectContaining({
      path: 'notes/sources/moon-log.md', hop: 2,
      quotes: ['Observed map: PokéCenter is on the WEST entrance side of Mt Moon.'],
    }))
    expect(buildMemoryPayload(cfg).text).toContain(wrong)

    write(newPath, `# Mt Moon corrected route\n\n## Summary\n\n${correct}\n`)
    const retirement = await supersedeNote(cfg, { path: oldPath, by: newPath, reason: 'Map observation contradicts the claim', dryRun: false })
    expect(retirement.performed).toBe(true)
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
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})
