import type { Config } from '../config/store.ts';
/** Max entries returned per run: this is a hint, not a result list */
export declare const MAX_COUNTER_ENTRIES = 3;
/** Max archived notes scanned (sets truncated instead of silently under-scanning) */
export declare const MAX_ARCHIVE_SCAN = 2000;
/** Max current hits used as probes (results may be long; the probe takes first N: a hint, not full comparison) */
export declare const MAX_COUNTER_PROBES = 50;
export interface CounterEntry {
    /** Which current hit this is attached to (relative path): empty string when zero hits */
    matched: string;
    title: string;
    /** Relative path inside the archive */
    path: string;
    absPath: string;
    /** Reason recorded by supersede; empty string for old notes that never had one */
    reason: string;
    /** New conclusion from `superseded-by` (`[[...]]` form; empty string if absent) */
    supersededBy: string;
    /** Title similarity (two decimals) */
    score: number;
}
export interface CounterEntries {
    entries: CounterEntry[];
    /** Number of archived notes actually read */
    scanned: number;
    /** true = archive exceeded MAX_ARCHIVE_SCAN, only first N read (not seeing all != none) */
    truncated: boolean;
}
/**
 * Human-readable text (shared by tool render and `zk-kit search` so wording never diverges).
 * `zeroHit` = no live notes matched this search: make clear "none" does not mean "never existed".
 */
export declare function describeCounterEntries(counters: {
    entries: CounterEntry[];
    truncated: boolean;
}, opts?: {
    zeroHit?: boolean;
}): string;
/**
 * Superseded versions in the archive matching the same conclusion as this search.
 *
 * Comparison targets:
 *   · Hits present → compare each hit note's title ("was this conclusion retired before?");
 *   · Zero hits with a query → compare the query string as a title ("not in the library" != "never existed").
 * With zero hits only the query is compared: query-as-title matching is noisy, so enable it only in that case.
 */
export declare function archivedCounterparts(cfg: Config, notes: Array<{
    title: string;
    path: string;
}>, opts?: {
    query?: string;
}): CounterEntries;
