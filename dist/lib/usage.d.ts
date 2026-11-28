import type { Config } from '../config/store.ts';
/** 落在 `.zk/` 里：与 `dsh-index-state.json` 同级，不进 zk 索引 */
export declare const USAGE_FILE: string;
/** 计数的键（只增不改名，否则历史数据对不上） */
export type UsageKey = 'search' | 'query' | 'recall' | 'walk' | 'entryPoints' | 'counterEntries';
export interface Usage {
    /** 第一次计数的时间（ISO）；空串 = 还没有任何计数 */
    since: string;
    counts: Record<string, number>;
}
export declare function readUsage(cfg: Config): Usage;
/**
 * 给若干键各 +1。`keys` 为空直接返回（不白读文件）。
 * 失败静默：笔记本只读 / 磁盘满 / 有人同时在写 —— 都不该影响这次工具调用。
 */
export declare function bumpUsage(cfg: Config, keys: UsageKey[]): void;
