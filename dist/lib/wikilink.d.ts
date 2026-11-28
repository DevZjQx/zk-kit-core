import type { Config } from '../config/store.ts';
import type { Completeness } from './zk.ts';
/** `[[路径]]` / `[[路径|别名]]` / `[[路径#小节]]` 都认，取路径部分 */
export declare const WIKI_LINK: RegExp;
/** 标题归一化：压空白 + 小写，不改字（中文不受影响，也不会把「A B」和「AB」当成同一个） */
export declare function normalizeTitle(title: string): string;
/**
 * 「同一篇」的身份键：有稳定 id 就只看 id，老笔记 / 日记退回 path。
 * 改名 / 移动 / 重建索引不会改 frontmatter 里的 id，所以这个键不随检索地址漂移。
 */
export declare function noteKey(note: {
    id?: string;
    path: string;
}): string;
/** 活笔记的索引：标题与文件名 → 路径，稳定 id → 路径 */
export interface WikiIndex {
    byTitle: Map<string, string>;
    byId: Map<string, string>;
}
export declare function wikiIndex(notes: Array<{
    title: string;
    path: string;
    id?: string;
}>): WikiIndex;
export type WikiStatus = 'live' | 'archived' | 'missing' | 'unknown';
export interface WikiResolution {
    status: WikiStatus;
    /** 笔记本相对路径；未解析到路径时为空串 */
    path: string;
    /**
     * true = 链接本身就写在 `archive/` 下（有意引用旧结论，supersede 重写入链就是这个形状）。
     * 只有「链接还停在旧路径、文件已经搬走」才算漂移 —— 两者都是 archived，但一个要报、一个不报。
     */
    explicit: boolean;
}
/** 把一个 `[[目标]]` 落到具体文件上：活笔记 / 已归档（含手工 status）/ 不存在 / 未能确认 */
export declare function resolveWikiTarget(cfg: Config, target: string, index?: WikiIndex, completeness?: Completeness): WikiResolution;
