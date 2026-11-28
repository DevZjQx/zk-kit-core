import type { Config } from '../config/store.ts';
/** 一次最多回几条：这是提醒，不是结果列表 */
export declare const MAX_COUNTER_ENTRIES = 3;
/** 归档最多扫多少篇（触顶置 truncated，不静默少看） */
export declare const MAX_ARCHIVE_SCAN = 2000;
/** 最多拿多少条本次命中当对照（结果列表可以很长，探针只取前 N 条：这是提示，不是全量比对） */
export declare const MAX_COUNTER_PROBES = 50;
export interface CounterEntry {
    /** 挂在本次哪篇命中下面（相对路径）：0 命中时为空串 */
    matched: string;
    title: string;
    /** 归档里的相对路径 */
    path: string;
    absPath: string;
    /** supersede 时写下的原因；老笔记没写过就是空串 */
    reason: string;
    /** `superseded-by` 指向的新结论（`[[…]]` 形式；没写就是空串） */
    supersededBy: string;
    /** 标题相似度（两位小数） */
    score: number;
}
export interface CounterEntries {
    entries: CounterEntry[];
    /** 实际读过的归档笔记数 */
    scanned: number;
    /** true = 归档超过 MAX_ARCHIVE_SCAN，只看了前 N 篇（没看全 ≠ 没有） */
    truncated: boolean;
}
/**
 * 人话版（工具 render 与 `zk-kit search` 共用一份措辞，免得两处写法分叉）。
 * `zeroHit` = 本次一条活笔记都没命中：要说清「没有」不等于「从来没有」。
 */
export declare function describeCounterEntries(counters: {
    entries: CounterEntry[];
    truncated: boolean;
}, opts?: {
    zeroHit?: boolean;
}): string;
/**
 * 归档里与本次检索「同一条结论」的废弃版本。
 *
 * 对照对象：
 *   · 有命中 → 逐条比较命中笔记的标题（「这条结论以前被废过吗」）；
 *   · 0 命中且给了 query → 把查询词当标题比（「库里没有」不等于「从来没出现过」）。
 * 0 命中时不比较查询词以外的东西：查询词做标题比对噪声大，所以只在这一种情况下开。
 */
export declare function archivedCounterparts(cfg: Config, notes: Array<{
    title: string;
    path: string;
}>, opts?: {
    query?: string;
}): CounterEntries;
