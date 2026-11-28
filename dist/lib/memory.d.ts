import type { Config } from '../config/store.ts';
import type { MemoryFormatDebt, MemoryOrderDebt } from './memory-format.ts';
import { type RecallSignal } from './recall-signal.ts';
import { PERSONA_META_FILES } from './meta.ts';
import type { MetaName } from './meta.ts';
/** vault 根目录下、按优先级排列的三份 meta 文件（定义在 lib/meta.ts，这里只挂个本地名） */
export declare const META_FILES: readonly ["AGENTS.md", "USER.md", "MEMORY.md"];
export type { MetaName };
export interface MemoryFileInfo {
    name: MetaName;
    present: boolean;
    /** 实际进入载荷的词数（截断后） */
    words: number;
    /** 磁盘原词数（含退役条目）—— 展示「原 X」时先减 retiredWords，才只反映截断 */
    originalWords: number;
    /** 退役条目占掉的词数（磁盘保留、注入省略；只有 MEMORY.md 可能 > 0） */
    retiredWords: number;
}
/** 人格文件（PERSONA.md）的一份 */
export interface PersonaFileInfo {
    name: (typeof PERSONA_META_FILES)[number];
    present: boolean;
    words: number;
}
/** 人格段：永远注入、不参与 MEMORY 截断；超上限只告警 */
export interface PersonaSegment {
    present: boolean;
    /** 人格正文词数（含 `## PERSONA.md` 标题，不含告警行）—— 上限判断用这个 */
    contentWords: number;
    /** 人格段在载荷里的总词数（contentWords + 告警行） */
    words: number;
    /** 告警行占的词数（0 = 没超人格上限） */
    noticeWords: number;
    budget: number;
    overBudget: boolean;
    /** contentWords - budget（0 = 没超）；各处显示统一用它，别拿 words 做减法 */
    overWords: number;
    files: PersonaFileInfo[];
}
export interface MemoryPayload {
    /** 可直接注入的完整文本；人格 + 记忆都不存在时是空串 */
    text: string;
    words: number;
    budget: number;
    /** words / budget（两位小数；> 1 = 超预算，通常是 AGENTS.md 自己就超了） */
    ratio: number;
    /** 被截掉的正文词数（不含目录；0 = 完整注入） */
    truncatedWords: number;
    /** 退役条目的词数（磁盘保留、注入省略；不算截断） */
    retiredWords: number;
    /** 退役条目的条数（与 `zk_lint.memoryLinks.retired` 同一口径） */
    retiredEntries: number;
    /** 截断目录占用的词数（0 = 没有目录） */
    tocWords: number;
    /** 记忆的格式债（与注入提示、`zk_lint` 同一个 `memoryFormatDebt`）：退役条目不算 */
    formatDebt: MemoryFormatDebt;
    /** 位置债（与注入提示、记忆页、`zk_lint` 同一个 `memoryOrderDebt`）：只报告，不改文件 */
    orderDebt: MemoryOrderDebt;
    /** AGENTS.md 的模板版本；0 = 没有标记，或根本没有 AGENTS.md（记忆页用 `files[].present` 区分）。只读首行标记，不跑 lint */
    templateVersion: number;
    files: MemoryFileInfo[];
    persona: PersonaSegment;
    /** 模型真正收到的总量（countWords(text)，含框 / 做梦提醒 / notice / 人格告警） */
    totalWords: number;
    /** totalWords - 人格正文 - 记忆内容：框、做梦提醒、notice 与人格告警的开销 */
    overheadWords: number;
}
/** 给 doctor / 设置页共用：`AGENTS 193 · USER 30 · MEMORY 22（原 82）（退役 10）`。
 *  「原 X」只反映截断（已扣退役）；退役是磁盘保留、注入省略，单列一个括号 —— 两者不再混成一个数。 */
export declare function formatFileShares(files: MemoryFileInfo[], tocWords?: number): string;
/** 词数：CJK 按 2 字 1 词，其余按空白切分 */
export declare function countWords(text: string): number;
/**
 * 生成注入载荷。纯读文件，不调 zk、不建目录：笔记本不存在时返回空载荷。
 *
 * 宿主把它挂在系统提示的 text 函数上 —— **每个 step 都会重新求值**。所以这里带一层
 * 按文件指纹失效的缓存：文件没变（最常见的连续 step）就整个载荷复用，不再重复读盘
 * 与重算词数；改动 MEMORY.md 后下一次求值立刻看得见新内容。
 *
 * @param cfg - 当前配置（只用到 notebook 与 memoryBudgetWords）
 * @returns 载荷；`text === ''` 表示没有可注入的内容
 */
export declare function buildMemoryPayload(cfg: Config): MemoryPayload;
export interface MemoryUsage {
    /** 记忆内容词数（含「记忆已用」提示行，不含框 / 做梦提醒 / notice / 人格）—— 与 `payload.words` 同源 */
    words: number;
    /** 人格段总词数（含告警行；0 = 未启用）—— 单独注入，不计入记忆预算 */
    personaWords: number;
    /** 模型真正收到的总量：人格、框、做梦提醒、截断 notice 都在里面 */
    totalWords: number;
    budget: number;
    /** budget - (totalWords - personaWords)，**可以为负**：记忆内容没超、加上提示超了 */
    headroom: number;
    /** 格式债：与 `zk_lint.memoryLinks` 的 undated / unlinked 同一份 `memoryFormatDebt` */
    undated: number;
    unlinked: number;
    /** 退役条目数（与 `zk_lint.memoryLinks.retired` 同一口径） */
    retired: number;
    files: MemoryFileInfo[];
}
/**
 * 记忆用量。只是 `buildMemoryPayload` 的投影 —— 不重读、不重算，
 * 否则就是第三个计数口径，doctor / 设置页 / dream 三处迟早对不上。
 */
export declare function memoryUsage(cfg: Config): MemoryUsage;
/** 下一个会被预算挤掉的 MEMORY 条目；纯预告，磁盘不动 */
export interface MemoryDropCandidate {
    /** 条目首行摘要（与截断目录同口径，最多 40 字） */
    title: string;
    /** 能解析出的日期；没有是空串 */
    date: string;
    words: number;
    /** 为什么轮到它：最旧 / 同日按位置 / 没日期只能按位置 */
    reason: 'oldest' | 'same-date' | 'undated';
}
export interface MemoryCapacity {
    /** payload.words：记忆内容词数 */
    words: number;
    /** payload.totalWords：模型真正收到的总载荷 */
    totalWords: number;
    budget: number;
    /** 与 memoryUsage 同口径：budget - (totalWords - personaWords)，可为负 */
    headroom: number;
    /** proposed_entry / extra_words 折算出的新增词数 */
    extraWords: number;
    /** 再加这些词会不会触发截断（headroom 已为负时任何新增都会） */
    wouldTruncate: boolean;
    dropCandidates: MemoryDropCandidate[];
    /** 格式债标签：undated / unlinked / retired，只列非零的 */
    format: string[];
    /** 与最旧日期相同的活条目数（同日时实际由位置决胜） */
    sameDateCount: number;
    suggestion: string;
}
export interface MemoryCapacityOptions {
    /** 打算写进 MEMORY.md 的新条目；按 countWords 折算词数 */
    proposedEntry?: string;
    /** 直接给新增词数（给了就不按 proposedEntry 重算） */
    extraWords?: number;
}
/** 参与丢弃排序的一行活条目：原文、在 MEMORY.md 条目序列里的位置、能解析出的日期 */
export interface MemoryEvictionRow {
    entry: string;
    /** 在条目序列里的位置（0 起）：同日 / 无日期时按位置决胜用 */
    index: number;
    /** 条目日期（YYYY-MM-DD）；没有是 null */
    date: string | null;
}
/**
 * 「同日按最后召回时间」决胜是否生效：召回信号开启（15.2）且确实有条目带召回时间。
 * 只传 signal 时行为与 0.9 逐字节一致 —— 变化只发生在显式开信号的人身上。
 */
export declare function recallTieOf(rows: ReadonlyArray<{
    entry: string;
}>, signal?: RecallSignal): boolean;
/**
 * 活条目丢弃顺序（与注入截断的 oldestIndex 同一套决胜键）：
 * 有日期按最旧；同日期按「越久没被召回越先丢」（信号开启且可比时），否则按位置靠后的先丢；
 * 没日期退回尾部（也是位置靠后先丢）。不改输入数组，返回新数组。
 */
export declare function evictionOrderOf<T extends MemoryEvictionRow>(rows: readonly T[], signal?: RecallSignal): T[];
/** 条目首行摘要（dropCandidates.title 用这份口径）：压空白、截 max 字 */
export declare function memoryEntryTitle(entry: string, max?: number): string;
/**
 * 「改 MEMORY 之前」的容量快照：复用 `buildMemoryPayload` / `memoryUsage` 的投影，不新增计数口径；
 * 条目解析复用 `splitMemoryEntries` / `entryDate` / `isRetiredEntry`，与截断、`zk_lint` 同一份。
 * 纯读：不跑 zk、不写文件。同日 tie 与实际截断同一套键：召回信号生效时
 * 按最后召回时间（越久没被召回越先丢），否则按位置靠后 —— 预告与真丢弃不会再分叉。
 */
export declare function memoryCapacity(cfg: Config, opts?: MemoryCapacityOptions): MemoryCapacity;
