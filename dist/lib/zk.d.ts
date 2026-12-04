import type { Config } from '../config/store.ts';
import type { SimilarCandidate, TagHit } from './similar.ts';
export declare class ZkError extends Error {
    readonly hint: string | undefined;
    /**
     * 机器可判的类别（'not-found' / 'outside' / 'bad-path' …）。
     * 调用方要分状态码就读它，别去匹配中文文案 —— 文案一改，匹配就静默失效。
     */
    readonly code: string | undefined;
    constructor(message: string, hint?: string, code?: string);
}
export type ZkSource = 'config' | 'env' | 'path' | 'managed';
export interface ZkLocation {
    bin: string;
    version: string;
    source: ZkSource;
}
export interface NoteRecord {
    title: string;
    path: string;
    absPath: string;
    link: string;
    tags: string[];
    created: string;
    modified: string;
    lead: string;
    /** 命中片段（R2）：优先 zk 的 snippets[0]，深处命中时从 rawContent 取窗口；精简格式路径没有就空串 */
    snippet: string;
    /** 15.6：frontmatter summary 优先，否则 `## Summary` 首段（≤240 字）；只在读盘路径取，老笔记为空串 */
    summary: string;
    words: number;
    /** zk 原样给出的 frontmatter；没写 frontmatter 就是空对象 */
    metadata: Record<string, unknown>;
    /** 稳定 ID：frontmatter 的 `id`；老笔记 / 日记没有就是空串，身份退回 path */
    id: string;
    /** metadata.status；老笔记没有这个字段 → 空串 */
    status: string;
    type: string;
    authority: string;
}
export interface SearchOptions {
    query?: string;
    /** 只看这些路径（相对笔记本；包含其子孙） */
    paths?: string[];
    tags?: string[];
    since?: string;
    until?: string;
    limit?: number;
    /** created-desc | created-asc | modified-desc | title-asc | relevance（有 query 时默认，不传 --sort） */
    sort?: string;
    orphan?: boolean;
    brokenLinks?: boolean;
    /** 只要这些 status（在 JS 层过滤）；空 = 不过滤 */
    status?: string[];
    /** 只要这些 type（在 JS 层过滤）；空 = 不过滤 */
    type?: string[];
    /** true = 连归档目录一起查（复查旧结论 / 校验 superseded-by 时才用） */
    includeArchived?: boolean;
}
/** ISO 时间 → 本地日期 YYYY-MM-DD（zk 给的是 UTC，别拿它当日历） */
export declare function localDate(iso: string): string;
export declare function managedBin(): string;
export declare function hasNotebook(cfg: Config): boolean;
/** `zk --version` → "0.15.7"；跑不起来 / 输出不对 → null */
export declare function versionOf(bin: string): Promise<string | null>;
/** 找 zk：显式路径 → $ZK_BIN → PATH → 插件托管目录（都不跑 --version 之外的探测） */
export declare function resolveZk(cfg: Config): Promise<ZkLocation | null>;
export declare function requireZk(cfg: Config): Promise<ZkLocation>;
/**
 * 索引状态与冷启动守卫。
 *
 * 背景：db 缺失或上次被杀时，zk 会由**下一条读命令自己**重建索引。
 * 10k / 1 链约 200 s、3 链约 13 min，而代码默认超时是 60 s —— 进程被 SIGTERM 杀掉后
 * 留下 `.zk/notebook.db-journal`（半库），下一次读又是一次全量重建，于是
 * 「读 → 杀 → 半库 → 再读」永远走不出去。
 *
 * 口径：
 *   · db 有、没有 -journal / -wal → ready，照常跑（60 s 超时不变）；
 *   · 小库（≤ autoBuildMaxNotes）→ 让这条命令自己建，但给它建库的预算，不再 60 s 杀掉；
 *   · 大库 → 后台起 `zk index`（长超时），先等 waitMs；等不到就报「索引在建」，
 *     而不是再起一条会被杀掉的读命令；
 *   · 有 -journal 且没人在写 → 上次被杀；同样走后台重建，并明说「索引不完整」。
 *
 * 只认事务日志这一个信号：`zk index` 在一个事务里写完整库，正常提交时 SQLite 删 journal，
 * 被杀时它留在原地（1k / 10k 实测都是如此），不必在笔记本里额外写标记文件。
 */
export type IndexState = 'ready' | 'missing' | 'interrupted';
/**
 * 索引策略。测试会改 `waitMs` / `lockWaitMs` / `autoBuildMaxNotes` 把等待压到毫秒级；
 * 生产路径一律用默认值（不要从配置里读 —— 这几个数是实测定的）。
 */
export declare const indexPolicy: {
    /** 建索引预算：10k / 3 链约 13 min（6.6 s + 26 ms × 链接数），留一倍余量 */
    buildTimeoutMs: number;
    /** 冷建时最多阻塞工具调用多久；等不到就让调用先失败，后台继续建 */
    waitMs: number;
    /**
     * 别的进程持锁时，读路径最多等多久（显式重建传 `waitMs`）。
     * 不能用 15 s：10k 库建库要几分钟，这期间的每次读都会白卡一轮。
     */
    lockWaitMs: number;
    /** 这个规模以内让命令自己建：200 篇约 1 s，塞进长超时也不会卡住调用 */
    autoBuildMaxNotes: number;
    /** 建索引连续失败时，这段时间内直接报错、不重启进程（避免 fork 风暴） */
    failureCooldownMs: number;
};
/** 只看磁盘、不打子进程：ready / missing / interrupted（半库） */
export declare function indexStateOf(cfg: Config): IndexState;
/**
 * 写后可读（R6）：正文 / 链接改了，SQLite 索引要等下一次 `zk index` 才看得见。
 *
 * `.zk/dsh-index-state.json` 记两个单调计数：
 *   · generation         每次插件写盘 +1（append / link / summary / 改名 / 搬归档）；
 *   · indexedGeneration  最近一次成功的 `zk index` 覆盖到的 generation。
 * generation > indexedGeneration 就是「有写入还没进索引」。
 *
 * 为什么用计数而不是布尔：建索引期间又发生写入时不能把 dirty 一并清掉 ——
 * startIndexBuild 在建库前拍下 generation，成功后只把 indexedGeneration 推到那个快照，
 * 建库期间的写入自然留下差值，下一次读者再补一次。
 */
interface IndexGenState {
    generation: number;
    indexedGeneration: number;
}
/** 写盘之后标脏：绝不能因为标脏失败，让已经落盘的写入看起来失败了 */
export declare function markIndexDirty(cfg: Config): void;
/** 给测试 / doctor 看当前差值；不暴露写接口 */
export declare function indexDirtyState(cfg: Config): IndexGenState;
/**
 * 「索引可能落后」的粗判（doctor / zk_lint 只提示，不自动重建）。
 *
 * 两条线索：
 *   1. 我们自己写盘留下的 dirty（generation > indexedGeneration）—— 准确；
 *   2. 外部在插件之外动文件：只看顶层条目的 mtime（10⁴ 篇不付 10⁴ 次 stat）。
 *      目录 mtime 只在**新增 / 删除 / 改名**时变；改已有文件的正文不会变 ——
 *      所以正文的外部修改**一定漏报**，不是「可能漏报」。注释与文案都不要把这点说小。
 */
export declare function indexLagHint(cfg: Config): string | null;
/**
 * 读之前补一次增量索引（R6 的「写后可读」）。返回一条告警，或 null。
 *
 * 优先级：db 不完整（missing / interrupted）时**一律不在这里建**，
 * 交给紧随其后的 `ensureIndexReady` —— 它决定「小库自己补完 / 大库后台建并报 index-building」。
 * 所以 stale 回退只可能落在「完整但过期的 db」上，绝不会退回读半库，
 * 也就不会把冷建守卫修掉的「读 → 杀 → 半库 → 再读」循环放回来。
 *
 * 挂在 zk() 这个唯一读入口上，searchNotesDetailed / lint / dream 以及 findNote / stats / 反查
 * 都自动覆盖；不脏时只是一次 stat + 一次读状态文件。
 */
export declare function flushIndexIfDirty(cfg: Config, signal?: AbortSignal): Promise<string | null>;
/**
 * 跑一条 zk 命令，返回 stdout；非零退出 → ZkError（带 zk 自己最后几行 stderr）。
 *
 * `opts.warnings` 收 exit 0 时的 stderr warning：zk 解析不了 frontmatter 只在这里吭一声，
 * 不收的话那篇笔记就从索引里静默消失（能搜不到、也不进任何一个巡检桶）。
 *
 * `init` / `index` 不走索引守卫：前者还没有笔记本，后者本来就是显式重建（调用方自带超时）。
 * 别名（runAlias）也不走 —— 那是用户自己的命令，不知道它会不会碰索引。
 */
export declare function zk(cfg: Config, args: string[], opts?: {
    signal?: AbortSignal;
    input?: string;
    timeoutMs?: number;
    warnings?: string[];
}): Promise<string>;
export interface AliasRunResult {
    alias: string;
    stdout: string;
    stderr: string;
}
/**
 * 执行 `zk <别名> [argv...]`。
 *
 * 为什么不自己 `$SHELL -c`：别名里可以有 `$@`、管道、`$SHELL` 语法，这些语义只有 zk
 * 自己完整；插件把 argv 当数组交给 zk，由 zk 负责引用，模型给的参数不会拼进 shell。
 *
 * 两个环境细节：
 *   · `ZK_NOTEBOOK_DIR`：别名里通常写 `zk list …`，内层 zk 靠它找到同一本笔记本；
 *   · `PATH`：内层 `zk` 必须能解析 —— 用户可能把 zk 放在托管目录 / 自定义路径，不一定在 PATH 里。
 *
 * 不传 `--no-input`：它会出现在别名的 `$@` 里（`zk ls --no-input` 能接受，任意命令不一定）。
 * 交互式别名（`edit` 之类）本来就不适合工具调用，靠超时兜底。
 */
export declare function runAlias(cfg: Config, name: string, argv?: string[], opts?: {
    cwd?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<AliasRunResult>;
export interface ZkParseError {
    /** 笔记本相对路径 */
    path: string;
    /** zk 给的原因，例如 `yaml: line 2: did not find expected node content` */
    reason: string;
}
/**
 * 从收集到的 warning 里挑出 frontmatter 解析失败的笔记。
 *
 * 归档 / raw / meta 文件即使写坏也不影响检索口径（它们本来就不进索引查询），
 * 报出来只会把真问题淹掉 —— 所以按 `excludedNames` 同一套口径过滤。
 */
export declare function parseErrorWarnings(cfg: Config, warnings: string[]): ZkParseError[];
/** 搜索 / 列举笔记 */
/**
 * 所有查询都排除的路径/文件名。
 * 两个坑：
 *   · 不传 glob（`-x 'archive/**'` 会静默失效）；
 *   · `-x` 是**相对 cwd** 解析的，不是相对 `--notebook-dir` —— 插件跑在任意 cwd 下，
 *     所以一律拼成绝对路径，否则换台机器/换个工作目录排除就静默失效。
 */
export declare function excludedNames(cfg: Config, opts?: {
    includeArchived?: boolean;
}): string[];
/** 相对路径是否落在某个目录下（含目录本身）—— 用于把 dailyDir 映射成 type=daily */
export declare function isUnderDir(rel: string, dir: string): boolean;
/** 查询里有没有 CJK：有就值得多跑一次正则（中文召回不完整是已知失败模式） */
export declare function hasCjk(text: string): boolean;
/**
 * R3：把 CJK 多词查询切成词。按空白 / 标点切、去重、保留 ≥2 字、最多 4 个；
 * 少于 2 个词、纯 ASCII 或超过 4 个词都返回 []，交给现有「整串正则」两遍策略。
 */
export declare function splitCjkQuery(query: string): string[];
/** 多词正则：转义后做 alternation，仍然一次进程召回（不做逐词 N 次进程） */
export declare function cjkAlternation(words: string[]): string;
/** `fts` = 只跑了全文索引；`regex` = 全文检索没结果 / 出错，退回子串；`mixed` = 两者合并且正则真的补到了结果 */
export type MatchStrategy = 'fts' | 'regex' | 'mixed';
/**
 * 三态截断：
 *   complete = 所有命中都已检查，返回的就是全部（或用户 limit 内的全部）；
 *   partial  = 还有命中没返回（limit 或扫描上限触顶），能解释「为什么少」；
 *   unknown  = 无法判断（解析失败 / 补充策略失败）—— 不能拿它冒充完整。
 */
export type Completeness = 'complete' | 'partial' | 'unknown';
export interface SearchResult {
    notes: NoteRecord[];
    matchStrategy: MatchStrategy;
    completeness: Completeness;
    /** true = 还有匹配结果没返回（limit 或扫描上限） */
    hasMore: boolean;
    /** 这次实际检查了多少条候选（zk 返回的原始条数） */
    scanned: number;
    /**
     * 精确命中总数（R2）：只在 completeness === 'complete' 时给出。
     * zk 的 `Found N notes` 被 --limit 截断，拿不到 limit 之外的真实总数；
     * partial / unknown 时缺失，不能拿 count 冒充。
     */
    total?: number;
}
/** 带三态的扫描结果：lint / dream / 首页都从这里拿「有没有扫全」 */
export interface NoteScanResult {
    notes: NoteRecord[];
    completeness: Completeness;
    /** 实际返回的篇数（触顶时 = limit） */
    scanned: number;
    /** 本次扫描上限 */
    limit: number;
}
/**
 * 检索 + 用了哪种匹配策略。
 *
 * 中文只在 0 命中时兜底是不够的：FTS 命中 1–2 条时模型会以为「库里只有这些」，
 * 然后建重复笔记。所以**含 CJK 的查询两遍都跑**（FTS + `-M re`），按路径去重合并；
 * 纯 ASCII 查询保持单进程，不付这份开销。
 */
export declare function searchNotesDetailed(cfg: Config, opts?: SearchOptions, signal?: AbortSignal): Promise<SearchResult>;
/** 只要结果、不要策略的旧入口（绝大多数调用方） */
export declare function searchNotes(cfg: Config, opts?: SearchOptions, signal?: AbortSignal): Promise<NoteRecord[]>;
/** 巡检 / 做梦一次最多扫多少篇：到顶就告警，不静默截断（静默失败最难查） */
export declare const MAX_SCAN = 10000;
/**
 * 一次取回全部笔记（巡检 / 做梦 / 首页用），并明确「有没有扫全」。
 *
 * 取 `limit + 1` 条：刚好等于 limit 时不能判断是不是触顶，多取一条才分得出
 * 「库里正好 10 000 篇」和「还有第 10 001 篇」。字段用 LEAN_TEMPLATE：
 * 10k 实测 JSON 17.2 MB / 2.3 s，精简格式约 2 MB / 2.6 s，少 8 倍字节。
 * `warnings` 见 `zk()`。
 */
export declare function scanNotes(cfg: Config, opts?: {
    includeArchived?: boolean;
    limit?: number;
    warnings?: string[];
    sort?: string;
}, signal?: AbortSignal): Promise<NoteScanResult>;
/** 旧入口：只要笔记。需要三态（lint / dream / 首页）用 `scanNotes`。 */
export declare function allNotes(cfg: Config, opts?: {
    includeArchived?: boolean;
    limit?: number;
    warnings?: string[];
}, signal?: AbortSignal): Promise<NoteRecord[]>;
/**
 * zk 自带的布尔过滤器（比在 JS 里重算更贴近 zk 的定义）。
 * `--missing-backlink` 只当**候选集**用（lint 的大库路径）：它的原义是「至少一条单向链接」，
 * 日记天然是出边，直接报出来只会把日记提过的每篇笔记都挂上去 —— 后续还要按来源逐篇反查、
 * 剔掉日记与已经回链的来源。别把这个 flag 的输出直接当结果。
 */
export type FlagFilter = '--orphan' | '--tagless' | '--broken-links' | '--missing-backlink';
/** 过滤器扫描结果：paths 触到 MAX_SCAN 时，completeness = partial（清单可能少） */
export interface FlagScanResult {
    paths: string[];
    completeness: Completeness;
    scanned: number;
}
/**
 * 用 zk 的过滤器挑笔记，只取**绝对路径**。
 * 别用 `{{path}}`：它相对 cwd，换个工作目录就变成 `../../tmp/...`（同款坑）。
 * 一类过滤器一次进程，不要按笔记逐条跑；取 MAX_SCAN + 1 条才能区分「正好 10 000」与「还有更多」。
 */
export declare function scanNotesWithFlag(cfg: Config, flag: FlagFilter, signal?: AbortSignal): Promise<FlagScanResult>;
export interface GraphEdge {
    sourcePath: string;
    targetPath: string;
    /**
     * 链接所在 snippet 块在源文件 rawContent 里的起点。
     * **是 UTF-8 字节偏移，不是字符下标**（中文按 3 字节算）；zk graph 没给时是 -1。
     */
    snippetStart: number;
}
/**
 * `zk graph` 的 `--limit` 上限。注意它限的是**笔记载入数**（`zk graph --help`：`Limit the number of notes found`），
 * 不是边数 —— 实测 1 个来源 + 6 个目标、`--limit 3` 只回 2 条边。边集不完整的后果是**误报**，见 `graphEdges`。
 */
export declare const MAX_GRAPH_NOTES = 10000;
export interface GraphEdges {
    edges: GraphEdge[];
    /** true = 参与建图的笔记载入数触到 `limit`，边集可能不完整：缺了回链边会把双向误判成单向 */
    truncated: boolean;
    /** 三态：unknown = 老 zk 没给 notes 数组，连「有没有触顶」都判断不了 */
    completeness: Completeness;
}
/**
 * 全部双链边（一次 `zk graph`）。路径是**笔记本相对**的，按路径比对，不缓存 targetId（id 会变）。
 *
 * `truncated` 必须往上报：`--limit` 到顶时 zk 不报错，少掉的那条边如果正好是回链，
 * S→X 就会被算成单向 —— 这是整个巡检里唯一能产生**误报**的截断（笔记扫描到顶只会漏报）。
 *
 * 判定以 JSON 里的 `notes` 数组长度为准（就是实际载入的笔记数，`--limit 3` → 3）。只数边里出现过的
 * 笔记会漏：链接稀疏时两端的笔记可能一篇都没载入，一条边都不返回，`nodes.size` 恒为 0（`--limit 3` 实测
 * 0 条边）。`notes` 缺失（老版本 zk）时才退回按边里的笔记数判断。
 */
export declare function graphEdges(cfg: Config, signal?: AbortSignal, opts?: {
    includeArchived?: boolean;
    limit?: number;
}): Promise<GraphEdges>;
/**
 * 全图预算的默认值（篇数）：真正生效的是配置 `graphBudgetNotes`（默认取它）。
 *
 * 实测：1k / 0 链 0.45 s，10k / 1 链 26–31 s / 17 MB；成本随链接数线性涨
 * （6.6 s + 26 ms × 链接数），真实库 2–5 链/篇时 10k 会超过 60 s 超时。
 * 超过这个数就不要再调 `graphEdges`：改按篇反查（`backlinksOf` / `outlinksOf`），
 * 读不到就显式报 partial，别拿「返回了结果」冒充完整。
 */
export declare const GRAPH_BUDGET_NOTES = 2000;
/** 按篇反查的默认上限：够显示用；改写链接的调用方自己传更大的限制 */
export declare const MAX_LINK_NOTES = 200;
export interface LinkedNotes {
    notes: NoteRecord[];
    /** true = 命中触到 limit（三态里的 partial，不是「只有这些」） */
    truncated: boolean;
    /** complete = 全部命中；partial = 触到 limit */
    completeness: Completeness;
    /**
     * 只有 `keepContent` 时才给：path → 原文。
     * 这些字节本来就在 `--format json` 的传输里，留着是为了让 `zk_walk` 说清「这条边为什么存在」，
     * 不额外起进程、不额外读盘。
     */
    contents?: Map<string, string>;
}
/** 谁链到这篇（入链 / 反链）。路径是笔记本相对的；目标不存在时返回空，不返回全库 */
export declare function backlinksOf(cfg: Config, rel: string, opts?: {
    limit?: number;
    includeArchived?: boolean;
    keepContent?: boolean;
}, signal?: AbortSignal): Promise<LinkedNotes>;
/** 这篇链到了谁（出链）。同上：目标不存在时返回空 */
export declare function outlinksOf(cfg: Config, rel: string, opts?: {
    limit?: number;
    includeArchived?: boolean;
    keepContent?: boolean;
}, signal?: AbortSignal): Promise<LinkedNotes>;
/** 走的方向：`in` = 谁链到我（反链），`out` = 我链到谁（出链）；`both` = 各查一次 */
export type WalkDirection = 'both' | 'in' | 'out';
/** 邻居的方向（`both` 时按 in 先 out 后合并，同一篇只出一次） */
export type WalkRelation = 'in' | 'out';
export interface WalkNeighbor {
    title: string;
    path: string;
    absPath: string;
    relation: WalkRelation;
    /** 摘要（不回显全文：全文仍交宿主 read） */
    lead: string;
    /** 这条边所在的 `##` / `###` 小节；找不到就是空串 */
    section?: string;
    /** 这条边的那一行（压空白、截 160 码点）：没有它，八条边长得一模一样 */
    linkLine?: string;
}
export interface WalkSeed {
    title: string;
    path: string;
    absPath: string;
}
export interface WalkResult {
    /** 种子解析失败（不存在 / 标题与 id 都不精确匹配）时为 null，结果为空 —— 不退回「全库」 */
    seed: WalkSeed | null;
    notes: WalkNeighbor[];
    /** true = 任一方向触到 limit（三态里的 partial，不是「只有这些」） */
    truncated: boolean;
    /** 只有 complete / partial：`linkedNotes` 没有产生 unknown 的路径，不谎称三态（类型也钳住） */
    completeness: 'complete' | 'partial';
}
/**
 * 笔记引用解析（严格）：路径 / `[[路径]]` 只看磁盘（0 个子进程）；标题 / `[[id]]`
 * 走一次 `zk list -M exact`（1 个子进程）。
 *
 * **不做全文检索兜底**：路径写错 / 标题不存在就是没找到，绝不拿检索 top1 冒充目标。
 * 真机事故里 `[[notes/concepts/转发等于转嫁理解成本]]` 指向一个还不存在的文件，
 * 旧的 `findNote` 退回全文检索，把它静默链到了 `1017提升空间`，`linkNotes` 还报成功。
 * 所以「写进库里的引用」（双链、替代笔记、走图种子）都必须走这个入口。
 *
 * 为什么不用「全库扫描 + resolveWikiTarget」：10k 上那是一整趟 `zk list`（约 2.6 s / 2 MB），
 * 会把单种子 1 跳从 2 个进程抬到 3 个，与 R8 的成本口径不符。
 * `-M exact` 实测能命中 frontmatter 的 id 与标题，但它是「逐词精确」而不是「整串相等」
 * （`记忆预算` 会同时命中 `记忆预算的另一篇`），所以拿到候选后还要在 JS 里比对一次
 * id / 标题 / 文件名，对不上就当没找到 —— 不拿第一个命中冒充种子。
 */
export declare function resolveNoteRef(cfg: Config, raw: string, opts?: {
    includeArchived?: boolean;
    allowExcluded?: boolean;
}, signal?: AbortSignal): Promise<WalkSeed | null>;
/**
 * R8：从一篇种子出发走一跳（按篇反查，不建全图）。
 *
 * 成本：路径种子 = `both` 2 个子进程（backlinksOf + outlinksOf，10k 实测见 docs/bench-baseline.md）；
 * 标题 / id 种子再加一次 `-M exact` 解析（共 3 个）。`limit` 硬钳 `MAX_LINK_NOTES` = 200，
 * 不用 `MAX_SCAN` —— 后者配合 `--format json` 会吐 17 MB，等于把全图成本放回来。
 * 默认排除 archive / raw / meta（与 `excludedNames` 同口径）：邻居与**种子**两侧都过滤，
 * 不能只过滤一侧。
 *
 * 每条邻居多带 `section` / `linkLine`（那条边所在的小节与那一行）：
 * 入链用邻居 JSON 里已经在传输的 `rawContent`，出链读一次种子文件 —— 两边都是 **0 个额外子进程**。
 * 没有这两个字段，`lead` 对同一篇种子的所有出链是同一段文字，等于只给了 8 个标题。
 */
export declare function walkFrom(cfg: Config, opts: {
    seed: string;
    direction?: WalkDirection;
    limit?: number;
    includeArchived?: boolean;
}, signal?: AbortSignal): Promise<WalkResult>;
/** 过滤透传参数：把会破坏不变量的 flag 连同它的值一起丢掉，其余原样保留 */
export declare function sanitizeListArgs(argv: string[]): string[];
/**
 * `zk list` 的透传入口（人终端用）。排除项与 format 在这里注入，不交给调用方。
 *
 * 0 命中且给了 `-m` 时退回正则（`-M re`）：FTS5 不切中文，不兜底的话
 * `query -m 中文短语` 会静默返回空（和 searchNotes 同一个坑）。
 * 用户自己写了 `-M` 就尊重用户的选择，不覆盖。
 */
export declare function queryNotes(cfg: Config, argv: string[], signal?: AbortSignal): Promise<NoteRecord[]>;
/** 路径 → 绝对路径；出笔记本直接拒绝 */
export declare function absPathOf(cfg: Config, p: string): string;
export declare function relPathOf(cfg: Config, abs: string): string;
/**
 * archive/ 只放 `supersede` 搬进去的旧结论：新建写进去不会报错，
 * 但 archive 在 excludedNames 里 —— 笔记会从检索、统计、反链里全部消失。
 * 只有 supersede 能往 archive 里搬：`zk_rename` 改名进 archive 是另一条既有守卫
 * （见 renameNote），这里只拦「新建」。
 */
export declare function assertNotArchiveCreate(cfg: Config, rel: string): void;
export interface NoteDoc extends NoteRecord {
    content: string;
    chars: number;
}
/** 按路径读一篇（路径可以是相对笔记本的，也可以是笔记本内的绝对路径） */
export declare function readNote(cfg: Config, p: string, signal?: AbortSignal): Promise<NoteDoc>;
/**
 * 按路径或搜索词找一篇（只读展示用）。
 *
 * 路径形态（含 `/` 或带后缀）只认磁盘：文件不在就是 null，**不退回全文检索** ——
 * 那会让「路径写错」静默变成「展示另一篇」，和错链是同一个坑（见 resolveNoteRef）。
 * 双链写的是不带后缀的 stem，所以路径形态补一次 `.md` 再找。
 * 标题 / 关键词形态照旧走检索：这是 `show --query` 的模糊入口。
 */
export declare function findNote(cfg: Config, query: string, signal?: AbortSignal): Promise<NoteDoc | null>;
export interface NewNoteInput {
    title: string;
    content?: string;
    /** 一句话摘要：填进模板的 `## Summary`（正文里已经写了这一节就不动） */
    summary?: string;
    dir?: string;
    group?: string;
    /** 文件名（不含扩展名，只允许 basename）；不给就由 zk 按标题生成（layered 下是拼音 slug） */
    name?: string;
    /** frontmatter 的 type（走 `--extra type=`，模板里是 `{{extra.type}}`） */
    type?: string;
    /** frontmatter 的 authority（走 `--extra authority=`） */
    authority?: string;
    /**
     * 标签：模板有 frontmatter `tags` 格就并进那一格（zk 同样索引它），没有这一格才退回正文 hashtag 行。
     * 一份真相 —— 以前无论模板长什么样都往正文追加，frontmatter 的 `tags: []` 永远空着，得手工补。
     */
    tags?: string[];
    /**
     * 标题 / 文件名撞上已有笔记时怎么办。
     * `error`（默认）= 抛错；`skip` = 不建、把已有那篇当结果返回（`created: false`），
     * 让 PTC 里的循环写不用 try/catch 也能一条条跑完。
     */
    onConflict?: 'error' | 'skip';
}
export interface NewNoteResult {
    /** 这次是否真的新建了；`false` = `onConflict: 'skip'` 撞上已有笔记，其余字段描述那篇已有的 */
    created: boolean;
    path: string;
    absPath: string;
    title: string;
    /** 归档里的同名旧结论（建之前那次全库扫描顺带算出来的，不再额外跑一次 zk） */
    archived: ArchivedTitleHit[];
    /** 同目录下标题相似的已有笔记（P2）：只提示，不阻断；归档不参与，归一化后全等的也不重复报 */
    similar: SimilarCandidate[];
    /**
     * 近义标签（P0）：入参标签与库里已有的标签只差大小写、或互为包含时给出候选。
     * 只提示、不阻断、不自动改 —— 「新标签」本身是正常写作，只有确定可判的近义才值得一条告警。
     * `input` 是本次写入的那个标签，`tag` 是库里已有的近义标签。
     */
    tagHints: Array<TagHit & {
        input: string;
    }>;
    /** summary 是否真的写进了文件（false = 没给、正文里已有 Summary，或收尾失败；后两种看 summaryWarning） */
    summaryApplied: boolean;
    /** 给了 summary 却没写进去的原因；笔记本身已经建好，不影响调用方继续用 */
    summaryWarning?: string;
    /**
     * 模板内容槽空着的标题（Content / Key claims / Quotes）：`mergeTemplateSlots` 之后仍空着的漏网槽。
     * 正常写入应当为空数组；非空说明排版还有噪声（只提示、不改正文）。
     */
    emptyTemplateSections: string[];
    /** 正文里重复出现、被并进模板槽的标题（`## Summary` 写了两份时记第二份） */
    mergedSlots: string[];
    /** 内容搬走后仍空着、被删掉的模板内容槽标题（Content / Key claims / Quotes） */
    droppedSlots: string[];
    /** 最终文件里的二级小节标题（按出现顺序），用来核对落盘形状，省一次 read */
    sections: string[];
    /** frontmatter 里的稳定 ID（老模板没有的话是空串） */
    id: string;
}
/** 全库扫描（建笔记之前那一次）：默认走 allNotes（含归档），测试可注入一个会失败的版本 */
export type NoteScan = (cfg: Config, signal?: AbortSignal) => Promise<NoteRecord[]>;
/**
 * 稳定 ID：10 位十六进制短随机串（40 bit，10⁴ 篇库的碰撞概率可忽略）。
 * 纯小写 hex，不会与路径 / `.md` 后缀 / 中文标题撞形，`[[id]]` 才认得出来。
 */
export declare function newNoteId(): string;
/**
 * 用 zk new 建一篇（正文走 stdin → 模板里的 {{content}}）。
 *
 * 撞名：`zk new` 遇到同名文件时 exit 0、**内容不写**、只回显路径 —— 不查就会静默丢内容。
 * 所以在建之前拍一张目录快照，建完发现文件名本来就有，直接报错（先写入的内容一个字没动，可以放心重试）。
 */
export declare function createNote(cfg: Config, input: NewNoteInput, signal?: AbortSignal, scan?: NoteScan): Promise<NewNoteResult>;
export interface ArchivedTitleHit {
    path: string;
    title: string;
    /** supersede 时写下的原因；老笔记没写过就是空串 */
    reason: string;
}
/** 笔记本相对路径是否在归档目录下（supersede 会把文件搬进去，路径保持不变） */
export declare function inArchive(cfg: Config, rel: string): boolean;
export interface AppendResult {
    path: string;
    appendedChars: number;
    bytes: number;
}
/**
 * 15.6：从正文取一句话摘要，只读不改。
 * frontmatter 的 `summary` 标量优先；否则读 `## Summary` 一节，取到下一个同级 / 更高级标题之前，
 * 首段压空白、截到 240 字。没有这一节 / 读不到就返回空串（老笔记不假装有摘要）。
 */
export declare function summarizeContent(content: string): string;
/**
 * 15.6：给一批**已可见**的命中补 `summary`。逐条 `readFileSync` 是本地文件 IO、不是子进程，
 * 不改 LEAN 模板、不落索引、不给全库扫描用 —— 只挂在检索结果的出口（O(limit)）。
 * 已有非空 summary 的行直接跳过，避免只读视图对同一批结果重复读盘。
 */
export declare function attachSummaries(cfg: Config, notes: NoteRecord[]): NoteRecord[];
/**
 * 把一句话摘要填进 `## Summary`。
 *
 * 模板里这一节天生是空的，之前没有任何写入路径能填它 —— `{{content}}` 落在 `## Content` 下面，
 * 摘要只能靠人事后手写。这里补上落点，三种情况：
 *   · 有空着的 `## Summary`（模板）→ 填进去；
 *   · 没有这一节（flat 的笔记只有 `# 标题`）→ 在一级标题下面补一节；
 *   · 已经有内容（正文自己写了 Summary）→ 一个字不动，返回 applied=false 让调用方去提醒。
 *
 * 这里只填不删：正文里重复的 `## Content` / `## Summary` 交给 `mergeTemplateSlots`（`createNote` 收尾）
 * 并进模板槽，不在这一个函数里动正文。
 */
export declare function fillSummary(content: string, summary: string): {
    text: string;
    applied: boolean;
};
/**
 * 往一篇笔记追加（自动补空行；可选先写一个二级标题）。
 *
 * `section` 给了且笔记里有这一节时，追加到该节末尾，标题降为三级 —— 日记模板的
 * `## Events` 是正文位置，同级的 `## HH:MM` 会把条目顶成兄弟小节，反而落到
 * `## Loose ends` 之后。没有这一节（flat 日记 / 用户自定义日记）就仍旧追加到末尾。
 */
export declare function appendToNote(cfg: Config, p: string, text: string, opts?: {
    heading?: string;
    section?: string;
}): AppendResult;
/**
 * 确保「今天的日记」存在，返回它的路径。
 * created 用目录快照判断（zk 的日期模板不让我们预先算文件名，但可以对比前后）。
 */
export declare function ensureDailyNote(cfg: Config, opts?: {
    date?: string;
}, signal?: AbortSignal): Promise<{
    path: string;
    absPath: string;
    created: boolean;
}>;
/**
 * 往日记里追加一段（layered 模板写进 `## Events` 的 `### HH:MM`，
 * flat 模板仍是文件末尾的 `## HH:MM`）
 */
export declare function appendDaily(cfg: Config, p: string, entry: string, now?: Date): AppendResult;
/** 相对笔记本、去掉扩展名的路径 —— 也就是 zk 双链里写的那一段 */
export declare function linkStemOf(cfg: Config, abs: string): string;
export interface LinkResult {
    from: string;
    to: string;
    link: string;
    added: boolean;
}
/** 在 from 里加一条指向 to 的 wiki 双链（重复就跳过） */
export declare function linkNotes(cfg: Config, fromPath: string, target: string, signal?: AbortSignal): Promise<LinkResult>;
export interface NotebookStats {
    notes: number;
    tags: number;
    brokenLinks: number;
    orphans: number;
    /** archive/ 下的笔记数（和检索同一口径：以索引为准，解析不了 frontmatter 的文件不算） */
    archived: number;
    /** frontmatter status: superseded 的笔记数（含已归档的，以及手工标了但没搬的） */
    superseded: number;
    /** 顶层目录分布：`notes` → 12 篇；根目录文件记作 `.`；不含 archive */
    byDir: Array<{
        dir: string;
        count: number;
    }>;
    /** 出现最多的前 10 个标签（同数按字母序） */
    byTag: Array<{
        tag: string;
        count: number;
    }>;
    /** 统计是否覆盖全库：partial = 触到 MAX_SCAN，数字是下限 */
    completeness: Completeness;
    /** 本次扫描上限（MAX_SCAN） */
    scanLimit: number;
}
export declare function notebookStats(cfg: Config, signal?: AbortSignal): Promise<NotebookStats>;
/**
 * 显式重建（设置页「重建索引」/ `zk-kit index`）：走建库预算（30 min），不再 120 s 杀掉。
 * 进程内已有后台建库时直接等它；跨进程先抢 `dsh-index.lock`，抢不到就不起第二个 zk 进程
 * （并发两个只会撞 SQLite 写锁）。`lockWaitMs` 只给显式重建用：写路径（refreshIndexQuietly）
 * 不应该把自己卡在别人的建库上。
 * 锁建不出来（权限 / 磁盘）时退回旧行为直接建：显式重建不能因为拿不到锁而失败。
 */
export declare function indexNotebook(cfg: Config, signal?: AbortSignal, opts?: {
    lockWaitMs?: number;
}): Promise<void>;
export interface SupersedeOptions {
    /** 要废弃的笔记（相对路径） */
    path: string;
    /** 替代它的笔记（相对路径或标题）；不给 = 只是废弃，没有接班人 */
    by?: string;
    /** 为什么废弃（一句话；写进归档 frontmatter 的 supersede-reason，查重时会带出来） */
    reason?: string;
    /** 默认 true：只出清单，不动文件 */
    dryRun?: boolean;
}
export interface SupersedeRewrite {
    path: string;
    replaced: number;
}
export interface SupersedeResult {
    dryRun: boolean;
    performed: boolean;
    /** 之前就已经是 superseded（重放/重复调用）→ 本次什么都没做 */
    alreadySuperseded: boolean;
    path: string;
    /** 归档后的相对路径（保留原相对路径） */
    archivePath: string;
    supersededBy: string | null;
    /** 规范化后的废弃原因（单行、≤200 字）；没给就是 null */
    reason: string | null;
    /** 被重写入链的来源笔记 */
    rewrittenLinks: SupersedeRewrite[];
    /** 图里有入链、但正文里找不到 `[[旧路径]]` 字面量（手写了别的写法）—— 需要人看 */
    missingLinks: string[];
}
/**
 * 废弃一篇笔记：标 status → 重写入链 → 搬进 archive/（保留原相对路径）。
 *
 * 为什么必须重写入链：双链是路径式的，文件一 move 全部入链即断。
 * 顺序：先改入链（指向将来的归档路径）→ 再改自己的 frontmatter → 最后 rename；
 * 正常路径下可重放：第二次调用看到 status 已是 superseded 就直接返回。
 * 例外：frontmatter 已写、rename 失败时，重试会直接返回，需要人工把文件搬进 archive/。
 * 索引不用手动重建（zk 下次运行时自己追平），但调用方不要在同一次里依赖旧 targetId。
 */
export declare function supersedeNote(cfg: Config, opts: SupersedeOptions, signal?: AbortSignal): Promise<SupersedeResult>;
export interface RenameOptions {
    /** 当前相对路径 */
    path: string;
    /** 新相对路径：只给文件名 = 留在原目录；以 / 结尾 = 放进那个目录、保留原文件名 */
    to: string;
    /** 默认 true：只出清单，不动文件 */
    dryRun?: boolean;
}
export interface RenameRewrite {
    path: string;
    replaced: number;
}
export interface RenameResult {
    dryRun: boolean;
    performed: boolean;
    path: string;
    newPath: string;
    /** 别处被重写的入链（笔记 + 根目录 meta 文件） */
    rewrittenLinks: RenameRewrite[];
    /** 图里有入链、但正文里找不到能识别的写法 —— 需要人看 */
    missingLinks: string[];
    /** 被改名笔记自己正文里跟着重算的相对链接条数 */
    selfRewritten: number;
}
/**
 * 给一篇笔记改名 / 换目录，并把引用它的链接一起改到新路径。
 *
 * 顺序：先在内存里算好所有改写（解析用当前磁盘状态，旧文件还在）→ rename → 写回。
 * 入链先改、后搬文件会让「目标还不存在」的中间态出现在磁盘上；反过来则是「入链短暂失效」——
 * 两者都会在进程中途失败时留下半成品，区别只在于重跑时从哪一侧接上。这里选 rename 先行：
 * 文件搬到位之后，剩下的只是文本改写，重复调用不会再搬第二次。
 * 可重放：第二次调用原路径已经不存在，直接报「笔记不存在」。
 */
export declare function renameNote(cfg: Config, opts: RenameOptions, signal?: AbortSignal): Promise<RenameResult>;
/**
 * 正文标签：返回追加后的正文与**实际追加的那一行**。
 *
 * 为什么要返回那一行：建完笔记后如果模板有 frontmatter `tags` 格，标签要搬进那一格，
 * 刚追加的正文行必须精确撤掉（只撤我们自己写的那行，用户正文里的标签行一个字不动）。
 */
export declare function withTagsDetailed(content: string, tags: string[]): {
    content: string;
    appended: string | null;
};
export declare function withTags(content: string, tags: string[]): string;
/**
 * 中文笔记没打标签的提示：写路径是唯一便宜的修复点。
 *
 * 为什么是「没标签」而不是「搜不到」：中文查询已经会并上子串匹配，正文照样找得回来；
 * 真正的代价在下一道门 —— `zk_dream` 的机械门按「无标签」把笔记拒出晋升候选，
 * `zk_stats` 的 byTag 分布里也没有它。标签仍是唯一能确定性筛选的维度。
 *
 * 只提示、不阻断 —— 索引页、临时对照本来就不需要标签；`defaultTags` 非空时也不会走到这里。
 * 判据用最终标签（入参 + 默认值为空）且正文没有 hashtag，避免误报。
 */
export declare function taglessCjkWarning(title: string, content: string, tags: string[]): string | null;
export {};
