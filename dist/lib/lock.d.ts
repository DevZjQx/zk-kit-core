export interface LockOptions {
    /** 等多久放弃（毫秒） */
    timeoutMs?: number;
    /** 锁文件多久没更新就算上一个持有者已经崩了（毫秒） */
    staleMs?: number;
    /** 轮询间隔（毫秒） */
    pollMs?: number;
}
/** 在锁文件上跑 fn；拿不到锁就抛（调用方决定怎么报给用户） */
export declare function withFileLockSync<T>(file: string, fn: () => T, opts?: LockOptions): T;
