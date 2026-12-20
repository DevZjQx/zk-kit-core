import type { Config } from '../config/store.ts';
import type { MemoryFormatDebt, MemoryOrderDebt } from './memory-format.ts';
import { type RecallSignal } from './recall-signal.ts';
import { PERSONA_META_FILES } from './meta.ts';
import type { MetaName } from './meta.ts';
/** The three priority-ordered meta files at vault root (defined in lib/meta.ts; local alias only) */
export declare const META_FILES: readonly ["AGENTS.md", "USER.md", "MEMORY.md"];
export type { MetaName };
export interface MemoryFileInfo {
    name: MetaName;
    present: boolean;
    /** Words actually entering payload (after truncation) */
    words: number;
    /** Original disk word count, including entries omitted before applying the budget */
    originalWords: number;
    /** Words occupied by explicitly retired entries */
    retiredWords: number;
    /** Words in active entries omitted because they point to superseded notes */
    blockedWords?: number;
}
/** One persona file (PERSONA.md) */
export interface PersonaFileInfo {
    name: (typeof PERSONA_META_FILES)[number];
    present: boolean;
    words: number;
}
/** Persona segment: always injected, not part of MEMORY truncation; over cap only warns */
export interface PersonaSegment {
    present: boolean;
    /** Persona body word count (including `## PERSONA.md` heading, excluding notice lines) — used for cap check */
    contentWords: number;
    /** Total persona segment words in payload (contentWords + notice lines) */
    words: number;
    /** Words in notice lines (0 = under persona cap) */
    noticeWords: number;
    budget: number;
    overBudget: boolean;
    /** contentWords - budget (0 = not over); use this everywhere instead of subtracting words */
    overWords: number;
    files: PersonaFileInfo[];
}
export interface MemoryPayload {
    /** Complete injectable text; empty string when both persona and memory are absent */
    text: string;
    words: number;
    budget: number;
    /** words / budget (two decimals; > 1 = over budget, usually AGENTS.md itself) */
    ratio: number;
    /** Body words truncated (excluding TOC; 0 = fully injected) */
    truncatedWords: number;
    /** Words in retired entries (kept on disk, omitted from injection; not truncation) */
    retiredWords: number;
    /** Retired entry count (same rule as `zk_lint.memoryLinks.retired`) */
    retiredEntries: number;
    /** Active entries omitted because they point to superseded notes */
    blockedEntries?: number;
    /** Words used by truncation TOC (0 = no TOC) */
    tocWords: number;
    /** Memory format debt (same `memoryFormatDebt` as injection hints and `zk_lint`): retired entries excluded */
    formatDebt: MemoryFormatDebt;
    /** Ordering debt (same `memoryOrderDebt` as injection hints, memory page, `zk_lint`): report only, never edit files */
    orderDebt: MemoryOrderDebt;
    /** AGENTS.md template version; 0 = no marker or no AGENTS.md (memory page uses `files[].present` to distinguish). Reads marker only, no lint */
    templateVersion: number;
    files: MemoryFileInfo[];
    persona: PersonaSegment;
    /** Total the model actually receives (countWords(text), including frame / dream reminder / notice / persona notices) */
    totalWords: number;
    /** totalWords - persona body - memory content: overhead of frame, dream reminder, notices, and persona notices */
    overheadWords: number;
}
/** Shared by doctor / settings: `AGENTS 193 · USER 30 · MEMORY 22 (was 82) (retired 10)`.
 *  "was X" reflects truncation only (retired already subtracted); retired entries are kept on disk and omitted,
 *  listed in their own parentheses — never mixed into one number. */
export declare function formatFileShares(files: MemoryFileInfo[], tocWords?: number): string;
/** Word count: CJK counts 2 chars = 1 word, everything else splits on whitespace */
export declare function countWords(text: string): number;
/**
 * Build the injection payload. Pure file reads, no zk, no mkdir: returns empty payload if notebook does not exist.
 *
 * The host attaches this to the system prompt's text function — **re-evaluated every step**. So there is a
 * fingerprint-invalidated cache: unchanged files (the common consecutive-step case) reuse the payload without
 * rereading or recounting; editing MEMORY.md is visible on the next evaluation.
 *
 * Source paths are also stamped: a note can be replaced or superseded without touching MEMORY.md.
 * @returns payload; `text === ''` means nothing to inject
 */
export declare function buildMemoryPayload(cfg: Config): MemoryPayload;
export interface MemoryUsage {
    /** Memory content words (including "memory uses" notice, excluding frame / dream reminder / notice / persona) — same source as `payload.words` */
    words: number;
    /** Persona segment total words (including notices; 0 = not enabled) — injected separately, not in memory budget */
    personaWords: number;
    /** Total actually received by the model: persona, frame, dream reminder, truncation notice all included */
    totalWords: number;
    budget: number;
    /** budget - (totalWords - personaWords), **can be negative**: memory content fits but notices push over */
    headroom: number;
    /** Format debt: same `memoryFormatDebt` as `zk_lint.memoryLinks` undated / unlinked */
    undated: number;
    unlinked: number;
    /** Retired entry count (same rule as `zk_lint.memoryLinks.retired`) */
    retired: number;
    files: MemoryFileInfo[];
}
/**
 * Memory usage. Just a projection of `buildMemoryPayload` — no reread, no recount,
 * otherwise it becomes a third counting rule and doctor / settings / dream eventually disagree.
 */
export declare function memoryUsage(cfg: Config): MemoryUsage;
/** Next MEMORY entry squeezed out by budget; preview only, disk untouched */
export interface MemoryDropCandidate {
    /** First-line summary (same rule as truncation TOC, up to 40 chars) */
    title: string;
    /** Parseable date; empty string if none */
    date: string;
    words: number;
    /** Why it is chosen: oldest / same-date by position / undated so position only */
    reason: 'oldest' | 'same-date' | 'undated';
}
export interface MemoryCapacity {
    /** payload.words: memory content word count */
    words: number;
    /** payload.totalWords: total payload the model actually receives */
    totalWords: number;
    budget: number;
    /** Same rule as memoryUsage: budget - (totalWords - personaWords), can be negative */
    headroom: number;
    /** Added words from proposed_entry / extra_words */
    extraWords: number;
    /** Whether adding these words triggers truncation (any addition does when headroom is negative) */
    wouldTruncate: boolean;
    dropCandidates: MemoryDropCandidate[];
    /** Format debt labels: undated / unlinked / retired, non-zero only */
    format: string[];
    /** Live entries sharing the oldest date (ties decided by position in practice) */
    sameDateCount: number;
    suggestion: string;
}
export interface MemoryCapacityOptions {
    /** New entry intended for MEMORY.md; converted by countWords */
    proposedEntry?: string;
    /** Direct added word count (when given, proposedEntry is not counted) */
    extraWords?: number;
}
/** A live entry participating in eviction order: text, position in MEMORY.md entry sequence, parseable date */
export interface MemoryEvictionRow {
    entry: string;
    /** Position in entry sequence (0-based): tiebreaker for same-date / undated */
    index: number;
    /** Entry date (YYYY-MM-DD); null if none */
    date: string | null;
}
/**
 * Whether "same-day tiebreak by last recall" applies: recall signal on (15.2) and some entry has a recall time.
 * With only signal passed, behavior is byte-identical to 0.9 — changes affect only users explicitly enabling signal.
 */
export declare function recallTieOf(rows: ReadonlyArray<{
    entry: string;
}>, signal?: RecallSignal): boolean;
/**
 * Live-entry eviction order (same tiebreak keys as oldestIndex in injection truncation):
 * dated oldest first; same date drops least recently recalled first (when signal on and comparable),
 * otherwise later position first; undated falls back to tail (also later position first). Input untouched; returns new array.
 */
export declare function evictionOrderOf<T extends MemoryEvictionRow>(rows: readonly T[], signal?: RecallSignal): T[];
/** Entry first-line summary (for dropCandidates.title): collapse whitespace, truncate to max chars */
export declare function memoryEntryTitle(entry: string, max?: number): string;
/**
 * Capacity snapshot "before editing MEMORY": projection of `buildMemoryPayload` / `memoryUsage`, no new counting rule;
 * entry parsing reuses `splitMemoryEntries` / `entryDate` / `isRetiredEntry`, same as truncation and `zk_lint`.
 * Read-only: no zk, no file writes. Same-day ties use same keys as actual truncation: with recall signal on,
 * by last recall time (least recently recalled dropped first), otherwise later position — preview and actual never diverge.
 */
export declare function memoryCapacity(cfg: Config, opts?: MemoryCapacityOptions): MemoryCapacity;
