export interface LinkContext {
    /** Nearest enclosing section heading (`##` / `###`, hashes stripped); empty string if none */
    section: string;
    /** Line containing the link (whitespace collapsed, truncated to MAX_LINE) */
    line: string;
}
export interface LinkTarget {
    id?: string;
    title: string;
    path: string;
}
/**
 * Find the line in `markdown` that points at target. `sourcePath` is the notebook-relative path of the note
 * containing `markdown` (used to resolve relative Markdown link targets).
 *
 * Returns null when not found — the link may be plain text or have been rewritten, and neither case should
 * fabricate a line.
 */
export declare function linkContextOf(markdown: string, target: LinkTarget, sourcePath: string): LinkContext | null;
