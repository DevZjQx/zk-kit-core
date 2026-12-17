import type { Config } from '../config/store.ts';
export { AGENTS_TEMPLATE, AGENTS_TEMPLATE_FLAT, WORKFLOW_TEMPLATE, WORKFLOW_VERSION } from './agents-template.ts';
/** Optional actions for ensureNotebook: whether to also write AGENTS.md in flat mode (no by default, to avoid extra files) */
export interface EnsureOptions {
    withAgents?: boolean;
    /** Whether to also write persona template (PERSONA.md; opt-in, only if missing, never overwrites) */
    withPersona?: boolean;
}
export interface EnsureResult {
    notebook: string;
    initialized: boolean;
    configPatched: boolean;
    templateWritten: boolean;
    /** Directories created this run (notebook-relative; flat only empty array or notes/journal) */
    dirsCreated: string[];
    /** Template filenames written this run */
    templatesWritten: string[];
    /** Group names appended this run */
    groupsAdded: string[];
    /** Config and `.zk/config.toml` groups disagree (report only, never auto-rewrite; fix explicitly with `zk-kit groups --fix`) */
    groupWarnings: string[];
    /** Root AGENTS.md written this run (auto in layered; flat only with withAgents; existing untouched) */
    agentsWritten: boolean;
    /** Root WORKFLOW.md written this run (same: only when missing) */
    workflowWritten: boolean;
    /** Root PERSONA.md written this run (only with withPersona and missing) */
    personaWritten: boolean;
}
export declare const DAILY_TEMPLATE = "# {{format-date now \"%Y-%m-%d\"}}\n\n{{content}}\n";
/** Layered journal template: three extra sections; `{{content}}` is required or stdin body is dropped */
export declare const DAILY_TEMPLATE_LAYERED = "# {{format-date now \"%Y-%m-%d\"}}\n\n## Events\n\n{{content}}\n\n## Observations\n\n## Loose ends\n";
/** Source material: keeps Key claims / Quotes, separate template from concept notes */
export declare const SOURCE_TEMPLATE = "---\ntype: {{extra.type}}\ntitle: {{title}}\ndate: {{format-date now \"%Y-%m-%d\"}}\nstatus: active\nauthority: {{extra.authority}}\ntags: []\n---\n\n# {{title}}\n\n## Summary\n\n## Key claims\n\n## Quotes\n\n{{content}}\n\n## Links\n";
/** Shared by concept / entity / pattern (type injected by group extra) */
export declare const ENTRY_TEMPLATE = "---\ntype: {{extra.type}}\ntitle: {{title}}\ndate: {{format-date now \"%Y-%m-%d\"}}\nstatus: active\nauthority: {{extra.authority}}\ntags: []\n---\n\n# {{title}}\n\n## Summary\n\n## Content\n\n{{content}}\n\n## Links\n";
export interface GroupSpec {
    name: string;
    paths: string[];
    template: string;
    /** TOML single-quoted literal: without it there is no filename and zk falls back to random id */
    filename?: string;
    extra?: Record<string, string>;
    comment: string;
}
/** The four layered note kinds (order matches directories / groups) */
export declare const NOTE_KINDS: readonly ['source', 'concept', 'entity', 'pattern'];
export type NoteKind = (typeof NOTE_KINDS)[number];
/**
 * Values for type filter / tool enum: note kinds + daily.
 * daily is not in NOTE_KINDS — journal templates have no frontmatter `type`; queries fall back to dailyDir path
 * (see keep in zk.ts), but dropdowns / tool args must still filter it. Read-only view and zk_query / zk_recall share this.
 */
export declare const NOTE_TYPE_VALUES: readonly (NoteKind | 'daily')[];
/** Note directory for a type (notebook-relative); unknown type returns null */
export declare function noteKindDir(notesDir: string, kind: string): string | null;
/**
 * Target directory for a new note. Flat is notesDir; layered must fall under some group's paths
 * (subdirectories also count; zk groups by path prefix).
 * Without dir, place by type (source → notes/sources); missing both or a dir outside every group errors —
 * notes/ root belongs to no group, so zk falls back to the built-in template: no frontmatter, random {{id}} filename.
 */
export declare function newNoteDir(cfg: Config, input?: {
    dir?: string;
    type?: string;
}): string;
/** Groups expected by the current structure (flat one, layered five); order matches directories */
export declare function expectedGroups(cfg: Config): GroupSpec[];
/** Directories required by the current structure (notebook-relative; flat only notes and journal) */
export declare function structureDirs(cfg: Config): string[];
/** Comparison of an expected group with `.zk/config.toml` current state */
export interface GroupStatus {
    name: string;
    expectedPaths: string[];
    /** Paths zk uses for grouping (missing paths = same-named dir); null = unparseable / group absent (use present) */
    actualPaths: string[] | null;
    pathsOk: boolean;
    /** Whether config.toml has a group header with this name */
    present: boolean;
    expectedTemplate: string;
    actualTemplate: string | null;
    /** A user-changed template is not "broken"; display as-is; does not affect groupsOk / ready */
    templateOk: boolean;
    duplicate: boolean;
    /** dsh-zdiary-kit comment before group header: `groups --fix` may change its paths */
    owned: boolean;
    /** When group missing: which existing group occupies expected path (typical: only dailyGroup changed) */
    conflict?: string;
}
/** Two groups share one path: which template zk picks becomes an implementation detail (parent/child dirs excluded) */
export interface GroupOverlap {
    a: string;
    b: string;
    /** The shared path */
    path: string;
}
export interface StructureStatus {
    /** Structure mode from config (authoritative; disk only used to show "differs from config") */
    mode: Config['structure'];
    dirs: string[];
    /** Directories required by config but missing on disk */
    missing: string[];
    /**
     * Directories on disk not belonging to current structure (report only, does not affect ready).
     * Candidates are raw / notes/{four kinds}; `archive/` excluded — any flat vault that ever used supersede has it,
     * and including it would falsely report layered dirs on every such flat vault.
     */
    extra: string[];
    ready: boolean;
    /** AGENTS.md required only in layered; present reflects disk truth (flat may also have a user-placed one) */
    agents: {
        path: string;
        required: boolean;
        present: boolean;
    };
    /** Comparison of each expected group against config.toml (read-only) */
    groups: GroupStatus[];
    /** Two expected groups want the same path: config itself conflicts (e.g. dailyDir equals a group path); --fix will not write */
    expectedOverlaps: GroupOverlap[];
    /** Two groups in .zk/config.toml already share paths (which template zk picks becomes implementation detail) */
    actualOverlaps: GroupOverlap[];
    /** Every expected group exists, paths match, no two share a path; template excluded (users may edit intentionally, see templateOk) */
    groupsOk: boolean;
    /** Human-readable diff notes; empty without .zk/config.toml (uninitialized handled by ready / notebook checks) */
    groupWarnings: string[];
}
/**
 * Overlap notes (one human-readable line each); level = config for config conflicts, file for collisions already in config.toml.
 * Report each pair once: repeating both sides only lengthens settings warnings.
 * Parent/child dirs are not conflicts (zk groups by most specific path), so wording says "same path".
 */
export declare function groupOverlapNotes(st: Pick<StructureStatus, 'expectedOverlaps' | 'actualOverlaps'>): Array<{
    level: 'config' | 'file';
    text: string;
}>;
/** Structure consistency check: report only, no mkdir or config edits (settings shows warnings from this) */
export declare function structureStatus(cfg: Config): StructureStatus;
/**
 * Write root AGENTS.md (only if missing; never overwrite existing — users may edit templates).
 * Layered uses full version; flat uses compact version (no raw / archive / WORKFLOW paths that flat lacks).
 * Returns true = actually written this run.
 */
export declare function writeAgentsTemplate(cfg: Config): boolean;
/**
 * Write root persona template (PERSONA.md; only if missing, never overwrite — humans may edit persona).
 * Explicit opt-in only (zk-kit init --with-persona / settings button): default upgrades add no extra file.
 *
 * mkdir before write: the settings button works before notebook init ("set persona first, then create library" is valid).
 * Only creates the directory and persona file; does not touch .zk / templates / notes; ensureNotebook later takes over idempotently.
 */
export declare function writePersonaTemplate(cfg: Config): {
    personaWritten: boolean;
};
/** Create (or fill in) the notebook; returns whether each step acted, shown directly in settings */
export declare function ensureNotebook(cfg: Config, signal?: AbortSignal, opts?: EnsureOptions): Promise<EnsureResult>;
export interface GroupFixUpdate {
    name: string;
    action: 'paths' | 'rename' | 'append' | 'skip';
    expectedPaths: string[];
    actualPaths?: string[] | null;
    /** Old group name when action=rename */
    from?: string;
    reason?: string;
}
export interface GroupFixResult {
    notebook: string;
    changed: boolean;
    /** Backup path written before changes (null when nothing changed) */
    backup: string | null;
    updates: GroupFixUpdate[];
    warnings: string[];
}
/**
 * Explicitly repair group config (`zk-kit groups --fix`):
 *   · Only change groups written by dsh-zdiary-kit (a `dsh-zdiary-kit` comment precedes the header);
 *   · Only change `paths` lines or rename same-path old group headers (dailyGroup change);
 *   · Never write if it would make two groups share a path (parent/child dirs excluded):
 *     if expected paths themselves conflict, skip the whole round; if an expected path is occupied by another group, skip just that one;
 *   · User templates / extra / comments / order never touched;
 *   · Back up to `.zk/config.toml.bak` before writing; write temp file then rename.
 */
export declare function fixGroupConfig(cfg: Config): GroupFixResult;
