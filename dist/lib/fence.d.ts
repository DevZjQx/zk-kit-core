/**
 * Single source of truth for Markdown fenced code blocks: rendering, timeline, memory splitting,
 * wiki-link context, and link rewriting all use it.
 *
 * Previously each module had its own `^\s*``` `, disagreeing on `~~~`, backtick count, and whether the
 * closing fence had to use the same character — so the same note could parse as links in the read-only view
 * and be treated as discardable entries in memory. Rules (CommonMark + original zk.ts implementation):
 *   · A fence marker line starts with 0–3 spaces + at least 3 of the same ` or ~ character; extra indentation does not count;
 *   · The closing line must use the same character, be at least as long as the opening fence, and have no info (language tag);
 *   · Fence marker lines and every line inside the block count as "inside a fence" — all callers skip them by this rule.
 */
export interface FenceMarker {
    char: '`' | '~';
    /** Number of fence characters (≥3) */
    len: number;
    /** Text after the fence on the marker line; opening line holds the language tag, closing line must be empty */
    info: string;
}
/** Return the fence marker if the line is one, otherwise null */
export declare function fenceMarker(line: string): FenceMarker | null;
/**
 * Whether each line belongs to a fenced code block (including the opening / closing marker lines).
 * Closing lines need the same character, length ≥ opening fence, and no info: ```js inside a block is just code, not a close.
 */
export declare function fenceMask(lines: string[]): boolean[];
/** Drop fenced lines and rejoin the rest unchanged (for regexes that should only scan real prose) */
export declare function withoutFences(text: string): string;
