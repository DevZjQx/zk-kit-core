/**
 * Memory entry format rules (single source of truth): memory / dream / lint all use them,
 * so "what counts as retired" and "which day counts as a date" are never defined three times and half-updated.
 *
 * Mechanical parsing only, no semantic judgment:
 *   · Entry = top-level list item + its indented continuation lines (matching MEMORY.md conventions);
 *   · Retired = first line `- [superseded ...]` (case-insensitive);
 *   · Date = `YYYY-MM-DD` on the first line, and it must be a real calendar date (`2026-99-99` is invalid);
 *   · A fenced code block belongs wholly to its entry as continuation: `- ` / `[[...]]` inside are examples,
 *     not entries or sources.
 */
import { fenceMask, withoutFences } from './fence.ts'

/** Top-level list item; indented sub-items count as continuation, not new entries */
const LIST_ITEM = /^(?:[-*+]|\d+[.)])\s+/
/** Retired entry: `- [superseded 2026-01-01] old conclusion → [[new conclusion]]`. Must be case-insensitive, same as lint */
const RETIRED = /^\s*(?:[-*+]|\d+[.)])\s+\[superseded\b/i
/** Line-level rule (for memory page badges); shares RETIRED */
export const RETIRED_ENTRY_RE = RETIRED
/** Only mechanically parseable dates: `YYYY-MM-DD` and actually validated (not just regex match) */
const DATE = /\b(\d{4})-(\d{2})-(\d{2})\b/

function validDate(y: string, m: string, d: string): boolean {
  const year = Number(y)
  const month = Number(m)
  const day = Number(d)
  const at = new Date(year, month - 1, day)
  return at.getFullYear() === year && at.getMonth() === month - 1 && at.getDate() === day
}

function firstLine(entry: string): string {
  return entry.split('\n', 1)[0] ?? ''
}

/** List entries (including indented continuations). Prose without list items is not an entry — truncation handles paragraphs */
export function splitMemoryEntries(body: string): string[] {
  const out: string[] = []
  let current: string[] | null = null
  const flush = (): void => {
    if (current) out.push(current.join('\n'))
    current = null
  }
  const lines = String(body ?? '').split('\n')
  const fenced = fenceMask(lines)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    // A whole fence belongs to the current entry: it neither starts a new entry nor misclassifies following lines
    if (fenced[i]) {
      if (current) current.push(line)
      continue
    }
    if (LIST_ITEM.test(line)) {
      flush()
      current = [line]
    } else if (current && /^\s+\S/.test(line)) {
      current.push(line)
    } else {
      flush()
    }
  }
  flush()
  return out
}

/** true = entry first line is `[superseded ...]` (case-insensitive) */
export function isRetiredEntry(entry: string): boolean {
  return RETIRED.test(firstLine(entry))
}

/** Date on the entry's first line; null when missing or invalid (`2026-99-99` is not guessed as December) */
export function entryDate(entry: string): string | null {
  const m = DATE.exec(firstLine(entry))
  if (!m) return null
  return validDate(m[1], m[2], m[3]) ? `${m[1]}-${m[2]}-${m[3]}` : null
}

/**
 * Wiki-link sources in an entry; only checks presence, existence is lint's job.
 * Target must be non-blank: `[[   ]]` is not a source (lint's `WIKI_LINK` also treats blank targets as no link);
 * `[[target|alias]]` / `[[target#section]]` count.
 */
const LINK = /\[\[[^\]\n]*\S[^\]\n]*\]\]/

/**
 * Memory format debt (P1): live entry count, entries without dates, entries without source links.
 * This is the **only** definition: injected hints, the memory page, and `zk_lint`'s `memoryLinks` all count here,
 * so the same MEMORY never gives three different "N entries without sources".
 */
export interface MemoryFormatDebt {
  total: number
  undated: number
  unlinked: number
}

/**
 * Count format debt: mechanical counting only, never guess dates or invent sources — humans and the agent write those.
 * Injection and the memory page only surface gaps; otherwise "evict by date" would do nothing on old undated libraries.
 * Retired entries do not count: they are retired by convention and should not keep being flagged for format.
 */
export function memoryFormatDebt(body: string): MemoryFormatDebt {
  const entries = splitMemoryEntries(body).filter((entry) => !isRetiredEntry(entry))
  let undated = 0
  let unlinked = 0
  for (const entry of entries) {
    if (!entryDate(entry)) undated += 1
    if (!LINK.test(withoutFences(entry))) unlinked += 1
  }
  return { total: entries.length, undated, unlinked }
}

/**
 * Ordering debt: mechanical visibility for AGENTS.md's two rules "new entries at top; over budget, drop oldest by date".
 * Only counts facts on disk and changes nothing — violations are handled by humans and the agent; the plugin never
 * moves entries or guesses which should stay.
 *
 * Shares `splitMemoryEntries` / `isRetiredEntry` / `entryDate` with `memoryFormatDebt`:
 * retired entries excluded, undated entries excluded from ordering (already reported by `undated`), fenced examples
 * not entries. Injection hints / memory page / `zk_lint` / `zk_context` all use this one; no four different numbers.
 */
export interface MemoryOrderDebt {
  /** Live entries newer than every dated entry above them; >0 = a new entry was not placed at top */
  outOfOrder: number
  /** Position of the newest dated entry among live entries (1-based); 0 = no dated live entries */
  newestAt: number
  /** How many entries share the oldest date; >1 = "drop oldest by date" is ambiguous and position decides */
  oldestTies: number
  /** Oldest date YYYY-MM-DD; empty string when no dated live entries */
  oldestDate: string
}

export function memoryOrderDebt(body: string): MemoryOrderDebt {
  const entries = splitMemoryEntries(body).filter((entry) => !isRetiredEntry(entry))
  const dated = entries
    .map((entry, index) => ({ at: index + 1, date: entryDate(entry) }))
    .filter((row): row is { at: number; date: string } => row.date !== null)
  if (dated.length === 0) return { outOfOrder: 0, newestAt: 0, oldestTies: 0, oldestDate: '' }

  let maxSeen = ''
  let outOfOrder = 0
  let newestDate = ''
  let newestAt = 0
  for (const row of dated) {
    // Newer than every entry above: per "new entries at top" it should be first
    if (maxSeen && row.date > maxSeen) outOfOrder += 1
    if (row.date > maxSeen) maxSeen = row.date
    if (row.date > newestDate) {
      newestDate = row.date
      newestAt = row.at
    }
  }
  const oldestDate = dated.reduce((min, row) => (row.date < min ? row.date : min), dated[0]!.date)
  const oldestTies = dated.filter((row) => row.date === oldestDate).length
  return { outOfOrder, newestAt, oldestTies, oldestDate }
}

/**
 * Remove retired entries (whole entries, no partial lines) and return the body plus removed count.
 * Files on disk are untouched — omission only happens on the injection path; memory page / git still see them.
 */
export function stripRetiredEntries(body: string): { body: string; count: number } {
  const out: string[] = []
  let count = 0
  let skipping = false
  const lines = String(body ?? '').split('\n')
  const fenced = fenceMask(lines)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    // `- [superseded ...]` inside fences are examples, not retirement checks
    if (fenced[i]) {
      out.push(line)
      continue
    }
    if (LIST_ITEM.test(line)) {
      skipping = RETIRED.test(line)
      if (skipping) {
        count += 1
        continue
      }
      out.push(line)
      continue
    }
    if (skipping) {
      // Continuation lines and immediately following blank lines go with the entry: no holes left by deletion
      if (!line.trim() || /^\s+\S/.test(line)) continue
      skipping = false
    }
    out.push(line)
  }
  return { body: out.join('\n').replace(/\n{3,}/g, '\n\n').trim(), count }
}

/**
 * Local calendar days since a date (not ms diff / 86400000 rounded — DST would give 6.958 days).
 * Returns null for invalid dates; future dates return negative numbers (callers decide how to report).
 */
export function daysSinceDate(date: string, now: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? '').trim())
  if (!m || !validDate(m[1], m[2], m[3])) return null
  const at = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((today.getTime() - at.getTime()) / 86_400_000)
}
