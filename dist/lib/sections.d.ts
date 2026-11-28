/** 模板里装正文 / 论断 / 摘录的二级小节（英文模板标题，小写比较） */
export declare const TEMPLATE_CONTENT_SLOTS: readonly string[];
export interface EmptyTemplateSlot {
    /** 原文里的标题文本（不含 #） */
    heading: string;
    /** 原文行号（1 起；frontmatter / 围栏代码同样占行） */
    line: number;
}
/**
 * 找出空着的内容槽；没有（或没有「正文写到了别处」这个前提）就给空数组。
 * 纯函数、只读文本：`zk_new` 建完收尾与 `zk_lint` 巡检共用同一份判定。
 */
export declare function emptyTemplateSlots(content: string): EmptyTemplateSlot[];
