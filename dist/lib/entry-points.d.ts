import type { Config } from '../config/store.ts';
import type { NoteRecord } from './zk.ts';
/** Max entry points echoed at once: this is a human checklist, not a second result list */
export declare const MAX_ENTRY_POINTS = 5;
/** A live MEMORY.md entry: first line (for display) + all targets it references */
export interface MemoryEntry {
    /** Entry first line (whitespace collapsed); passed to the agent as-is, never truncated mid-sentence */
    entry: string;
    targets: string[];
}
/** A matching entry point: MEMORY entry + the note it points to */
export interface EntryPoint {
    entry: string;
    /** Resolved title; when unresolved, the target as written in MEMORY (the string inside `[[...]]`) */
    title: string;
    /** Notebook-relative path; empty string when unresolved (never fabricate) */
    path: string;
    /** Empty string when unresolved */
    absPath: string;
    /**
     * `query` = entry itself matches the query (source may be outside results);
     * `result` = entry points to a note that matched this search (annotation on results).
     */
    via: 'query' | 'result';
    /**
     * false = entry uses title / id notation and that note is not in this batch of results: only the "entry name" is given.
     * Resolving would need a zk query (~0.5 s / 10k), so leave it to the agent with zk_walk / zk_search.
     * Path-style `[[notes/x]]` reads locally and is always true.
     */
    resolved: boolean;
}
export interface EntryPointsResult {
    points: EntryPoint[];
    /** true = matches exceeded MAX_ENTRY_POINTS; only first few returned (limits never silent) */
    truncated: boolean;
}
export interface EntryPointsOptions {
    /** Query: when an entry matches it, the source can be an entry point even outside results */
    query?: string;
}
/**
 * Query → comparison terms. ASCII splits on whitespace (≥2 code points), CJK runs add bigrams.
 * Used only for the mechanical check "is this conclusion on the same topic as your query"; no ranking, no result changes.
 */
export declare function queryTerms(query?: string): string[];
/**
 * Read MEMORY.md: keep only live entries with `[[links]]` (plain-text entries have no parseable entry point).
 * Missing / unreadable file → empty array (old and pre-0.9 vaults search as usual).
 */
export declare function liveMemoryEntries(cfg: Config): MemoryEntry[];
/**
 * Human-readable text (shared by tool render and `zk-kit search` / `zk-kit recall` so wording never diverges).
 * Adds nothing when there are no entry points (old vault output identical to before).
 *
 * `skipQuery`: when `via: 'query'` entries are already in recall text (`entryPointsInText`), add only the other kind
 * so space is not duplicated.
 */
export declare function entryPointLines(points: EntryPoint[] | undefined, opts?: {
    truncated?: boolean;
    skipQuery?: boolean;
}): string;
/**
 * Entry points for this search. Two sources (query matches first, then result matches), in MEMORY file order,
 * up to MAX_ENTRY_POINTS:
 *   1. Entry itself matches `query` → target need not be in results (path-style `[[source path]]` reads locally;
 *      title-style still needs to be in results);
 *   2. Entry points to a note matching this search → annotation on results.
 * Each entry takes only its first resolvable target; retired lines / archived targets excluded.
 */
export declare function entryPointsOf(cfg: Config, notes: Array<Pick<NoteRecord, 'title' | 'path' | 'absPath' | 'id'>>, opts?: EntryPointsOptions): EntryPointsResult;
