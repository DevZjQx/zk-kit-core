/**
 * `[[link]]` resolution rules (shared by lint and dream).
 *
 * Why extracted: `zk_lint` asks "do source links in MEMORY still point to live notes", and `zk_dream` asks
 * "has this candidate already been promoted into MEMORY" — both must answer the same question (which note
 * does this `[[target]]` map to now). Duplicating the resolution order would eventually diverge and the same
 * MEMORY would get different answers from the two tools.
 *
 * Fixed order: literal path → with `.md` → same name under `archive/` → ID in index → live note title / filename.
 * Archive titles are **not** reverse-looked-up: archives are excluded from search by default; another index
 * would be a second source of truth.
 * When the index scan is incomplete, "not found" is not "does not exist": return `unknown` and let the caller choose wording.
 */
import fs from 'node:fs'
import path from 'node:path'
import type { Config } from '../config/store.ts'
import { withoutFences } from './fence.ts'
import { parseFrontmatter } from './frontmatter.ts'
import type { Completeness } from './zk.ts'

/** Accepts `[[path]]` / `[[path|alias]]` / `[[path#section]]`, capturing the path and optional fragment. */
export const WIKI_LINK = /\[\[([^\]|#]+)(?:#([^\]|]*))?(?:\|[^\]]*)?\]\]/g

export function isSessionEvidenceTarget(target: string): boolean {
  return /^raw\/.*\.jsonl$/i.test(target)
}

export function wikiLinkTargets(text: string): string[] {
  return withoutFences(text).split('\n')
    .flatMap((line) => Array.from(line.matchAll(WIKI_LINK), (match) => match[1]!.trim()))
    .filter(Boolean)
}

/** Normalize title: collapse whitespace + lowercase without altering characters (CJK unaffected; "A B" != "AB") */
export function normalizeTitle(title: string): string {
  return String(title ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
}

/**
 * Identity key for "same note": use the stable id when present, otherwise fall back to path for old notes / journals.
 * Rename / move / reindex does not change the frontmatter id, so this key does not drift with search addresses.
 */
export function noteKey(note: { id?: string; path: string }): string {
  const id = String(note.id ?? '').trim()
  return id ? `id:${id}` : `path:${note.path}`
}

/** Index of live notes: title and filename → path, stable id → path */
export interface WikiIndex {
  byTitle: Map<string, string>
  byId: Map<string, string>
}

export function wikiIndex(notes: Array<{ title: string; path: string; id?: string }>): WikiIndex {
  const byTitle = new Map<string, string>()
  const byId = new Map<string, string>()
  for (const note of notes) {
    for (const key of [normalizeTitle(note.title), normalizeTitle(path.basename(note.path, path.extname(note.path)))]) {
      if (key && !byTitle.has(key)) byTitle.set(key, note.path)
    }
    const id = String(note.id ?? '').trim()
    if (id && !byId.has(id)) byId.set(id, note.path)
  }
  return { byTitle, byId }
}

export type WikiStatus = 'live' | 'archived' | 'missing' | 'unknown'

export interface WikiResolution {
  status: WikiStatus
  /** Notebook-relative path; empty string when unresolved */
  path: string
  /**
   * true = the link itself points under `archive/` (an intentional reference to an old conclusion; supersede
   * rewrites links in this shape). Only "link still points at old path while the file moved" counts as drift —
   * both have status archived, but one is reported and the other is not.
   */
  explicit: boolean
}

function insideNotebook(cfg: Config, abs: string): boolean {
  const root = path.resolve(cfg.notebook)
  const p = path.resolve(abs)
  return p === root || p.startsWith(root + path.sep)
}

function isFile(abs: string): boolean {
  try { return fs.statSync(abs, { throwIfNoEntry: false })?.isFile() === true } catch { return false }
}

function fileStatus(abs: string): WikiStatus {
  try {
    return parseFrontmatter(fs.readFileSync(abs, 'utf8')).fields.status === 'superseded' ? 'archived' : 'live'
  } catch { return 'unknown' }
}

function relOf(cfg: Config, abs: string): string {
  return path.relative(cfg.notebook, abs).split(path.sep).join('/')
}

function targetPath(target: string): string {
  return target.replace(/\\/g, '/').replace(/^\.\//, '').trim()
}

/** Resolve only the literal path (including the old path of an archived note), never an index guess. */
function resolveWikiPath(cfg: Config, rel: string, observe?: (file: string) => void): WikiResolution | undefined {
  if (!rel) return undefined
  const candidates = /\.md$/i.test(rel) ? [rel] : [rel, `${rel}.md`]
  const archive = cfg.archiveDir.replace(/\/+$/, '')

  for (const candidate of candidates) {
    const abs = path.resolve(cfg.notebook, candidate)
    if (!insideNotebook(cfg, abs)) continue
    observe?.(abs)
    if (!isFile(abs)) continue
    const hit = relOf(cfg, abs)
    // An explicit archive/ path = intentional reference to an old conclusion (supersede rewrites links this way), not drift
    if (hit === archive || hit.startsWith(`${archive}/`)) {
      return { status: 'archived', path: hit, explicit: true }
    }
    return { status: fileStatus(abs), path: hit, explicit: false }
  }

  // Link still uses the pre-archive path while the file moved into archive/ — exactly the drift to catch
  if (!rel.startsWith(`${archive}/`)) {
    for (const candidate of candidates) {
      const abs = path.resolve(cfg.notebook, archive, candidate)
      if (!insideNotebook(cfg, abs)) continue
      observe?.(abs)
      if (!isFile(abs)) continue
      return { status: 'archived', path: relOf(cfg, abs), explicit: false }
    }
  }
}

/** Only deterministic path matches can block a MEMORY entry. Titles and IDs may be absent or ambiguous. */
export function supersededWikiPath(cfg: Config, target: string, observe?: (file: string) => void): string | undefined {
  const rel = targetPath(target)
  if (isSessionEvidenceTarget(rel)) return undefined
  if (!rel.includes('/') && !/\.md$/i.test(rel)) return undefined
  const hit = resolveWikiPath(cfg, rel, observe)
  return hit?.status === 'archived' ? hit.path : undefined
}

/** Suggest a replacement only if the stored link currently resolves to a live file. */
export function wikiReplacementPath(cfg: Config, oldPath: string): string | undefined {
  let content: string
  try { content = fs.readFileSync(path.join(cfg.notebook, oldPath), 'utf8') } catch { return undefined }
  const [target] = wikiLinkTargets(parseFrontmatter(content).fields['superseded-by'] ?? '')
  if (!target) return undefined
  const hit = resolveWikiPath(cfg, targetPath(target))
  return hit?.status === 'live' ? hit.path : undefined
}

/** Resolve a `[[target]]` to a concrete file: live / archived (including manual status) / missing / unknown */
export function resolveWikiTarget(
  cfg: Config, target: string, index?: WikiIndex, completeness: Completeness = 'complete',
): WikiResolution {
  const rel = targetPath(String(target ?? ''))
  if (!rel) return { status: 'missing', path: '', explicit: false }
  // Dream checks raw Pi references separately, including their event fragments.
  if (isSessionEvidenceTarget(rel)) return { status: 'unknown', path: '', explicit: false }
  const direct = resolveWikiPath(cfg, rel)
  if (direct) return direct
  const archive = cfg.archiveDir.replace(/\/+$/, '')

  // Stable ID takes precedence over title; an index hit does not prove "live", so still check file status.
  // This makes path / title / id references give the same answer for `status: superseded`.
  const indexed = index?.byId.get(rel) ?? index?.byTitle.get(normalizeTitle(rel))
  if (indexed) {
    const abs = path.resolve(cfg.notebook, indexed)
    if (insideNotebook(cfg, abs)) {
      const hit = relOf(cfg, abs)
      const status = hit === archive || hit.startsWith(`${archive}/`) ? 'archived' : fileStatus(abs)
      return { status, path: indexed, explicit: false }
    }
  }
  return { status: completeness === 'complete' ? 'missing' : 'unknown', path: '', explicit: false }
}
