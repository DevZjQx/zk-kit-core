import type { Config } from '../config/store.ts';
import type { Completeness, GraphEdge, NoteRecord } from './zk.ts';
import { normalizeTitle } from './wikilink.ts';
import type { TimelineIssue, TimelineIssueKind } from './timeline.ts';
import type { TagHit } from './similar.ts';
/** Max items returned per category; totals reported separately */
export declare const MAX_ITEMS = 50;
export interface LintEntry {
    title: string;
    path: string;
}
export interface LintStaleEntry extends LintEntry {
    /** Last modified date (YYYY-MM-DD) */
    modified: string;
}
export interface LintParseEntry {
    path: string;
    reason: string;
}
export interface LintParseBucket {
    total: number;
    items: LintParseEntry[];
}
export interface LintBucket {
    total: number;
    items: LintEntry[];
}
export interface LintStaleBucket {
    total: number;
    items: LintStaleEntry[];
}
export interface LintDuplicateBucket {
    total: number;
    items: Array<{
        title: string;
        paths: string[];
    }>;
}
/** Near-duplicates (one or two chars different): reported separately from exact duplicates so facts and guesses never mix */
export interface LintSimilarGroup {
    titles: string[];
    paths: string[];
    /**
     * Character-bigram Jaccard (0–1); containment matches report the 0.6 floor —
     * otherwise a 0.5 score would make an already-reported match look contradictory.
     */
    score: number;
}
export interface LintSimilarBucket {
    total: number;
    /** true = too many candidates, only some compared / note scan limit hit: can only miss, never false-positive */
    truncated: boolean;
    /**
     * complete = all same-directory pairs compared; partial = a group was cut by SIMILAR_GROUP_MAX or scan limit hit;
     * unknown = scan output unparseable (from scanNotes)
     */
    completeness: Completeness;
    /** Number of groups that exceeded SIMILAR_GROUP_MAX and only compared first 300 notes (not dropped entries) */
    droppedGroups: number;
    items: LintSimilarGroup[];
}
export interface LintOneWayEntry extends LintEntry {
    /** Sources without backlinks (notebook-relative); a target may have several. linksOnly includes Links-section sources only */
    from: string[];
    /** Where sources wrote the link: links = `## Links` section, body = body reference, mixed = both; always links when linksOnly */
    where: 'links' | 'body' | 'mixed';
}
export interface LintOneWayTypeCount {
    /** Source note type (flat vaults / old notes without type use `-`) */
    from: string;
    /** Target note type */
    to: string;
    /** Number of one-way edges in this type pair */
    edges: number;
}
export interface LintOneWayBucket {
    /** **Target note count** needing human review: targets with only provenance links excluded (unless includeProvenance) */
    total: number;
    /** One-way edge count on those targets: one target may have several incoming edges */
    edges: number;
    /** One-way edges from body references; when linksOnly these are counted but not listed */
    bodyOnly: number;
    /** true = list only Links-section one-way edges (body references go to bodyOnly only) */
    linksOnly: boolean;
    /**
     * Provenance links (cross-type concept ↔ source edges): counted only, not listed by default.
     *
     * Why separate: three decisions (11-01 / 11-05 / 11-08) ruled "concept ↔ source is inherently directional;
     * making them mutual adds zero search value", yet they were always the largest one-way category. Re-reporting the same
     * settled edges every weekly review taxes review budget. Use `include_provenance: true` to list all.
     */
    provenance: {
        targets: number;
        edges: number;
    };
    /** true = also list provenance links in items (default false) */
    includeProvenance: boolean;
    /** Edge counts split by (source type → target type), descending: makes "which kind is worth fixing" obvious (linksOnly counts Links edges only) */
    byType: LintOneWayTypeCount[];
    /**
     * true = one-way edge set incomplete: small library hit `--limit` on `zk graph`, large library hit target / child-process
     * budget. Unlike `truncated` (note scan), where missing a note only underreports, here **one missing backlink edge turns a
     * mutual link into one-way** — hitting a limit must be explicit.
     */
    edgesTruncated: boolean;
    /** true = items truncated by `oneWayMax` (total is still full) */
    itemsTruncated: boolean;
    /** Tri-state for the above: partial = edge set incomplete; unknown = old zk cannot even tell if limit hit */
    completeness: Completeness;
    items: LintOneWayEntry[];
}
export interface LintMemoryLink {
    /** Which meta file the link is in (MEMORY.md / USER.md) */
    source: string;
    /** First line of the entry containing the link (whitespace collapsed, max 100 chars, for locating) */
    entry: string;
    /** Target inside `[[...]]` */
    link: string;
    /** missing = file absent; superseded = archived / marked superseded */
    reason: 'missing' | 'superseded';
    /** Hit path (archive location when superseded; empty string when missing) */
    path: string;
    /** First line of a blocked MEMORY entry (one-based). */
    line?: number;
    /** Live successor from the superseded note's metadata, when resolvable. */
    replacementPath?: string;
}
export interface LintMemoryStale {
    /** Entry first line (whitespace collapsed, max 100 chars) */
    entry: string;
    /** Date in entry (YYYY-MM-DD) */
    date: string;
    age: number;
}
export interface LintMemoryBucket {
    /** Memory files actually read (0 = memory layer not enabled, do not report this item) */
    files: number;
    /** Total `[[links]]` scanned */
    links: number;
    /** Broken link count */
    total: number;
    /** Live entries with no `[[links]]` (cannot verify); retired lines excluded, same rule as `memoryFormatDebt` */
    unlinked: number;
    /** Live MEMORY.md entries without `YYYY-MM-DD` on first line; retired lines excluded, same rule as `memoryFormatDebt` */
    undated: number;
    /** Ordering debt: live entries newer than every dated entry above them (>0 = new entry not at top), same rule as `memoryOrderDebt` */
    outOfOrder: number;
    /** Position of newest dated entry among live entries (1-based; 0 = no dated live entries) */
    newestAt: number;
    /** Live entries at the oldest date (>1 = "drop oldest by date" ambiguous, position decides) */
    oldestTies: number;
    /** Oldest date YYYY-MM-DD; empty string when no dated live entries */
    oldestDate: string;
    /** Retired entries starting with `- [superseded ...]` (report only; injection omits them since 0.9) */
    retired: number;
    /** Retired lines whose `→ [[new conclusion]]` does not resolve to a live note */
    retiredBroken: number;
    /** Dated entries not reviewed within threshold: report only, never judge usefulness */
    stale: {
        total: number;
        staleDays: number;
        items: LintMemoryStale[];
    };
    items: LintMemoryLink[];
}
export interface LintIncompleteEntry {
    path: string;
    /** Missing field names (type / status / authority) */
    missing: string[];
}
export interface LintIncompleteBucket {
    total: number;
    /** true = note scan limit hit; this bucket covers loaded notes only */
    truncated: boolean;
    /** Count per missing field (one note may miss several) */
    byField: {
        type: number;
        status: number;
        authority: number;
    };
    items: LintIncompleteEntry[];
}
export interface LintTagGroup {
    /** Tags identical ignoring case (by count descending) */
    variants: string[];
    total: number;
}
export interface LintTagSingleton {
    /** Tags appearing only once */
    tag: string;
    /** Existing similar tags (count ≥ 2 only), by count descending, up to 2; empty array = none found */
    suggest: TagHit[];
}
export interface LintTagBucket {
    /** Total distinct tags */
    total: number;
    /** false = fewer tags than threshold, skip hygiene checks (noise in small libraries has no value) */
    reported: boolean;
    caseVariants: {
        total: number;
        items: LintTagGroup[];
    };
    singletons: {
        total: number;
        items: LintTagSingleton[];
    };
}
export interface LintTemplateBucket {
    /** Whether AGENTS.md exists at root */
    present: boolean;
    /** 0 = no version marker (old template / handwritten) */
    version: number;
    current: number;
    /** true = AGENTS.md exists but version is not current template, or marker does not match body */
    stale: boolean;
    /**
     * true = marker claims current version but body still has old content (likely only version number changed).
     * `stale` is also true and `currentText` is provided so the agent has content to merge.
     */
    mismatch?: boolean;
    /** Human-readable mismatch reason (what is missing / what remains) */
    mismatchDetail?: string;
    /**
     * For `version < current` (old / unmarked) or `mismatch`, include the full template for the current structure.
     *
     * Why embed it: after the plugin is installed in DSH, docs live in the profile's node_modules and the agent's Read may
     * not reach them (reads outside workspace are policy-blocked), while relative paths in old notices force searches first.
     * Template text travels with the tool result so the model gets mergeable content in one call without file paths.
     *
     * Omitted when `version > current`: the user upgraded the plugin or hand-wrote a higher marker, so the plugin is the old one;
     * handing over the current template would make the agent revert rules.
     */
    currentText?: string;
    /**
     * WORKFLOW.md version check: separate from AGENTS.md (one number per file).
     * Missing file = not enabled (flat does not write this page), not reported. Report only, never overwrite.
     */
    workflow: LintWorkflowBucket;
}
/**
 * WORKFLOW.md version bucket. `legacyMark` means first line still uses the shared marker from v12 and earlier
 * `<!-- zdiary-template: vN -->` — both files shared one number then, and someone bumping AGENTS would not think to touch it.
 */
export interface LintWorkflowBucket {
    present: boolean;
    /** 0 = no new marker (including legacy shared marker) */
    version: number;
    current: number;
    stale: boolean;
    /** true = first line is legacy `zdiary-template` marker */
    legacyMark?: boolean;
    /** Human-readable reason marker and body disagree */
    detail?: string;
    /** When stale and version not newer than plugin, include current template text (agent cannot read package docs; results carry it) */
    currentText?: string;
}
/** Persona checks (missing / old / newer / mismatch / placeholder) */
export interface LintPersonaIssue {
    file: 'PERSONA.md';
    kind: 'missing' | 'old' | 'newer' | 'mismatch' | 'placeholder';
    /** Human-readable detail (old / newer include current / on-disk version; mismatch includes reason; placeholder lists placeholders) */
    detail: string;
}
export interface LintPersonaBucket {
    total: number;
    items: LintPersonaIssue[];
}
/** Timeline issues: report only, never auto-fix */
export interface LintTimelineEntry {
    /** Journal note (notebook-relative path) */
    path: string;
    /** Issues for this note (up to 50 per note) */
    issues: TimelineIssue[];
}
export interface LintTimelineBucket {
    /** Journal notes actually read and checked in window */
    scanned: number;
    /** Notes not checked (too large / unreadable / no date): never silent, named in output */
    skipped: number;
    /** Journal notes with issues */
    notes: number;
    /** Total issue count: accumulated fully; item truncation (first 50 notes, first 50 per note) does not affect it */
    total: number;
    /** Full counts by kind: sum always equals total (never mismatches when items truncated) */
    counts: Record<TimelineIssueKind, number>;
    items: LintTimelineEntry[];
}
/** Timeline scans only recent days: a year of journals reports hundreds of old issues and pushes today's out of the 50-item cap */
export declare const TIMELINE_WINDOW_DAYS = 90;
/** Empty template slots: template content slot is empty while body wrote into another level-2 section (report only, no edits) */
export interface LintEmptySectionIssue {
    /** Empty template section heading (Content / Key claims / Quotes) */
    heading: string;
    /** Source line number (1-based) */
    line: number;
}
export interface LintEmptySectionEntry {
    /** Note (notebook-relative path) */
    path: string;
    title: string;
    empty: LintEmptySectionIssue[];
}
export interface LintEmptySectionBucket {
    /** Non-journal notes actually read and checked */
    scanned: number;
    /** Notes not read (too large / unreadable): never silent, named in text */
    skipped: number;
    /** Notes with empty content slots */
    notes: number;
    /** Total empty content slots (full; item truncation does not affect it) */
    total: number;
    /** Whether items were truncated (first MAX_ITEMS notes) */
    truncated: boolean;
    items: LintEmptySectionEntry[];
}
/**
 * Duplicate body tags: a whole paragraph is only `#tag` while frontmatter `tags` already covers them.
 *
 * Cost of two sources of truth: editing frontmatter alone does not invalidate old tags (zk takes union) while body
 * still shows them; an agent reading a note sees tags twice and may edit only one. `zk-kit tidy --fix` removes them;
 * this reports only.
 */
export interface LintBodyTagEntry {
    path: string;
    title: string;
    /** Number of removable tag-only paragraphs */
    paragraphs: number;
    /** Tags in those paragraphs (deduplicated, order preserved) */
    tags: string[];
}
export interface LintBodyTagDrift {
    path: string;
    title: string;
    /** Tags in body but not frontmatter: deleting loses them, union revives old words; humans decide */
    tags: string[];
}
export interface LintBodyTagBucket {
    /** Non-journal notes actually read and checked */
    scanned: number;
    /** Notes not read (too large / unreadable): never silent, named in text */
    skipped: number;
    /** Notes auto-cleanable (body tags ⊆ frontmatter tags) */
    notes: number;
    /** Total auto-cleanable tag paragraphs */
    paragraphs: number;
    /** Notes needing human decision (body tags missing from frontmatter) */
    driftNotes: number;
    /** Whether items were truncated (first MAX_ITEMS notes) */
    truncated: boolean;
    items: LintBodyTagEntry[];
    drift: LintBodyTagDrift[];
}
/** Do not read files larger than this (same as TIMELINE_MAX_BYTES: lint should not pull huge files into memory) */
export declare const EMPTY_SECTION_MAX_BYTES: number;
/** Do not read journal files larger than this (doctor / lint should not pull 2 GiB logs into memory): skip and count as skipped */
export declare const TIMELINE_MAX_BYTES: number;
/**
 * `INDEX.md` size-line drift: only checks the hand-written line, **never generates an index**.
 *
 * Why needed: root `INDEX.md` claimed "150 notes / updated 11-12" while the real count was 231 — nobody reported it,
 * because `indexHint` only fires when the file is absent. A hand-maintained index is not correct just because it exists.
 * Compares only two numbers (non-journal note count, last update date); whether to edit the line is up to humans.
 */
export interface LintIndexBucket {
    present: boolean;
    /** Claimed non-journal note count in size line; no size line / unknown format = omit key (never null: host validates lossless JSON) */
    claimedNotes?: number;
    /** "Last updated" date (YYYY-MM-DD); omit key when absent */
    claimedDate?: string;
    /** Actual non-journal note count (same rule as `indexHint`) */
    actualNotes: number;
    /** Days since claimedDate; omit key when no date */
    ageDays?: number;
    /** Criterion: note count deviation > max(5, 10%) or ageDays > 14 (age checked only when dated) */
    drifted: boolean;
}
export interface LintOptions {
    /** Days without modification before stale (default 90) */
    staleDays?: number;
    /** Report only Links-section one-way links; body references counted only (default false = report all) */
    linksOnly?: boolean;
    /** Max one-way list items (default MAX_ITEMS=50, 1–500); total is always full */
    oneWayMax?: number;
    /** Include provenance links (concept ↔ source) in list (default false: count only) */
    includeProvenance?: boolean;
    /**
     * Override `graphBudgetNotes` (default 2000). Above it, switch to per-note reverse queries.
     * Tests only: set 0 to exercise the large-library path on a small vault.
     */
    graphBudget?: number;
    /** For tests; defaults to now */
    now?: Date;
}
export interface LintResult {
    notebook: string;
    /** Notes included in lint (raw / archive / meta excluded) */
    notes: number;
    /** Stable ID: non-journal notes missing `id`; read-only count, never backfilled */
    missingId: number;
    /**
     * true = note scan limit hit, results incomplete: can only miss, never false-positive (do not read as "only these problems").
     * Edge truncation is separate; see `oneWayLinks.edgesTruncated`.
     */
    truncated: boolean;
    /** Tri-state: complete / partial (scan limit hit) / unknown (scan output unparseable) */
    completeness: Completeness;
    /** Scan limit for this run (MAX_SCAN); the page uses it to explain "why only this many counted" */
    scanLimit: number;
    staleDays: number;
    /** Notes whose frontmatter zk cannot parse: absent from index and from every bucket below */
    parseErrors: LintParseBucket;
    orphans: LintBucket;
    brokenLinks: LintBucket;
    stale: LintStaleBucket;
    tagless: LintBucket;
    /** S links X, X does not link back, and S is not a journal (journals naturally have outgoing links); items are X, from is S */
    oneWayLinks: LintOneWayBucket;
    duplicateTitles: LintDuplicateBucket;
    /** Titles differing by a char or two (likely same conclusion twice): report only; humans decide merging */
    similarTitles: LintSimilarBucket;
    /** Memory checks: whether `[[sources]]` in MEMORY.md / USER.md still point to live notes */
    memoryLinks: LintMemoryBucket;
    /** Notes missing frontmatter type / status / authority (report only, never fill in) */
    incomplete: LintIncompleteBucket;
    /** Tag hygiene: case variants and singletons (reported only when total ≥ 30) */
    tags: LintTagBucket;
    /** Whether root AGENTS.md is current template version (report only, never overwrite) */
    template: LintTemplateBucket;
    /** Persona checks: PERSONA.md missing / old / unfilled placeholders (report only) */
    persona: LintPersonaBucket;
    /** Journal timeline: empty blocks / order / format / placement issues in last 90 days (report only; page warnings not windowed) */
    timeline: LintTimelineBucket;
    /**
     * Empty template sections: `## Content` / `## Key claims` / `## Quotes` empty while body wrote in another `##` section.
     * Journals excluded (`## Observations` / `## Loose ends` empty is layered layout). Report only, no edits.
     */
    emptySections: LintEmptySectionBucket;
    /**
     * Duplicate body tags: whole paragraph is `#tag` already covered by frontmatter. Report only; `zk-kit tidy --fix` removes.
     * Flat notes without a `tags` field excluded: body tags are their only index source.
     */
    bodyTags: LintBodyTagBucket;
    /**
     * Non-journal notes reached 150 while root has no INDEX.md: hint only, do not generate a static index.
     * Live distribution lives in zk_stats (byDir / byTag); static indexes go stale and need an owner to update them.
     * Journals excluded: they grow daily and would push any vault past 150 in a year without adding knowledge.
     */
    indexHint: boolean;
    /** `INDEX.md` size-line drift check (check only, no generation or edits) */
    index: LintIndexBucket;
    /**
     * "Index may be stale" hint (R6): tool writes refresh index before next search;
     * this reports only the two residual cases "could not refresh / external edit"; empty string = no hint. Read-only, no auto-rebuild.
     */
    indexLag: string;
}
/** Title normalization and link resolution live in `lib/wikilink.ts` (dream uses same); re-exported so callers do not move */
export { normalizeTitle };
/** Same title appears in multiple notes (slug naming allows same title in different dirs; easy to pick wrong in search) */
export declare function duplicateTitles(notes: NoteRecord[], max?: number): LintDuplicateBucket;
/**
 * Similar titles: exact duplicate checks only catch typos — changing two characters in Chinese bypasses them.
 *
 * Purely mechanical: after NFKC + punctuation stripping, character-bigram Jaccard ≥ 0.6, or short string (≥ 6 chars)
 * contained in a longer one. Only compared **within the same directory** (same titles in different dirs are allowed);
 * exact matches go to duplicateTitles and are not repeated. Report only: `zk_new` does not block on it;
 * false positives would obstruct normal writing.
 *
 * Journals excluded (caller filters by `isDaily`): their titles are dates, and `2026-10-01` vs `2026-10-02`
 * has bigram Jaccard 0.86 — a year of journals yields thousands of "similar" groups, drowning real problems.
 * Pure numeric titles (dates / numbers) skipped too: they record "by day / by number", not the same conclusion twice.
 */
export declare function similarTitles(notes: NoteRecord[], scanTruncated: boolean, max?: number): LintSimilarBucket;
export interface MemoryIssueOptions {
    /** Max broken links returned (default MAX_ITEMS) */
    max?: number;
    /** Days without review before stale (default 90; same threshold as note staleness) */
    staleDays?: number;
    /** For tests; defaults to now */
    now?: Date;
    /** Note scan completeness: when incomplete, unresolved targets are not reported as broken */
    completeness?: Completeness;
}
/**
 * Memory layer check: whether `[[sources]]` in MEMORY.md / USER.md still point to live notes.
 *
 * Why required: supersede rewrites only inbound links in `zk graph`, while meta files are excluded from the graph
 * by `excludedNames` — links in MEMORY.md do not move and broken-links cannot see them. Memory says X while X is retired
 * in the library: the most typical drift between memory and facts.
 *
 * Purely mechanical: path first (raw path → +.md → same name under archive/), then match **live notes** by title / filename;
 * archive titles are not reverse-looked-up — archives are excluded from search by default, another index would be a second truth.
 * "Semantic duplicates" are not checked either.
 */
export declare function memoryLinkIssues(cfg: Config, notes: NoteRecord[], opts?: MemoryIssueOptions): LintMemoryBucket;
/**
 * One-line "memory links" summary: shared by `zk-kit lint` and `zk_lint` so wording never diverges.
 * Returns null when the vault has not enabled the memory layer (files = 0), taking no line.
 */
export declare function formatMemoryLinks(bucket: LintMemoryBucket): string | null;
/** One-line timeline text: shared by zk_lint / zk-kit lint; empty string when no issues, taking no line */
export declare function formatTimeline(bucket: LintTimelineBucket): string;
/**
 * One-line one-way links text: shared by `zk_lint` and `zk-kit lint` (duplicating would half-update).
 * When list is cut by `oneWayMax`, say "add the flag to see all" — otherwise it becomes the 11-15 hand-copy-outside-vault incident.
 */
export declare function formatOneWay(bucket: LintOneWayBucket, maxShown?: number): string;
/**
 * Text for the later buckets (missing fields / tag hygiene / template version), also written once:
 * duplicating in `zk-kit lint` and `zk_lint` gets half-updated. Empty array = all fine, taking no lines.
 */
export declare function formatLintExtras(r: Pick<LintResult, 'incomplete' | 'tags' | 'template' | 'persona' | 'similarTitles' | 'timeline' | 'indexHint' | 'missingId'> & {
    emptySections?: LintEmptySectionBucket;
    bodyTags?: LintBodyTagBucket;
    index?: LintIndexBucket;
}): string[];
/**
 * One-way link target: S→X exists but X does not link back to S (original meaning of zk `--missing-backlink`).
 * Not using zk's filter because it cannot exclude "source is a journal" edges — journals are written daily with a
 * stream of outgoing links; requiring every mentioned note to link back to the journal would keep this bucket non-empty forever,
 * which is a different issue from "note not connected".
 * Returns X and its sources S; edges to notes outside the index are dropped (no cwd fallback resolution).
 * Multiple S→X writes count as one edge; snippetStart is preserved for callers to decide body vs Links section.
 */
export interface OneWayLink {
    /** Target note (notebook-relative path) */
    target: string;
    /** Sources without backlinks; one per source, snippetStarts are byte offsets in the source file */
    from: Array<{
        path: string;
        snippetStarts: number[];
    }>;
}
export declare function oneWayLinks(edges: GraphEdge[], notes: NoteRecord[], skipSource: (path: string) => boolean): OneWayLink[];
/**
 * Missing frontmatter fields: `toRecord` turns missing status / type / authority into empty strings,
 * so "authority not written" = "authority normal" — silently disabling dream's informal gate.
 * The index cannot distinguish "absent" from "empty", so frontmatter is read per note; cost is O(n) disk reads,
 * guarded by live non-journal only and truncated when scan limit hit.
 *
 * Checked only in layered: flat notes never write these fields (no group / templates);
 * reporting this bucket there would turn the whole vault red — noise, not a discoverable state.
 */
export declare function incompleteFrontmatter(cfg: Config, notes: NoteRecord[], skip: (rel: string) => boolean, scanTruncated: boolean, max?: number): LintIncompleteBucket;
/**
 * Tag hygiene: tags patch CJK recall gaps; nobody watches the patch's own hygiene.
 * Case variants are purely mechanical (`#Agent` / `#agent`); singletons are tags written once and never again.
 * Report only, never merge — in another vault they may be two distinct concepts; humans decide.
 */
export declare function tagHygiene(notes: NoteRecord[], max?: number): LintTagBucket;
/**
 * Persona checks: missing file = not enabled (not an error, but visible to zk_lint);
 * old = marker older than current template; newer than plugin = plugin is the old one, do not edit file to match;
 * marker/body mismatch = marker claims current version while body keeps old content (only first-line number changed);
 * placeholder = template {{...}} still unfilled ("unfilled" is a mechanically detectable "half-enabled" state).
 * Report only, never overwrite — humans may edit persona.
 */
export declare function personaStatus(cfg: Config): LintPersonaBucket;
/**
 * `INDEX.md` size-line check (pure parsing, no zk): `Scale: N non-journal notes` and `Last updated YYYY-MM-DD`.
 * Criteria fixed here: deviation > max(5, 10% actual) or date > 14 days — independent of `staleDays`,
 * which is "how long since a note changed"; this is "how long since the index followed".
 */
export declare function indexStatus(cfg: Config, nonDaily: NoteRecord[], now?: Date): LintIndexBucket;
/**
 * Template version: the template is a behavioral contract, not static docs — injected every turn, one wrong sentence
 * executes wrong rules every turn. But users may edit templates, so never auto-overwrite; version markers make "outdated"
 * discoverable, report only.
 *
 * When marker equals current version, check body sentinels: changing only the first-line number to vN while body stays old
 * would make lint think merge is done — still reported, with current template text.
 */
export declare function templateStatus(cfg: Config): LintTemplateBucket;
/**
 * WORKFLOW.md version check: separate from AGENTS (independent marker and sentinels).
 *
 * Why separate check: WORKFLOW.md at v12 and earlier shared `zdiary-template: vN` with AGENTS,
 * while lint only read AGENTS.md — real vaults had "AGENTS bumped to v12, WORKFLOW still v11" with nobody reporting.
 * Missing file not reported: flat vault init does not write this page.
 */
export declare function workflowStatus(cfg: Config): LintWorkflowBucket;
/**
 * Empty template sections: `## Content` / `## Key claims` / `## Quotes` empty while body wrote in another `##` section.
 *
 * Decision logic in `lib/sections.ts` (shared with `zk_new` cleanup); this only reads disk and counts.
 * Journals excluded: layered `## Observations` / `## Loose ends` empty is layout.
 * Files over `EMPTY_SECTION_MAX_BYTES` or unreadable count as `skipped`, not `scanned` —
 * never treat "not read" as "no issues".
 */
export declare function emptySectionStatus(cfg: Config, notes: NoteRecord[], isDaily: (abs: string) => boolean, max?: number): LintEmptySectionBucket;
/**
 * Duplicate body tags: read bodies and find tag-only paragraphs already covered by frontmatter.
 *
 * Shares `body-tags.ts` rules with `zk-kit tidy` (otherwise lint and repair disagree).
 * Journals excluded: journal templates have no `tags` field and body hashtags are free-form; flat notes without a `tags`
 * field excluded too: body tags are zk's only index source there and deleting them loses tags.
 */
export declare function bodyTagStatus(cfg: Config, notes: NoteRecord[], isDaily: (abs: string) => boolean, max?: number): LintBodyTagBucket;
/**
 * Journal timeline for the last `TIMELINE_WINDOW_DAYS` days.
 *
 * Walks dailyDir directly instead of reusing `allNotes`: doctor calls it too and must produce this line even without zk.
 * Date comes from filename `YYYY-MM-DD`; only non-date shapes (custom templates) fall back to file birthtime —
 * same rule as dream's noteDate.
 */
export declare function timelineStatus(cfg: Config, now?: Date, max?: number): LintTimelineBucket;
export declare function lintNotebook(cfg: Config, opts?: LintOptions, signal?: AbortSignal): Promise<LintResult>;
