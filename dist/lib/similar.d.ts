/** 标题的比较形态：key + 二元组 + 码点数 */
export interface SimilarKey {
    key: string;
    grams: Set<string>;
    size: number;
}
/**
 * 可比较的标题；空标题与纯数字（日期 / 编号）返回 null。
 * 纯数字标题的相似度只反映「数字挨着」，不反映重复结论 —— 一年日记会吐出上千组误报。
 */
export declare function similarKeyOf(title: string): SimilarKey | null;
/**
 * 两个标题的相似度（两位小数）；不相似返回 null。
 * 「短串被长串包含」命中时按下限 0.6 记 —— 否则 0.5 的分数会让「已经报了」看起来自相矛盾。
 */
export declare function similarScore(a: SimilarKey, b: SimilarKey): number | null;
/** 写路径返回的一条相似候选 */
export interface SimilarCandidate {
    title: string;
    /** 笔记本相对路径 */
    path: string;
    /** 相似度（两位小数，≥ 0.6） */
    score: number;
}
/**
 * 写路径查重（P2）：同一目录里与 title 相似的已有标题，最多 max 条，分数降序。
 *
 * 只提示、不阻断：误报会挡住正常写作，是否合并仍是人的判断。
 * 归一化后全等的交给 duplicateTitles / createNote 的硬查重，这里不重复报。
 * 归档由调用方先滤掉 —— 这里不认识 Config，也不该自己判断哪些路径算归档。
 */
export declare function similarCandidates(notes: ReadonlyArray<{
    title: string;
    path: string;
}>, title: string, dir: string, max?: number): SimilarCandidate[];
/**
 * 标签近义：写路径提示（`zk_new`）与周审「单例标签」共用同一份判定。
 *
 * 为什么不能直接复用标题那套：标题相似度的下限是 4 码点（避开「RAG / RAG 2」这种噪声），
 * 而标签本来就短（`版本` / `记忆` 是 2 码点）；拿 4 码点去卡，等于把最该并的那批全放过。
 *
 * 只判三种**确定可判**的形态，不做词形还原、不做跨语言、不猜语义：
 *   · 只差大小写（`Agent` / `agent`）；
 *   · 短串被长串包含，短串 ≥ 2 码点（`版本` ⊂ `版本管理`、`记忆` ⊂ `AI记忆`）；
 *   · 字符二元组 Jaccard ≥ 0.6，两串都 ≥ 2 码点（`编排` / `编排器` 之外的近似写法）。
 */
export interface TagHit {
    tag: string;
    /** 库里有多少篇用了它 */
    count: number;
    /** case = 只差大小写（同一件事的两种写法）；similar = 包含或字符相近 */
    kind: 'case' | 'similar';
}
/**
 * 与 `tag` 近义的已有标签，最多 `max` 条：大小写变体优先，其次按使用篇数降序。
 * `inventory` 由调用方给（写路径用建笔记前的全库快照，lint 用频次表），这里不读盘。
 */
export declare function similarTags(tag: string, inventory: Iterable<{
    tag: string;
    count: number;
}>, max?: number): TagHit[];
