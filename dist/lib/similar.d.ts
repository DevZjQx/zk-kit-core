/** Comparable form of a title: key + bigrams + code-point length */
export interface SimilarKey {
    key: string;
    grams: Set<string>;
    size: number;
}
/**
 * Comparable title; empty titles and pure numbers (dates / IDs) return null.
 * Numeric-title similarity only reflects adjacent digits, not duplicate conclusions — a year of journal entries
 * would produce thousands of false positives.
 */
export declare function similarKeyOf(title: string): SimilarKey | null;
/**
 * Similarity of two titles (two decimals); null when not similar.
 * Containment matches report the 0.6 floor — a 0.5 score would make an already-reported match look contradictory.
 */
export declare function similarScore(a: SimilarKey, b: SimilarKey): number | null;
/** A similar candidate returned on the write path */
export interface SimilarCandidate {
    title: string;
    /** Notebook-relative path */
    path: string;
    /** Similarity (two decimals, ≥ 0.6) */
    score: number;
}
/**
 * Write-path duplicate check (P2): existing titles in the same directory similar to title, up to max, highest score first.
 *
 * Hint only, never blocks: false positives would obstruct normal writing; merging is still a human decision.
 * Exact matches after normalization are left to duplicateTitles / createNote's hard check and not repeated here.
 * Archives are filtered out by the caller — this does not know Config and should not decide what counts as archived.
 */
export declare function similarCandidates(notes: ReadonlyArray<{
    title: string;
    path: string;
}>, title: string, dir: string, max?: number): SimilarCandidate[];
/**
 * Similar tags: write-path hints (`zk_new`) and weekly lint's "singleton tags" share one judgment.
 *
 * Why not reuse title similarity: titles require 4 code points (to avoid noise like "RAG / RAG 2"), but tags are
 * naturally short (`ver` / `mem` are 3); applying the 4-code-point floor would skip exactly the ones most worth merging.
 *
 * Only three **certain** shapes, no stemming, no cross-language guessing, no semantics:
 *   · Case only (`Agent` / `agent`);
 *   · Short string contained in a longer one, short ≥ 2 code points (`ver` ⊂ `version`, `mem` ⊂ `AI memory`);
 *   · Character-bigram Jaccard ≥ 0.6, both sides ≥ 2 code points (near spellings).
 */
export interface TagHit {
    tag: string;
    /** How many notes in the notebook use it */
    count: number;
    /** case = differs only by case (two spellings of the same thing); similar = containment or character similarity */
    kind: 'case' | 'similar';
}
/**
 * Existing tags similar to `tag`, up to `max`: case variants first, then by usage count descending.
 * `inventory` is supplied by the caller (write path uses a full-library snapshot before creating; lint uses a frequency table);
 * this reads no disk.
 */
export declare function similarTags(tag: string, inventory: Iterable<{
    tag: string;
    count: number;
}>, max?: number): TagHit[];
