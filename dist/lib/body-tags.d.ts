export interface TagParagraph {
    /** Start line (0-based, including lines after frontmatter) */
    start: number;
    /** End line (0-based, inclusive) */
    end: number;
    tags: string[];
}
export interface TagCleanup {
    /** Tag-only paragraphs in the body (ascending by line) */
    paragraphs: TagParagraph[];
    /** Body tags (deduplicated, order preserved) */
    tags: string[];
    /** Tags already present in frontmatter */
    frontmatterTags: string[];
    /** Tags in body but not frontmatter: deleting loses tags, union revives old ones — humans must decide */
    drift: string[];
    /** true = frontmatter covers all body tags, so deleting paragraphs does not change effective tags */
    removable: boolean;
}
/**
 * Find tag-only paragraphs in the body.
 *
 * Skips three places: frontmatter, fenced code blocks, and the first content line of the body
 * (a no-space `#Heading` looks like a hashtag to zk but is structurally an H1 — deleting it deletes the title,
 * so leave it alone).
 * Consecutive tag lines count as one paragraph; tag lines separated by blank lines count as two
 * (both are deleted, and the blank line is collapsed too).
 */
export declare function findTagParagraphs(content: string): TagParagraph[];
/**
 * Whether a note's body tags can be cleaned: only decided when frontmatter has a parseable `tags` field.
 *
 * `null` has three cases, all meaning "do not touch": no `tags` field (flat / custom templates, where body
 * tags are zk's only index source), `tags` is not a flow list (guessing a block list wrong corrupts frontmatter),
 * or there are no tag-only paragraphs in the body.
 */
export declare function tagCleanup(content: string): TagCleanup | null;
/** Merge tags into frontmatter's `tags` field (keep existing order, append new tags); return unchanged if shape is unknown */
export declare function mergeTagsIntoFrontmatter(content: string, tags: readonly string[]): string;
/**
 * Delete the given tag paragraphs and collapse a blank line immediately after each (otherwise a double blank
 * line remains between prose and `## Links`). Touches only these lines: everything else is rejoined unchanged,
 * so frontmatter and fenced code blocks are never rearranged.
 */
export declare function stripTagParagraphs(content: string, paragraphs: readonly TagParagraph[]): string;
