import type { Config } from '../config/store.ts';
import type { Completeness } from './zk.ts';
/** Accepts `[[path]]` / `[[path|alias]]` / `[[path#section]]`, capturing the path and optional fragment. */
export declare const WIKI_LINK: RegExp;
export declare function isSessionEvidenceTarget(target: string): boolean;
export declare function wikiLinkTargets(text: string): string[];
/** Normalize title: collapse whitespace + lowercase without altering characters (CJK unaffected; "A B" != "AB") */
export declare function normalizeTitle(title: string): string;
/**
 * Identity key for "same note": use the stable id when present, otherwise fall back to path for old notes / journals.
 * Rename / move / reindex does not change the frontmatter id, so this key does not drift with search addresses.
 */
export declare function noteKey(note: {
    id?: string;
    path: string;
}): string;
/** Index of live notes: title and filename → path, stable id → path */
export interface WikiIndex {
    byTitle: Map<string, string>;
    byId: Map<string, string>;
}
export declare function wikiIndex(notes: Array<{
    title: string;
    path: string;
    id?: string;
}>): WikiIndex;
export type WikiStatus = 'live' | 'archived' | 'missing' | 'unknown';
export interface WikiResolution {
    status: WikiStatus;
    /** Notebook-relative path; empty string when unresolved */
    path: string;
    /**
     * true = the link itself points under `archive/` (an intentional reference to an old conclusion; supersede
     * rewrites links in this shape). Only "link still points at old path while the file moved" counts as drift —
     * both have status archived, but one is reported and the other is not.
     */
    explicit: boolean;
}
/** Only deterministic path matches can block a MEMORY entry. Titles and IDs may be absent or ambiguous. */
export declare function supersededWikiPath(cfg: Config, target: string, observe?: (file: string) => void): string | undefined;
/** Suggest a replacement only if the stored link currently resolves to a live file. */
export declare function wikiReplacementPath(cfg: Config, oldPath: string): string | undefined;
/** Resolve a `[[target]]` to a concrete file: live / archived (including manual status) / missing / unknown */
export declare function resolveWikiTarget(cfg: Config, target: string, index?: WikiIndex, completeness?: Completeness): WikiResolution;
