/**
 * 极简 frontmatter 编辑器：只认 `key: value` 标量行。
 *
 * 为什么自己写而不引 YAML 库：
 *   · 只需要改 `status` / `superseded-by` 这类标量，别的行（`tags: []`、`title: 带: 冒号`）必须原样保留；
 *   · 反序列化再序列化会把用户的注释、引号风格、字段顺序全部重排，一次 supersede 就变成全文件 diff。
 * 所以这里只做「按行替换 / 追加」，没见过的语法一律不碰。
 */
export interface FrontmatterFields {
    [key: string]: string;
}
/** 解析头部 frontmatter；没有就是空对象（body 为原文） */
export declare function parseFrontmatter(content: string): {
    fields: FrontmatterFields;
    body: string;
};
/**
 * 设置若干标量字段：已有的同名行就地替换，缺的追加在结尾分隔符之前；
 * 值为 `undefined` 表示「删掉这个字段」。没有 frontmatter 就以最小块新建。
 */
export declare function setFrontmatter(content: string, patch: Record<string, string | undefined>): string;
/**
 * 解析 / 生成 YAML flow 列表（只用于 `tags`）：`[]`、`[a, b]`、`["a, b", c]`。
 *
 * 为什么只认 flow 形式：模板里写的就是 `tags: []`，工具只需在那一格上做并集；
 * 块式列表（`tags:` 换行 + `- a`）有缩进与续行两种写法，猜错一次就是整份 frontmatter 被改坏 ——
 * 遇到不认识的形状返回 null，调用方退回正文 hashtag 行，一个字都不碰。
 */
export declare function parseFlowList(raw: string): string[] | null;
/** `[a, b]`：值里没有引号需求时与手写风格一致 */
export declare function formatFlowList(values: readonly string[]): string;
/**
 * 标签落点（一份真相）：模板有 frontmatter `tags` 格就并进那一格，并撤掉建笔记时追加的正文 hashtag 行；
 * 没有这一格（flat 的模板 / 自定义模板）或形状不认识时，保留正文行 —— 那是 zk 唯一能索引到的地方。
 *
 * `appendedLine` 是建笔记时**我们自己**追加的那一行（`#a #b`），不是用户写的：
 * 只撤这一行，正文里原有的标签行一个字都不动。
 */
export declare function placeTags(content: string, tags: readonly string[], appendedLine: string | null): string;
