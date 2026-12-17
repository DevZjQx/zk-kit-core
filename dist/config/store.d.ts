/** Structure mode: flat = only notes/ + journal; layered = raw/notes category dirs/archive + three templates */
export type Structure = 'flat' | 'layered';
/** A notebook = one record: path + its own structure mode */
export interface NotebookEntry {
    /** Path (unresolved: empty = <workspace>/zdiary, relative paths resolve against workspace) */
    path: string;
    /** This notebook's structure mode (directory layout is a library property, not a user preference) */
    structure: Structure;
}
export interface Config {
    /** Current notebook root (= resolved notebooks[active].path; derived, not persisted, not writable) */
    notebook: string;
    /** All notebooks: name → record */
    notebooks: Record<string, NotebookEntry>;
    /** Current notebook name (a key in notebooks) */
    active: string;
    /** Current notebook structure (= notebooks[active].structure; derived view, persisted in the entry) */
    structure: Structure;
    /** Subdirectory for ordinary notes (relative to notebook) */
    notesDir: string;
    /** Subdirectory for journal entries (relative to notebook) */
    dailyDir: string;
    /** Group name in zk config (journal template group) */
    dailyGroup: string;
    /** Default tags appended to new notes (may be empty) */
    defaultTags: string[];
    /** Single-read limit (characters): truncates zk-kit read and [alias] tool output */
    maxReadChars: number;
    /**
     * Whether to register `[alias]` entries from the notebook's `.zk/config.toml` as `zk_<name>` tools.
     * Off by default: aliases execute arbitrary commands via `$SHELL -c`, registering them gives the model
     * arbitrary execution — must be explicitly enabled (`zk-kit config set aliasTools=true`), never by default.
     */
    aliasTools: boolean;
    /** Read at startup: expose built-in tools per session on supported hosts; off by default. */
    skillFirst?: boolean;
    /**
     * Whether to record the recall signal sidecar: `.zk/dsh-recall.json` aggregates only per path
     * "which note / which day / which search kind hit", never query terms, body text, or reporting.
     * Off by default: when off it is neither read nor written and `zk_dream` / `zk_context` output matches old versions;
     * when on, this signal feeds topCited ordering, retirement protection, same-day eviction, and weekly audit streams.
     */
    recallSignal: boolean;
    /** Injection budget (words): total payload of AGENTS.md + USER.md + MEMORY.md; CJK counts 2 chars = 1 word */
    memoryBudgetWords: number;
    /** Persona cap (words): limit for PERSONA.md; exceeding warns only, never truncates */
    personaBudgetWords: number;
    /**
     * Full-graph cap (notes): above this, no full graph is built — zk_dream skips inbound citation stats and
     * zk_lint computes one-way links per note. Default 2000; 0 = never build the full graph.
     */
    graphBudgetNotes: number;
    /** Archive directory (superseded notes move here, keeping their relative path) */
    archiveDir: string;
    /** Managed zk version (for install/upgrade, without v) */
    zkVersion: string;
    /** Explicit zk executable; empty = auto-detect */
    zkPath: string;
}
/** Default notebook name (migrated legacy configs also use this) */
export declare const DEFAULT_NOTEBOOK_NAME = "default";
/** Whether a name is valid (ask before add / use so invalid keys never enter JSON) */
export declare function isNotebookName(name: string): boolean;
export declare const DEFAULTS: Config;
export declare const CONFIG_KEYS: ReadonlyArray<keyof Config>;
/**
 * Any input → valid Config (never throws: garbage from settings just produces a safe value).
 *
 * workspace decides where empty / relative paths land: tool calls pass session cwd; otherwise process workspace.
 * Explicit absolute paths are unaffected — explicit config wins.
 */
export declare function normalizeConfig(raw: unknown, workspace?: string): Config;
/** Resolved view of one notebook (for zk_context / prompt injection display; paths resolved against workspace) */
export interface NotebookInfo {
    name: string;
    path: string;
    structure: Structure;
    active: boolean;
}
/** All configured notebooks in config order; path rules match cfg.notebook */
export declare function notebookInfos(cfg: Config, workspace?: string): NotebookInfo[];
/**
 * Read config (fresh each time unless the file is unchanged: after settings save, the next tool call sees new values).
 * workspace is only used to resolve empty / relative notebook paths: tool calls pass session cwd, otherwise process workspace.
 */
export declare function config(workspace?: string): Config;
/**
 * Switch to a notebook (view only: no disk or config changes).
 * A name not in notebooks is treated as empty path (= workspace default); callers validate first.
 */
export declare function selectNotebook(cfg: Config, name: string, workspace?: string): Config;
/**
 * Merge-write (whitelisted keys only) and return the normalized full config.
 *
 * The three derived keys have special semantics, not generic merge:
 *   · `notebooks`: **wholesale replacement** (deleting a notebook means sending the full map without it).
 *     When other derived keys are also given, this wins — settings sends stale values from when the page opened.
 *   · `structure`: effective only when notebooks is not given; changes the **current notebook**'s structure.
 *   · `notebook`: pure derived; ignored in patches (change paths via notebooks; CLI rejects and explains).
 *
 * Concurrency: read-merge-write holds `CFG_LOCK` so multiple processes (DSH / CLI / settings) never lose updates.
 * With `expectStamp`, verify the file fingerprint first — settings holds config from page open;
 * if someone switched notebooks, return 409 instead of overwriting their active.
 */
export declare function writeConfig(patch: Record<string, unknown>, workspace?: string, opts?: {
    expectStamp?: string;
}): Config;
/** Current config file fingerprint (optimistic concurrency for settings: GET returns stamp, POST sends it back) */
export declare function configStamp(): string;
/** Settings save found config changed elsewhere — caller translates to 409 + latest config */
export declare class ConfigConflictError extends Error {
    constructor();
}
/**
 * Rejected when changing archiveDir away from an empty / nonexistent directory.
 * Not a technical limit: changing one string must not silently put the old archive back in search; the plugin does not move files.
 */
export declare class ArchiveDirChangeError extends Error {
    constructor(oldDir: string, newDir: string, absPath: string, count: number);
}
