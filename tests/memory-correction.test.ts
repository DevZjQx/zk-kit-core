import { expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { normalizeConfig } from '../src/config/store.ts'
import { correctMemoryClaim } from '../src/lib/memory-correction.ts'
import { ensureNotebook } from '../src/lib/notebook.ts'
import { memoryClaimId } from '../src/lib/memory-verification.ts'
import { buildMemoryPayload } from '../src/lib/memory.ts'

const oldEntry = '- The route is east. (2026-01-02) [[notes/concepts/route]]'
const nextEntry = '- The route is west. (2026-01-03) [[notes/concepts/route-west]]'

test('CLI correct previews and confirms through the shipped command entry point', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-kit-cli-correction-'))
  const dshHome = path.join(workspace, '.dsh')
  try {
    const cfg = normalizeConfig({ structure: 'layered' }, workspace)
    await ensureNotebook(cfg)
    const memory = path.join(cfg.notebook, 'MEMORY.md')
    fs.writeFileSync(memory, `# Memory\n\n${oldEntry}\n`)
    const claimId = memoryClaimId(oldEntry)
    // Exercise the actual TypeScript CLI entry point in a fresh process.
    const invoke = (confirm: boolean) => Bun.spawnSync({
      cmd: ['bun', 'src/cli.ts', 'correct', claimId, '--replacement', nextEntry, '--json', ...(confirm ? ['--confirm'] : [])],
      cwd: path.resolve(import.meta.dir, '..'),
      env: { ...process.env, DSH_HOME: dshHome, DSH_WORKSPACE: workspace },
    })
    const preview = invoke(false)
    expect(preview.exitCode).toBe(0)
    expect(JSON.parse(preview.stdout.toString())).toMatchObject({ dryRun: true, memoryChanged: false })
    expect(fs.readFileSync(memory, 'utf8')).toContain(oldEntry)
    const confirmed = invoke(true)
    expect(confirmed.exitCode).toBe(0)
    expect(JSON.parse(confirmed.stdout.toString())).toMatchObject({ dryRun: false, memoryChanged: true, recall: { checked: true } })
    expect(fs.readFileSync(memory, 'utf8')).toContain(nextEntry)
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})

test('memory correction previews, requires confirmation, retires old text and rejects stale retries', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-kit-correction-'))
  try {
    const cfg = normalizeConfig({ structure: 'layered', memoryBudgetWords: 5000 }, workspace)
    await ensureNotebook(cfg)
    const memory = path.join(cfg.notebook, 'MEMORY.md')
    fs.writeFileSync(memory, `# Memory\n\n${oldEntry}\n`)
    const claimId = memoryClaimId(oldEntry)

    fs.writeFileSync(path.join(cfg.notebook, 'AGENTS.md'), `# Rules\n\nKeep this exact claim: ${oldEntry}\n`)
    const preview = await correctMemoryClaim(cfg, { claimId, replacement: nextEntry })
    expect(preview).toMatchObject({
      dryRun: true, memoryChanged: false, affectedEntries: 1, archivedEntries: 1,
      affectedNotes: ['notes/concepts/route'], affectedRules: ['AGENTS.md'],
      impact: { scope: 'direct-wikilinks-and-exact-policy-text', complete: false, unreadable: [] },
    })
    expect(fs.readFileSync(memory, 'utf8')).toContain(oldEntry)

    const applied = await correctMemoryClaim(cfg, { claimId, replacement: nextEntry, confirm: true })
    expect(applied).toMatchObject({ dryRun: false, memoryChanged: true, recall: { checked: true, foundReplacement: true, staleClaimPresent: false } })
    const body = fs.readFileSync(memory, 'utf8')
    expect(body).toContain(nextEntry)
    expect(body).toContain(`[superseded ${new Date().toISOString().slice(0, 10)}] The route is east.`)
    expect(buildMemoryPayload(cfg).text).toContain('The route is west.')
    // AGENTS deliberately contains an exact stale-text match for impact preview; it remains untouched.
    expect(buildMemoryPayload(cfg).text).toContain('The route is east.')
    expect(buildMemoryPayload(cfg).text).not.toContain('[superseded')
    expect(fs.readFileSync(path.join(cfg.notebook, 'AGENTS.md'), 'utf8')).toContain(oldEntry)
    const retried = await correctMemoryClaim(cfg, { claimId, replacement: nextEntry, confirm: true })
    expect(retried).toMatchObject({ memoryChanged: false, recall: { checked: true, foundReplacement: true, staleClaimPresent: false } })

    fs.writeFileSync(memory, `# Memory\n\n${oldEntry}\n`)
    const editedClaimId = memoryClaimId(oldEntry)
    // Simulate a concurrent/manual edit between plan construction and replacement via an fs hook.
    const originalReadFileSync = fs.readFileSync
    let targetReads = 0
    const patchedFs = fs as typeof fs & { readFileSync: typeof fs.readFileSync }
    patchedFs.readFileSync = ((...args: Parameters<typeof fs.readFileSync>) => {
      const value = originalReadFileSync(...args)
      if (String(args[0]) === memory && ++targetReads === 2) {
        fs.writeFileSync(memory, '# Memory\\n\\n- Manual edit wins.\\n')
        return originalReadFileSync(memory, 'utf8')
      }
      return value
    }) as typeof fs.readFileSync
    try {
      await expect(correctMemoryClaim(cfg, { claimId: editedClaimId, replacement: nextEntry, confirm: true }))
        .rejects.toThrow('changed during correction')
    } finally {
      patchedFs.readFileSync = originalReadFileSync
    }

    const secondClaim = memoryClaimId('- A separate old claim.')
    fs.writeFileSync(memory, `# Memory\n\n- A separate old claim.\n${nextEntry}\n`)
    await expect(correctMemoryClaim(cfg, { claimId: secondClaim, replacement: nextEntry, confirm: true }))
      .rejects.toThrow('Replacement already exists')
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})
