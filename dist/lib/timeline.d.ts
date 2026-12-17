export type TimelineIssueKind = 'empty' | 'order' | 'format' | 'placement';
export interface TimelineIssue {
    /** Original file line number (1-based; frontmatter / fenced code still occupy lines) */
    line: number;
    kind: TimelineIssueKind;
    /** Original heading text (without #) */
    title: string;
    /** Human-readable reason */
    detail: string;
}
export type TimelineStructure = 'auto' | 'layered' | 'flat';
/**
 * Timeline issue list (up to `max`).
 *
 * Rules: only valid time headings participate in ordering / empty-block checks; malformed headings report
 * format only and do not participate in sorting, so "11:5x" is not both a format error and out of order.
 * Adjacent entries in the same minute are not reported as duplicates.
 */
export declare function timelineIssues(body: string, structure?: TimelineStructure, max?: number): TimelineIssue[];
/** Counts for the four kinds; shared by the page and lint summary */
export declare function timelineCounts(issues: TimelineIssue[]): Record<TimelineIssueKind, number>;
/** `Timeline: 12 issues (empty 5 · out of order 2 · format 1 · placement 4)`; empty string when no issues */
export declare function timelineSummary(issues: TimelineIssue[], subject?: string): string;
