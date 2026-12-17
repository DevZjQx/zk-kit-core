export declare const HOME: string;
/** DSH's own home (respects $DSH_HOME, matching the host) */
export declare const DSH_HOME: string;
/** Plugin working directory (config / zk binary / cache) */
export declare const WORK_DIR: string;
export declare const CFG_FILE: string;
/** Cross-process lock when writing config (reads take no lock: writeJson uses tmp + rename, so readers see old or new) */
export declare const CFG_LOCK: string;
/** Session-level notebook selection: one small file per session, so they never overwrite each other */
export declare const SESSION_DIR: string;
/** Managed zk binary (used by resolveZk when no system zk is found) */
export declare const BIN_DIR: string;
export declare const CACHE_DIR: string;
/**
 * Process-level workspace fallback: $DSH_WORKSPACE → process cwd (read fresh each time).
 *
 * The intended value is "the caller session's workspace": the host passes agent.id into tool execution
 * and prompt assembly, which then looks up the session cwd (see lib/workspace.ts). This function is the
 * fallback when no session is available — the settings page, CLI, and bare assembly without an agent use it.
 */
export declare function processWorkspace(): string;
/** Default notebook location: inside the workspace (under the writable root), not ~/.dsh */
export declare function defaultNotebook(workspace?: string): string;
/** Expand `~`; return empty values as-is */
export declare function expandHome(p: string): string;
/** Resolve relative paths against the workspace (not the process cwd — they can differ) */
export declare function resolveInWorkspace(p: string, workspace?: string): string;
