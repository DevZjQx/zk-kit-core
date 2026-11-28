import type { Config } from '../config/store.ts';
import type { NoteRecord } from './zk.ts';
/** 一次最多回显几条入口：结论清单是给人看的，不是第二份结果列表 */
export declare const MAX_ENTRY_POINTS = 5;
/** MEMORY.md 里的一条活条目：首行（回显用）+ 它引用的全部目标 */
export interface MemoryEntry {
    /** 条目首行（压空白）；回显时原样给 agent，不截断成半句 */
    entry: string;
    targets: string[];
}
/** 命中的入口：MEMORY 条目 + 它指向的那篇笔记 */
export interface EntryPoint {
    entry: string;
    /** 落地后的标题；没落地时就是 MEMORY 里写的目标（`[[…]]` 里那一串） */
    title: string;
    /** 笔记本相对路径；没落地时是空串（不编一个出来） */
    path: string;
    /** 没落地时是空串 */
    absPath: string;
    /**
     * `query` = 条目本身命中检索词（来源可以在结果集之外）；
     * `result` = 条目指向本次命中的笔记（结果集的注解）。
     */
    via: 'query' | 'result';
    /**
     * false = 条目是标题 / id 写法，而且那篇不在本批结果里：只给得出「入口名」。
     * 落地要一次 zk 查询（约 0.5 s / 10k），所以这里不代劳 —— 交给 agent 用 zk_walk / zk_search 跟进去。
     * 路径式 `[[notes/x]]` 是本地读盘，永远是 true。
     */
    resolved: boolean;
}
export interface EntryPointsResult {
    points: EntryPoint[];
    /** true = 命中超过 MAX_ENTRY_POINTS，只回了前几条（上限不许静默） */
    truncated: boolean;
}
export interface EntryPointsOptions {
    /** 检索词：条目本身命中查询时，来源不必在结果集里也能当入口 */
    query?: string;
}
/**
 * 检索词 → 比对项。ASCII 按空格分词（≥2 码点），CJK 长串补二元组。
 * 只用于「这条结论跟你的查询是不是同一个话题」的机械判断，不参与排序、不影响结果集。
 */
export declare function queryTerms(query?: string): string[];
/**
 * 读 MEMORY.md：只留带 `[[链接]]` 的活条目（纯文字条目没有可解析的入口）。
 * 文件不在 / 读不了 → 空数组（老库与 0.9 之前的库照常检索）。
 */
export declare function liveMemoryEntries(cfg: Config): MemoryEntry[];
/**
 * 人话版（工具 render 与 `zk-kit search` / `zk-kit recall` 共用一份措辞，免得三处写法分叉）。
 * 没有入口就一个字都不加（老库输出与改动前一致）。
 *
 * `skipQuery`：`via: 'query'` 的入口已经写进召回正文时（`entryPointsInText`），只补另一种，别重复占版面。
 */
export declare function entryPointLines(points: EntryPoint[] | undefined, opts?: {
    truncated?: boolean;
    skipQuery?: boolean;
}): string;
/**
 * 本次检索的入口。两条来源（先查询命中，再结果命中），按 MEMORY 文件顺序，最多 MAX_ENTRY_POINTS 条：
 *   1. 条目本身命中 `query` → 目标不必在结果集里（路径式 `[[来源路径]]` 直接读盘；标题式仍要结果集里有）；
 *   2. 条目指向本次命中的笔记 → 结果集的注解。
 * 一条条目只取第一个能落地的目标；退役行 / 归档目标不计。
 */
export declare function entryPointsOf(cfg: Config, notes: Array<Pick<NoteRecord, 'title' | 'path' | 'absPath' | 'id'>>, opts?: EntryPointsOptions): EntryPointsResult;
