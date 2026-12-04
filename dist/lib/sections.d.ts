/** 模板里装正文 / 论断 / 摘录的二级小节（英文模板标题，小写比较） */
export declare const TEMPLATE_CONTENT_SLOTS: readonly string[];
export interface EmptyTemplateSlot {
    /** 原文里的标题文本（不含 #） */
    heading: string;
    /** 原文行号（1 起；frontmatter / 围栏代码同样占行） */
    line: number;
}
export interface MergeTemplateSlotsResult {
    text: string;
    /** 正文里重复出现、被并进模板槽的标题（第一次出现之后的那些） */
    merged: string[];
    /** 内容搬走后仍然空着、被删掉的模板内容槽标题 */
    dropped: string[];
}
/** 一篇笔记的二级小节标题（按出现顺序，围栏与注释里的不算）。给人看「这篇实际写了什么」。 */
export declare function sectionHeadings(content: string): string[];
/**
 * 找出空着的内容槽；没有（或没有「正文写到了别处」这个前提）就给空数组。
 * 纯函数、只读文本：`zk_new` 建完收尾与 `zk_lint` 巡检共用同一份判定。
 */
export declare function emptyTemplateSlots(content: string): EmptyTemplateSlot[];
/**
 * 把正文自己写的那份模板小节合进模板槽：`## Summary` / `## Content` / `## Key claims` / `## Quotes` /
 * `## Links` 重复出现时，后出现的那份内容搬进第一次出现的位置，重复标题删掉；`## Links` 按行去重。
 *
 * 搬完仍空着的内容槽（Content / Key claims / Quotes）在「正文另有内容」时整节删掉 ——
 * 留着就是模板的排版噪声，`emptyTemplateSlots` 也会一直报它。判断复用同一份 `emptyTemplateSlots`。
 *
 * 幂等：合并过的文本再跑一次不再变化。围栏 / 注释里的 `##` 不算标题。
 */
export declare function mergeTemplateSlots(content: string): MergeTemplateSlotsResult;
