import { expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeConfig, type Config } from '../src/config/store.ts'
import { ensureNotebook } from '../src/lib/notebook.ts'
import { assembleRecall } from '../src/lib/recall.ts'
import { appendToNote, createNote, flushIndexIfDirty, indexDirtyState, searchNotesDetailed } from '../src/lib/zk.ts'

async function inNotebook(run: (cfg: Config, workspace: string) => Promise<void>, structure = 'flat'): Promise<void> {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-kit-notebook-'))
  try {
    await run(normalizeConfig({ structure }, workspace), workspace)
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }
}

test('layered init is idempotent and preserves customized files', () => inNotebook(async (cfg) => {
  const first = await ensureNotebook(cfg)
  expect(first.initialized).toBe(true)
  expect(first.templatesWritten).toContain('entry.md')
  const template = path.join(cfg.notebook, '.zk/templates/entry.md')
  const custom = fs.readFileSync(template, 'utf8') + '\n<!-- local customization -->\n'
  fs.writeFileSync(template, custom)
  const configPath = path.join(cfg.notebook, '.zk/config.toml')
  const before = fs.readFileSync(configPath, 'utf8')

  const second = await ensureNotebook(cfg)
  expect(second.initialized).toBe(false)
  expect(second.templatesWritten).toEqual([])
  expect(second.groupsAdded).toEqual([])
  expect(second.dirsCreated).toEqual([])
  expect(fs.readFileSync(template, 'utf8')).toBe(custom)
  expect(fs.readFileSync(configPath, 'utf8')).toBe(before)
}, 'layered'))

test('new merges template slots; mixed search and Recall obey the budget', () => inNotebook(async (cfg) => {
  await ensureNotebook(cfg)
  const created = await createNote(cfg, {
    title: 'Navigation field guide', type: 'concept', dir: 'notes/concepts',
    content: '## Summary\n\n月见山 Moon route: the clinic is west.\n\n## Links\n\n- [[raw/field-log]]',
  })
  expect(created.created).toBe(true)
  expect(created.id).not.toBe('')
  expect(created.mergedSlots).toContain('Summary')
  expect(created.sections.filter((heading) => heading === 'Summary')).toHaveLength(1)
  expect(created.sections.filter((heading) => heading === 'Links')).toHaveLength(1)
  expect(fs.readFileSync(created.absPath, 'utf8')).toContain('## Summary\n\n月见山 Moon route: the clinic is west.')

  for (const query of ['月见山', 'clinic', '月见山 Moon']) {
    const found = await searchNotesDetailed(cfg, { query })
    expect(found.notes.map((note) => note.path)).toContain(created.path)
  }
  const small = await assembleRecall(cfg, { query: '月见山 Moon', budget: 1 })
  expect(small.notes).toContainEqual(expect.objectContaining({ path: created.path, reason: 'over-budget' }))
  expect(small.used).toBeLessThanOrEqual(1)
  const roomy = await assembleRecall(cfg, { query: '月见山 Moon', budget: 90 })
  expect(roomy.text).toContain('the clinic is west')
  expect(roomy.used).toBeLessThanOrEqual(90)
}, 'layered'))

// The wrapper faults only `zk index`; init, reads, and the recovered refresh use the real executable.
test.skipIf(process.platform === 'win32')('failed refresh keeps the dirty generation and retries successfully', () => inNotebook(async (cfg, workspace) => {
  const realZk = Bun.which(process.env.ZK_BIN || 'zk')
  if (!realZk) throw new Error('Install zk or set ZK_BIN before running integration tests')
  fs.symlinkSync(realZk, path.join(workspace, 'real-zk'))
  cfg.zkPath = path.join(workspace, 'zk-wrapper')
  fs.writeFileSync(cfg.zkPath, `#!/bin/sh
base=$(dirname "$0")
if [ "$4" = index ] && [ -f "$base/fail-index" ]; then
  echo 'injected index failure' >&2
  exit 1
fi
exec "$base/real-zk" "$@"
`, { mode: 0o755 })
  await ensureNotebook(cfg)
  const note = await createNote(cfg, { title: 'Recovery baseline', content: 'Initial text' })
  expect(await flushIndexIfDirty(cfg)).toBeNull()
  const marker = path.join(workspace, 'fail-index')
  fs.writeFileSync(marker, '')
  appendToNote(cfg, note.path, 'recoveredcontent')
  const dirty = indexDirtyState(cfg)
  expect(dirty.generation).toBeGreaterThan(dirty.indexedGeneration)
  expect(await flushIndexIfDirty(cfg)).toContain('Index refresh failed')
  expect(indexDirtyState(cfg)).toEqual(dirty)

  fs.unlinkSync(marker)
  expect(await flushIndexIfDirty(cfg)).toBeNull()
  expect(indexDirtyState(cfg).indexedGeneration).toBe(dirty.generation)
  const found = await searchNotesDetailed(cfg, { query: 'recoveredcontent' })
  expect(found.notes.map((row) => row.path)).toContain(note.path)
}))

test('concurrent CLI appends preserve each write and advance the index generation', () => inNotebook(async (cfg, workspace) => {
  await ensureNotebook(cfg)
  const note = await createNote(cfg, { title: 'Concurrent journal', content: 'Initial text' })
  expect(await flushIndexIfDirty(cfg)).toBeNull()
  const before = indexDirtyState(cfg)
  const fragments = ['concurrentalpha', 'concurrentbeta', 'concurrentgamma', 'concurrentdelta']
  const children = fragments.map((text) => Bun.spawn([
    process.execPath, fileURLToPath(new URL('../src/cli.ts', import.meta.url)), 'append', note.path, '--text', text,
  ], { env: { ...process.env, DSH_HOME: path.join(workspace, 'dsh'), DSH_WORKSPACE: workspace }, stderr: 'inherit' }))
  expect(await Promise.all(children.map((child) => child.exited))).toEqual([0, 0, 0, 0])
  const body = fs.readFileSync(note.absPath, 'utf8')
  for (const fragment of fragments) expect(body.split(fragment)).toHaveLength(2)
  for (const query of fragments) {
    const found = await searchNotesDetailed(cfg, { query })
    expect(found.notes.map((row) => row.path)).toContain(note.path)
  }
  expect(indexDirtyState(cfg)).toEqual({
    generation: before.generation + fragments.length,
    indexedGeneration: before.generation + fragments.length,
  })
}), 15_000)
