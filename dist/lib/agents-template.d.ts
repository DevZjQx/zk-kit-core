/**
 * 根目录 AGENTS.md 模板：初始化时写进 vault，已存在就不碰。
 *
 * 两份模板：layered 用 AGENTS_TEMPLATE（目录 / group / WORKFLOW 那些路径都存在），
 * flat 用 AGENTS_TEMPLATE_FLAT（只有 notes/ + 日记，不出现 raw / archive / WORKFLOW）。
 * flat 默认不写（0.1.0 的 vault 升级过来必须一个文件都不多），要的人显式 `zk-kit init --with-agents`
 * 或在设置页点「写入 AGENTS.md 模板」—— 否则默认安装既没有约定、也没有周节奏提醒。
 *
 * 为什么单独一个文件：它是「给人读的文档」，不是逻辑；放在这里也方便直接对照
 * docs/features/memory.md 的口径（记忆预算 / MEMORY 条目格式）。
 * 注意别让运行期消息只指向 docs/：插件发布后文档在 profile 的 node_modules 里，agent 够不着；
 * lint 的旧版提示直接带模板全文（见 lib/lint.ts 的 LintTemplateBucket.currentText）。
 *
 * 长度是设计约束：AGENTS.md 属于注入预算（默认 500 词，中文 2 字 = 1 词）且**永不截断**，
 * 模板自己吃掉过半预算，USER / MEMORY 就没位置了 —— 所以这里只留规则，不写教程。
 * 目标 ≤190 词（AGENTS_TEMPLATE 实测 157、AGENTS_TEMPLATE_FLAT 实测 82），单测里锁住。
 * 首行 `<!-- zdiary-template: vN -->` 是版本标记：lint 据此报告「老库的 AGENTS.md 是旧版」，
 * 只报告不覆盖（模板允许用户改）。
 */
/** 模板版本：改模板就 +1；lint 用它判断老库是否还在用旧模板（v12：检索策略交给工具接口，删掉模板里的中文检索口径） */
export declare const TEMPLATE_VERSION = 12;
/** 首行版本标记（实测 4 词）；不许带日期 —— 带日期的写法实测 6 词，白花 2 词 */
export declare const TEMPLATE_MARK = "<!-- zdiary-template: v12 -->";
/**
 * AGENTS.md 里的模板版本；没有标记返回 0。
 * 只读标记、不校验正文哨兵 —— 哨兵是 lint 的事，记忆页只要一眼可读的版本号。
 */
export declare function templateVersionOf(body: string): number;
/**
 * WORKFLOW.md 的模板版本：**独立**于 `TEMPLATE_VERSION`。
 *
 * 为什么独立：两份文件各改各的（AGENTS 注入、WORKFLOW 按需读），共用一个号时
 * 「AGENTS 升到 v12、WORKFLOW 内容一字未变」也会让 WORKFLOW 被标成旧版 —— 反过来，
 * 只升 AGENTS 的人不会想到还要动 WORKFLOW，旧号就永远留着。v12 及更早的 WORKFLOW.md
 * 首行用的是 `zdiary-template`，`workflowVersionOf` 对它返回 0（lint 报「旧标记」，不是「v0 模板」）。
 */
export declare const WORKFLOW_VERSION = 1;
export declare const WORKFLOW_MARK = "<!-- zdiary-workflow: v1 -->";
/** WORKFLOW.md 的版本；没有新标记返回 0（含 v12 及更早的共用标记） */
export declare function workflowVersionOf(body: string): number;
/** 旧版 WORKFLOW.md 首行：与 AGENTS 共用的标记（v12 及更早） */
export declare const WORKFLOW_LEGACY_MARK_RE: RegExp;
/**
 * WORKFLOW.md 当前版本的正文哨兵：标记已经是新版号、正文却还是旧版时抓出来。
 * 只挑「新版才有 / 旧版已删」的确定文本，不做语义判断。
 */
export declare const WORKFLOW_SENTINELS: Record<number, TemplateSentinels>;
/** 正文哨兵：标记写着当前版本时，正文必须满足的文本条件 */
export interface TemplateSentinels {
    /** 当前版本新增 / 保留的文本；缺一条 = 标记与内容不符 */
    required?: readonly string[];
    /** 当前版本删掉的文本；还留着 = 标记与内容不符 */
    forbidden?: readonly string[];
}
/**
 * 当前版本的正文哨兵：只查「标记已经是当前版本」的文件，用来发现
 * 「只把首行数字改成 vN、正文还是旧版」。
 */
export declare const TEMPLATE_SENTINELS: Record<number, TemplateSentinels>;
export declare const AGENTS_TEMPLATE = "<!-- zdiary-template: v12 -->\n\n# \u77E5\u8BC6\u5E93\u5DE5\u4F5C\u7EA6\u5B9A\n\n## \u76EE\u5F55\n\nraw/ \u53EA\u8BFB\u6750\u6599 \u00B7 notes/sources/ \u6765\u6E90\nnotes/{concepts,entities,patterns}/ \u539F\u5B50\u7B14\u8BB0 \u00B7 archive/ \u5E9F\u5F03\uFF08\u4E0D\u5220\uFF09\n\n## \u5199\u4E4B\u524D\n\n1. zk_query / zk_search \u67E5\u91CD\uFF0Czk_walk \u4E00\u8DF3\u3002\n2. \u4E00\u6761\u7B14\u8BB0\u4E00\u4EF6\u4E8B\uFF0C\u6807\u9898\u5373\u7ED3\u8BBA\uFF1B\u6587\u4EF6\u540D\u7528 zk_new \u7684 name\uFF088\u201314 \u5B57\uFF09\uFF1B\u6765\u6E90\u7ED9 type=source\u3001\u7ED3\u8BBA\u7ED9 type=concept\uFF08\u76EE\u5F55\u8DDF type \u8D70\uFF0C\u522B\u843D notes/ \u6839\uFF09\uFF0Czk_link \u76F8\u8FDE\u3002\n3. \u7ED3\u8BBA\u8FC7\u65F6\u7528 zk_supersede\uFF08\u9ED8\u8BA4\u9884\u6F14\uFF0C\u5E26 reason\uFF09\uFF1A\u4E0D\u5220\u6587\u4EF6\u3001\u4E0D\u6539\u65E7\u7ED3\u8BBA\u3002\n4. \u6539\u5DF2\u6709\u7B14\u8BB0\u524D\u8BFB WORKFLOW.md\uFF1A\u5148\u5217\u6E05\u5355\u7B49\u786E\u8BA4\uFF0C\u518D\u6309\u4E09\u5206\u7C7B\u52A8\u624B\u3002\n\n## \u6BCF\u5468\n\n\u6BCF\u5468\uFF1ADREAMS.md \u5199\u300C\u4E0A\u6B21\u505A\u68A6\uFF1AYYYY-MM-DD\u300D\uFF1B\u5230\u671F zk_lint \u2192 zk_dream \u2192 \u4EBA\u88C1\u51B3\u6539 MEMORY\u3002\nMEMORY.md \u6BCF\u6761\uFF1A\u7ED3\u8BBA\uFF08YYYY-MM-DD\uFF09[[\u6765\u6E90\u8DEF\u5F84]]\uFF0C\u5148 read \u6838\u5BF9\u6765\u6E90\uFF1B\u9000\u5F79\u5199 - [superseded YYYY-MM-DD] \u65E7\u7ED3\u8BBA \u2192 [[\u65B0\u7ED3\u8BBA]]\uFF0C\u884C\u4E0D\u5220\u3002\n\u65B0\u6761\u76EE\u5199\u9876\u90E8\uFF1B\u8D85\u9884\u7B97\u6309\u65E5\u671F\u4E22\u6700\u65E7\u7684\u4E00\u6761\u3002\n\u6539 MEMORY \u524D\u770B zk_context \u4F59\u91CF\uFF08WORKFLOW.md \u6709\u505A\u6CD5\uFF09\u3002\n";
/**
 * flat 结构用的模板：不出现 raw / archive / WORKFLOW.md 这些 flat 没有的路径。
 * 目标 ≤90 词 —— 它和服务端那份共用同一笔预算，而 flat 用户往往只是想要「有一个约定」。
 */
export declare const AGENTS_TEMPLATE_FLAT = "<!-- zdiary-template: v12 -->\n\n# \u77E5\u8BC6\u5E93\u5DE5\u4F5C\u7EA6\u5B9A\n\n## \u5199\u4E4B\u524D\n\n1. zk_search \u67E5\u91CD\uFF0Czk_walk \u4E00\u8DF3\u3002\n2. \u4E00\u7B14\u8BB0\u4E00\u4EF6\u4E8B\uFF0C\u6807\u9898\u5373\u7ED3\u8BBA\uFF1B\u6587\u4EF6\u540D 8\u201314 \u5B57\u3002\n3. \u7ED3\u8BBA\u8FC7\u65F6\u7528 zk_supersede\uFF08\u9ED8\u8BA4\u9884\u6F14\uFF0C\u5E26 reason\uFF09\u3002\n\n## \u6BCF\u5468\n\nDREAMS.md \u5199\u300C\u4E0A\u6B21\u505A\u68A6\uFF1AYYYY-MM-DD\u300D\uFF1B\u5230\u671F zk_lint \u2192 zk_dream \u2192 \u4EBA\u88C1\u51B3\u6539 MEMORY\u3002\nMEMORY.md \u6BCF\u6761\uFF1A\u7ED3\u8BBA\uFF08YYYY-MM-DD\uFF09[[\u6765\u6E90\u8DEF\u5F84]]\uFF0C\u5148 read \u6838\u5BF9\u6765\u6E90\uFF1B\u9000\u5F79\u5199 - [superseded] \u65E7\u7ED3\u8BBA \u2192 [[\u65B0\u7ED3\u8BBA]]\u3002\n\u6539 MEMORY \u524D\u770B zk_context \u4F59\u91CF\u3002\n";
/**
 * 根目录 WORKFLOW.md：只在「要动已有笔记」时才需要读，所以不注入、不计预算。
 * 放进注入的话，AGENTS.md 一膨胀就会挤掉 MEMORY —— 这些规则低频但重要，适合按需读。
 */
export declare const WORKFLOW_TEMPLATE = "<!-- zdiary-workflow: v1 -->\n\n# \u6539\u7B14\u8BB0\u7684\u5DE5\u4F5C\u6D41\uFF08\u6309\u9700\u8BFB\uFF09\n\n> \u7531 dsh-zdiary-kit \u751F\u6210\u3002AGENTS.md \u53EA\u653E\u6BCF\u8F6E\u90FD\u8981\u7528\u7684\u89C4\u5219\uFF1B\u8FD9\u4E00\u9875\u5728\u8981\u52A8\u5DF2\u6709\u7B14\u8BB0\u65F6\u624D\u8BFB\u3002\n> \u5B83\u4E0D\u8FDB\u68C0\u7D22\uFF0C\u4E5F\u4E0D\u8981\u5F80\u91CC\u8FFD\u52A0\u5185\u5BB9\uFF08\u6574\u7BC7\u91CD\u5199\uFF0Cgit diff \u53EF\u5BA1\uFF09\u3002\n\n## \u65B0\u4FE1\u606F\u4E0E\u65E7\u7B14\u8BB0\u51B2\u7A81\u65F6\uFF0C\u5148\u5206\u7C7B\n\n1. **temporal update** \u2014\u2014 \u4E8B\u5B9E\u968F\u65F6\u95F4\u53D8\u4E86\uFF1A\u6539\u5199\u73B0\u884C\u7ED3\u8BBA\uFF0C\u65E7\u503C\u8FDE\u540C\u65E5\u671F\u642C\u8FDB Changelog \u5C0F\u8282\u3002\n2. **context variant** \u2014\u2014 \u4E0D\u540C\u60C5\u5883\u7B54\u6848\u4E0D\u540C\uFF1A\u539F\u7ED3\u8BBA\u4FDD\u7559\uFF0C\u52A0\u4E00\u8282\u300C\u9488\u5BF9 X\uFF1A\u300D\u5199\u6761\u4EF6\u5206\u652F\u3002\n3. **contradiction** \u2014\u2014 \u540C\u671F\u3001\u540C\u60C5\u5883\u4E92\u76F8\u51B2\u7A81\uFF1A\u4E00\u4E2A\u5B57\u90FD\u4E0D\u6539\uFF0C\u628A\u4E24\u7BC7\u8DEF\u5F84\u4E0E\u51B2\u7A81\u70B9\u5199\u8FDB DREAMS.md\uFF0C\u7B49\u4EBA\u88C1\u51B3\u3002\n\n\u5224\u65AD\u4E0D\u4E86\u5C31\u6309 3 \u5904\u7406\uFF1Aflag \u7684\u6210\u672C\u8FDC\u4F4E\u4E8E\u6084\u6084\u6539\u5199\u3002\n\n## \u6539 MEMORY.md \u4E4B\u524D\n\n\u5148\u7528 zk_memory_write \u9884\u6F14\uFF08\u9ED8\u8BA4 dry_run\uFF09\uFF1A\u5B83\u4F1A\u6309\u540C\u4E00\u4EFD\u53E3\u5F84\u6321\u5BB9\u91CF\u3001\u65E5\u671F\u4E0E [[\u6765\u6E90]]\uFF0C\u4E0D\u9759\u9ED8\u622A\u65AD\u3002\n\u518D\u770B zk_context \u7684 headroom \u4E0E dropCandidates\uFF1A\u4F59\u91CF\u4E0D\u591F\u5C31\u5148\u9000\u5F79 / \u7CBE\u7B80\u65E7\u6761\u76EE\uFF0C\u522B\u8BA9\u65B0\u7ED3\u8BBA\u628A\u6700\u65E7\u7684\u6324\u6389\u3002\n\u7ED9 proposed_entry \u80FD\u9884\u4F30\u4F1A\u4E0D\u4F1A\u89E6\u53D1\u622A\u65AD\uFF1B\u540C\u65E5\u6761\u76EE\u6309\u4F4D\u7F6E\u51B3\u80DC\uFF08sameDateCount\uFF09\uFF0C\u63D2\u4EF6\u4E0D\u731C\u8C01\u66F4\u5E38\u7528\u3002\n\n## \u52A8\u7B14\u524D\u5FC5\u987B\u51FA\u6E05\u5355\n\n1. \u7528 zk_search / zk_query \u627E\u51FA\u53EF\u80FD\u53D7\u5F71\u54CD\u7684\u7B14\u8BB0\uFF1B\n2. \u5217\u51FA\u300C\u6539\u54EA\u51E0\u7BC7\u3001\u6BCF\u7BC7\u6309\u54EA\u4E00\u7C7B\u6539\u300D\uFF1B\n3. \u7B49\u7528\u6237\u786E\u8BA4\uFF0C\u518D\u9010\u7BC7\u6539\u3002\n\n\u6CA1\u6709\u786E\u8BA4\u8303\u56F4\u5C31\u52A8\u624B = \u5168\u5E93\u6F02\u79FB\u3002\u8FD9\u6761\u6CA1\u6709\u4F8B\u5916\u3002\n\n## \u4EC0\u4E48\u65F6\u5019\u8BE5\u65B0\u5EFA\n\n- \u6982\u5FF5 / \u5B9E\u4F53\u4EE5\u540E\u8FD8\u4F1A\u9047\u5230 \u2192 notes/concepts/ \u6216 notes/entities/\uFF1B\n- \u4E00\u6B21\u6027\u6765\u6E90 \u2192 \u53EA\u5EFA source \u7B14\u8BB0\uFF1B\n- \u65E7\u7ED3\u8BBA\u8FC7\u65F6 \u2192 zk_supersede\uFF08\u9ED8\u8BA4\u9884\u6F14\uFF09\uFF0C\u4E0D\u5220\u6587\u4EF6\u3002\n\n## \u94FE\u63A5\n\nzk_link \u53EA\u8FDE\u771F\u5B9E\u7684\u6982\u5FF5\u5173\u8054\uFF0C\u4E0D\u8FDE\u300C\u8BCD\u9762\u50CF\u300D\u3002\u540C\u4E00\u7BC7\u9996\u6B21\u63D0\u53CA\u65F6\u94FE\u4E00\u6B21\u5373\u53EF\u3002\n\n## \u522B\u505A\u7684\u4E8B\n\n- \u4E0D\u5199 raw/\uFF1A\u5B83\u662F\u53EA\u8BFB\u539F\u59CB\u6750\u6599\uFF0C\u5199\u4E86\u4E5F\u641C\u4E0D\u5230\uFF0C\u5DE5\u5177\u4F1A\u76F4\u63A5\u62D2\u7EDD\u3002\n- \u4E0D\u8DD1\u65E0\u8303\u56F4\u7684\u300C\u66F4\u65B0\u4E00\u4E0B wiki\u300D\u3002\n- \u4E0D\u624B\u5DE5\u6539 status\u3001\u4E0D\u624B\u5DE5\u642C\u6587\u4EF6 \u2014\u2014 \u8D70 zk_supersede\u3002\n- \u4E0D\u624B\u5DE5 mv / \u6539\u6587\u4EF6\u540D \u2014\u2014 \u8D70 zk_rename\uFF08\u9ED8\u8BA4\u9884\u6F14\uFF0C\u4F1A\u91CD\u5199 [[\u5165\u94FE]] \u4E0E MEMORY.md \u91CC\u7684\u6765\u6E90\uFF09\u3002\n";
