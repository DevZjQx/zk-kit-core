export interface LockOptions {
    /** How long to wait before giving up (milliseconds) */
    timeoutMs?: number;
    /** How long without a lock-file update before assuming the previous holder crashed (milliseconds) */
    staleMs?: number;
    /** Polling interval (milliseconds) */
    pollMs?: number;
}
/** Run fn under the file lock; throws if the lock cannot be acquired (caller decides how to report it) */
export declare function withFileLockSync<T>(file: string, fn: () => T, opts?: LockOptions): T;
