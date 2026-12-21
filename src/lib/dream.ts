/**
 * Dreaming: provide material only, write no files.
 *
 * Promoting to MEMORY.md and writing DREAMS.md are the agent's semantic work; this does three mechanical things:
 *   · Notes added in the last N days (mechanical rules reject non-promotable ones with reasons; journals are not
 *     candidates, their loose ends get their own section);
 *   · Unchecked items in daily `## Loose ends` sections;
 *   · Most cited notes (one `zk graph` counts inbound links).
 * "rejected" is mechanical rules, not relevance judgment: authority=informal and untagged — do not add more.
 *
 * Promotion is a **gate**, and the gate must know what is already inside: read MEMORY.md to detect
 * "already promoted", remove those from candidates and list them separately — otherwise the same notes repeat
 * every week unchanged and after a few rituals nobody looks again.
 * The window also no longer defaults to a fixed 7 days but follows DREAMS.md's "last dream": missing a week
 * never permanently pushes notes out of the window.
 */
import fs from 'node:fs'
import path from 'node:path'
import type { Config } from '../config/store.ts'
import type { Completeness, NoteRecord } from './zk.ts'
import { GRAPH_BUDGET_NOTES, graphEdges, localDate, scanNotes } from './zk.ts'
import { parseFrontmatter } from './frontmatter.ts'
import { withoutFences } from './fence.ts'
// memory.ts also imports this module (DREAM_INTERVAL_DAYS / daysSinceDream): used only at runtime,
// circular references are safe in ESM — never call memoryUsage at module top level.
import { memoryUsage } from './memory.ts'
import type { MemoryUsage } from './memory.ts'
import { entryDate, isRetiredEntry, memoryEntryRanges, stripRetiredEntries } from './memory-format.ts'
import { appendMemoryVerification, citationStatus, isVerificationVerdict, memoryClaimId, readMemoryVerifications } from './memory-verification.ts'
import type { EvidenceStatus, MemoryVerification, VerificationCitation, VerificationVerdict } from './memory-verification.ts'
import { isDayString } from './dates.ts'
import { isMetaPath } from './meta.ts'
import {
  MAX_EVIDENCE_ENTRIES, MAX_EVIDENCE_SOURCES, MAX_EVIDENCE_TARGETS, evidenceReferencesOf, noteEvidenceOf,
} from './evidence.ts'
import type { EvidenceReference, NoteEvidence } from './evidence.ts'
import { sessionEvidenceResolver } from './session-evidence.ts'
import type { EvidenceIssueReason, SessionLocation } from './session-evidence.ts'
import { normalizeTitle, noteKey, resolveWikiTarget, supersededWikiPath, WIKI_LINK, wikiIndex, wikiLinkTargets } from './wikilink.ts'
import { AUDIT_RATE, hasRecallSignal, readRecallSignal } from './recall-signal.ts'
// Mechanical retirement rules live in lib/retire.ts (shared parsing rules with lint).
import { retireCandidatesOf, retireEntrySummary } from './retire.ts'
import type { DreamRetireCandidate } from './retire.ts'

export { MAX_RETIRE, STALE_DAYS } from './retire.ts'
export type { DreamRetireCandidate } from './retire.ts'

/** Max items returned per section */
export const MAX_ITEMS = 50
/** topCited takes only top few: a hint of "repeatedly cited this week", not a leaderboard */
export const TOP_CITED = 10
/** Max unpromoted notes outside the window: missing a week must not permanently drop them */
export const MAX_BACKLOG = 10
/** Min length for title containment matches: short titles ("RAG", "quota") collide with arbitrary sentences */
export const MIN_TITLE_MATCH = 6

/** `## Loose ends` (plus legacy localized headings) all count (case-insensitive, singular and plural) */
const LOOSE_HEADING = /^##\s+(loose ends?|\u672a\u5b8c\u6210|\u5f85\u529e(?:\u4e8b\u9879)?)\s*$/i

/** Weekly rhythm: AGENTS.md's "Weekly" uses this many days. No timers; only memory injection reminds when due */
export const DREAM_INTERVAL_DAYS = 7

/** DREAMS.md marker line: `Last dream: 2026-10-22` (tolerates list markers / blockquotes / bold) */
const DREAM_STAMP = /^\s*(?:[-*+>]\s*)?(?:\*\*)?\u4e0a\u6b21\u505a\u68a6(?:\*\*)?\s*[\uFF1A:]\s*(\d{4})-(\d{2})-(\d{2})\s*$/

/**
 * Read the "last dream" date (YYYY-MM-DD) from DREAMS.md.
 * Only a clean standalone line counts: this value is **written by a human/agent**, so if embedded in a sentence
 * prefer "none" over guessing.
 */
export function lastDreamDate(body: string): string | null {
  for (const line of String(body ?? '').split('\n')) {
    const m = DREAM_STAMP.exec(line)
    if (m) return `${m[1]}-${m[2]}-${m[3]}`
  }
  return null
}

/**
 * Days since last dream. Counts **local calendar days** (not ms diff / 86400000 rounded —
 * DST would produce 6.958 days, flooring to 6, so "7 full days" would never arrive).
 */
export function daysSinceDream(last: string, now: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(last ?? '').trim())
  if (!m) return null
  const at = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  if (Number.isNaN(at.getTime())) return null
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((today.getTime() - at.getTime()) / 86_400_000)
}

export interface DreamOptions {
  /** Window days; when omitted = calendar days since DREAMS.md "last dream" (7 if absent) */
  days?: number
  /** For tests; defaults to now */
  now?: Date
  /** Override `graphBudgetNotes` (default 2000); tests only, set 0 to exercise the large-library path */
  graphBudget?: number
}

export interface DreamCandidate {
  title: string
  path: string
  type: string
  authority: string
  tags: string[]
  created: string
  /** First-paragraph summary of the body (not zk's lead — that is just the title line) — material without reading full text */
  lead: string
  /** Inbound link count (how many notes link to it) */
  cited: number
  /** Inbound sources (up to 5): why these notes cite it; reading them restores context better than the candidate itself */
  citedBy: string[]
  /** true = already in MEMORY.md (link hit or title containment); never enters newNotes */
  promoted: boolean
  /** How detected: link = `[[link]]` in MEMORY; title = entry contains the title; '' = not promoted */
  promotedBy: 'link' | 'title' | ''
  /** How many journal entries mention it (inbound links measure author centrality; journals are closer to "used") */
  dailyMentions: number
  /** How many distinct dates those journals cover (recurrence across days is stronger than repeated cites) */
  daysMentioned: number
  /** Latest date mentioned in a journal (YYYY-MM-DD); empty string if none */
  lastMentioned: string
}

export interface DreamRejection {
  title: string
  path: string
  reason: string
}

export interface DreamLooseEnds {
  path: string
  /** Journal date (YYYY-MM-DD) */
  date: string
  items: string[]
}

export interface DreamCited {
  title: string
  path: string
  cited: number
  dailyMentions: number
  daysMentioned: number
  lastMentioned: string
  /** 15.2: only when recall signal is active — recall days / search kinds that hit */
  recallDays?: number
  recallKinds?: number
}

/** Checkable evidence for a conclusion: source notes' reference material; report only, no truth judgment */
export interface DreamEvidenceSource extends NoteEvidence {
  /** Source note relative path */
  path: string
  /** 1 = directly from MEMORY entry's `[[source]]`; 2 = one more hop from a reference section */
  hop: 1 | 2
}

export interface DreamEvidenceEntry {
  claimId: string
  /** One-based line in MEMORY.md at the time of this scan. */
  line: number
  evidenceStatus: EvidenceStatus
  citations: VerificationCitation[]
  superseded: boolean
  verdict: VerificationVerdict
  lastVerification?: MemoryVerification
  /** Conclusion first-line summary (up to 100 chars, same rule as retireCandidates) */
  entry: string
  /** YYYY-MM-DD; empty string when no parseable date */
  date: string
  /** No checkable material was found within the evidence scan. */
  unverified: boolean
  sources: DreamEvidenceSource[]
  locations: Array<SessionLocation & { from: string }>
  issues: Array<EvidenceReference & { from: string; reason: EvidenceIssueReason }>
}

/**
 * Side-by-side material: live MEMORY.md conclusions → source notes → quotes / external URLs.
 *
 * Notes are lossy compressed judgments; truth is outside them. This does not judge for the model; it puts
 * "what to check against" in front of you and records how many conclusions lack material (gaps are recorded).
 * Appears only when there are live entries and never enters injected payloads.
 */
export interface DreamEvidence {
  /** Total live conclusions */
  total: number
  /** Scanned conclusions with no checkable evidence (among entries below). */
  unverified: number
  /** One line per conclusion (including unverified), up to MAX_EVIDENCE_ENTRIES */
  entries: DreamEvidenceEntry[]
  verificationError?: string
}

export interface DreamResult {
  notebook: string
  windowDays: number
  since: string
  /** true = scan limit hit; window and ranking are incomplete */
  truncated: boolean
  /** Tri-state: complete / partial (scan limit hit) / unknown (scan output unparseable) */
  completeness: Completeness
  /** Scan limit for this run (MAX_SCAN) */
  scanLimit: number
  /**
   * true = library too large (> effective `graphBudget`, default `graphBudgetNotes = 2000`); no full graph built for inbound stats.
   * All `cited` / `citedBy` are 0 and `topCited` is empty — that means "not computed", not "nobody cited it".
   * A 10k full graph takes 26–31 s / 17 MB, and dream produces material; not worth dragging the tool past 60 s for one summary.
   */
  graphSkipped: boolean
  /** Effective full-graph cap (`graphBudgetNotes` or caller override): graphSkipped is computed against it */
  graphBudget: number
  /** Stable ID: count of non-journal notes missing `id`; read-only count, never backfilled */
  missingId: number
  /** Memory usage (same rule as injection / settings): know remaining budget before promoting */
  memory: MemoryUsage
  counts: {
    window: number
    daily: number
    candidates: number
    rejected: number
    looseEnds: number
    /** Notes in window already promoted to MEMORY.md (moved out of candidates into alreadyPromoted) */
    promoted: number
    /** Notes outside window, unpromoted, passing mechanical gate (only first MAX_BACKLOG returned) */
    backlog: number
  }
  newNotes: DreamCandidate[]
  /** In window but already in MEMORY.md: not dropped; the agent needs to know "mentioned last week, still here" */
  alreadyPromoted: DreamCandidate[]
  /** Outside window and still unpromoted: missing one run does not permanently drop them */
  backlog: DreamCandidate[]
  rejected: DreamRejection[]
  topCited: DreamCited[]
  dailyLooseEnds: DreamLooseEnds[]
  /** Entries selected by mechanical rules as "consider retiring" (material only, never writes MEMORY.md) */
  retireCandidates: DreamRetireCandidate[]
  /** Only when live MEMORY entries exist: side-by-side material conclusions → source notes → quotes / URLs (read-only, never injected) */
  evidence?: DreamEvidence
  /** 15.2: only when recall signal is active — fixed-rate, score-independent sampling outside window to add gate positives */
  auditSamples?: DreamCandidate[]
}

/**
 * Extract Loose ends sections from a journal body.
 * `- [x]` is done and skipped; `- [ ]` and plain list items both count (checked state matters more than format).
 */
export function looseEndsOf(content: string): string[] {
  const out: string[] = []
  let inside = false
  for (const raw of String(content ?? '').split('\n')) {
    const line = raw.trim()
    if (/^#{1,2}\s/.test(line)) {
      inside = LOOSE_HEADING.test(line)
      continue
    }
    if (!inside || !line) continue
    if (/^-\s*\[[xX]\]/.test(line)) continue
    const item = line.replace(/^[-*+]\s+/, '').replace(/^\[[ xX]\]\s*/, '').trim()
    if (item) out.push(item)
  }
  return out
}

/**
 * Mechanical rejection rules (only two, do not add semantic judgment):
 *   · authority=informal — spoken/unverified source; pollutes conclusions in long-term memory;
 *   · No tags — tags are the only deterministically filterable dimension; untagged notes can only be found
 *     by full-text search after promotion (CJK search no longer drops them, but "by topic" still needs tags).
 */
export function rejectionReason(note: NoteRecord): string | null {
  if (note.authority === 'informal') return 'authority: informal (spoken/unverified source)'
  if (note.tags.length === 0) return 'no tags (nothing to filter by; after promotion only full-text search can find it)'
  return null
}

function isUnder(rel: string, dir: string): boolean {
  const d = dir.replace(/\/+$/, '')
  return rel === d || rel.startsWith(d + '/')
}

/**
 * Calendar date of a note.
 *
 * When backfilling a journal, `zk_daily --date` changes only the filename while zk's `created` stays today —
 * filtering the window by created would count October entries as this week's. So: journals use filename,
 * other notes use frontmatter `date`, falling back to created only when neither exists (old note behavior unchanged).
 */
export function noteDate(cfg: Config, note: NoteRecord): string {
  if (isUnder(note.path, cfg.dailyDir)) {
    const stem = path.basename(note.path, path.extname(note.path))
    if (isDayString(stem)) return stem
  } else {
    const raw = note.metadata?.date
    const value = typeof raw === 'string' ? raw.trim() : ''
    if (isDayString(value)) return value
  }
  return localDate(note.created)
}

/** Date string → local midnight ms; invalid dates return NaN */
function dayMs(day: string): number {
  if (!isDayString(day)) return Number.NaN
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year as number, (month as number) - 1, date as number).getTime()
}

/**
 * Mechanical summary: first body paragraph after frontmatter, whitespace collapsed, max 200 chars.
 * Why not NoteRecord.lead: zk's lead is the first line (usually the title), which is uninformative as summary.
 * On read failure fall back to lead (even if title line) so one bad file never fails the whole dream batch.
 */
function excerptOf(cfg: Config, note: NoteRecord): string {
  let body = ''
  try {
    const abs = note.absPath || path.join(cfg.notebook, note.path)
    body = parseFrontmatter(fs.readFileSync(abs, 'utf8')).body
  } catch {
    return note.lead
  }
  const parts: string[] = []
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    if (!line) {
      if (parts.length) break
      continue
    }
    if (/^#{1,6}\s/.test(line)) {
      if (parts.length) break
      continue
    }
    parts.push(line)
    if (parts.join(' ').length >= 200) break
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 200) || note.lead
}

/**
 * Window defaults to following DREAMS.md: days since last dream = window days.
 * With a fixed 7 days, missing a week or waiting ten days would push out-of-window notes out of every section forever —
 * that is "gone forever", not "not selected this time". Missing DREAMS.md / invalid date → fall back to 7 days (old behavior).
 * Explicit `--days` still wins: callers see exactly what they ask for.
 */
function windowDaysOf(cfg: Config, now: Date, explicit?: number): number {
  const clamp = (n: number): number => Math.min(365, Math.max(1, Math.trunc(n)))
  if (explicit !== undefined) return clamp(explicit)
  let body = ''
  try { body = fs.readFileSync(path.join(cfg.notebook, 'DREAMS.md'), 'utf8') } catch { return DREAM_INTERVAL_DAYS }
  const last = lastDreamDate(body)
  const days = last ? daysSinceDream(last, now) : null
  return days === null ? DREAM_INTERVAL_DAYS : clamp(days)
}

/**
 * Promoted set: `[[links]]` in MEMORY.md + titles appearing in plain-text entries.
 *
 * Why a second path: in real MEMORY.md files 6 of 7 entries were plain text (no links); link-only checks missed them,
 * and those are exactly the weekly repeating candidates. Title containment is string comparison only and requires
 * title ≥ 6 chars — short titles ("RAG", "quota") can collide in any sentence; prefer duplicate reports over guessing.
 *
 * Retired entries must be handled separately (order matters):
 *   · Link matching uses the **raw text** — `→ [[new conclusion]]` in retired lines is a valid "promoted" pointer;
 *   · Title matching uses text **after removing retired lines** — old conclusions in retired lines must not count as
 *     promoted, or a note reusing the title after archiving could never become a candidate again.
 */
function promotionsOf(cfg: Config, notes: NoteRecord[]): Map<string, 'link' | 'title'> {
  const out = new Map<string, 'link' | 'title'>()
  let body = ''
  try { body = fs.readFileSync(path.join(cfg.notebook, 'MEMORY.md'), 'utf8') } catch { return out }
  if (!body.trim()) return out

  const index = wikiIndex(notes)
  const byPath = new Map(notes.map((n) => [n.path, n]))
  // `[[...]]` inside code blocks are examples, not "already promoted"
  const clean = withoutFences(body)
  for (const match of clean.matchAll(WIKI_LINK)) {
    const hit = resolveWikiTarget(cfg, String(match[1] ?? '').trim(), index)
    // Resolution gives a path; key by identity: a note with an id stays the same after rename and is not promoted twice.
    const note = byPath.get(hit.path)
    if (hit.status === 'live' && note) out.set(noteKey(note), 'link')
  }

  const lines = withoutFences(stripRetiredEntries(body).body).split('\n').map((line) => normalizeTitle(line)).filter(Boolean)
  for (const note of notes) {
    const key = noteKey(note)
    if (out.has(key)) continue
    const title = normalizeTitle(note.title)
    if ([...title].length < MIN_TITLE_MATCH) continue
    if (lines.some((line) => line.includes(title))) out.set(key, 'title')
  }
  return out
}

/** Read the entries used by both Dream and explicit verification. */
function readMemoryClaims(cfg: Config) {
  let body: string
  try { body = fs.readFileSync(path.join(cfg.notebook, 'MEMORY.md'), 'utf8') } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
  return memoryEntryRanges(body.split('\n'))
}

function evidenceOfMemory(cfg: Config, notes: NoteRecord[], completeness: Completeness): DreamEvidence | null {
  const live = readMemoryClaims(cfg).filter(({ entry }) => !isRetiredEntry(entry))
  if (!live.length) return null

  const check = memoryEvidenceChecker(cfg, notes, completeness)
  const latest = new Map<string, MemoryVerification>()
  let verificationError: string | undefined
  try {
    for (const record of readMemoryVerifications(cfg)) latest.set(record.claimId, record)
  } catch (err) { verificationError = (err as Error).message }

  const entries = live.slice(0, MAX_EVIDENCE_ENTRIES).map(({ entry, start }) => {
    const report = check(entry, start + 1)
    const lastVerification = latest.get(report.claimId)
    return { ...report, verdict: lastVerification?.verdict ?? 'pending', ...(lastVerification ? { lastVerification } : {}) }
  })
  return {
    total: live.length, unverified: entries.filter((entry) => entry.unverified).length, entries,
    ...(verificationError === undefined ? {} : { verificationError }),
  }
}

/** Follow up to two note hops and check session citations in each reached reference section. */
function memoryEvidenceChecker(cfg: Config, notes: NoteRecord[], completeness: Completeness) {
  const index = wikiIndex(notes)
  const resolveSession = sessionEvidenceResolver(cfg.notebook)
  return (entry: string, line: number) => {
    const sources: DreamEvidenceSource[] = []
    const locations: DreamEvidenceEntry['locations'] = []
    const issues: DreamEvidenceEntry['issues'] = []
    const seenPaths = new Set<string>()
    const localQuotePaths = new Set<string>()
    type Citation = { ref: EvidenceReference; from: string }

    const noteCitations = (refs: EvidenceReference[], from: string): Citation[] => {
      const next: Citation[] = []
      for (const ref of refs) {
        if (ref.anchor === undefined) {
          next.push({ ref, from })
          continue
        }
        const result = resolveSession(ref.target, ref.anchor)
        if (typeof result === 'string') issues.push({ ...ref, from, reason: result })
        else locations.push({ ...result, from })
      }
      return next
    }

    const collect = (citations: Citation[], hop: 1 | 2, cap: number): Citation[] => {
      const next: Citation[] = []
      while (citations.length && sources.length < cap) {
        const { ref, from } = citations.shift()!
        const hit = resolveWikiTarget(cfg, ref.target, index, completeness)
        const reason = hit.status === 'missing' ? 'missing-note'
          : hit.status === 'unknown' ? (hit.path ? 'unreadable-note' : 'unresolved-note')
            : isMetaPath(hit.path) ? 'metadata-file' : undefined
        if (reason) {
          issues.push({ ...ref, from, reason })
          continue
        }
        if (seenPaths.has(hit.path)) continue
        seenPaths.add(hit.path)
        let content: string
        try { content = fs.readFileSync(path.join(cfg.notebook, hit.path), 'utf8') } catch {
          issues.push({ ...ref, from, reason: 'unreadable-note' })
          continue
        }
        const { references, hasLocalQuote, ...ev } = noteEvidenceOf(content)
        if (hasLocalQuote) localQuotePaths.add(hit.path)
        sources.push({ path: hit.path, hop, ...ev })
        next.push(...noteCitations(references, hit.path))
      }
      return next
    }
    const first = noteCitations(evidenceReferencesOf(withoutFences(entry)).slice(0, MAX_EVIDENCE_TARGETS), 'MEMORY.md')
    // Reserve one of the four note slots for the next hop, then use any spare space for hop 1.
    const second = collect(first, 1, MAX_EVIDENCE_SOURCES - 1)
    collect(second.slice(0, MAX_EVIDENCE_TARGETS), 2, MAX_EVIDENCE_SOURCES)
    if (sources.length < MAX_EVIDENCE_SOURCES) collect(first, 1, MAX_EVIDENCE_SOURCES)

    const hasMaterial = locations.length > 0 || sources.some((source) => source.quotes.length || source.urls.length)
    const citations: VerificationCitation[] = [
      ...locations.map(({ path, eventId, from }): VerificationCitation => ({ target: path, anchor: `event=${eventId}`, from, status: 'reachable' })),
      ...sources.flatMap(({ path, urls }): VerificationCitation[] => [
        ...(localQuotePaths.has(path) ? [{ target: path, status: 'reachable' } as const] : []),
        ...urls.map((url): VerificationCitation => ({ target: url, from: path, status: 'unchecked' })),
      ]),
      ...issues.map((issue): VerificationCitation => ({
        ...issue, status: issue.reason === 'unresolved-note' || issue.reason === 'session-too-large' ? 'unchecked' : 'unreachable',
      })),
    ]
    return {
      claimId: memoryClaimId(entry), line, entry: retireEntrySummary(entry), date: entryDate(entry) ?? '',
      superseded: isRetiredEntry(entry) || wikiLinkTargets(entry).some((target) => supersededWikiPath(cfg, target) !== undefined),
      evidenceStatus: citationStatus(citations), unverified: !hasMaterial, sources, locations, issues, citations,
    }
  }
}

/** Record an explicit review for an exact MEMORY entry. Evidence is checked locally at save time. */
export async function verifyMemoryClaim(
  cfg: Config, claimId: string, verdict: VerificationVerdict, signal?: AbortSignal,
): Promise<MemoryVerification> {
  if (!isVerificationVerdict(verdict)) throw new Error(`Invalid verification verdict: ${verdict}`)
  if (!/^[a-f0-9]{64}$/.test(claimId)) throw new Error('Expected a full claimId from dream')
  const { notes, completeness } = await scanNotes(cfg, {}, signal)
  const claim = readMemoryClaims(cfg).find(({ entry }) => memoryClaimId(entry) === claimId)
  if (!claim) throw new Error('MEMORY entry changed or no longer exists. Run dream for its current claimId.')
  const { evidenceStatus, superseded, citations } = memoryEvidenceChecker(cfg, notes, completeness)(claim.entry, claim.start + 1)
  const record: MemoryVerification = {
    claimId, claim: claim.entry, verdict, superseded, evidenceStatus, evidence: citations, checkedAt: new Date().toISOString(),
  }
  appendMemoryVerification(cfg, record)
  return record
}

export async function dreamNotebook(
  cfg: Config,
  opts: DreamOptions = {},
  signal?: AbortSignal,
): Promise<DreamResult> {
  const now = opts.now ?? new Date()
  // 15.2: off by default / empty sidecar means signalActive=false; all signal branches are inert and output byte-identical
  const recallSignal = readRecallSignal(cfg)
  const signalActive = hasRecallSignal(recallSignal)
  const windowDays = windowDaysOf(cfg, now, opts.days)
  const sinceMs = now.getTime() - windowDays * 86_400_000

  // Run sequentially: two zk processes refreshing the index at once collide on SQLite write lock (same in lint)
  const scan = await scanNotes(cfg, {}, signal)
  const notes = scan.notes
  // Full graph on 10k takes 26–31 s / 17 MB: over budget it is skipped and reported explicitly.
  // Budget comes from config (settings-tunable); opts.graphBudget is test override only.
  const graphBudget = Math.max(0, Math.trunc(opts.graphBudget ?? cfg.graphBudgetNotes ?? GRAPH_BUDGET_NOTES))
  const graphReady = notes.length <= graphBudget
  const edges = graphReady ? (await graphEdges(cfg, signal)).edges : []

  // Group inbound sources by target: counts citations and gives dream context (who cites it)
  const inbound = new Map<string, string[]>()
  for (const edge of edges) {
    if (edge.sourcePath === edge.targetPath) continue
    const sources = inbound.get(edge.targetPath) ?? []
    if (!sources.includes(edge.sourcePath)) sources.push(edge.sourcePath)
    inbound.set(edge.targetPath, sources)
  }
  const citedOf = (n: NoteRecord): number => inbound.get(n.path)?.length ?? 0

  // Usage signal: journals are the only layer recording real work over time, perfect as a recall log.
  // No new state: source paths and dates are already in loaded notes / edges.
  const byPath = new Map(notes.map((n) => [n.path, n]))
  const usageCache = new Map<string, Pick<DreamCandidate, 'dailyMentions' | 'daysMentioned' | 'lastMentioned'>>()
  const usageOf = (rel: string): Pick<DreamCandidate, 'dailyMentions' | 'daysMentioned' | 'lastMentioned'> => {
    const cached = usageCache.get(rel)
    if (cached) return cached
    const sources = (inbound.get(rel) ?? []).filter((p) => isUnder(p, cfg.dailyDir))
    const dates = new Set<string>()
    for (const source of sources) {
      // Journal filename is the date (zk's created is file creation time, so backfilled old entries would all be today);
      // fall back to created only when filename is not date-shaped (custom templates).
      const stem = path.basename(source, path.extname(source))
      const day = /^\d{4}-\d{2}-\d{2}$/.test(stem) ? stem : localDate(byPath.get(source)?.created ?? '')
      if (day) dates.add(day)
    }
    const sorted = [...dates].sort()
    const value = {
      dailyMentions: sources.length,
      daysMentioned: dates.size,
      lastMentioned: sorted.length ? sorted[sorted.length - 1] : '',
    }
    usageCache.set(rel, value)
    return value
  }

  const candidateOf = (note: NoteRecord, promotedBy: 'link' | 'title' | ''): DreamCandidate => ({
    title: note.title,
    path: note.path,
    type: note.type,
    authority: note.authority,
    tags: note.tags,
    created: noteDate(cfg, note),
    lead: excerptOf(cfg, note),
    cited: citedOf(note),
    citedBy: (inbound.get(note.path) ?? []).slice(0, 5),
    promoted: promotedBy !== '',
    promotedBy,
    ...usageOf(note.path),
  })

  const promoted = promotionsOf(cfg, notes)

  const windowNotes = notes
    .filter((n) => {
      const at = dayMs(noteDate(cfg, n))
      return Number.isFinite(at) && at >= sinceMs
    })
    .sort((a, b) => noteDate(cfg, b).localeCompare(noteDate(cfg, a)))

  const newNotes: DreamCandidate[] = []
  const alreadyPromoted: DreamCandidate[] = []
  const rejected: DreamRejection[] = []
  for (const note of windowNotes) {
    // Journals are not promotion candidates: their loose ends go to dailyLooseEnds; reporting "no tags" only adds noise
    if (isUnder(note.path, cfg.dailyDir)) continue
    // Report already-in-MEMORY first: otherwise the same notes repeat weekly and soon nobody looks
    const by = promoted.get(noteKey(note))
    if (by) {
      alreadyPromoted.push(candidateOf(note, by))
      continue
    }
    const reason = rejectionReason(note)
    if (reason) {
      rejected.push({ title: note.title, path: note.path, reason })
      continue
    }
    newNotes.push(candidateOf(note, ''))
  }

  // Outside window, unpromoted, passing mechanical gate: sort by citations so missing one run never drops them forever
  const backlogNotes = notes
    .filter((n) => {
      if (isUnder(n.path, cfg.dailyDir)) return false
      const at = dayMs(noteDate(cfg, n))
      if (Number.isFinite(at) && at >= sinceMs) return false
      if (promoted.has(noteKey(n))) return false
      return rejectionReason(n) === null
    })
    .sort((a, b) => citedOf(b) - citedOf(a) || a.title.localeCompare(b.title))

  const dailyLooseEnds: DreamLooseEnds[] = []
  let looseEndCount = 0
  for (const note of windowNotes) {
    if (!isUnder(note.path, cfg.dailyDir)) continue
    let body = ''
    try { body = fs.readFileSync(path.resolve(note.absPath || path.join(cfg.notebook, note.path)), 'utf8') } catch { continue }
    const items = looseEndsOf(body)
    if (!items.length) continue
    looseEndCount += items.length
    if (dailyLooseEnds.length < MAX_ITEMS) {
      dailyLooseEnds.push({ path: note.path, date: noteDate(cfg, note), items })
    }
  }

  // Sort note: days mentioned across journals beats repeated mentions on one day; then dailyMentions;
  // inbound count is last tie-breaker. Libraries without journals have both zeros and fall back to cited desc (compatible).
  // 15.2: when signal active, first recall day span → query diversity; when all zero the order matches original exactly.
  const topCited: DreamCited[] = notes
    .map((n) => {
      const r = recallSignal.byPath[n.path]
      return {
        title: n.title, path: n.path, cited: citedOf(n), ...usageOf(n.path),
        ...(r ? { recallDays: r.days.length, recallKinds: r.queryKinds.length } : {}),
      }
    })
    .filter((x) => x.cited > 0)
    .sort((a, b) =>
      (signalActive ? (b.recallDays ?? 0) - (a.recallDays ?? 0) || (b.recallKinds ?? 0) - (a.recallKinds ?? 0) : 0) ||
      b.daysMentioned - a.daysMentioned ||
      b.dailyMentions - a.dailyMentions ||
      b.cited - a.cited ||
      a.title.localeCompare(b.title),
    )
    .slice(0, TOP_CITED)

  // 15.2 audit stream: fixed rate, score-independent, deterministic (ignores cited / date, samples evenly by path order).
  // Only appears with active signal and samples from outside-window backlog — otherwise never-recalled notes never get "actually useful" evidence.
  const auditSamples: DreamCandidate[] = []
  if (signalActive) {
    const pool = [...backlogNotes].sort((a, b) => a.path.localeCompare(b.path))
    const step = Math.max(1, Math.round(1 / AUDIT_RATE))
    for (let i = 0; i < pool.length; i += step) auditSamples.push(candidateOf(pool[i]!, ''))
  }

  // Evidence lookup: returns null with no live MEMORY entries, so the whole key is omitted below
  const evidence = evidenceOfMemory(cfg, notes, scan.completeness)

  return {
    notebook: cfg.notebook,
    windowDays,
    since: localDate(new Date(sinceMs).toISOString()),
    truncated: scan.completeness !== 'complete',
    completeness: scan.completeness,
    scanLimit: scan.limit,
    graphSkipped: !graphReady,
    graphBudget,
    // Read-only count: old notes / journals lacking id is expected; journals are date-named with naturally stable paths, excluded
    missingId: notes.filter((n) => !n.id && !isUnder(n.path, cfg.dailyDir)).length,
    counts: {
      window: windowNotes.length,
      daily: windowNotes.filter((n) => isUnder(n.path, cfg.dailyDir)).length,
      candidates: newNotes.length,
      rejected: rejected.length,
      looseEnds: looseEndCount,
      promoted: alreadyPromoted.length,
      backlog: backlogNotes.length,
    },
    newNotes: newNotes.slice(0, MAX_ITEMS),
    alreadyPromoted: alreadyPromoted.slice(0, MAX_ITEMS),
    backlog: backlogNotes.slice(0, MAX_BACKLOG).map((n) => candidateOf(n, '')),
    rejected: rejected.slice(0, MAX_ITEMS),
    topCited,
    dailyLooseEnds,
    memory: memoryUsage(cfg),
    retireCandidates: retireCandidatesOf(cfg, notes, now, recallSignal, scan.completeness),
    // Evidence lookup: conditional key (omitted with no live MEMORY entries), material only, never injected
    ...(evidence ? { evidence } : {}),
    ...(signalActive ? { auditSamples } : {}),
  }
}
