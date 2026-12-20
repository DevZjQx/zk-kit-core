/** Line-level rule (for memory page badges); shares RETIRED */
export declare const RETIRED_ENTRY_RE: RegExp;
/** Top-level list entries with their zero-based line ranges (end exclusive). Prose is not an entry. */
export declare function memoryEntryRanges(lines: string[]): Array<{
    entry: string;
    start: number;
    end: number;
}>;
export declare function splitMemoryEntries(body: string): string[];
/** Omit whole entries, including indented continuations and attached fences, without touching the file. */
export declare function omitMemoryEntries(body: string, omit: (entry: string) => boolean): {
    body: string;
    count: number;
};
/** true = entry first line is `[superseded ...]` (case-insensitive) */
export declare function isRetiredEntry(entry: string): boolean;
/** Date on the entry's first line; null when missing or invalid (`2026-99-99` is not guessed as December) */
export declare function entryDate(entry: string): string | null;
/**
 * Memory format debt (P1): live entry count, entries without dates, entries without source links.
 * This is the **only** definition: injected hints, the memory page, and `zk_lint`'s `memoryLinks` all count here,
 * so the same MEMORY never gives three different "N entries without sources".
 */
export interface MemoryFormatDebt {
    total: number;
    undated: number;
    unlinked: number;
}
/**
 * Count format debt: mechanical counting only, never guess dates or invent sources — humans and the agent write those.
 * Injection and the memory page only surface gaps; otherwise "evict by date" would do nothing on old undated libraries.
 * Retired entries do not count: they are retired by convention and should not keep being flagged for format.
 */
export declare function memoryFormatDebt(body: string): MemoryFormatDebt;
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
    outOfOrder: number;
    /** Position of the newest dated entry among live entries (1-based); 0 = no dated live entries */
    newestAt: number;
    /** How many entries share the oldest date; >1 = "drop oldest by date" is ambiguous and position decides */
    oldestTies: number;
    /** Oldest date YYYY-MM-DD; empty string when no dated live entries */
    oldestDate: string;
}
export declare function memoryOrderDebt(body: string): MemoryOrderDebt;
/**
 * Remove retired entries (whole entries, no partial lines) and return the body plus removed count.
 * Files on disk are untouched — omission only happens on the injection path; memory page / git still see them.
 */
export declare function stripRetiredEntries(body: string): {
    body: string;
    count: number;
};
/**
 * Local calendar days since a date (not ms diff / 86400000 rounded — DST would give 6.958 days).
 * Returns null for invalid dates; future dates return negative numbers (callers decide how to report).
 */
export declare function daysSinceDate(date: string, now?: Date): number | null;
