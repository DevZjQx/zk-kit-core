/**
 * 成本表用的进程内计数（scripts/bench.ts）：起了几次子进程、子进程回了多少字节。
 * 生产路径只多两次整数加法，没有其它影响；bench 在每次用例前清零。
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
    /** 被我们自己的超时 / abort 杀掉（不是子进程自己退出）—— 建索引超时要靠它区分 */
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
/** 跑一个可执行文件，返回 { code, stdout, stderr }；ENOENT / 超时会 throw */
export declare function run(exe: string, args: string[], opts?: ExecOptions): Promise<ExecResult>;
/** PATH 里找可执行文件（Windows 认 PATHEXT） */
export declare function findOnPath(name: string): string | null;
