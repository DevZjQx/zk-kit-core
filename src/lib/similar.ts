/**
 * Title similarity (single implementation): shared by weekly lint and zk_new's write-path hints.
 *
 * Why a separate file: lint.ts already imports zk.ts, so zk.ts importing lint.ts would create a cycle;
 * similarity logic lives in a dependency-free module that both import downward.
 *
 * Purely mechanical: NFKC → lowercase → strip punctuation / whitespace, character-bigram Jaccard ≥ 0.6;
 * a short string (≥ 6 code points) contained in a longer one also matches. No semantic judgment, no model,
 * no index.
 */
import path from 'node:path'
import { normalizeTitle } from './wikilink.ts'

/** Lower bound for character-bigram Jaccard */
const SIMILAR_RATIO = 0.6
/** Minimum code-point length for a short string to match by containment */
const SIMILAR_SHORT = 6
/** Titles shorter than this many code points are not compared: too few bigrams (RAG / RAG 2 scores 0.67), noise > signal */
const SIMILAR_MIN = 4

/** Comparison form of a title: NFKC → lowercase → strip punctuation / whitespace; CJK characters unchanged, only typography differences removed */
function similarKey(title: string): string {
  return String(title ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
}

/** Character bigrams; a one-character title falls back to itself (otherwise the set is empty and never similar) */
function bigrams(key: string): Set<string> {
  const chars = [...key]
  const out = new Set<string>()
  for (let i = 0; i < chars.length - 1; i++) out.add(chars[i] + chars[i + 1])
  if (out.size === 0 && chars.length > 0) out.add(chars[0])
  return out
}

/** Jaccard similarity (0–1) */
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  for (const gram of a) if (b.has(gram)) shared += 1
  return shared / (a.size + b.size - shared)
}

/** Comparable form of a title: key + bigrams + code-point length */
export interface SimilarKey {
  key: string
  grams: Set<string>
  size: number
}

/**
 * Comparable title; empty titles and pure numbers (dates / IDs) return null.
 * Numeric-title similarity only reflects adjacent digits, not duplicate conclusions — a year of journal entries
 * would produce thousands of false positives.
 */
export function similarKeyOf(title: string): SimilarKey | null {
  const key = similarKey(title)
  if (!key || /^\d+$/.test(key)) return null
  // size counts code points ([...key].length), not UTF-16 .length: emoji / supplementary CJK in titles
  // would double the count and misidentify which string is shorter.
  return { key, grams: bigrams(key), size: [...key].length }
}

/**
 * Similarity of two titles (two decimals); null when not similar.
 * Containment matches report the 0.6 floor — a 0.5 score would make an already-reported match look contradictory.
 */
export function similarScore(a: SimilarKey, b: SimilarKey): number | null {
  if (a.size < SIMILAR_MIN || b.size < SIMILAR_MIN) return null
  const score = jaccard(a.grams, b.grams)
  if (score >= SIMILAR_RATIO) return Math.round(score * 100) / 100
  const [short, long, shortSize] = a.size <= b.size ? [a.key, b.key, a.size] : [b.key, a.key, b.size]
  if (shortSize >= SIMILAR_SHORT && long.includes(short)) return SIMILAR_RATIO
  return null
}

/** A similar candidate returned on the write path */
export interface SimilarCandidate {
  title: string
  /** Notebook-relative path */
  path: string
  /** Similarity (two decimals, ≥ 0.6) */
  score: number
}

/**
 * Write-path duplicate check (P2): existing titles in the same directory similar to title, up to max, highest score first.
 *
 * Hint only, never blocks: false positives would obstruct normal writing; merging is still a human decision.
 * Exact matches after normalization are left to duplicateTitles / createNote's hard check and not repeated here.
 * Archives are filtered out by the caller — this does not know Config and should not decide what counts as archived.
 */
export function similarCandidates(
  notes: ReadonlyArray<{ title: string; path: string }>,
  title: string,
  dir: string,
  max = 3,
): SimilarCandidate[] {
  const target = similarKeyOf(title)
  if (!target) return []
  const exact = normalizeTitle(title)
  const dirKey = dir.replace(/\/+$/, '')
  const out: SimilarCandidate[] = []
  for (const note of notes) {
    if (!note.path || path.posix.dirname(note.path) !== dirKey) continue
    // Untitled notes use the filename — same rule as `title || basename` in `similarTitles`,
    // otherwise write-path and weekly-lint candidate sets differ (even with identical scores).
    const otherTitle = note.title || path.basename(note.path, path.extname(note.path))
    if (!otherTitle) continue
    if (normalizeTitle(otherTitle) === exact) continue
    const other = similarKeyOf(otherTitle)
    if (!other) continue
    const score = similarScore(target, other)
    if (score === null) continue
    out.push({ title: otherTitle, path: note.path, score })
  }
  out.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path))
  return out.slice(0, max)
}

/**
 * Similar tags: write-path hints (`zk_new`) and weekly lint's "singleton tags" share one judgment.
 *
 * Why not reuse title similarity: titles require 4 code points (to avoid noise like "RAG / RAG 2"), but tags are
 * naturally short (`ver` / `mem` are 3); applying the 4-code-point floor would skip exactly the ones most worth merging.
 *
 * Only three **certain** shapes, no stemming, no cross-language guessing, no semantics:
 *   · Case only (`Agent` / `agent`);
 *   · Short string contained in a longer one, short ≥ 2 code points (`ver` ⊂ `version`, `mem` ⊂ `AI memory`);
 *   · Character-bigram Jaccard ≥ 0.6, both sides ≥ 2 code points (near spellings).
 */
export interface TagHit {
  tag: string
  /** How many notes in the notebook use it */
  count: number
  /** case = differs only by case (two spellings of the same thing); similar = containment or character similarity */
  kind: 'case' | 'similar'
}

/** Comparison form of a tag: NFKC → lowercase → trim. Punctuation preserved: `C++` and `C#` are different */
function tagKey(tag: string): string {
  return String(tag ?? '').normalize('NFKC').toLowerCase().trim()
}

/**
 * Existing tags similar to `tag`, up to `max`: case variants first, then by usage count descending.
 * `inventory` is supplied by the caller (write path uses a full-library snapshot before creating; lint uses a frequency table);
 * this reads no disk.
 */
export function similarTags(
  tag: string,
  inventory: Iterable<{ tag: string; count: number }>,
  max = 3,
): TagHit[] {
  const key = tagKey(tag)
  if (!key) return []
  const grams = bigrams(key)
  const out: TagHit[] = []
  for (const item of inventory) {
    if (item.tag === tag) continue
    const other = tagKey(item.tag)
    if (!other) continue
    let kind: TagHit['kind'] | null = null
    if (other === key) kind = 'case'
    else {
      // Count code points (not UTF-16 length), same as similarKeyOf
      const keySize = [...key].length
      const otherSize = [...other].length
      const [short, long, shortSize] = keySize <= otherSize ? [key, other, keySize] : [other, key, otherSize]
      if (shortSize >= 2 && long.includes(short)) kind = 'similar'
      else if (keySize >= 2 && otherSize >= 2) {
        const otherGrams = bigrams(other)
        if (jaccard(grams, otherGrams) >= SIMILAR_RATIO) kind = 'similar'
      }
    }
    if (kind) out.push({ tag: item.tag, count: item.count, kind })
  }
  out.sort((a, b) =>
    (a.kind === b.kind ? 0 : a.kind === 'case' ? -1 : 1) ||
    b.count - a.count ||
    a.tag.localeCompare(b.tag))
  return out.slice(0, max)
}
