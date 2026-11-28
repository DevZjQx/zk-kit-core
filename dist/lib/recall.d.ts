/**
 * R4 召回装配层（只读，检索之后的装配）。
 *
 * 检索（R1–R3）之后按词数预算把命中笔记拼成一段可直接读的上下文：
 * 只做机械装配，不读全文、不做语义判断 / LLM rerank、不跨回合 dedup、不新增 zk 进程。
 * 预算放不下就整条丢弃（不切半句）；`fit: 'degrade'` 时先降到索引行档再试一次，
 * 降级是显式状态（resolution / degraded），不是静默截断。检索侧的三态一并透出，
 * 免得「装配过的」被当成「全部命中」。
 */
import type { Config } from '../config/store.ts';
import type { EntryPoint } from './entry-points.ts';
import type { CounterEntry } from './archive-probe.ts';
import type { Completeness, SearchOptions } from './zk.ts';
export interface RecallOptions extends SearchOptions {
    /** 词数预算（countWords 口径：CJK 2 字 1 词）；缺省 500，夹紧到 1–5000 */
    budget?: number;
    /** 预算放不下时的档位：`whole` 整条丢弃（缺省，输出与旧版逐字节一致）；`degrade` 先降到索引行档再试一次 */
    fit?: 'whole' | 'degrade';
}
export type RecallReason = 'included' | 'duplicate' | 'empty' | 'over-budget';
export interface RecallNote {
    title: string;
    path: string;
    absPath: string;
    /** 15.6：`## Summary` 首段 / frontmatter summary；老笔记为空串 */
    summary: string;
    included: boolean;
    reason: RecallReason;
    /** 仅 `fit: 'degrade'` 出现：这条以哪档分辨率装进正文（duplicate / empty / over-budget 不给） */
    resolution?: 'detail' | 'line';
}
export interface RecallResult {
    text: string;
    used: number;
    budget: number;
    /** 沿用检索侧三态：装配只覆盖本次检索到的候选，不代表库里没有别的 */
    completeness: Completeness;
    hasMore: boolean;
    notes: RecallNote[];
    /** R9：MEMORY.md 的活条目（`via: query` 的来源可以不在本次结果里） */
    entryPoints: EntryPoint[];
    /** true = 命中的入口超过上限，只回了前几条（上限不许静默） */
    entryPointsTruncated: boolean;
    /**
     * true = `via: 'query'` 的入口已经写进 `text`（占同一份预算）；false = 预算放不下，还没写。
     * 给 render 用：这是结构化状态，不要靠 `text.includes('入口…')` 反推 —— 笔记正文里也可能有那串字。
     */
    entryPointsInText: boolean;
    /** 死胡同探针：归档里与本次候选同名的废弃结论（零子进程；没有就是空数组） */
    counterEntries: CounterEntry[];
    /** true = 归档扫描触到上限，只看了前 N 篇（没看全 ≠ 没有） */
    counterEntriesTruncated: boolean;
    /** 仅 `fit: 'degrade'` 出现：以 line 档装配的条数（降级是显式状态，不是静默截断） */
    degraded?: number;
}
export declare const DEFAULT_RECALL_BUDGET = 500;
export declare const MAX_RECALL_BUDGET = 5000;
export declare const DEFAULT_RECALL_LIMIT = 30;
export declare const MAX_RECALL_LIMIT = 200;
/** line 档的固定截断点：detail 取前 40 词（countWords 口径）。固定规则渲染，不按剩余预算切半句 */
export declare const MAX_LINE_WORDS = 40;
/**
 * 一次检索 + 内存装配。候选数由 opts.limit 决定（缺省 30），不再为装配多起一个 zk 进程；
 * 每条附 absPath，需要全文时仍由宿主原生 read 取。
 */
export declare function assembleRecall(cfg: Config, opts?: RecallOptions, signal?: AbortSignal): Promise<RecallResult>;
