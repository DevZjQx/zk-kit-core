/**
 * R4 recall assembly layer (read-only, post-search assembly).
 *
 * After search (R1–R3), assemble matched notes into a directly readable context within a word budget:
 * mechanical assembly only; no full reads, no semantic judgment / LLM rerank, no cross-turn dedup, no extra zk process.
 * Anything over budget is dropped whole (never cut mid-sentence); `fit: 'degrade'` first falls back to index-line
 * resolution and retries; degradation is explicit state (resolution / degraded), not silent truncation.
 * The search side's tri-state is passed through so "assembled" is not mistaken for "all matches".
 */
import type { Config } from '../config/store.ts';
import type { EntryPoint } from './entry-points.ts';
import type { CounterEntry } from './archive-probe.ts';
import type { Completeness, SearchOptions } from './zk.ts';
export interface RecallOptions extends SearchOptions {
    /** Word budget (countWords rule: 2 CJK chars = 1 word); default 500, clamped to 1–5000 */
    budget?: number;
    /** Behavior when over budget: `whole` drops whole entries (default, output byte-identical to old versions); `degrade` retries at index-line resolution */
    fit?: 'whole' | 'degrade';
}
export type RecallReason = 'included' | 'duplicate' | 'empty' | 'over-budget';
export interface RecallNote {
    title: string;
    path: string;
    absPath: string;
    /** 15.6: `## Summary` first paragraph / frontmatter summary; empty string for old notes */
    summary: string;
    included: boolean;
    reason: RecallReason;
    /** Only with `fit: 'degrade'`: resolution used to include this note (omitted for duplicate / empty / over-budget) */
    resolution?: 'detail' | 'line';
}
export interface RecallResult {
    text: string;
    used: number;
    budget: number;
    /** Same tri-state as search: assembly covers only candidates from this search, not the whole library */
    completeness: Completeness;
    hasMore: boolean;
    notes: RecallNote[];
    /** R9: live MEMORY.md entries (`via: query` sources may be outside current results) */
    entryPoints: EntryPoint[];
    /** true = matching entry points exceeded limit; only first few returned (limits never silent) */
    entryPointsTruncated: boolean;
    /**
     * true = `via: 'query'` entry points were written into `text` (sharing the same budget); false = did not fit, not written.
     * For render: this is structured state, do not infer via `text.includes('Entry points...')` — note bodies could contain that string.
     */
    entryPointsInText: boolean;
    /** Dead-end probe: retired conclusions in archive with same titles as candidates (zero child processes; empty array if none) */
    counterEntries: CounterEntry[];
    /** true = archive scan hit limit, only first N read (not seeing all != none) */
    counterEntriesTruncated: boolean;
    /** Only with `fit: 'degrade'`: count assembled at line resolution (degradation is explicit, not silent truncation) */
    degraded?: number;
}
export declare const DEFAULT_RECALL_BUDGET = 500;
export declare const MAX_RECALL_BUDGET = 5000;
export declare const DEFAULT_RECALL_LIMIT = 30;
export declare const MAX_RECALL_LIMIT = 200;
/** Fixed truncation point for line resolution: first 40 words of detail (countWords rule). Fixed rendering, never cut by remaining budget */
export declare const MAX_LINE_WORDS = 40;
/**
 * One search + in-memory assembly. Candidate count is opts.limit (default 30); no extra zk process for assembly;
 * each note includes absPath, and full text is still read via the host's native read.
 */
export declare function assembleRecall(cfg: Config, opts?: RecallOptions, signal?: AbortSignal): Promise<RecallResult>;
