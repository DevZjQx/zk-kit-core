import type { Config } from '../config/store.ts';
export declare const RECALL_SIGNAL_FILE: string;
export type RecallKind = 'search' | 'query' | 'recall';
/** 每篇最多保留多少个不同召回日期，防止 sidecar 无限膨胀 */
export declare const MAX_RECALL_DAYS = 30;
/** 周审审计流的固定抽样比例（与分数无关、确定性） */
export declare const AUDIT_RATE = 0.1;
/** 最近这么多天内被召回过的 MEMORY 条目，不算退役候选 */
export declare const RECALL_PROTECT_DAYS = 30;
export interface RecallSignalEntry {
    count: number;
    /** 最近一次召回日期（YYYY-MM-DD） */
    last: string;
    /** 去重后的召回日期（最多 MAX_RECALL_DAYS 个） */
    days: string[];
    /** 命中的检索种类（去重） */
    queryKinds: RecallKind[];
    /** 命中笔记的标题：给 MEMORY 的标题式 `[[来源]]` 做关联，不是查询词 / 正文 */
    title: string;
}
export interface RecallSignal {
    version: 1;
    /** 第一次计数的时间（ISO）；空串 = 还没有任何计数 */
    since: string;
    byPath: Record<string, RecallSignalEntry>;
}
/** 开关关闭 / 没有笔记本 / 文件坏了：一律空信号，调用方行为与改动前完全一致 */
export declare function readRecallSignal(cfg: Config): RecallSignal;
/** 有实际召回记录才算「信号生效」；开关打开但空文件仍按老口径走。
 *  readRecallSignal 已按对象算好；未经它构造的手工对象（测试 / 外部）才 fallback 一次短路判断。 */
export declare function hasRecallSignal(signal: RecallSignal): boolean;
/** 命中时记一笔：同一批里的同 path 只记一次；失败静默（计数器，不是账本） */
export declare function bumpRecall(cfg: Config, hits: Array<{
    path: string;
    title?: string;
}>, kind: RecallKind): void;
/**
 * MEMORY 条目 → 完整 sidecar 条目。sidecar 的 path / stem / title 都建成键，
 * 所以标题式 `[[标题]]` 与路径式 `[[notes/x]]` 都能关联上（纯 JS、不跑 zk）。
 * `lastRecallOf` 与 `zk_memory_report` 的 recallDays / recallKinds 都走这一个入口 ——
 * 「哪条最后何时被召回」只许有一个口径。没有关联记录返回 null。
 * signal 只读、entry 是字符串，结果确定 —— 一次调用内按 entry 缓存，避免排序比较器重复解析。
 */
export declare function recallEntryOf(signal: RecallSignal, entry: string): RecallSignalEntry | null;
/**
 * MEMORY 条目 → 最近召回日期。复用 recallEntryOf 的同一份 lookup（行为与旧版逐字节一致），
 * 保证「哪条最后何时被召回」只有一个口径。
 */
export declare function lastRecallOf(signal: RecallSignal, entry: string): string;
