import { expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { normalizeConfig } from '../src/config/store.ts'
import { entryPointsOf } from '../src/lib/entry-points.ts'
import { formatMemoryLinks, memoryLinkIssues } from '../src/lib/lint.ts'
import { buildMemoryPayload, memoryCapacity } from '../src/lib/memory.ts'

const oldFrontmatter = '---\nstatus: superseded\nsuperseded-by: [[notes/live]]\n---\n'

function withMemoryFixture(files: Record<string, string>, check: (cfg: ReturnType<typeof normalizeConfig>) => void) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-kit-memory-'))
  try {
    const cfg = normalizeConfig({}, workspace)
    for (const [rel, content] of Object.entries(files)) {
      const abs = path.join(cfg.notebook, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, content)
    }
    check(cfg)
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }
}

test('retirement preserves the boundary between a live entry and detached prose', () => {
  withMemoryFixture({
    'notes/live.md': '# Live\n',
    'archive/notes/old.md': oldFrontmatter,
    'MEMORY.md': [
      '# Memory', '',
      '- Keep this active [[notes/live]]',
      '- [superseded 2026-01-02] Retired history → [[notes/live]]', '',
      '  Historical aside [[archive/notes/old]]', '',
    ].join('\n'),
  }, (cfg) => {
    const payload = buildMemoryPayload(cfg)
    expect(payload.text).toContain('Keep this active')
    expect(payload.text).toContain('Historical aside')
    expect(payload.text).not.toContain('Retired history')
    expect(payload.blockedEntries ?? 0).toBe(0)
    expect(memoryCapacity(cfg).dropCandidates).toMatchObject([{ title: expect.stringContaining('Keep this active') }])
    expect(entryPointsOf(cfg, [], { query: 'Keep this active' }).points).toMatchObject([{ path: 'notes/live.md' }])
    expect(memoryLinkIssues(cfg, []).items).toEqual([])
  })
})

test('indented prose at the start of MEMORY is not treated as a top-level entry', () => {
  withMemoryFixture({
    'archive/notes/old.md': oldFrontmatter,
    'MEMORY.md': '\n  - Historical reference [[archive/notes/old]]\n',
  }, (cfg) => {
    const payload = buildMemoryPayload(cfg)
    expect(payload.text).toContain('Historical reference')
    expect(payload.blockedEntries ?? 0).toBe(0)
    expect(memoryLinkIssues(cfg, []).items).toEqual([])
  })
})

test('lint reports a resolved superseded bare target without blocking the entry', () => {
  withMemoryFixture({
    'old.md': oldFrontmatter,
    'notes/live.md': '# Live\n',
    'MEMORY.md': '- Bare reference [[old]]\n',
  }, (cfg) => {
    expect(buildMemoryPayload(cfg).text).toContain('Bare reference')
    expect(memoryLinkIssues(cfg, []).items).toMatchObject([{ link: 'old', reason: 'superseded', path: 'old.md' }])
  })
})

test('block only active entries with an exact superseded source, without editing memory', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-kit-memory-'))
  try {
    const cfg = normalizeConfig({}, workspace)
    const write = (rel: string, content: string) => {
      const abs = path.join(cfg.notebook, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, content)
    }
    write('notes/live.md', '# Live\n')
    write('notes/manual.md', '# Still active\n')
    write('archive/notes/old.md', oldFrontmatter)
    write('archive/notes/first-route.md', oldFrontmatter + '# Moon Route\n')
    write('notes/another-route.md', '# Moon Route\n')
    const memory = [
      '# Memory', '',
      '- Active source [[notes/live|alias]]',
      '- Active manual source [[notes/manual]]',
      '- Stale claim with both links [[notes/live]]',
      '  source: [[notes/old#Summary|context]]',
      '  ~~~', '  stale code sample', '  ~~~',
      '- Explicit archive in active entry [[archive/notes/old]]',
      '- Ambiguous title [[Moon Route]]',
      '- Unresolved path [[notes/missing]]',
      '- Fenced example', '  ~~~', '  [[notes/old]]', '  ~~~',
      '- [superseded 2026-01-02] Retired history [[notes/old]] → [[notes/live]]', '',
      'Historical prose [[archive/notes/old]]', '',
    ].join('\n')
    write('MEMORY.md', memory)
    const payload = buildMemoryPayload(cfg)
    expect(payload.blockedEntries).toBe(2)
    expect(payload.retiredEntries).toBe(1)
    expect(memoryCapacity(cfg).dropCandidates.map((row) => row.title).join(' ')).not.toMatch(/Stale claim|Explicit archive/)
    for (const kept of ['Active source', 'Active manual source', 'Ambiguous title', 'Unresolved path', 'Fenced example', 'Historical prose']) {
      expect(payload.text).toContain(kept)
    }
    for (const omitted of ['Stale claim', 'stale code sample', 'Explicit archive', 'Retired history']) {
      expect(payload.text).not.toContain(omitted)
    }
    expect(fs.readFileSync(path.join(cfg.notebook, 'MEMORY.md'), 'utf8')).toBe(memory)

    // Neither a live second source nor a matching query makes a blocked entry eligible for Recall.
    expect(entryPointsOf(cfg, [], { query: 'stale claim' }).points).toEqual([])
    expect(entryPointsOf(cfg, [], { query: 'active source' }).points).toContainEqual(expect.objectContaining({ path: 'notes/live.md' }))
    expect(entryPointsOf(cfg, [], { query: 'ambiguous title' }).points).toContainEqual(expect.objectContaining({ resolved: false }))

    const lint = memoryLinkIssues(cfg, [])
    const blocked = lint.items.filter((item) => item.reason === 'superseded')
    expect(blocked.map((item) => [item.line, item.path, item.replacementPath])).toEqual([
      [5, 'archive/notes/old.md', 'notes/live.md'], [10, 'archive/notes/old.md', 'notes/live.md'],
    ])
    expect(lint.retiredBroken).toBe(0)
    expect(formatMemoryLinks(lint)).toContain('MEMORY.md:5 [[notes/old]] (superseded → archive/notes/old.md; replacement: notes/live.md)')

    // Cache follows source changes even though MEMORY itself stays byte-identical.
    write('notes/manual.md', oldFrontmatter)
    expect(buildMemoryPayload(cfg).text).not.toContain('Active manual source')
    write('notes/old.md', '# Live again\n')
    const updated = buildMemoryPayload(cfg)
    expect(updated.text).toContain('Stale claim with both links')
    expect(updated.text).not.toContain('Explicit archive')
    fs.rmSync(path.join(cfg.notebook, 'notes/live.md'))
    expect(memoryLinkIssues(cfg, []).items.find((item) => item.path === 'archive/notes/old.md')?.replacementPath).toBeUndefined()
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})
