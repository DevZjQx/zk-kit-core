import type { Config } from '../config/store.ts';
import type { SimilarCandidate, TagHit } from './similar.ts';
export declare class ZkError extends Error {
    readonly hint: string | undefined;
    /**
     * Machine-readable category ('not-found' / 'outside' / 'bad-path' ...).
     * Callers should branch on this, never match message text — one wording change silently breaks matching.
     */
    readonly code: string | undefined;
    constructor(message: string, hint?: string, code?: string);
}
export type ZkSource = 'config' | 'env' | 'path' | 'managed';
export interface ZkLocation {
    bin: string;
    version: string;
    source: ZkSource;
}
export interface NoteRecord {
    title: string;
    path: string;
    absPath: string;
    link: string;
    tags: string[];
    created: string;
    modified: string;
    lead: string;
    /** Hit snippet (R2): prefer zk snippets[0]; deep hits take a window from rawContent; empty string on lean paths */
    snippet: string;
    /** 15.6: frontmatter summary first, else first `## Summary` paragraph (≤240 chars); disk-read paths only, empty for old notes */
    summary: string;
    words: number;
    /** frontmatter as given by zk; empty object when absent */
    metadata: Record<string, unknown>;
    /** Stable ID: frontmatter `id`; empty string for old notes / journals, identity falls back to path */
    id: string;
    /** metadata.status; empty string when old notes lack the field */
    status: string;
    type: string;
    authority: string;
}
export interface SearchOptions {
    query?: string;
    /** Only these paths (notebook-relative; includes descendants) */
    paths?: string[];
    tags?: string[];
    since?: string;
    until?: string;
    limit?: number;
    /** created-desc | created-asc | modified-desc | title-asc | relevance (default with query, no --sort passed) */
    sort?: string;
    orphan?: boolean;
    brokenLinks?: boolean;
    /** Only these status values (filtered in JS); empty = no filter */
    status?: string[];
    /** Only these types (filtered in JS); empty = no filter */
    type?: string[];
    /** true = include archive (only when reviewing old conclusions / verifying superseded-by) */
    includeArchived?: boolean;
}
/** ISO time → local date YYYY-MM-DD (zk gives UTC; do not treat it as calendar date) */
export declare function localDate(iso: string): string;
export declare function managedBin(): string;
export declare function hasNotebook(cfg: Config): boolean;
/** `zk --version` → "0.15.7"; cannot run / bad output → null */
export declare function versionOf(bin: string): Promise<string | null>;
/** Find zk: explicit path → $ZK_BIN → PATH → managed directory (no probing beyond --version) */
export declare function resolveZk(cfg: Config): Promise<ZkLocation | null>;
export declare function requireZk(cfg: Config): Promise<ZkLocation>;
/**
 * Index state and cold-start guard.
 *
 * Background: when db is missing or the last process was killed, zk rebuilds the index on the **next read command**.
 * 10k / 1 link takes ~200 s, 3 links ~13 min, while the default timeout is 60 s — after SIGTERM leaves
 * `.zk/notebook.db-journal` (half library), the next read rebuilds fully again, so
 * "read → kill → half db → read" never escapes.
 *
 * Rules:
 *   · db exists without -journal / -wal → ready, run normally (60 s timeout unchanged);
 *   · Small library (≤ autoBuildMaxNotes) → let this command build, with build budget instead of 60 s kill;
 *   · Large library → start `zk index` in background (long timeout), wait waitMs; if not done report "index building"
 *     instead of starting another read command that gets killed;
 *   · -journal present and nobody writing → killed last time; rebuild in background too and say "index incomplete".
 *
 * Only the transaction journal is used as signal: `zk index` writes the whole library in one transaction; SQLite removes
 * the journal on commit, leaves it on kill (measured on 1k / 10k), so no extra marker file is needed in the notebook.
 */
export type IndexState = 'ready' | 'missing' | 'interrupted';
/**
 * Index policy. Tests tune `waitMs` / `lockWaitMs` / `autoBuildMaxNotes` to millisecond waits;
 * production uses defaults (do not read from config — these numbers are empirically determined).
 */
export declare const indexPolicy: {
    /** Build budget: 10k / 3 links ~13 min (6.6 s + 26 ms × links), with 2x headroom */
    buildTimeoutMs: number;
    /** Max blocking wait for a tool call during cold build; if not done, fail the call while background continues */
    waitMs: number;
    /**
     * Max wait on read path when another process holds the lock (explicit rebuild passes `waitMs`).
     * Cannot be 15 s: a 10k library build takes minutes and every read would stall meanwhile.
     */
    lockWaitMs: number;
    /** Up to this size let the command build itself: 200 notes ~1 s, safe under long timeout */
    autoBuildMaxNotes: number;
    /** After repeated build failures, report errors without restarting processes during this window (prevents fork storms) */
    failureCooldownMs: number;
};
/** Disk only, no child processes: ready / missing / interrupted (half library) */
export declare function indexStateOf(cfg: Config): IndexState;
/**
 * Readable after write (R6): when body / links change, the SQLite index sees them only after next `zk index`.
 *
 * `.zk/dsh-index-state.json` stores two monotonic counters:
 *   · generation         +1 on every plugin disk write (append / link / summary / rename / archive move);
 *   · indexedGeneration  generation covered by the last successful `zk index`.
 * generation > indexedGeneration means "writes not yet indexed".
 *
 * Why counters instead of boolean: writes during an index build must not be cleared —
 * startIndexBuild snapshots generation before building; on success it advances indexedGeneration only to that snapshot,
 * so writes during build leave a difference for the next reader.
 */
interface IndexGenState {
    generation: number;
    indexedGeneration: number;
}
/** Mark dirty after write: a mark failure must never make an already written change look failed */
export declare function markIndexDirty(cfg: Config): void;
/** Show current diff to tests / doctor; no write API exposed */
export declare function indexDirtyState(cfg: Config): IndexGenState;
/**
 * Coarse "index may be behind" check (doctor / zk_lint hint only, no auto-rebuild).
 *
 * Two clues:
 *   1. Dirty left by our own writes (generation > indexedGeneration) — accurate;
 *   2. External edits outside the plugin: only top-level entry mtime (10⁴ notes avoids 10⁴ stats).
 *      Directory mtime changes only on **add / delete / rename**; editing an existing file's body does not —
 *      so external body edits are **always missed**, not "possibly missed". Comments and wording must not downplay this.
 */
export declare function indexLagHint(cfg: Config): string | null;
/**
 * Refresh incremental index before read (R6 "readable after write"). Returns a warning, or null.
 *
 * Priority: when db is incomplete (missing / interrupted), **never build here**;
 * leave it to `ensureIndexReady` — it decides "small library builds itself / large library builds in background and reports index-building".
 * So stale fallback can only land on "complete but stale db", never read a half db,
 * and never reintroduces the "read → kill → half db → read" loop fixed by the cold-start guard.
 *
 * Hooked on zk() the single read entry, searchNotesDetailed / lint / dream and findNote / stats / reverse queries
 * are all covered; when clean it is just one stat + one state-file read.
 */
export declare function flushIndexIfDirty(cfg: Config, signal?: AbortSignal): Promise<string | null>;
/**
 * Run a zk command and return stdout; non-zero exit → ZkError (with zk's last stderr lines).
 *
 * `opts.warnings` collects stderr warnings on exit 0: zk only mutters here when frontmatter cannot be parsed;
 * not collecting means that note silently disappears from the index (unsearchable and absent from every lint bucket).
 *
 * `init` / `index` bypass the index guard: former has no notebook yet, latter is an explicit rebuild (caller supplies timeout).
 * Aliases (runAlias) bypass too — user commands, unknown whether they touch the index.
 */
export declare function zk(cfg: Config, args: string[], opts?: {
    signal?: AbortSignal;
    input?: string;
    timeoutMs?: number;
    warnings?: string[];
}): Promise<string>;
export interface AliasRunResult {
    alias: string;
    stdout: string;
    stderr: string;
}
/**
 * Run `zk <alias> [argv...]`.
 *
 * Why not `$SHELL -c`: aliases can contain `$@`, pipes, `$SHELL` syntax that only zk interprets fully;
 * the plugin passes argv as an array to zk, which handles quoting, so model-supplied args never enter a shell.
 *
 * Two environment details:
 *   · `ZK_NOTEBOOK_DIR`: aliases usually write `zk list ...`; inner zk finds the same notebook via this;
 *   · `PATH`: inner `zk` must resolve — users may put zk in managed dir / custom path, not necessarily on PATH.
 *
 * No `--no-input`: it would appear in the alias's `$@` (`zk ls --no-input` accepts it, arbitrary commands may not).
 * Interactive aliases (`edit` etc.) are not suitable for tool calls anyway; timeout covers them.
 */
export declare function runAlias(cfg: Config, name: string, argv?: string[], opts?: {
    cwd?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<AliasRunResult>;
export interface ZkParseError {
    /** Notebook-relative path */
    path: string;
    /** Reason from zk, e.g. `yaml: line 2: did not find expected node content` */
    reason: string;
}
/**
 * Pick notes with frontmatter parse failures from collected warnings.
 *
 * Archive / raw / meta files matter little even when malformed (not in index queries anyway);
 * reporting them drowns real problems — filter by the same `excludedNames` rule.
 */
export declare function parseErrorWarnings(cfg: Config, warnings: string[]): ZkParseError[];
/** Search / list notes */
/**
 * Paths/filenames excluded from every query.
 * Two pitfalls:
 *   · No globs (`-x 'archive/**'` silently fails);
 *   · `-x` resolves **relative to cwd**, not `--notebook-dir` — the plugin runs in arbitrary cwd,
 *     so always use absolute paths; otherwise exclusions silently stop working on another machine / cwd.
 */
export declare function excludedNames(cfg: Config, opts?: {
    includeArchived?: boolean;
}): string[];
/** Whether a relative path is under a directory (including itself) — maps dailyDir to type=daily */
export declare function isUnderDir(rel: string, dir: string): boolean;
/** Whether query contains CJK: worth one extra regex pass (incomplete CJK recall is a known failure mode) */
export declare function hasCjk(text: string): boolean;
/**
 * R3: split a multi-word CJK query into words. Split on whitespace / punctuation, dedupe, keep ≥2 chars, max 4;
 * fewer than 2 words, pure ASCII, or more than 4 words returns [], leaving the existing "whole-string regex" two-pass strategy.
 */
export declare function splitCjkQuery(query: string): string[];
/** Multi-word regex: escaped alternation, still one process recall (no N processes per word) */
export declare function cjkAlternation(words: string[]): string;
/** `fts` = full-text index only; `regex` = no full-text result / error, fell back to substring; `mixed` = merged and regex actually added hits */
export type MatchStrategy = 'fts' | 'regex' | 'mixed';
/**
 * Tri-state truncation:
 *   complete = all hits checked, returned set is all (or all within user limit);
 *   partial  = more hits exist (limit or scan cap hit), explains "why short";
 *   unknown  = cannot tell (parse failure / fallback strategy failure) — never pass it off as complete.
 */
export type Completeness = 'complete' | 'partial' | 'unknown';
export interface SearchResult {
    notes: NoteRecord[];
    matchStrategy: MatchStrategy;
    completeness: Completeness;
    /** true = more matches not returned (limit or scan cap) */
    hasMore: boolean;
    /** Candidates actually checked this run (raw count from zk) */
    scanned: number;
    /**
     * Exact hit total (R2): only present when completeness === 'complete'.
     * zk's `Found N notes` is cut by --limit; true total beyond limit unavailable;
     * absent for partial / unknown, never fake with count.
     */
    total?: number;
}
/** Scan result with tri-state: lint / dream / home all get "did scan finish" from here */
export interface NoteScanResult {
    notes: NoteRecord[];
    completeness: Completeness;
    /** Notes actually returned (= limit when capped) */
    scanned: number;
    /** Scan limit for this run */
    limit: number;
}
/**
 * Search + which match strategy was used.
 *
 * Falling back only on zero hits is not enough for CJK: when FTS hits 1–2 notes the model thinks "that's all",
 * then creates duplicates. So **CJK queries run both passes** (FTS + `-M re`), deduped and merged by path;
 * pure ASCII keeps one process and avoids the cost.
 */
export declare function searchNotesDetailed(cfg: Config, opts?: SearchOptions, signal?: AbortSignal): Promise<SearchResult>;
/** Legacy entry returning notes only (most callers) */
export declare function searchNotes(cfg: Config, opts?: SearchOptions, signal?: AbortSignal): Promise<NoteRecord[]>;
/** Max notes scanned per lint / dream run: hitting cap warns, never silently truncates (silent failures are hardest to debug) */
export declare const MAX_SCAN = 10000;
/**
 * Fetch all notes at once (lint / dream / home) and state clearly whether scan completed.
 *
 * Fetch `limit + 1`: exactly limit cannot prove cap; one extra distinguishes
 * "exactly 10,000 notes" from "there is a 10,001st". Uses LEAN_TEMPLATE:
 * 10k measured JSON 17.2 MB / 2.3 s, lean ~2 MB / 2.6 s, 8x fewer bytes.
 * `warnings` see `zk()`.
 */
export declare function scanNotes(cfg: Config, opts?: {
    includeArchived?: boolean;
    limit?: number;
    warnings?: string[];
    sort?: string;
}, signal?: AbortSignal): Promise<NoteScanResult>;
/** Legacy entry returning notes only. Use `scanNotes` when tri-state is needed (lint / dream / home). */
export declare function allNotes(cfg: Config, opts?: {
    includeArchived?: boolean;
    limit?: number;
    warnings?: string[];
}, signal?: AbortSignal): Promise<NoteRecord[]>;
/**
 * zk's built-in boolean filters (closer to zk's definition than recomputing in JS).
 * `--missing-backlink` is only a **candidate set** (lint large-library path): it means "at least one one-way link",
 * and journals naturally have outgoing links; reporting directly would list every note ever mentioned by a journal —
 * then reverse queries per source must drop journals and sources that already link back. Never use directly as results.
 */
export type FlagFilter = '--orphan' | '--tagless' | '--broken-links' | '--missing-backlink';
/** Filter scan result: when paths hit MAX_SCAN, completeness = partial (list may be short) */
export interface FlagScanResult {
    paths: string[];
    completeness: Completeness;
    scanned: number;
}
/**
 * Pick notes with zk filters, fetch **absolute paths** only.
 * Never `{{path}}`: it is cwd-relative and becomes `../../tmp/...` in another cwd (same pitfall).
 * One process per filter kind, never per note; fetch MAX_SCAN + 1 to distinguish "exactly 10,000" from "more exist".
 */
export declare function scanNotesWithFlag(cfg: Config, flag: FlagFilter, signal?: AbortSignal): Promise<FlagScanResult>;
export interface GraphEdge {
    sourcePath: string;
    targetPath: string;
    /**
     * Start of the snippet block in source rawContent.
     * **UTF-8 byte offset, not character index** (CJK counts 3 bytes); -1 when zk graph omits it.
     */
    snippetStart: number;
}
/**
 * `zk graph` `--limit` cap. It limits **notes loaded** (`zk graph --help`: `Limit the number of notes found`),
 * not edges — measured 1 source + 6 targets with `--limit 3` returns only 2 edges. Incomplete edges cause **false positives**; see `graphEdges`.
 */
export declare const MAX_GRAPH_NOTES = 10000;
export interface GraphEdges {
    edges: GraphEdge[];
    /** true = notes loaded for graph hit `limit`, edge set may be incomplete: missing backlink edge misreads mutual as one-way */
    truncated: boolean;
    /** Tri-state: unknown = old zk lacks notes array and cannot even tell whether capped */
    completeness: Completeness;
}
/**
 * All wiki link edges (one `zk graph`). Paths are **notebook-relative**, compared by path, targetId not cached (ids change).
 *
 * `truncated` must propagate: zk does not error on `--limit`, and if the missing edge is a backlink,
 * S→X is misread as one-way — the only truncation in lint that causes **false positives** (note scan cap only misses).
 *
 * Judge by JSON `notes` array length (notes actually loaded, `--limit 3` → 3). Counting only nodes in edges misses:
 * with sparse links neither endpoint may load and zero edges return, `nodes.size` stays 0 (`--limit 3` measured 0 edges).
 * Only fall back to edge node count when `notes` is absent (old zk).
 */
export declare function graphEdges(cfg: Config, signal?: AbortSignal, opts?: {
    includeArchived?: boolean;
    limit?: number;
}): Promise<GraphEdges>;
/**
 * Default full-graph budget (notes): config `graphBudgetNotes` takes precedence (defaults to this).
 *
 * Measured: 1k / 0 links 0.45 s, 10k / 1 link 26–31 s / 17 MB; cost grows linearly with links
 * (6.6 s + 26 ms × links); real vaults with 2–5 links/note exceed 60 s at 10k.
 * Above this do not call `graphEdges`: use per-note reverse queries (`backlinksOf` / `outlinksOf`),
 * report partial explicitly, never pass "returned results" off as complete.
 */
export declare const GRAPH_BUDGET_NOTES = 2000;
/** Default per-note query cap: enough for display; link-rewriting callers pass a larger limit */
export declare const MAX_LINK_NOTES = 200;
export interface LinkedNotes {
    notes: NoteRecord[];
    /** true = hits hit limit (partial in tri-state, not "only these") */
    truncated: boolean;
    /** complete = all hits; partial = limit hit */
    completeness: Completeness;
    /**
     * Only with `keepContent`: path → raw text.
     * These bytes are already in `--format json` transfer; kept so `zk_walk` explains "why this edge exists",
     * with no extra process or disk read.
     */
    contents?: Map<string, string>;
}
/** Who links to this note (backlinks). Paths are notebook-relative; missing target returns empty, never whole library */
export declare function backlinksOf(cfg: Config, rel: string, opts?: {
    limit?: number;
    includeArchived?: boolean;
    keepContent?: boolean;
}, signal?: AbortSignal): Promise<LinkedNotes>;
/** Who this note links to (outlinks). Same: missing target returns empty */
export declare function outlinksOf(cfg: Config, rel: string, opts?: {
    limit?: number;
    includeArchived?: boolean;
    keepContent?: boolean;
}, signal?: AbortSignal): Promise<LinkedNotes>;
/** Direction: `in` = who links to me, `out` = whom I link to; `both` = query each once */
export type WalkDirection = 'both' | 'in' | 'out';
/** Neighbor direction (`both` merges in then out; each note appears once) */
export type WalkRelation = 'in' | 'out';
export interface WalkNeighbor {
    title: string;
    path: string;
    absPath: string;
    relation: WalkRelation;
    /** Summary (full text not echoed: host read still handles that) */
    lead: string;
    /** `##` / `###` section containing this edge; empty string if none */
    section?: string;
    /** The edge's line (whitespace collapsed, 160 code points): without it eight edges look identical */
    linkLine?: string;
}
export interface WalkSeed {
    title: string;
    path: string;
    absPath: string;
}
export interface WalkResult {
    /** null when seed unresolved (missing / no exact title or id match), results empty — never fall back to whole library */
    seed: WalkSeed | null;
    notes: WalkNeighbor[];
    /** true = either direction hit limit (partial in tri-state, not "only these") */
    truncated: boolean;
    /** Only complete / partial: `linkedNotes` has no unknown path; do not fake tri-state (type clamped too) */
    completeness: 'complete' | 'partial';
}
/**
 * Strict note reference resolution: path / `[[path]]` checks disk only (0 child processes); title / `[[id]]`
 * runs one `zk list -M exact` (1 child process).
 *
 * **No full-text fallback**: wrong path / missing title means not found; never pass off search top1 as target.
 * Real incident: `[[notes/concepts/...]]` pointed to a nonexistent file and old `findNote` fell back to full-text search,
 * silently linking it to an unrelated note while `linkNotes` reported success.
 * So "references written into the vault" (wiki links, replacement notes, graph walk seeds) must use this entry.
 *
 * Why not "full scan + resolveWikiTarget": on 10k that is a full `zk list` (~2.6 s / 2 MB),
 * raising single-seed one-hop from 2 processes to 3, violating R8 cost.
 * `-M exact` matches frontmatter id and title, but it is per-word not whole-string exact
 * (`memory budget` also hits `memory budget another note`), so candidates are compared again in JS
 * on id / title / filename; mismatch means not found — never use first hit as seed.
 */
export declare function resolveNoteRef(cfg: Config, raw: string, opts?: {
    includeArchived?: boolean;
    allowExcluded?: boolean;
}, signal?: AbortSignal): Promise<WalkSeed | null>;
/**
 * R8: walk one hop from a seed (per-note queries, no full graph).
 *
 * Cost: path seed = `both` 2 child processes (backlinksOf + outlinksOf; 10k measured in docs/bench-baseline.md);
 * title / id seed adds one `-M exact` resolution (3 total). `limit` hard-clamped to `MAX_LINK_NOTES` = 200,
 * not `MAX_SCAN` — that with `--format json` emits 17 MB, bringing back full-graph cost.
 * Excludes archive / raw / meta by default (same rule as `excludedNames`): both neighbors and **seed** filtered,
 * never one side only.
 *
 * Each neighbor carries `section` / `linkLine` (edge section and line):
 * inbound uses neighbor JSON's already-transferred `rawContent`, outbound reads seed file once — **0 extra child processes** either way.
 * Without these fields `lead` is the same text for every outlink of a seed, giving only 8 titles.
 */
export declare function walkFrom(cfg: Config, opts: {
    seed: string;
    direction?: WalkDirection;
    limit?: number;
    includeArchived?: boolean;
}, signal?: AbortSignal): Promise<WalkResult>;
/** Sanitize passthrough args: drop invariant-breaking flags with their values, keep the rest untouched */
export declare function sanitizeListArgs(argv: string[]): string[];
/**
 * `zk list` passthrough entry (human CLI). Exclusions and format injected here, not by callers.
 *
 * Zero hits with `-m` falls back to regex (`-M re`): FTS5 does not split CJK; without fallback
 * `query -m CJK phrase` silently returns empty (same pitfall as searchNotes).
 * If the user supplied `-M`, respect it and do not override.
 */
export declare function queryNotes(cfg: Config, argv: string[], signal?: AbortSignal): Promise<NoteRecord[]>;
/** Path → absolute path; outside notebook rejected */
export declare function absPathOf(cfg: Config, p: string): string;
export declare function relPathOf(cfg: Config, abs: string): string;
/**
 * archive/ only holds old conclusions moved by `supersede`: creating there does not error,
 * but archive is in excludedNames — the note vanishes from search, stats, and backlinks.
 * Only supersede writes archive: `zk_rename` into archive has its own guard (see renameNote); here block "create" only.
 */
export declare function assertNotArchiveCreate(cfg: Config, rel: string): void;
export interface NoteDoc extends NoteRecord {
    content: string;
    chars: number;
}
/** Read one note by path (notebook-relative or absolute inside notebook) */
export declare function readNote(cfg: Config, p: string, signal?: AbortSignal): Promise<NoteDoc>;
/**
 * Find one note by path or query (read-only display).
 *
 * Path form (contains `/` or extension) checks disk only: missing file returns null, **no full-text fallback** —
 * that would turn "wrong path" silently into "show another note", same pitfall as wrong links (see resolveNoteRef).
 * Wiki links use extensionless stems, so path form tries adding `.md` once.
 * Title / keyword form still searches: this is `show --query`'s fuzzy entry.
 */
export declare function findNote(cfg: Config, query: string, signal?: AbortSignal): Promise<NoteDoc | null>;
export interface NewNoteInput {
    title: string;
    content?: string;
    /** One-sentence summary: fills template `## Summary` (untouched if body already wrote that section) */
    summary?: string;
    dir?: string;
    group?: string;
    /** Filename (no extension, basename only); omitted lets zk generate from title (pinyin slug in layered) */
    name?: string;
    /** frontmatter type (via `--extra type=`, template uses `{{extra.type}}`) */
    type?: string;
    /** frontmatter authority (via `--extra authority=`) */
    authority?: string;
    /**
     * Tags: if template has frontmatter `tags` field merge into it (zk indexes it too); otherwise fall back to body hashtag line.
     * One source of truth — previously appended to body regardless of template, leaving frontmatter `tags: []` empty.
     */
    tags?: string[];
    /**
     * What to do when title / filename collides with an existing note.
     * `error` (default) = throw; `skip` = do not create, return existing note as result (`created: false`),
     * so batch loops in PTC can continue without try/catch.
     */
    onConflict?: 'error' | 'skip';
}
export interface NewNoteResult {
    /** Whether a note was actually created; `false` = `onConflict: 'skip'` hit existing note, other fields describe it */
    created: boolean;
    path: string;
    absPath: string;
    title: string;
    /** Same-title old conclusions in archive (computed in pre-create full scan, no extra zk run) */
    archived: ArchivedTitleHit[];
    /** Similar titles in same dir (P2): hint only, never blocks; archive excluded, exact normalized matches not repeated */
    similar: SimilarCandidate[];
    /**
     * Similar tags (P0): candidates when input tag differs from existing tags only by case or containment.
     * Hint only, never blocks or edits — a "new tag" is normal writing; only certain similarity deserves a warning.
     * `input` is the written tag; `tag` is the existing similar tag.
     */
    tagHints: Array<TagHit & {
        input: string;
    }>;
    /** Whether summary was actually written (false = omitted, body already has Summary, or cleanup failed; latter two see summaryWarning) */
    summaryApplied: boolean;
    /** Why summary was not written; note itself exists and callers may continue */
    summaryWarning?: string;
    /**
     * Template content slot headings left empty (Content / Key claims / Quotes) after `mergeTemplateSlots`.
     * Normal creation yields empty array; non-empty means formatting noise remains (hint only, body untouched).
     */
    emptyTemplateSections: string[];
    /** Duplicate headings merged into template slots (records second copy when `## Summary` written twice) */
    mergedSlots: string[];
    /** Template content slot headings deleted after content moved (Content / Key claims / Quotes) */
    droppedSlots: string[];
    /** Final file's level-2 headings in order, to verify shape without another read */
    sections: string[];
    /** Stable ID in frontmatter (empty string for old templates) */
    id: string;
}
/** Full-library scan (before creating): defaults to allNotes (incl. archive); tests may inject failing version */
export type NoteScan = (cfg: Config, signal?: AbortSignal) => Promise<NoteRecord[]>;
/**
 * Stable ID: 10 hex chars random (40 bit, negligible collision at 10⁴ notes).
 * Lowercase hex only; never collides with path / `.md` suffix / CJK titles, recognizable as `[[id]]`.
 */
export declare function newNoteId(): string;
/**
 * Create a note with zk new (body via stdin → template {{content}}).
 *
 * Name collision: `zk new` on existing filename exits 0, **writes no content**, only echoes path — unchecked, content is silently lost.
 * So snapshot the directory before creating; if filename existed, throw (original content untouched, safe to retry).
 */
export declare function createNote(cfg: Config, input: NewNoteInput, signal?: AbortSignal, scan?: NoteScan): Promise<NewNoteResult>;
export interface ArchivedTitleHit {
    path: string;
    title: string;
    /** Reason recorded by supersede; empty string for old notes */
    reason: string;
}
/** Whether notebook-relative path is under archive (supersede moves files there keeping path) */
export declare function inArchive(cfg: Config, rel: string): boolean;
export interface AppendResult {
    path: string;
    appendedChars: number;
    bytes: number;
}
/**
 * 15.6: extract a one-sentence summary from body, read-only.
 * frontmatter `summary` scalar first; otherwise read `## Summary` section up to next same-or-higher heading,
 * collapse whitespace, truncate to 240 chars. Missing / unreadable section returns empty string (old notes have no fake summary).
 */
export declare function summarizeContent(content: string): string;
/**
 * 15.6: fill `summary` for **visible** hits only. Per-note `readFileSync` is local file IO, not a child process,
 * does not change LEAN template or index, not used by full scans — hooked only at search result exit (O(limit)).
 * Non-empty summary skipped, avoiding repeated disk reads in read-only view.
 */
export declare function attachSummaries(cfg: Config, notes: NoteRecord[]): NoteRecord[];
/**
 * Fill a one-sentence summary into `## Summary`.
 *
 * This section starts empty in templates and had no write path — `{{content}}` sits below `## Content`,
 * summary was manual. This adds the target in three cases:
 *   · Empty `## Summary` (template) → fill it;
 *   · Section absent (flat note has only `# Title`) → add section under level-1 heading;
 *   · Already has content (body wrote Summary) → touch nothing, return applied=false for caller warning.
 *
 * Fill only, never delete: duplicate `## Content` / `## Summary` go to `mergeTemplateSlots` (`createNote` cleanup),
 * not this function.
 */
export declare function fillSummary(content: string, summary: string): {
    text: string;
    applied: boolean;
};
/**
 * Append to a note (blank lines added; optional level-2 heading first).
 *
 * When `section` is given and present, append at that section's end with heading demoted to level 3 — journal template's
 * `## Events` is body position; a sibling `## HH:MM` would become a sibling section and land after
 * `## Loose ends`. When absent (flat journal / custom journal), append at file end as before.
 */
export declare function appendToNote(cfg: Config, p: string, text: string, opts?: {
    heading?: string;
    section?: string;
}): AppendResult;
/**
 * Ensure "today's journal" exists and return its path.
 * created detected by directory snapshot (zk date template prevents predicting filename, but before/after compare works).
 */
export declare function ensureDailyNote(cfg: Config, opts?: {
    date?: string;
}, signal?: AbortSignal): Promise<{
    path: string;
    absPath: string;
    created: boolean;
}>;
/**
 * Append an entry to a journal (layered template writes `### HH:MM` inside `## Events`;
 * flat template still appends `## HH:MM` at file end)
 */
export declare function appendDaily(cfg: Config, p: string, entry: string, now?: Date): AppendResult;
/** Notebook-relative path without extension — the part written in zk wiki links */
export declare function linkStemOf(cfg: Config, abs: string): string;
export interface LinkResult {
    from: string;
    to: string;
    link: string;
    added: boolean;
}
/** Add a wiki link from from to to (skip if duplicate) */
export declare function linkNotes(cfg: Config, fromPath: string, target: string, signal?: AbortSignal): Promise<LinkResult>;
export interface NotebookStats {
    notes: number;
    tags: number;
    brokenLinks: number;
    orphans: number;
    /** Notes under archive/ (same rule as search: index-based, unparseable frontmatter excluded) */
    archived: number;
    /** Notes with frontmatter status: superseded (including archived and manually marked but unmoved) */
    superseded: number;
    /** Top-level directory distribution: `notes` → 12 notes; root files as `.`; excludes archive */
    byDir: Array<{
        dir: string;
        count: number;
    }>;
    /** Top 10 most frequent tags (alphabetical on ties) */
    byTag: Array<{
        tag: string;
        count: number;
    }>;
    /** Whether stats cover full library: partial = hit MAX_SCAN, numbers are lower bounds */
    completeness: Completeness;
    /** Scan limit for this run (MAX_SCAN) */
    scanLimit: number;
}
export declare function notebookStats(cfg: Config, signal?: AbortSignal): Promise<NotebookStats>;
/**
 * Explicit rebuild (settings "Rebuild index" / `zk-kit index`): uses build budget (30 min), no 120 s kill.
 * If in-process background build exists, wait for it; cross-process acquire `dsh-index.lock` first, never start a second zk process
 * (concurrent ones only collide on SQLite write lock). `lockWaitMs` only for explicit rebuild: write path (refreshIndexQuietly)
 * should not block itself on someone else's build.
 * If lock cannot be created (permissions / disk), fall back to direct build: explicit rebuild must not fail on lock acquisition.
 */
export declare function indexNotebook(cfg: Config, signal?: AbortSignal, opts?: {
    lockWaitMs?: number;
}): Promise<void>;
export interface SupersedeOptions {
    /** Note to retire (relative path) */
    path: string;
    /** Replacement note (relative path or title); omitted = retire with no successor */
    by?: string;
    /** Why retired (one sentence; written to archive frontmatter supersede-reason, surfaced on duplicate checks) */
    reason?: string;
    /** Default true: list only, no file changes */
    dryRun?: boolean;
}
export interface SupersedeRewrite {
    path: string;
    replaced: number;
}
export interface SupersedeResult {
    dryRun: boolean;
    performed: boolean;
    /** Already superseded (replay / duplicate call) → did nothing this run */
    alreadySuperseded: boolean;
    path: string;
    /** Relative path after archiving (keeps original relative path) */
    archivePath: string;
    supersededBy: string | null;
    /** Normalized retirement reason (single line, ≤200 chars); null if omitted */
    reason: string | null;
    /** Source notes whose links were rewritten */
    rewrittenLinks: SupersedeRewrite[];
    /** Notes with inbound links in graph but no literal `[[old path]]` in body (other syntax) — needs human review */
    missingLinks: string[];
}
/**
 * Retire a note: mark status → rewrite inbound links → move into archive/ (keeping relative path).
 *
 * Why rewrite links: wiki links are path-based; moving the file breaks every inbound link.
 * Order: rewrite inbound links (to future archive path) → update own frontmatter → rename;
 * replayable on normal path: second call sees status superseded and returns directly.
 * Exception: if frontmatter written but rename fails, retry returns directly; move the file into archive/ manually.
 * No manual index rebuild (zk catches up next run), but callers must not rely on old targetId in same turn.
 */
export declare function supersedeNote(cfg: Config, opts: SupersedeOptions, signal?: AbortSignal): Promise<SupersedeResult>;
export interface RenameOptions {
    /** Current relative path */
    path: string;
    /** New relative path: filename only = stay in dir; trailing / = move into that dir keeping filename */
    to: string;
    /** Default true: list only, no file changes */
    dryRun?: boolean;
}
export interface RenameRewrite {
    path: string;
    replaced: number;
}
export interface RenameResult {
    dryRun: boolean;
    performed: boolean;
    path: string;
    newPath: string;
    /** Inbound links rewritten elsewhere (notes + root meta files) */
    rewrittenLinks: RenameRewrite[];
    /** Inbound links in graph but no recognizable syntax in body — needs human review */
    missingLinks: string[];
    /** Count of relative links recalculated in renamed note's own body */
    selfRewritten: number;
}
/**
 * Rename / move a note and rewrite links pointing to it.
 *
 * Order: compute all rewrites in memory (resolution uses current disk, old file still exists) → rename → write back.
 * Rewriting inbound first then moving leaves "target does not exist yet" intermediate on disk; reverse leaves "links briefly broken" —
 * both leave partial state on mid-process crash, differing only in how retry reconnects. Rename first is chosen here:
 * once file is moved, remaining is text rewriting and repeated calls never move again.
 * Replayable: second call finds old path missing and reports "note not found".
 */
export declare function renameNote(cfg: Config, opts: RenameOptions, signal?: AbortSignal): Promise<RenameResult>;
/**
 * Body tags: return updated body and **the line actually appended**.
 *
 * Why return that line: after creation, if template has frontmatter `tags` field, tags move there,
 * and the appended body line must be removed exactly (only our line; existing user tag lines untouched).
 */
export declare function withTagsDetailed(content: string, tags: string[]): {
    content: string;
    appended: string | null;
};
export declare function withTags(content: string, tags: string[]): string;
/**
 * Warning for untagged CJK notes: write path is the only cheap fix point.
 *
 * Why "untagged" not "unsearchable": CJK queries already merge substring matching, so body is still findable;
 * real cost is the next gate — `zk_dream`'s mechanical gate rejects untagged notes from promotion candidates,
 * and `zk_stats` byTag distribution omits them. Tags remain the only deterministically filterable dimension.
 *
 * Hint only, never blocks — index pages / temporary comparisons need no tags; `defaultTags` non-empty never reaches here.
 * Criterion uses final tags (input + defaults empty) and no body hashtag, avoiding false positives.
 */
export declare function taglessCjkWarning(title: string, content: string, tags: string[]): string | null;
export {};
