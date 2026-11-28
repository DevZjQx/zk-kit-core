/** 行级口径（记忆页徽标用）；与 RETIRED 同一份 */
export declare const RETIRED_ENTRY_RE: RegExp;
/** 列表条目（含缩进续行）。没有列表项的散文不算条目 —— 那是截断按段落处理的事 */
export declare function splitMemoryEntries(body: string): string[];
/** true = 条目首行是 `[superseded …]`（大小写不敏感，必须带 i） */
export declare function isRetiredEntry(entry: string): boolean;
/** 条目首行里的日期；没有或不合法返回 null（`2026-99-99` 不猜成 12 月） */
export declare function entryDate(entry: string): string | null;
/**
 * 记忆的格式债（P1）：活条目总数、没日期的条数、没来源链接的条数。
 * 这是**唯一**口径：注入提示、记忆页、`zk_lint` 的 `memoryLinks` 都从这里取数，
 * 免得同一份 MEMORY 在三个地方给出三个「N 条没来源」。
 */
export interface MemoryFormatDebt {
    total: number;
    undated: number;
    unlinked: number;
}
/**
 * 数一遍格式债：只机械计数，不猜日期、不补来源 —— 两者仍由人和 agent 写。
 * 注入与记忆页只负责把缺口摆出来，否则「按日期淘汰」对没日期的老库永远空转。
 * 退役条目不算：它们按约定退役，不该因为格式被继续提醒。
 */
export declare function memoryFormatDebt(body: string): MemoryFormatDebt;
/**
 * 位置债：给 AGENTS.md 那两句话「新条目写顶部；超预算按日期丢最旧的一条」补机械可见性。
 * 只数磁盘上的事实，不改一个字 —— 违例由人和 agent 处理，插件不搬条目、不猜谁该留。
 *
 * 口径与 `memoryFormatDebt` 共用 `splitMemoryEntries` / `isRetiredEntry` / `entryDate`：
 * 退役条目不算、没日期的条目不参与排序（它们的缺口已由 `undated` 报）、围栏里的示例不算条目。
 * 注入提示 / 记忆页 / `zk_lint` / `zk_context` 都取这一份，同一份 MEMORY 不许给出四个数。
 */
export interface MemoryOrderDebt {
    /** 活条目里「日期新于其上方所有带日期条目」的条数；>0 = 有新条目没写顶部 */
    outOfOrder: number;
    /** 最新日期那条在活条目里的位置（1-based）；0 = 没有带日期的活条目 */
    newestAt: number;
    /** 最旧日期那一档有几条；>1 = 「按日期丢最旧」不唯一，实际由位置决胜 */
    oldestTies: number;
    /** 最旧日期 YYYY-MM-DD；没有带日期的活条目时为空串 */
    oldestDate: string;
}
export declare function memoryOrderDebt(body: string): MemoryOrderDebt;
/**
 * 去掉退役条目（整条，不留半行），返回正文与删掉的条数。
 * 磁盘上的文件不动 —— 省略只发生在注入路径上；记忆页 / git 仍看得到它们。
 */
export declare function stripRetiredEntries(body: string): {
    body: string;
    count: number;
};
/**
 * 距某天几个本地日历天（不是毫秒差 / 86400000 再取整 —— 夏时制会算出 6.958 天）。
 * 日期不合法返回 null；未来日期返回负数（调用方自己决定怎么报）。
 */
export declare function daysSinceDate(date: string, now?: Date): number | null;
