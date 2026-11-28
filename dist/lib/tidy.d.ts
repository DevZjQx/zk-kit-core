import type { Config } from '../config/store.ts';
export interface TidyTagNote {
    path: string;
    title: string;
    /** 可删的纯标签段数 */
    paragraphs: number;
    /** 这些段里的标签（去重、保序） */
    tags: string[];
}
export interface TidyTagDrift {
    path: string;
    title: string;
    /** 正文写了、frontmatter 没有的标签 */
    tags: string[];
}
export interface TidyTagsResult {
    /** true = 只报了计划，没有改文件 */
    dryRun: boolean;
    /** 这次扫过并读过盘的笔记数 */
    scanned: number;
    /** true = 笔记数触到扫描上限，结果不完整（只会漏收，不会误收） */
    truncated: boolean;
    /** 没读的篇数（文件过大 / 读不出来）：不静默，输出里点名 */
    skipped: number;
    /** 可收的篇数 */
    notes: number;
    /** 可收的标签段总数 */
    paragraphs: number;
    /** 实际写盘的篇数（dryRun 时恒为 0） */
    changed: number;
    items: TidyTagNote[];
    /** 人裁：正文标签不在 frontmatter（不自动改） */
    drift: TidyTagDrift[];
}
/**
 * 扫全库并按判据收标签段。幂等：清过的笔记下一次不再出现。
 *
 * 扫的是 zk 索引里的活笔记（`scanNotes` 已排除 raw / archive / meta），再按 dailyDir 跳过日记：
 * 日记模板没有 `tags` 格，正文 hashtag 在日记里是自由写法，不是要收的债。
 */
export declare function tidyTags(cfg: Config, opts?: {
    dryRun?: boolean;
}, signal?: AbortSignal): Promise<TidyTagsResult>;
