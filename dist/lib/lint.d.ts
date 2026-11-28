import type { Config } from '../config/store.ts';
import type { Completeness, GraphEdge, NoteRecord } from './zk.ts';
import { normalizeTitle } from './wikilink.ts';
import type { TimelineIssue, TimelineIssueKind } from './timeline.ts';
import type { TagHit } from './similar.ts';
/** 每类最多回多少条；总数另给 */
export declare const MAX_ITEMS = 50;
export interface LintEntry {
    title: string;
    path: string;
}
export interface LintStaleEntry extends LintEntry {
    /** 最后一次修改的日期（YYYY-MM-DD） */
    modified: string;
}
export interface LintParseEntry {
    path: string;
    reason: string;
}
export interface LintParseBucket {
    total: number;
    items: LintParseEntry[];
}
export interface LintBucket {
    total: number;
    items: LintEntry[];
}
export interface LintStaleBucket {
    total: number;
    items: LintStaleEntry[];
}
export interface LintDuplicateBucket {
    total: number;
    items: Array<{
        title: string;
        paths: string[];
    }>;
}
/** 疑似重复（改一两个字）：与全等重名分开报，避免确定的问题和猜测混在一起 */
export interface LintSimilarGroup {
    titles: string[];
    paths: string[];
    /**
     * 字符二元组 Jaccard（0–1）；「短串被长串包含」命中时按下限 0.6 记 ——
     * 否则 0.5 的分数会让「已经报了」看起来自相矛盾。
     */
    score: number;
}
export interface LintSimilarBucket {
    total: number;
    /** true = 候选太多只看了一部分 / 笔记扫描触顶：只漏报，不误报 */
    truncated: boolean;
    /**
     * complete = 所有同目录对都算过；partial = 有组被 SIMILAR_GROUP_MAX 截断或扫描触顶；
     * unknown = 扫描结果无法解析（scanNotes 给的）
     */
    completeness: Completeness;
    /** 因超过 SIMILAR_GROUP_MAX 而只比较了前 300 篇的组数（不是被丢的条目数） */
    droppedGroups: number;
    items: LintSimilarGroup[];
}
export interface LintOneWayEntry extends LintEntry {
    /** 没有回链的来源（笔记本相对路径）；一个目标可以有多条。linksOnly 时只含 Links 小节来源 */
    from: string[];
    /** 来源把链接写在哪：links = `## Links` / `## 链接` 小节，body = 正文引用，mixed = 两者都有；linksOnly 时恒为 links */
    where: 'links' | 'body' | 'mixed';
}
export interface LintOneWayTypeCount {
    /** 来源笔记的 type（flat 库 / 老笔记没有 type 记作 `-`） */
    from: string;
    /** 目标笔记的 type */
    to: string;
    /** 这一类有多少条单向边 */
    edges: number;
}
export interface LintOneWayBucket {
    /** 需要人看一眼的**目标笔记数**：已剔除只有出处链的目标（除非 includeProvenance） */
    total: number;
    /** 上面那些目标身上的单向边数：一个目标可能被多条边指向 */
    edges: number;
    /** 正文引用的单向边数；linksOnly 时这些边只计数、不列出 */
    bodyOnly: number;
    /** true = 只列 Links 小节的单向边（正文引用只进 bodyOnly） */
    linksOnly: boolean;
    /**
     * 出处链（concept ↔ source 的跨类型边）：只计数、默认不列。
     *
     * 为什么单列：这本库 11-01 / 11-05 / 11-08 三次裁决「概念↔来源本来有向，补成互指清单检索价值为零」，
     * 而它一直是单向链接里最大的一类。每次周审都重报同一批已裁决的边，等于把复核预算税掉。
     * 想全看就 `include_provenance: true`。
     */
    provenance: {
        targets: number;
        edges: number;
    };
    /** true = items 里也列出处链（默认 false） */
    includeProvenance: boolean;
    /** 边数按 (来源类型 → 目标类型) 拆分，降序：让「哪一类值得动」一眼可见（linksOnly 时只算 Links 小节的边） */
    byType: LintOneWayTypeCount[];
    /**
     * true = 单向链接的边集不完整：小库是 `zk graph` 触到 `--limit`，大库是按篇反查触到
     * 目标数 / 子进程预算。与 `truncated`（笔记扫描）不同：那边少一篇只会漏报，
     * 这边**缺一条回链边就会把双向误判成单向** —— 触顶必须显式报出来。
     */
    edgesTruncated: boolean;
    /** true = items 被 `oneWayMax` 截断（total 仍是全量） */
    itemsTruncated: boolean;
    /** 上面那条的三种写法：partial = 边集不完整；unknown = 老 zk 连是否触顶都判断不了 */
    completeness: Completeness;
    items: LintOneWayEntry[];
}
export interface LintMemoryLink {
    /** 哪个 meta 文件里的链接（MEMORY.md / USER.md） */
    source: string;
    /** 链接所在条目的首行（压空白后最多 100 字，方便定位） */
    entry: string;
    /** `[[...]]` 里的目标 */
    link: string;
    /** missing = 文件不存在；superseded = 已归档 / 已标废弃 */
    reason: 'missing' | 'superseded';
    /** 命中路径（superseded 时指向归档位置；missing 时为空串） */
    path: string;
}
export interface LintMemoryStale {
    /** 条目首行（压空白后最多 100 字） */
    entry: string;
    /** 条目里的日期（YYYY-MM-DD） */
    date: string;
    age: number;
}
export interface LintMemoryBucket {
    /** 实际读到的记忆文件数（0 = 还没启用记忆层，不报这一项） */
    files: number;
    /** 扫到的 `[[链接]]` 总数 */
    links: number;
    /** 失效链接数 */
    total: number;
    /** 活条目里没有任何 `[[链接]]` 的条数（无法核对）；退役行不计，口径同 `memoryFormatDebt` */
    unlinked: number;
    /** MEMORY.md 活条目里首行没有 `YYYY-MM-DD` 的条数；退役行不计，口径同 `memoryFormatDebt` */
    undated: number;
    /** 位置债：日期新于其上方所有带日期条目的活条目数（>0 = 新条目没写顶部），口径同 `memoryOrderDebt` */
    outOfOrder: number;
    /** 最新日期那条在活条目里的位置（1-based；0 = 没有带日期的活条目） */
    newestAt: number;
    /** 最旧日期那一档的活条目数（>1 = 按日期丢最旧不唯一，由位置决胜） */
    oldestTies: number;
    /** 最旧日期 YYYY-MM-DD；没有带日期的活条目时为空串 */
    oldestDate: string;
    /** 以 `- [superseded …]` 开头的退役条目数（只报告；注入从 0.9 起省略它们） */
    retired: number;
    /** 退役行里的 `→ [[新结论]]` 解析不到活笔记的条数 */
    retiredBroken: number;
    /** 有日期但超过阈值没复核的条目：只报告，不判断还有没有用 */
    stale: {
        total: number;
        staleDays: number;
        items: LintMemoryStale[];
    };
    items: LintMemoryLink[];
}
export interface LintIncompleteEntry {
    path: string;
    /** 缺的字段名（type / status / authority） */
    missing: string[];
}
export interface LintIncompleteBucket {
    total: number;
    /** true = 笔记扫描触到上限，这一桶只覆盖了载入的那些 */
    truncated: boolean;
    /** 按缺哪个字段分别计数（一条可以同时缺多个） */
    byField: {
        type: number;
        status: number;
        authority: number;
    };
    items: LintIncompleteEntry[];
}
export interface LintTagGroup {
    /** 忽略大小写后同形的标签（按出现次数降序） */
    variants: string[];
    total: number;
}
export interface LintTagSingleton {
    /** 只出现过一次的标签 */
    tag: string;
    /** 已有的近义标签（篇数 ≥ 2 的才算），按篇数降序、最多 2 条；空数组 = 没找到 */
    suggest: TagHit[];
}
export interface LintTagBucket {
    /** 不同标签的总数 */
    total: number;
    /** false = 标签少于阈值，不做卫生检查（小库的噪音没有价值） */
    reported: boolean;
    caseVariants: {
        total: number;
        items: LintTagGroup[];
    };
    singletons: {
        total: number;
        items: LintTagSingleton[];
    };
}
export interface LintTemplateBucket {
    /** 根目录是否有 AGENTS.md */
    present: boolean;
    /** 0 = 没有版本标记（旧模板 / 手写） */
    version: number;
    current: number;
    /** true = 有 AGENTS.md，但版本不是当前模板，或标记与正文不符 */
    stale: boolean;
    /**
     * true = 标记写着当前版本，但正文仍含旧版内容（疑似只改了版本号）。
     * 此时 `stale` 也为 true，且给 `currentText`，让 agent 有东西可合并。
     */
    mismatch?: boolean;
    /** `mismatch` 的人读原因（缺了什么 / 还留着什么） */
    mismatchDetail?: string;
    /**
     * `version < current`（旧版 / 无标记）或 `mismatch` 时给出当前结构对应的模板全文。
     *
     * 为什么塞进结果：插件装进 DSH 后，docs 在 profile 的 node_modules 里，agent 的 Read 未必够得着
     * （工作区外的读会被策略拦掉），而旧通知里的相对路径会逼它先搜几次。模板全文跟着工具结果走，
     * 模型一次就能拿到要合并的内容，不依赖任何文件路径。
     *
     * `version > current` 时不给：那说明用户升过更新的插件（或手写了更高标记），这时插件才是旧的那个，
     * 把当前版本的模板递过去等于让 agent 把规则改回去。
     */
    currentText?: string;
    /**
     * WORKFLOW.md 的版本核对：与 AGENTS.md 分开算（一份文件一个号）。
     * 缺文件 = 未启用（flat 不写这一页），不报。只报告，不覆盖。
     */
    workflow: LintWorkflowBucket;
}
/**
 * WORKFLOW.md 的版本桶。`legacyMark` 表示首行还是 v12 及更早的共用标记
 * `<!-- zdiary-template: vN -->` —— 那时两份文件共用一个号，只升 AGENTS 的人不会想到动它。
 */
export interface LintWorkflowBucket {
    present: boolean;
    /** 0 = 没有新版标记（含旧共用标记） */
    version: number;
    current: number;
    stale: boolean;
    /** true = 首行是旧的 `zdiary-template` 标记 */
    legacyMark?: boolean;
    /** 标记与正文不符的人读原因 */
    detail?: string;
    /** stale 且版本不比插件新时给当前模板全文（agent 读不到包内 docs，只能跟着结果走） */
    currentText?: string;
}
/** 人格体检（missing / old / newer / mismatch / placeholder） */
export interface LintPersonaIssue {
    file: 'PERSONA.md';
    kind: 'missing' | 'old' | 'newer' | 'mismatch' | 'placeholder';
    /** 人读说明（old / newer 带当前 / 盘上版本；mismatch 带不符原因；placeholder 带占位符清单） */
    detail: string;
}
export interface LintPersonaBucket {
    total: number;
    items: LintPersonaIssue[];
}
/** 时间轴问题：只报告，不自动修 */
export interface LintTimelineEntry {
    /** 日记（笔记本相对路径） */
    path: string;
    /** 这一篇的问题（每篇最多 50 条） */
    issues: TimelineIssue[];
}
export interface LintTimelineBucket {
    /** 窗口内实际读到并检查的日记篇数 */
    scanned: number;
    /** 没检查到的篇数（过大 / 读不出来 / 日期取不到）：不静默，输出里点名 */
    skipped: number;
    /** 有问题的日记篇数 */
    notes: number;
    /** 问题总数：全量累计；items 的截断（前 50 篇、每篇前 50 条）不影响这里 */
    total: number;
    /** 全量分类计数：四项相加恒等于 total（items 被截断时也不会对不上） */
    counts: Record<TimelineIssueKind, number>;
    items: LintTimelineEntry[];
}
/** 时间轴只扫最近多少天：一年日记会报几百条旧问题，把今天的问题挤出 50 条上限 */
export declare const TIMELINE_WINDOW_DAYS = 90;
/** 空模板小节：模板的内容槽空着，而正文写在了别的二级小节里（只报告，不改写） */
export interface LintEmptySectionIssue {
    /** 空着的模板小节标题（Content / Key claims / Quotes） */
    heading: string;
    /** 原文行号（1 起） */
    line: number;
}
export interface LintEmptySectionEntry {
    /** 笔记（笔记本相对路径） */
    path: string;
    title: string;
    empty: LintEmptySectionIssue[];
}
export interface LintEmptySectionBucket {
    /** 实际读到并检查的非日记篇数 */
    scanned: number;
    /** 没读到的篇数（文件过大 / 读不出来）：不静默，文案里点名 */
    skipped: number;
    /** 有空内容槽的篇数 */
    notes: number;
    /** 空内容槽总数（全量累计；items 的截断不影响这里） */
    total: number;
    /** items 是否被截断（前 MAX_ITEMS 篇） */
    truncated: boolean;
    items: LintEmptySectionEntry[];
}
/**
 * 正文重复标签：整段只有 `#tag`，而 frontmatter 的 `tags` 已经覆盖了它们。
 *
 * 两份真相的代价：只改 frontmatter 不会让旧标签失效（zk 取并集），正文却还显示着它；
 * agent 读一篇会看到两处标签，容易只改一处。`zk-kit tidy --fix` 收掉，这里只报告。
 */
export interface LintBodyTagEntry {
    path: string;
    title: string;
    /** 可整段删的纯标签段数 */
    paragraphs: number;
    /** 这些段里的标签（去重、保序） */
    tags: string[];
}
export interface LintBodyTagDrift {
    path: string;
    title: string;
    /** 正文写了、frontmatter 没有的标签：删了会丢、并集会复活旧词，只能人裁 */
    tags: string[];
}
export interface LintBodyTagBucket {
    /** 实际读到并检查的非日记篇数 */
    scanned: number;
    /** 没读到的篇数（文件过大 / 读不出来）：不静默，文案里点名 */
    skipped: number;
    /** 可自动收的篇数（正文标签 ⊆ frontmatter tags） */
    notes: number;
    /** 可自动收的标签段总数 */
    paragraphs: number;
    /** 人裁的篇数（正文标签不在 frontmatter） */
    driftNotes: number;
    /** items 是否被截断（前 MAX_ITEMS 篇） */
    truncated: boolean;
    items: LintBodyTagEntry[];
    drift: LintBodyTagDrift[];
}
/** 超过这个大小不读（同 TIMELINE_MAX_BYTES：巡检不该把一个大文件拉进内存） */
export declare const EMPTY_SECTION_MAX_BYTES: number;
/** 超过这个大小的日记不读（doctor / lint 不该把 2 GiB 的日志拉进内存）：跳过并计入 skipped */
export declare const TIMELINE_MAX_BYTES: number;
/**
 * `INDEX.md` 的规模行漂移：只核对人手写的那一行，**不生成索引**。
 *
 * 为什么必要：根目录的 `INDEX.md` 自称「150 篇 / 最后更新 11-12」，实际 231 篇 —— 谁都没报，
 * 因为 `indexHint` 只在「没有这个文件」时才响。手工维护的索引不会因为存在就正确。
 * 只比对两个数（非日记篇数、最后更新日期），改不改那行仍归人。
 */
export interface LintIndexBucket {
    present: boolean;
    /** 规模行里自称的非日记篇数；没有规模行 / 写法不认识 = 不给这个键（不写 null：宿主按无损 JSON 校验） */
    claimedNotes?: number;
    /** 「最后更新」的日期（YYYY-MM-DD）；没有就不给这个键 */
    claimedDate?: string;
    /** 实际非日记篇数（与 `indexHint` 同口径） */
    actualNotes: number;
    /** claimedDate 距今天数；没有日期就不给这个键 */
    ageDays?: number;
    /** 判据：篇数偏差 > max(5, 10%) 或 ageDays > 14（有日期才判） */
    drifted: boolean;
}
export interface LintOptions {
    /** 多少天没修改算陈旧（默认 90） */
    staleDays?: number;
    /** 只报 Links 小节的单向链接；正文引用只计数（默认 false = 全报） */
    linksOnly?: boolean;
    /** 单向链接清单上限（默认 MAX_ITEMS=50，1–500）；total 始终是全量 */
    oneWayMax?: number;
    /** 连出处链（concept ↔ source）一起列（默认 false：只计数） */
    includeProvenance?: boolean;
    /**
     * 覆盖配置里的 `graphBudgetNotes`（默认 2000）。超过就改成按篇反查。
     * 只给测试用：把它压到 0 就能在小库上跑大库的那条路径。
     */
    graphBudget?: number;
    /** 测试用；默认 now */
    now?: Date;
}
export interface LintResult {
    notebook: string;
    /** 参与巡检的笔记数（已排除 raw / archive / meta 文件） */
    notes: number;
    /** 稳定 ID：缺 `id` 的非日记笔记数，只读计数，不回填 */
    missingId: number;
    /**
     * true = 笔记扫描触到上限，结果不完整：只会漏报，不会误报（别当成「只有这些问题」）。
     * 边截断是另一回事，见 `oneWayLinks.edgesTruncated`。
     */
    truncated: boolean;
    /** 三态写法：complete / partial（扫描触顶）/ unknown（扫描结果无法解析） */
    completeness: Completeness;
    /** 本次扫描上限（MAX_SCAN）；页面用它解释「为什么只统计了这么多」 */
    scanLimit: number;
    staleDays: number;
    /** zk 解析不了 frontmatter 的笔记：它们不在索引里，下面各桶都统计不到 */
    parseErrors: LintParseBucket;
    orphans: LintBucket;
    brokenLinks: LintBucket;
    stale: LintStaleBucket;
    tagless: LintBucket;
    /** S 链 X、X 不回链，且 S 不是日记（日记天然是出边，不算没接上）；items 是 X，from 是 S */
    oneWayLinks: LintOneWayBucket;
    duplicateTitles: LintDuplicateBucket;
    /** 标题只差一两个字（疑似同一结论写了两遍）：只报告，合并由人裁决 */
    similarTitles: LintSimilarBucket;
    /** 记忆层体检：MEMORY.md / USER.md 里的 `[[来源]]` 是否还指向活笔记 */
    memoryLinks: LintMemoryBucket;
    /** frontmatter 缺 type / status / authority 的笔记（只报告，不替人补） */
    incomplete: LintIncompleteBucket;
    /** 标签卫生：大小写变体与单例（总数 ≥ 30 才报） */
    tags: LintTagBucket;
    /** 根目录 AGENTS.md 是不是当前版本的模板（只报告，不覆盖） */
    template: LintTemplateBucket;
    /** 人格层体检：PERSONA.md 缺失 / 旧版 / 未填占位符（只报告） */
    persona: LintPersonaBucket;
    /** 日记时间轴：最近 90 天的空块 / 倒序 / 格式 / 位置问题（只报告，页面警告不受此窗口限制） */
    timeline: LintTimelineBucket;
    /**
     * 空模板小节：`## Content` / `## Key claims` / `## Quotes` 空着，正文写在了别的 `##` 小节里。
     * 日记不查（`## Observations` / `## Loose ends` 空着是 layered 版式）。只报告，不改写。
     */
    emptySections: LintEmptySectionBucket;
    /**
     * 正文重复标签：整段只有 `#tag`、frontmatter 已覆盖。只报告；`zk-kit tidy --fix` 收掉。
     * 没有 `tags` 格的 flat 笔记不进来：正文标签在那边是唯一的索引来源。
     */
    bodyTags: LintBodyTagBucket;
    /**
     * 非日记笔记已到 150 篇、根目录却没有 INDEX.md：只是提示，不生成静态索引。
     * 实时分布看 zk_stats（byDir / byTag），静态索引会过期、还要决定谁负责更新。
     * 日记不计入：它按天自动增长，一年就能把任何库顶到 150 篇，可知识量并没有涨。
     */
    indexHint: boolean;
    /** `INDEX.md` 的规模行漂移核对（只核对，不生成、不改写） */
    index: LintIndexBucket;
    /**
     * 「索引可能落后」的提示（R6）：工具写入会在下一次检索前自动补索引，
     * 这里只报「补不上 / 外部编辑」两种残留情况；空串 = 没有提示。只读，不自动重建。
     */
    indexLag: string;
}
/** 标题归一化与链接解析在 `lib/wikilink.ts`（dream 也用同一套）；这里保留导出，免得调用方跟着搬 */
export { normalizeTitle };
/** 同一标题出现在多篇里（slug 命名下不同目录可以同名，检索时容易挑错） */
export declare function duplicateTitles(notes: NoteRecord[], max?: number): LintDuplicateBucket;
/**
 * 疑似重复标题：精确查重只能挡住手滑 —— 中文改两个字就绕过去了。
 *
 * 纯机械：NFKC + 去标点后按字符二元组算 Jaccard ≥ 0.6，或短串（≥ 6 字）被长串包含。
 * 只在**同目录**内比较（不同目录的同名本来允许）；全等标题留给 duplicateTitles，这里不重复报。
 * 只报告：`zk_new` 不用它拦人，误报会挡住正常写作。
 *
 * 日记不进来（由调用方按 `isDaily` 过滤）：标题就是日期，`2026-10-01` 与 `2026-10-02`
 * 的二元组 Jaccard 是 0.86 —— 一年日记会吐出上千组「疑似重复」，真问题全被淹掉。
 * 纯数字标题（日期 / 编号）同样跳过：那是「按天 / 按号」的记录，不是同一个结论写了两遍。
 */
export declare function similarTitles(notes: NoteRecord[], scanTruncated: boolean, max?: number): LintSimilarBucket;
export interface MemoryIssueOptions {
    /** 失效链接最多回几条（默认 MAX_ITEMS） */
    max?: number;
    /** 多少天没复核算陈旧（默认 90；与笔记陈旧同一套阈值） */
    staleDays?: number;
    /** 测试用；默认 now */
    now?: Date;
    /** 笔记扫描的完整度：不完整时未解析的目标不报「断链」 */
    completeness?: Completeness;
}
/**
 * 记忆层体检：MEMORY.md / USER.md 里的 `[[来源]]` 是否还指向活笔记。
 *
 * 为什么必须有这一项：supersede 只重写 `zk graph` 里的入链，而 meta 文件被 `excludedNames`
 * 排除在图外 —— MEMORY.md 里的链接不会跟着搬，broken-links 也看不见它。记忆说 X、库里 X 已废弃，
 * 这是记忆层与事实层脱节最典型的一种。
 *
 * 纯机械解析：路径优先（原路径 → 加 .md → archive/ 下同名），退而按标题/文件名匹配**活笔记**；
 * 归档标题不反查 —— 归档默认不进检索，这里再造一套索引就成了第二真相。「语义重复」也不查。
 */
export declare function memoryLinkIssues(cfg: Config, notes: NoteRecord[], opts?: MemoryIssueOptions): LintMemoryBucket;
/**
 * 一行「记忆链接」摘要：`zk-kit lint` 与 `zk_lint` 共用，免得两处各写一遍文案、
 * 下次改措辞只改到一半。返回 null = 这个库还没启用记忆层（files = 0），不占一行。
 */
export declare function formatMemoryLinks(bucket: LintMemoryBucket): string | null;
/** 时间轴一行文案：zk_lint / zk-kit lint 共用；没有问题时返回空串，不占行 */
export declare function formatTimeline(bucket: LintTimelineBucket): string;
/**
 * 单向链接一行文案：`zk_lint` 与 `zk-kit lint` 共用（两边各写一遍就会改到一半）。
 * 清单被 `oneWayMax` 截断时点名「加参数看全」——否则就是 11-15 那次「手抄到库外文件」。
 */
export declare function formatOneWay(bucket: LintOneWayBucket, maxShown?: number): string;
/**
 * 三个后加的桶（缺字段 / 标签卫生 / 模板版本）的文案，同样只写一份：
 * `zk-kit lint` 与 `zk_lint` 各写一遍就会改到一半。返回空数组 = 这一库三项都没问题，不占行。
 */
export declare function formatLintExtras(r: Pick<LintResult, 'incomplete' | 'tags' | 'template' | 'persona' | 'similarTitles' | 'timeline' | 'indexHint' | 'missingId'> & {
    emptySections?: LintEmptySectionBucket;
    bodyTags?: LintBodyTagBucket;
    index?: LintIndexBucket;
}): string[];
/**
 * 单向链接的目标：存在 S→X，但 X 没有回链 S（zk `--missing-backlink` 的原义）。
 * 不用 zk 的过滤器，因为它没法排除「来源是日记」的边 —— 日记按天写、天然是一串出边，
 * 要求每篇被提过的笔记回链日记只会让这个桶常年清零不了，跟「笔记没接上」是两回事。
 * 返回 X 和它的来源 S；指向索引外笔记的边直接丢掉（不做 cwd 兜底解析）。
 * 同一对 S→X 写多次只算一条边；snippetStart 留给调用方判断写在正文还是 Links 小节。
 */
export interface OneWayLink {
    /** 目标笔记（笔记本相对路径） */
    target: string;
    /** 没回链的来源；每个来源一条，snippetStarts 是它在源文件里的字节偏移 */
    from: Array<{
        path: string;
        snippetStarts: number[];
    }>;
}
export declare function oneWayLinks(edges: GraphEdge[], notes: NoteRecord[], skipSource: (path: string) => boolean): OneWayLink[];
/**
 * frontmatter 缺字段：`toRecord` 把缺失的 status / type / authority 一律落成空串，
 * 于是「没写 authority」=「authority 正常」—— dream 的 informal 门对它们静默失效。
 * 索引里区分不出「没写」与「空值」，只能逐篇读 frontmatter；代价是 O(n) 次读盘，
 * 护栏是只读 live 且非日记，扫描触到上限时置 truncated。
 *
 * 只在 layered 下检查：flat 的笔记本来就不写这三个字段（没有 group / 模板），
 * 对它报这一桶等于把整个库标红，那就不是「可发现的状态」而是噪音。
 */
export declare function incompleteFrontmatter(cfg: Config, notes: NoteRecord[], skip: (rel: string) => boolean, scanTruncated: boolean, max?: number): LintIncompleteBucket;
/**
 * 标签卫生：标签是中文召回的补丁，补丁自己的卫生没人看。
 * 大小写变体纯机械可判（`#Agent` / `#agent`），单例标签是「写了一次就再没出现」的那批。
 * 只报告，不合并 —— 在别的库里它们可能就是两个概念，裁决留给人。
 */
export declare function tagHygiene(notes: NoteRecord[], max?: number): LintTagBucket;
/**
 * 人格体检：缺文件 = 未启用（不算错，但要让 zk_lint 可见）；
 * 旧版 = 标记比当前模板旧；比插件新 = 插件才是旧的那个，别改文件去配；
 * 标记与内容不符 = 标记已是当前版本，正文还留着旧版内容（只改了首行数字）；
 * 占位符 = 模板里的 {{...}} 还没填（“未填”是机械可发现的“未启用一半”状态）。
 * 全部只报告，不覆盖 —— 人格允许人改。
 */
export declare function personaStatus(cfg: Config): LintPersonaBucket;
/**
 * `INDEX.md` 规模行核对（纯解析，不跑 zk）：`规模：N 篇非日记` 与 `最后更新 YYYY-MM-DD`。
 * 判据写死在这儿：偏差 > max(5, 10% 实际) 或日期 > 14 天 —— 与 `staleDays` 无关，
 * 那是「笔记多久没改」，这是「索引多久没跟」。
 */
export declare function indexStatus(cfg: Config, nonDaily: NoteRecord[], now?: Date): LintIndexBucket;
/**
 * 模板版本：模板是行为约定，不是静态文档 —— 它每轮注入，写错一句就是每轮都在执行错规则。
 * 但模板允许用户改，不能自动覆盖；版本标记把「过期」变成可发现状态，只报告。
 *
 * 标记等于当前版本时再查正文哨兵：只把首行数字改成 vN、正文还是旧版，
 * 会让 lint 误以为已经合并完 —— 这种情况仍报，并给出当前模板全文。
 */
export declare function templateStatus(cfg: Config): LintTemplateBucket;
/**
 * WORKFLOW.md 的版本核对：与 AGENTS 分开（独立标记、独立哨兵）。
 *
 * 为什么必须分开查：v12 及更早的 WORKFLOW.md 首行与 AGENTS 共用 `zdiary-template: vN`，
 * 而 lint 只读 AGENTS.md —— 真库里出现过「AGENTS 已升 v12、WORKFLOW 还写着 v11」而完全无人报。
 * 缺文件不报：flat 库初始化就不写这一页。
 */
export declare function workflowStatus(cfg: Config): LintWorkflowBucket;
/**
 * 空模板小节：`## Content` / `## Key claims` / `## Quotes` 空着，而正文写在了别的 `##` 小节里。
 *
 * 判定在 `lib/sections.ts`（`zk_new` 建完收尾共用同一份），这里只负责读盘与计数。
 * 日记不查：layered 的 `## Observations` / `## Loose ends` 空着是版式。
 * 超过 `EMPTY_SECTION_MAX_BYTES` 或读不出来的文件不计入 `scanned` 而计入 `skipped` ——
 * 不把「没读」当成「没有」。
 */
export declare function emptySectionStatus(cfg: Config, notes: NoteRecord[], isDaily: (abs: string) => boolean, max?: number): LintEmptySectionBucket;
/**
 * 正文重复标签：读正文，找出 frontmatter 已覆盖的纯标签段。
 *
 * 与 `zk-kit tidy` 共用 `body-tags.ts` 的判据（否则体检与修复会各说各话）。
 * 日记不查：日记模板没有 `tags` 格，正文 hashtag 是自由写法；没有 `tags` 格的 flat 笔记也不查，
 * 那里的正文标签是 zk 唯一的索引来源，删了就是丢标签。
 */
export declare function bodyTagStatus(cfg: Config, notes: NoteRecord[], isDaily: (abs: string) => boolean, max?: number): LintBodyTagBucket;
/**
 * 最近 `TIMELINE_WINDOW_DAYS` 天的日记时间轴。
 *
 * 自己走 dailyDir 而不是复用 `allNotes`：doctor 也会调它，而 doctor 在没有 zk 时
 * 也要能给出这一行。按文件名 `YYYY-MM-DD` 判日期；不是这个形状（自定义模板）
 * 才退回文件创建时间 —— 与 dream 的 noteDate 口径一致。
 */
export declare function timelineStatus(cfg: Config, now?: Date, max?: number): LintTimelineBucket;
export declare function lintNotebook(cfg: Config, opts?: LintOptions, signal?: AbortSignal): Promise<LintResult>;
