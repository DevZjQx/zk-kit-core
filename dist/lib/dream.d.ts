import type { Config } from '../config/store.ts';
import type { Completeness, NoteRecord } from './zk.ts';
import type { MemoryUsage } from './memory.ts';
import type { NoteEvidence } from './evidence.ts';
import type { DreamRetireCandidate } from './retire.ts';
export { MAX_RETIRE, STALE_DAYS } from './retire.ts';
export type { DreamRetireCandidate } from './retire.ts';
/** 每栏最多回多少条 */
export declare const MAX_ITEMS = 50;
/** topCited 只取前几名：给 agent 一个「本周被反复引用」的提示，不是排行榜 */
export declare const TOP_CITED = 10;
/** 窗口之外、还没晋升的笔记最多回多少条：漏做一周不该让它们永久掉队 */
export declare const MAX_BACKLOG = 10;
/** 标题包含匹配的最短长度：短标题（「RAG」「额度」）容易在任意句子里撞上 */
export declare const MIN_TITLE_MATCH = 6;
/** 周节奏：AGENTS.md 的「每周」就按这个天数算。没有定时器，只在记忆注入里提醒到期 */
export declare const DREAM_INTERVAL_DAYS = 7;
/**
 * 读 DREAMS.md 正文里的「上次做梦」日期（YYYY-MM-DD）。
 * 只认整齐的一行：这段值是**人/agent 写的**，被夹在句子里时宁可当没有，也不猜。
 */
export declare function lastDreamDate(body: string): string | null;
/**
 * 距上次做梦几天。按**本地日历天**算（不是毫秒差 / 86400000 再取整 ——
 * 夏时制会给出 6.958 天，floor 成 6，于是「满 7 天」永远差一天）。
 */
export declare function daysSinceDream(last: string, now?: Date): number | null;
export interface DreamOptions {
    /** 窗口天数；省略时 = 距 DREAMS.md「上次做梦」的日历天数（没有则 7 天） */
    days?: number;
    /** 测试用；默认 now */
    now?: Date;
    /** 覆盖配置里的 `graphBudgetNotes`（默认 2000）；只给测试用，压到 0 就能跑大库那条路 */
    graphBudget?: number;
}
export interface DreamCandidate {
    title: string;
    path: string;
    type: string;
    authority: string;
    tags: string[];
    created: string;
    /** 正文首段摘要（不是 zk 的 lead —— 那个只是标题行）—— 不用先读全文就有材料 */
    lead: string;
    /** 入链数（被多少篇笔记链接） */
    cited: number;
    /** 入链来源（最多 5 条）：这些笔记为什么引它，读它们比读候选本身更能还原上下文 */
    citedBy: string[];
    /** true = MEMORY.md 里已经有它（链接命中或标题包含），不会再进 newNotes */
    promoted: boolean;
    /** 怎么判出来的：link = MEMORY 里的 `[[链接]]`；title = 条目里写了标题；'' = 没晋升 */
    promotedBy: 'link' | 'title' | '';
    /** 被多少篇日记提到过（入链衡量作者中心性，日记才接近「被用到」） */
    dailyMentions: number;
    /** 这些日记覆盖了几个不同日期（跨天复现比连着引用几次更强） */
    daysMentioned: number;
    /** 最近一次被日记提到的日期（YYYY-MM-DD）；没有就是空串 */
    lastMentioned: string;
}
export interface DreamRejection {
    title: string;
    path: string;
    reason: string;
}
export interface DreamLooseEnds {
    path: string;
    /** 日记日期（YYYY-MM-DD） */
    date: string;
    items: string[];
}
export interface DreamCited {
    title: string;
    path: string;
    cited: number;
    dailyMentions: number;
    daysMentioned: number;
    lastMentioned: string;
    /** 15.2：仅在召回信号生效时出现 —— 被召回过几天 / 被几种检索命中 */
    recallDays?: number;
    recallKinds?: number;
}
/** 一条结论的「可回对依据」：来源笔记的出处材料，只报告不判断对错 */
export interface DreamEvidenceSource extends NoteEvidence {
    /** 来源笔记相对路径 */
    path: string;
    /** 1 = MEMORY 条目里的 `[[来源]]` 直接指向；2 = 出处小节里再走一跳 */
    hop: 1 | 2;
}
export interface DreamEvidenceEntry {
    /** 结论首行摘要（最多 100 字，与 retireCandidates 同一口径） */
    entry: string;
    /** YYYY-MM-DD；没有可解析的日期时为空串 */
    date: string;
    /** true = 来源链里没有任何原话行或外部地址 —— 缺口，显式报出来 */
    unverified: boolean;
    sources: DreamEvidenceSource[];
}
/**
 * MEMORY.md 现行结论 → 来源笔记 → 出处原话 / 外部地址的并排材料。
 *
 * 笔记是有损压缩的判断，真值在笔记之外；这里不替模型裁决，只把「拿什么回去对」摆到眼前，
 * 并把没有材料的结论数记下来（缺口要记账）。只在有活条目时出现，绝不进注入载荷。
 */
export interface DreamEvidence {
    /** 活结论总数 */
    total: number;
    /** 没有可回对依据的结论数 */
    unverified: number;
    /** 每条结论一行（含无依据的），最多 MAX_EVIDENCE_ENTRIES 条 */
    entries: DreamEvidenceEntry[];
}
export interface DreamResult {
    notebook: string;
    windowDays: number;
    since: string;
    /** true = 触到扫描上限，窗口与排名都不完整 */
    truncated: boolean;
    /** 三态写法：complete / partial（扫描触顶）/ unknown（扫描结果无法解析） */
    completeness: Completeness;
    /** 本次扫描上限（MAX_SCAN） */
    scanLimit: number;
    /**
     * true = 库太大（> 生效的 `graphBudget`，默认 `graphBudgetNotes = 2000`），这次没有建全图统计入链。
     * `cited` / `citedBy` 全是 0、`topCited` 为空 —— 那是「没算」，不是「没人引」。
     * 全图 10k 要 26–31 s / 17 MB，而 dream 给的是材料，不值得为一次汇总
     * 把工具拖过 60 s 超时。
     */
    graphSkipped: boolean;
    /** 生效的全图统计上限（`graphBudgetNotes`，或调用方覆盖的值）：graphSkipped 是与它比出来的 */
    graphBudget: number;
    /** 稳定 ID：缺 `id` 的非日记笔记数，只读计数，不回填 */
    missingId: number;
    /** 记忆用量（与注入 / 设置页同一口径）：晋升前先知道还剩多少预算 */
    memory: MemoryUsage;
    counts: {
        window: number;
        daily: number;
        candidates: number;
        rejected: number;
        looseEnds: number;
        /** 窗口里已经晋升进 MEMORY.md 的篇数（移出候选、进 alreadyPromoted） */
        promoted: number;
        /** 窗口之外、还没晋升、过机械门的篇数（这里只回前 MAX_BACKLOG 条） */
        backlog: number;
    };
    newNotes: DreamCandidate[];
    /** 窗口内但已经在 MEMORY.md 里的：不直接丢，agent 需要知道「上周提过、这周还在」 */
    alreadyPromoted: DreamCandidate[];
    /** 窗口外仍未晋升的：漏做一次不会永久掉队 */
    backlog: DreamCandidate[];
    rejected: DreamRejection[];
    topCited: DreamCited[];
    dailyLooseEnds: DreamLooseEnds[];
    /** 机械规则筛出的「可考虑退役」条目（只给材料，不写 MEMORY.md） */
    retireCandidates: DreamRetireCandidate[];
    /** 有活 MEMORY 条目时才出现：结论 → 来源笔记 → 出处原话 / 外部地址的并排材料（只读，绝不进注入） */
    evidence?: DreamEvidence;
    /** 15.2：仅在召回信号生效时出现 —— 固定比例、与分数无关的窗口外抽样，补门控正性 */
    auditSamples?: DreamCandidate[];
}
/**
 * 从日记正文里取 Loose ends 小节。
 * `- [x]` 是已完成，不收；`- [ ]` 与普通列表项都收（划掉的状态比格式重要）。
 */
export declare function looseEndsOf(content: string): string[];
/**
 * 机械拒绝规则（只两条，别加语义判断）：
 *   · authority=informal —— 口头/未验证来源，进长期记忆会污染结论；
 *   · 无标签 —— 标签是唯一能确定性筛选的维度；没标签的笔记晋升后只能靠全文检索找回来
 *     （中文检索不再漏，但「按主题找」还是得靠标签）。
 */
export declare function rejectionReason(note: NoteRecord): string | null;
/**
 * 笔记的日历日期。
 *
 * 日记补写时 `zk_daily --date` 只改文件名，zk 的 `created` 仍是今天 —— 按 created 筛窗口
 * 会把 10 月的日记算成本周新增。所以：日记看文件名，其他笔记看 frontmatter `date`，
 * 都没有才退回 created（老笔记行为不变）。
 */
export declare function noteDate(cfg: Config, note: NoteRecord): string;
export declare function dreamNotebook(cfg: Config, opts?: DreamOptions, signal?: AbortSignal): Promise<DreamResult>;
