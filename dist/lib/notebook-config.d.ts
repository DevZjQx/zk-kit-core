/**
 * Read-only parser for groups in `.zk/config.toml`.
 *
 * Why parse ourselves instead of adding a TOML dependency:
 *   · We only care about `[group."name"]`'s `paths` / `template` and the comment before it;
 *   · Writes only do "replace plugin-owned group paths lines / rename group header"; regex line edits are safer
 *     than serializing the whole TOML — user comments, order, and custom keys are never rearranged.
 *
 * Rule: **if it cannot be parsed, return null; never guess**. Callers treat null as "missing / needs repair",
 * never modifying files based on a partial parse.
 */
export interface GroupBlock {
    name: string;
    /** The paths array itself; null when `pathsState !== 'set'` (pathsState distinguishes missing key / parse failure / duplicate group) */
    paths: string[] | null;
    /**
     * paths status:
     *   · `set` = file contains a valid array;
     *   · `absent` = paths omitted entirely — zk groups by the **same-named directory** (see effectivePaths);
     *   · `invalid` = present but unparseable (multiline array / unquoted items), or duplicate group.
     */
    pathsState: 'set' | 'absent' | 'invalid';
    /** `[group."name".note] template = "..."`; null when absent */
    template: string | null;
    /** Comment lines immediately before the group header (as-is, including `#`); null when absent */
    comment: string | null;
    /** Original group header (used when `--fix` renames) */
    header: string;
    /** Same name appears multiple times: invalid TOML; return null instead of picking one */
    duplicate: boolean;
}
/** Parse the whole config.toml and return name → GroupBlock (keeps duplicate flag on repeated names) */
export declare function parseGroupBlocks(text: string): Map<string, GroupBlock>;
/** Whether the group header was written by dsh-zdiary-kit (only these may be changed by `--fix`) */
export declare function isPluginOwned(block: GroupBlock): boolean;
/**
 * Paths zk actually uses for grouping. Omitting `paths` is equivalent to `[name]` (verbatim from zk-generated
 * config comments: "Omitting `paths` is equivalent to providing a single path equal to the name of the group"),
 * so a missing key does not mean "no path" but occupies a same-named directory — conflict checks must include it.
 * Parse failure / duplicate group returns null (no trustworthy paths, no guessing).
 */
export declare function effectivePaths(block: GroupBlock): string[] | null;
/** Normalize path: `./notes/` and `notes` are the same directory */
export declare function normGroupPath(rel: string): string;
/**
 * Whether two paths are the same directory (`./notes/` and `notes` are equal).
 *
 * Exact match only: parent/child directories are **valid** — zk 0.15 groups by most specific path,
 * so `notes` and `notes/concepts` coexist, with notes in the subdirectory using the latter (verified on a real install).
 * Only identical paths make group selection an implementation detail (observed: the first definition wins).
 */
export declare function sameGroupPath(a: string, b: string): boolean;
/** Whether two path lists match (order-insensitive; null never matches) */
export declare function samePaths(actual: string[] | null, expected: string[]): boolean;
