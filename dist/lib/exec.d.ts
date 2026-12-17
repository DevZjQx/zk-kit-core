/**
 * In-process counters for the cost table (scripts/bench.ts): how many child processes were spawned and
 * how many bytes they returned. The production path only adds two integer additions; bench resets before each case.
 */
export declare const execStats: {
    calls: number;
    bytes: number;
};
export interface ExecResult {
    code: number;
    stdout: string;
    stderr: string;
}
export declare class ExecError extends Error {
    readonly code: number | null;
    readonly stderr: string;
    /** Killed by our own timeout / abort (not exiting on its own) — used to detect indexing timeouts */
    readonly killed: boolean;
    constructor(message: string, code: number | null, stderr: string, killed?: boolean);
}
export interface ExecOptions {
    cwd?: string;
    input?: string;
    env?: NodeJS.ProcessEnv;
    signal?: AbortSignal;
    timeoutMs?: number;
    maxBuffer?: number;
}
/** Run an executable and return { code, stdout, stderr }; throws on ENOENT / timeout */
export declare function run(exe: string, args: string[], opts?: ExecOptions): Promise<ExecResult>;
/** Find an executable on PATH (Windows respects PATHEXT) */
export declare function findOnPath(name: string): string | null;
