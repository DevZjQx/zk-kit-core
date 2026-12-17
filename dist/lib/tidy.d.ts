import type { Config } from '../config/store.ts';
export interface TidyTagNote {
    path: string;
    title: string;
    /** Number of removable tag-only paragraphs */
    paragraphs: number;
    /** Tags in those paragraphs (deduplicated, order preserved) */
    tags: string[];
}
export interface TidyTagDrift {
    path: string;
    title: string;
    /** Tags present in body but missing from frontmatter */
    tags: string[];
}
export interface TidyTagsResult {
    /** true = plan only, no files changed */
    dryRun: boolean;
    /** Notes scanned and read from disk in this run */
    scanned: number;
    /** true = scan hit the note limit, results incomplete (can only miss, never over-clean) */
    truncated: boolean;
    /** Notes not read (too large / unreadable): never silent, listed in output */
    skipped: number;
    /** Notes eligible for cleanup */
    notes: number;
    /** Total removable tag paragraphs */
    paragraphs: number;
    /** Notes actually written (always 0 in dryRun) */
    changed: number;
    items: TidyTagNote[];
    /** Human decision: body tags missing from frontmatter (never auto-edited) */
    drift: TidyTagDrift[];
}
/**
 * Scan the library and clean tag paragraphs by the criterion. Idempotent: cleaned notes never reappear.
 *
 * Scans live notes in the zk index (`scanNotes` already excludes raw / archive / meta), then skips journals by
 * dailyDir: journal templates have no `tags` field, and body hashtags are free-form there, not debt to clean.
 */
export declare function tidyTags(cfg: Config, opts?: {
    dryRun?: boolean;
}, signal?: AbortSignal): Promise<TidyTagsResult>;
