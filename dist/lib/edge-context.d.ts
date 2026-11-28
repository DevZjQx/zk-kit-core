export interface LinkContext {
    /** 最近的上层小节标题（`##` / `###`，已去掉井号）；没有就是空串 */
    section: string;
    /** 链接所在行（压空白、截到 MAX_LINE） */
    line: string;
}
export interface LinkTarget {
    id?: string;
    title: string;
    path: string;
}
/**
 * 在 `markdown` 里找到「指向 target」的那一行。`sourcePath` 是 `markdown` 所属笔记的相对路径
 * （用来解析 Markdown 链接的相对目标）。
 *
 * 找不到返回 null —— 链接可能写成纯文本、也可能被重写过，这两种情况都不该编一行出来。
 */
export declare function linkContextOf(markdown: string, target: LinkTarget, sourcePath: string): LinkContext | null;
