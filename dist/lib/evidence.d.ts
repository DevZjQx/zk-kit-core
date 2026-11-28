/** 单个来源最多几条原话 / 地址 / 下一跳链接 */
export declare const MAX_EVIDENCE_QUOTES = 3;
export declare const MAX_EVIDENCE_URLS = 3;
export declare const MAX_EVIDENCE_LINKS = 3;
/** 单条结论最多读几篇来源笔记（第一跳 + 出处里再走一跳） */
export declare const MAX_EVIDENCE_SOURCES = 4;
/** 单条结论最多追几条 `[[链接]]` */
export declare const MAX_EVIDENCE_TARGETS = 6;
/** 一次做梦最多回几条结论（MEMORY.md 本身受预算约束，这里只兜底） */
export declare const MAX_EVIDENCE_ENTRIES = 20;
export interface NoteEvidence {
    /** 出处小节里的原话行（去掉列表符号、压空白），最多 MAX_EVIDENCE_QUOTES 条 */
    quotes: string[];
    /** 出处小节里的 http(s) 地址，最多 MAX_EVIDENCE_URLS 条 */
    urls: string[];
    /** 出处小节里的 `[[链接]]` 目标原文，最多 MAX_EVIDENCE_LINKS 条 —— 再走一跳就到原始材料 */
    links: string[];
}
/**
 * 从一篇笔记里抽「出处 / 引文」小节的内容。
 *
 * 只读正文（frontmatter 与围栏代码块都不算）；多个同名小节合并，遇到下一个标题就结束。
 * 不判断这段是不是真的原话、也不判断它对不对 —— 那是人和 agent 的事。
 */
export declare function noteEvidenceOf(content: string): NoteEvidence;
