/** Level-2 template sections holding content / claims / quotes (English template titles, compared lowercase) */
export declare const TEMPLATE_CONTENT_SLOTS: readonly string[];
export interface EmptyTemplateSlot {
    /** Heading text from the source (without #) */
    heading: string;
    /** Source line number (1-based; frontmatter / fenced code still occupy lines) */
    line: number;
}
export interface MergeTemplateSlotsResult {
    text: string;
    /** Duplicate headings from the body merged into the template slot (those after the first) */
    merged: string[];
    /** Template content-slot headings deleted because they stayed empty after moving content */
    dropped: string[];
}
/** Level-2 section headings of a note (in order; fenced code and comments excluded). Shows "what this note actually contains". */
export declare function sectionHeadings(content: string): string[];
/**
 * Find empty content slots; returns [] if none (or if content was not written elsewhere).
 * Pure function over text: `zk_new` post-create cleanup and `zk_lint` share this judgment.
 */
export declare function emptyTemplateSlots(content: string): EmptyTemplateSlot[];
/**
 * Merge the body's own copy of template sections into template slots: when `## Summary` / `## Content` /
 * `## Key claims` / `## Quotes` / `## Links` appear more than once, move later content into the first
 * occurrence and delete duplicate headings; `## Links` is deduplicated by line.
 *
 * Content slots still empty after moving (Content / Key claims / Quotes) are deleted entirely when the body has
 * content elsewhere — keeping them is template formatting noise and `emptyTemplateSlots` keeps reporting them.
 * Reuses the same `emptyTemplateSlots` logic.
 *
 * Idempotent: running on already merged text makes no change. `##` inside fences / comments are not headings.
 */
export declare function mergeTemplateSlots(content: string): MergeTemplateSlotsResult;
