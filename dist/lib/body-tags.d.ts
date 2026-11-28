export interface TagParagraph {
    /** 起始行（0 基，含 frontmatter 之后的行号） */
    start: number;
    /** 结束行（0 基，含） */
    end: number;
    tags: string[];
}
export interface TagCleanup {
    /** 正文里的纯标签段（按行号升序） */
    paragraphs: TagParagraph[];
    /** 正文标签（去重、保序） */
    tags: string[];
    /** frontmatter 已有的标签 */
    frontmatterTags: string[];
    /** 正文写了、frontmatter 没有的标签：删段会丢标签，并集又会复活旧词 —— 只能人裁 */
    drift: string[];
    /** true = frontmatter 已覆盖全部正文标签，删段不改变有效标签 */
    removable: boolean;
}
/**
 * 找正文里的纯标签段。
 *
 * 跳过三类位置：frontmatter、围栏代码块、以及正文第一行（无空格的 `#标题` 在 zk 眼里是
 * hashtag，但结构上它是 H1 —— 删掉等于删标题，宁可不碰）。
 * 连续多行标签算一段；空行分开的两行标签算两段（两段都删，空行一并收掉）。
 */
export declare function findTagParagraphs(content: string): TagParagraph[];
/**
 * 这篇笔记的正文标签能不能收：只有 frontmatter 有可解析的 `tags` 格才判定。
 *
 * `null` 有三种情况，含义都是「别动」：没有 `tags` 格（flat / 自定义模板，正文标签是
 * zk 唯一的索引来源）、`tags` 值不是 flow 列表（块式列表猜错一次就是写坏 frontmatter）、
 * 正文没有纯标签段。
 */
export declare function tagCleanup(content: string): TagCleanup | null;
/** 把标签并进 frontmatter 的 `tags` 格（保留已有顺序，新标签追加在后）；形状不认识时原样返回 */
export declare function mergeTagsIntoFrontmatter(content: string, tags: readonly string[]): string;
/**
 * 删掉指定的标签段，并收掉段后紧跟的空行（否则正文与 `## Links` 之间会留双空行）。
 * 只动这些行：其余行原样拼回，frontmatter 与围栏代码块不会被重排。
 */
export declare function stripTagParagraphs(content: string, paragraphs: readonly TagParagraph[]): string;
