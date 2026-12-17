import type { Config } from '../config/store.ts';
export declare const RECALL_SIGNAL_FILE: string;
export type RecallKind = 'search' | 'query' | 'recall';
/** Max distinct recall dates kept per note to prevent unbounded sidecar growth */
export declare const MAX_RECALL_DAYS = 30;
/** Fixed sampling rate for weekly audit stream (score-independent, deterministic) */
export declare const AUDIT_RATE = 0.1;
/** MEMORY entries recalled within this many days are not retirement candidates */
export declare const RECALL_PROTECT_DAYS = 30;
export interface RecallSignalEntry {
    count: number;
    /** Most recent recall date (YYYY-MM-DD) */
    last: string;
    /** Deduplicated recall dates (up to MAX_RECALL_DAYS) */
    days: string[];
    /** Search kinds that hit (deduplicated) */
    queryKinds: RecallKind[];
    /** Hit note title: matches MEMORY's title-style `[[source]]`, not query terms / body */
    title: string;
}
export interface RecallSignal {
    version: 1;
    /** Timestamp of first count (ISO); empty string = no counts yet */
    since: string;
    byPath: Record<string, RecallSignalEntry>;
}
/** Switch off / no notebook / malformed file: always empty signal, caller behavior identical to before */
export declare function readRecallSignal(cfg: Config): RecallSignal;
/** Only actual recall records make the signal "active"; switch on but empty file follows the old behavior.
 *  readRecallSignal computes this per object; manually constructed objects (tests / external) fall back to a short check. */
export declare function hasRecallSignal(signal: RecallSignal): boolean;
/** Record a hit: same path within one batch counted once; silent failures (counters, not a ledger) */
export declare function bumpRecall(cfg: Config, hits: Array<{
    path: string;
    title?: string;
}>, kind: RecallKind): void;
/**
 * MEMORY entry → full sidecar entry. The sidecar's path / stem / title are all indexed as keys,
 * so title-style `[[title]]` and path-style `[[notes/x]]` both match (pure JS, no zk run).
 * `lastRecallOf` and `zk_memory_report`'s recallDays / recallKinds go through this single entry point —
 * "which entry was last recalled and when" has one definition only. Returns null when no match.
 * signal is read-only and entry is a string, so results are deterministic — cached per entry within a call
 * to avoid repeated parsing in sort comparators.
 */
export declare function recallEntryOf(signal: RecallSignal, entry: string): RecallSignalEntry | null;
/**
 * MEMORY entry → most recent recall date. Reuses the same lookup in recallEntryOf (behavior byte-identical
 * to older versions), ensuring one definition for "which entry was last recalled and when".
 */
export declare function lastRecallOf(signal: RecallSignal, entry: string): string;
