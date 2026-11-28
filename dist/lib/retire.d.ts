import type { Config } from '../config/store.ts';
import type { RecallSignal } from './recall-signal.ts';
import type { Completeness } from './zk.ts';
/** 超过多少天没复核算「可考虑退役」（只做机械年龄判断） */
export declare const STALE_DAYS = 90;
/** 退役候选最多回几条：给材料，不是给清理清单 */
export declare const MAX_RETIRE = 10;
export interface DreamRetireCandidate {
    /** 条目首行摘要（最多 100 字） */
    entry: string;
    /** YYYY-MM-DD；没有可解析的日期时为空串 */
    date: string;
    /** 距今天数；无日期为 -1（不猜日期，排序时排最后） */
    age: number;
    /** 来源断了优先报：那比「旧」更值得看一眼 */
    reason: 'stale' | 'source-missing' | 'source-superseded';
}
/**
 * 条目里的 `[[来源]]` 目标（去围栏、去空目标、去重）。
 * MEMORY 条目切分与链接解析只在这里一份口径 —— 退役候选、依据回对与 utility 报告共用，
 * 免得同一份 MEMORY 在两处解出不同的来源集合。
 */
export declare function sourceTargetsOf(entry: string): string[];
/**
 * 条目首行摘要（最多 100 字）：去掉列表符号、压空白。
 * retireCandidates / dream.evidence / zk_memory_report 的 `entries[].entry` 同这一份口径。
 */
export declare function retireEntrySummary(entry: string): string;
/**
 * 退役候选：只做机械规则，不判断「这条还有没有用」。
 * 扫描不完整时只根据已核实的来源或条目年龄给出候选：未解析的目标不是「来源断了」。
 */
export declare function retireCandidatesOf(cfg: Config, notes: Array<{
    title: string;
    path: string;
    id?: string;
}>, now: Date, signal: RecallSignal, completeness?: Completeness): DreamRetireCandidate[];
