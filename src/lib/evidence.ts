/**
 * Evidence for checking a conclusion (read-only, mechanical): a MEMORY conclusion → `[[source]]` note →
 * quotes and external URLs from the note's "References / Quotes" section.
 *
 * Why a separate layer: notes are compressed judgments; the ground truth lives outside them. The plugin
 * does not judge whether a conclusion is correct; it only puts "what to check it against" in front of you —
 * conclusions without checkable evidence are explicitly recorded, never silently omitted (gaps must be recorded).
 *
 * Fully pure parsing: writes no files, runs no zk, adds nothing to injected payloads, and does not count
 * against memory budget. Bounded truncation prevents one long note from blowing up tool output. Section
 * boundaries follow any markdown heading; fenced code blocks are skipped entirely (same rules as fence.ts).
 */
import { parseFrontmatter } from './frontmatter.ts'
import { fenceMask } from './fence.ts'
import { WIKI_LINK } from './wikilink.ts'

/** Max quotes / URLs / next-hop links per source */
export const MAX_EVIDENCE_QUOTES = 3
export const MAX_EVIDENCE_URLS = 3
export const MAX_EVIDENCE_LINKS = 3
/** Max source notes read per conclusion (first hop + one more hop from references) */
export const MAX_EVIDENCE_SOURCES = 4
/** Max `[[links]]` followed per conclusion */
export const MAX_EVIDENCE_TARGETS = 6
/** Max conclusions returned by one dream run (MEMORY.md is already budgeted; this is just a cap) */
export const MAX_EVIDENCE_ENTRIES = 20
/** Max characters per quote line */
const MAX_QUOTE_CHARS = 140

/**
 * Sections recognized as references: legacy localized reference headings, SOURCE_TEMPLATE's `## Quotes`,
 * and English `## References` / `## Sources` all count. Change aliases here only, not per caller.
 */
const EVIDENCE_HEADING = /^#{1,6}\s+(?:\u51fa\u5904|\u6765\u6e90\u539f\u6587|\u5f15\u6587|\u539f\u6587|Quotes?|Sources?|References?|Evidence)\s*$/i
/** Any heading is a section boundary; lines like `#tag` without a space are not headings */
const ANY_HEADING = /^#{1,6}\s+/
/** URLs stop at whitespace / quotes / parentheses; also exclude CJK punctuation so "(date)" is not swallowed */
const URL = /https?:\/\/[^\s<>"'`\(\)\]（）【】「」《》」，。；：！？、]+/g
const URL_TAIL = /[.,;:!?，。；：！？、）】》」]+$/
const LIST_MARK = /^\s*(?:[-*+]|\d+[.)])\s+/

export interface NoteEvidence {
  /** Quote lines from reference sections (list markers removed, whitespace collapsed), up to MAX_EVIDENCE_QUOTES */
  quotes: string[]
  /** http(s) URLs from reference sections, up to MAX_EVIDENCE_URLS */
  urls: string[]
  /** Raw `[[link]]` targets from reference sections, up to MAX_EVIDENCE_LINKS — one more hop reaches the source material */
  links: string[]
}

function pushUnique(out: string[], value: string, cap: number): void {
  const v = String(value ?? '').trim()
  if (!v || out.includes(v) || out.length >= cap) return
  out.push(v)
}

/**
 * Extract the contents of "References / Quotes" sections from a note.
 *
 * Reads only the body (frontmatter and fenced code blocks excluded); multiple matching sections merge,
 * ending at the next heading. Does not judge whether text is a real quote or whether it is correct —
 * that is for humans and the agent.
 */
export function noteEvidenceOf(content: string): NoteEvidence {
  const body = parseFrontmatter(String(content ?? '')).body
  const lines = body.split('\n')
  const fenced = fenceMask(lines)
  const quotes: string[] = []
  const urls: string[] = []
  const links: string[] = []
  let inside = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (fenced[i]) continue
    if (ANY_HEADING.test(line)) {
      inside = EVIDENCE_HEADING.test(line)
      continue
    }
    if (!inside) continue
    const text = line.replace(LIST_MARK, '').replace(/\s+/g, ' ').trim()
    if (!text) continue
    pushUnique(quotes, text.length > MAX_QUOTE_CHARS ? text.slice(0, MAX_QUOTE_CHARS) + '…' : text, MAX_EVIDENCE_QUOTES)
    for (const m of text.matchAll(URL)) {
      pushUnique(urls, String(m[0]).replace(URL_TAIL, ''), MAX_EVIDENCE_URLS)
    }
    for (const m of text.matchAll(WIKI_LINK)) pushUnique(links, String(m[1] ?? ''), MAX_EVIDENCE_LINKS)
  }
  return { quotes, urls, links }
}
