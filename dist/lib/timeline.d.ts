export type TimelineIssueKind = 'empty' | 'order' | 'format' | 'placement';
export interface TimelineIssue {
    /** 文件原文行号（从 1 开始；frontmatter / 围栏代码同样占行） */
    line: number;
    kind: TimelineIssueKind;
    /** 原始标题文本（不带 #） */
    title: string;
    /** 人读原因 */
    detail: string;
}
export type TimelineStructure = 'auto' | 'layered' | 'flat';
/**
 * 时间轴问题清单（最多 `max` 条）。
 *
 * 判据：合法时间标题才参与倒序 / 空块；格式错的标题只报 format，不参与排序，
 * 免得把「11:5x」既算格式错又算倒序。同一分钟相邻不报重复。
 */
export declare function timelineIssues(body: string, structure?: TimelineStructure, max?: number): TimelineIssue[];
/** 四类计数；页面与 lint 的汇总共用一份口径 */
export declare function timelineCounts(issues: TimelineIssue[]): Record<TimelineIssueKind, number>;
/** `时间轴：12 处（空块 5 · 倒序 2 · 格式 1 · 位置 4）`；没有问题时返回空串 */
export declare function timelineSummary(issues: TimelineIssue[], subject?: string): string;
