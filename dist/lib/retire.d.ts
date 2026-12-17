import type { Config } from '../config/store.ts';
import type { RecallSignal } from './recall-signal.ts';
import type { Completeness } from './zk.ts';
/** Days without review before a candidate is eligible for retirement (mechanical age only) */
export declare const STALE_DAYS = 90;
/** Max retirement candidates returned: material for review, not a cleanup list */
export declare const MAX_RETIRE = 10;
export interface DreamRetireCandidate {
    /** Summary of the entry's first line (up to 100 characters) */
    entry: string;
    /** YYYY-MM-DD; empty string when no parseable date */
    date: string;
    /** Days since date; -1 when undated (never guess; sorts last) */
    age: number;
    /** Broken sources reported first: more worth a look than just being old */
    reason: 'stale' | 'source-missing' | 'source-superseded';
}
/**
 * `[[source]]` targets in an entry (fences removed, empty targets dropped, deduplicated).
 * MEMORY entry splitting and link resolution share this one definition — retirement candidates, evidence
 * lookup, and utility reports all use it, so the same MEMORY never yields different source sets.
 */
export declare function sourceTargetsOf(entry: string): string[];
/**
 * Entry first-line summary (up to 100 characters): strip list markers, collapse whitespace.
 * retireCandidates / dream.evidence / zk_memory_report `entries[].entry` share this definition.
 */
export declare function retireEntrySummary(entry: string): string;
/**
 * Retirement candidates: mechanical rules only, no judgment about usefulness.
 * When the scan is incomplete, candidates come only from verified sources or entry age: an unresolved target
 * is not a "broken source".
 */
export declare function retireCandidatesOf(cfg: Config, notes: Array<{
    title: string;
    path: string;
    id?: string;
}>, now: Date, signal: RecallSignal, completeness?: Completeness): DreamRetireCandidate[];
