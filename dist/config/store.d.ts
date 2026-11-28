/** 结构模式：flat = 只有 notes/ + 日记；layered = raw/notes 分类目录/archive + 三套模板 */
export type Structure = 'flat' | 'layered';
/** 一个笔记本 = 一条记录：路径 + 它自己的结构模式 */
export interface NotebookEntry {
    /** 路径（未解析：空 = <工作区>/zdiary，相对路径按工作区解析） */
    path: string;
    /** 这个笔记本的结构模式（目录长什么样是库的属性，不是用户的） */
    structure: Structure;
}
export interface Config {
    /** 当前笔记本根目录（= notebooks[active].path 解析后；派生，不落盘、不可写） */
    notebook: string;
    /** 全部笔记本：名字 → 记录 */
    notebooks: Record<string, NotebookEntry>;
    /** 当前笔记本的名字（notebooks 的键） */
    active: string;
    /** 当前笔记本的结构（= notebooks[active].structure；派生视图，落盘在条目里） */
    structure: Structure;
    /** 普通笔记放哪个子目录（相对笔记本） */
    notesDir: string;
    /** 日记放哪个子目录（相对笔记本） */
    dailyDir: string;
    /** zk 配置里的 group 名（日记模板组） */
    dailyGroup: string;
    /** 新笔记默认追加的标签（可空） */
    defaultTags: string[];
    /** 单次读取上限（字符）：zk-kit read 与 [alias] 工具的输出截断 */
    maxReadChars: number;
    /**
     * 是否把笔记本 `.zk/config.toml` 的 `[alias]` 注册成 `zk_<名>` 工具。
     * 默认关：别名是 `$SHELL -c` 执行的任意命令，注册成工具等于把它交到模型手里 ——
     * 要显式打开（`zk-kit config set aliasTools=true`），不是默认生效。
     */
    aliasTools: boolean;
    /** 启动时读取：在支持的宿主上按会话开放内置工具，默认关闭。 */
    skillFirst?: boolean;
    /**
     * 是否记录召回信号 sidecar：`.zk/dsh-recall.json` 只按 path 聚合「哪篇 / 哪天 / 哪类检索命中」，
     * 不记查询词、不记正文、不上报。默认关：关掉时不读不写，`zk_dream` / `zk_context` 输出与老版一致；
     * 打开后这份信号才用于 topCited 排序、退役保护、同日淘汰与周审审计流。
     */
    recallSignal: boolean;
    /** 注入预算（词）：AGENTS.md + USER.md + MEMORY.md 的总载荷，中文按 2 字 1 词 */
    memoryBudgetWords: number;
    /** 人格上限（词）：PERSONA.md 上限；超了只告警，不截断 */
    personaBudgetWords: number;
    /**
     * 全图统计上限（篇）：库超过这个数时不再建全图 —— zk_dream 跳过入链统计，
     * zk_lint 的单向链接改按篇反查。默认 2000，0 = 永不建全图。
     */
    graphBudgetNotes: number;
    /** 归档目录（supersede 后的笔记搬到这里，保留原相对路径） */
    archiveDir: string;
    /** 内置 zk 的版本（安装/升级用，不带 v） */
    zkVersion: string;
    /** 显式指定 zk 可执行文件；留空 = 自动找 */
    zkPath: string;
}
/** 默认笔记本的名字（老配置迁移过来的那个也叫这个） */
export declare const DEFAULT_NOTEBOOK_NAME = "default";
/** 名字合法吗（add / use 前先问，别让非法键进 JSON） */
export declare function isNotebookName(name: string): boolean;
export declare const DEFAULTS: Config;
export declare const CONFIG_KEYS: ReadonlyArray<keyof Config>;
/**
 * 任意输入 → 合法 Config（永不 throw：设置页传垃圾也只落一个安全值）。
 *
 * workspace 决定「空路径 / 相对路径」落在哪：工具调用传会话 cwd，其余情况默认进程工作区。
 * 显式写死的绝对路径不受它影响 —— 显式配置优先。
 */
export declare function normalizeConfig(raw: unknown, workspace?: string): Config;
/** 一个笔记本的解析结果（给 zk_context / 提示注入回显用；路径按 workspace 解析） */
export interface NotebookInfo {
    name: string;
    path: string;
    structure: Structure;
    active: boolean;
}
/** 所有已配置笔记本，保持配置里的顺序；路径规则与 cfg.notebook 一致 */
export declare function notebookInfos(cfg: Config, workspace?: string): NotebookInfo[];
/**
 * 读配置（每次现读，除非文件没变：设置页保存后工具下一句就看到新值）。
 * workspace 只在解析「空 / 相对」笔记本路径时用到：工具传会话 cwd，其余情况用进程工作区。
 */
export declare function config(workspace?: string): Config;
/**
 * 切到某个笔记本（只看不改：不动磁盘、不改配置）。
 * 名字不在 notebooks 里就按空路径算（= 工作区默认位置），调用方自己先校验。
 */
export declare function selectNotebook(cfg: Config, name: string, workspace?: string): Config;
/**
 * 合并写入（只写白名单键），返回归一化后的完整配置。
 *
 * 三个派生键各有专门语义，不走通用合并：
 *   · `notebooks`：**整体替换**（删掉某个笔记本就是传回不含它的完整 map）。
 *     同时给了别的派生键也以它为准 —— 设置页整份发回来时那些是上一次的旧值。
 *   · `structure`：只在没给 notebooks 时生效，改的是**当前笔记本**的结构。
 *   · `notebook`：纯派生，patch 里出现直接忽略（改路径用 notebooks；CLI 会拦下并提示）。
 *
 * 并发：读-合并-写整段持 `CFG_LOCK`，多个进程（多开 DSH / CLI / 设置页）不会丢更新。
 * 给了 `expectStamp` 就先核对文件指纹 —— 设置页拿的是打开页面时的配置，
 * 别人刚切过笔记本就 409，而不是把对方的 active 覆盖回去。
 */
export declare function writeConfig(patch: Record<string, unknown>, workspace?: string, opts?: {
    expectStamp?: string;
}): Config;
/** 配置文件的当前指纹（设置页用它做乐观并发：GET 拿 stamp，POST 带回） */
export declare function configStamp(): string;
/** 设置页保存时发现配置被别处改过 —— 调用方翻成 409 + 最新配置 */
export declare class ConfigConflictError extends Error {
    constructor();
}
/**
 * archiveDir 从「空目录 / 不存在」改成别的值时被拒。
 * 不是技术限制，是不让「改一个字符串」静默把旧归档放回检索：插件不迁移文件。
 */
export declare class ArchiveDirChangeError extends Error {
    constructor(oldDir: string, newDir: string, absPath: string, count: number);
}
