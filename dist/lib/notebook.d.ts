import type { Config } from '../config/store.ts';
export { AGENTS_TEMPLATE, AGENTS_TEMPLATE_FLAT, WORKFLOW_TEMPLATE, WORKFLOW_VERSION } from './agents-template.ts';
/** ensureNotebook 的可选动作：flat 下是否顺手写 AGENTS.md（默认不写，守住「不多一个文件」） */
export interface EnsureOptions {
    withAgents?: boolean;
    /** 是否顺手写角色人格模板（PERSONA.md；opt-in，缺了才写，已存在绝不覆盖） */
    withPersona?: boolean;
}
export interface EnsureResult {
    notebook: string;
    initialized: boolean;
    configPatched: boolean;
    templateWritten: boolean;
    /** 本次新建的目录（相对笔记本；flat 只有空数组或 notes/日记） */
    dirsCreated: string[];
    /** 本次写入的模板文件名 */
    templatesWritten: string[];
    /** 本次追加的 group 名 */
    groupsAdded: string[];
    /** 配置与 `.zk/config.toml` 的 group 不一致（只报告，不自动重写；`zk-kit groups --fix` 显式修） */
    groupWarnings: string[];
    /** 本次写了根目录的 AGENTS.md（layered 自动写；flat 只有 withAgents 才写；已存在的不覆盖） */
    agentsWritten: boolean;
    /** 本次写了根目录的 WORKFLOW.md（同上，只在缺失时写） */
    workflowWritten: boolean;
    /** 本次写了根目录的 PERSONA.md（只在 withPersona 且缺失时写） */
    personaWritten: boolean;
}
export declare const DAILY_TEMPLATE = "# {{format-date now \"%Y-%m-%d\"}}\n\n{{content}}\n";
/** layered 的日记模板：多三节，`{{content}}` 必须在，否则 stdin 的正文被丢 */
export declare const DAILY_TEMPLATE_LAYERED = "# {{format-date now \"%Y-%m-%d\"}}\n\n## Events\n\n{{content}}\n\n## Observations\n\n## Loose ends\n";
/** 原始材料：保留 Key claims / Quotes，跟概念笔记分开模板 */
export declare const SOURCE_TEMPLATE = "---\ntype: {{extra.type}}\ntitle: {{title}}\ndate: {{format-date now \"%Y-%m-%d\"}}\nstatus: active\nauthority: {{extra.authority}}\ntags: []\n---\n\n# {{title}}\n\n## Summary\n\n## Key claims\n\n## Quotes\n\n{{content}}\n\n## Links\n";
/** concept / entity / pattern 共用（type 由 group extra 注入） */
export declare const ENTRY_TEMPLATE = "---\ntype: {{extra.type}}\ntitle: {{title}}\ndate: {{format-date now \"%Y-%m-%d\"}}\nstatus: active\nauthority: {{extra.authority}}\ntags: []\n---\n\n# {{title}}\n\n## Summary\n\n## Content\n\n{{content}}\n\n## Links\n";
export interface GroupSpec {
    name: string;
    paths: string[];
    template: string;
    /** TOML 单引号字面量：不写就没有 filename，zk 会退回随机 id */
    filename?: string;
    extra?: Record<string, string>;
    comment: string;
}
/** layered 的四种笔记类型（顺序与目录 / group 一致） */
export declare const NOTE_KINDS: readonly ['source', 'concept', 'entity', 'pattern'];
export type NoteKind = (typeof NOTE_KINDS)[number];
/**
 * type 过滤 / 工具枚举的取值：笔记类型 + daily。
 * daily 不在 NOTE_KINDS 里 —— 日记模板没有 frontmatter `type`，查询时按 dailyDir 路径兜底
 * （见 zk.ts 的 keep），但下拉 / 工具参数都得能筛到它。只读视图与 zk_query / zk_recall 共用这一份。
 */
export declare const NOTE_TYPE_VALUES: readonly (NoteKind | 'daily')[];
/** type 对应的笔记目录（相对笔记本）；不认识的 type 返回 null */
export declare function noteKindDir(notesDir: string, kind: string): string | null;
/**
 * 新建笔记的落点目录。flat 就是 notesDir；layered 必须落在某个 group 的 paths 里
 * （group 下的子目录也算，zk 按路径前缀归组）。
 * 不给 dir 就按 type 落位（source → notes/sources）；连 type 都没有、或者显式给的 dir
 * 不在任何 group 里，都直接报错 —— notes/ 根不属于任何 group，zk 会退回内置模板：
 * 没有 frontmatter、文件名是随机 {{id}}。
 */
export declare function newNoteDir(cfg: Config, input?: {
    dir?: string;
    type?: string;
}): string;
/** 当前结构期望的 group（flat 一个，layered 五个）；顺序与目录一致 */
export declare function expectedGroups(cfg: Config): GroupSpec[];
/** 当前结构需要的目录（相对笔记本；flat 只有笔记与日记两个） */
export declare function structureDirs(cfg: Config): string[];
/** 一个期望 group 与 `.zk/config.toml` 现状的对照 */
export interface GroupStatus {
    name: string;
    expectedPaths: string[];
    /** zk 归组用的路径（缺 paths 按同名目录）；null = 解析不了 / group 不存在（用 present 区分） */
    actualPaths: string[] | null;
    pathsOk: boolean;
    /** config.toml 里有没有这个名字的组头 */
    present: boolean;
    expectedTemplate: string;
    actualTemplate: string | null;
    /** template 被用户改过不算「装坏了」，只如实展示；不影响 groupsOk / ready */
    templateOk: boolean;
    duplicate: boolean;
    /** 组头前有 dsh-zdiary-kit 注释：`groups --fix` 允许改它的 paths */
    owned: boolean;
    /** group 缺失时：哪个现有 group 占着期望路径（典型：只改 dailyGroup） */
    conflict?: string;
}
/** 两个 group 用了同一条路径：zk 命中哪个模板就只剩实现细节了（父子目录不算） */
export interface GroupOverlap {
    a: string;
    b: string;
    /** 两边共用的那条路径 */
    path: string;
}
export interface StructureStatus {
    /** 配置里的结构模式（权威值：磁盘只用来显示「与配置不一致」） */
    mode: Config['structure'];
    dirs: string[];
    /** 配置要求但磁盘上没有的目录 */
    missing: string[];
    /**
     * 盘上存在、但不属于当前结构的目录（只报告，不影响 ready）。
     * 候选是 raw / notes/{四类}；`archive/` 不算 —— flat 库做过一次 supersede 就会自建它，
     * 放进来会让每本用过 supersede 的 flat 库都被误报成「盘上有分层目录」。
     */
    extra: string[];
    ready: boolean;
    /** layered 才要求有 AGENTS.md；present 如实反映磁盘（flat 下也可能是用户自己放的） */
    agents: {
        path: string;
        required: boolean;
        present: boolean;
    };
    /** 配置期望的每个 group 与 config.toml 的对照（只读） */
    groups: GroupStatus[];
    /** 期望 group 里有两个要用同一条路径：配置本身冲突（例如 dailyDir 与某个 group 的路径一样），--fix 不会写 */
    expectedOverlaps: GroupOverlap[];
    /** .zk/config.toml 里两个 group 的 paths 已经一样了（zk 命中哪个模板就只剩实现细节） */
    actualOverlaps: GroupOverlap[];
    /** 每个期望 group 都存在、paths 一致、且没有两个组共用一条路径；template 不参与（用户可能有意改过，见 templateOk） */
    groupsOk: boolean;
    /** 给人看的差异说明；没有 .zk/config.toml 时为空（未初始化由 ready / 笔记本检查负责） */
    groupWarnings: string[];
}
/**
 * 重叠说明（给人看的一行）；level = config 是配置本身冲突、file 是 config.toml 里已经撞了。
 * 同一对只报一次：两边都说一遍只会让设置页的告警更长。
 * 父子目录不算冲突（zk 按最具体的路径归组），所以措辞只说「同一条路径」。
 */
export declare function groupOverlapNotes(st: Pick<StructureStatus, 'expectedOverlaps' | 'actualOverlaps'>): Array<{
    level: 'config' | 'file';
    text: string;
}>;
/** 结构一致性检查：只报告，不建目录、不改配置（设置页据此显示告警） */
export declare function structureStatus(cfg: Config): StructureStatus;
/**
 * 写根目录 AGENTS.md（缺了才写，已存在一律不覆盖 —— 模板允许用户改）。
 * layered 用完整版；flat 用精简版（不出现 raw / archive / WORKFLOW 这些 flat 没有的路径）。
 * 返回 true = 本次真的写了。
 */
export declare function writeAgentsTemplate(cfg: Config): boolean;
/**
 * 写根目录角色人格模板（PERSONA.md；缺了才写，已存在绝不覆盖 —— 人格允许人改）。
 * 只走显式 opt-in（zk-kit init --with-persona / 设置页按钮）：默认升级不多一个文件。
 *
 * 先 mkdir 再写：设置页的按钮在笔记本还没初始化时也可点（「先定人格、再建库」是合法顺序）。
 * 这里只建目录与人格文件，不碰 .zk / 模板 / 笔记；之后 ensureNotebook 幂等接管同一目录。
 */
export declare function writePersonaTemplate(cfg: Config): {
    personaWritten: boolean;
};
/** 建好（或补好）笔记本；返回每一步各自做了没有，设置页直接展示 */
export declare function ensureNotebook(cfg: Config, signal?: AbortSignal, opts?: EnsureOptions): Promise<EnsureResult>;
export interface GroupFixUpdate {
    name: string;
    action: 'paths' | 'rename' | 'append' | 'skip';
    expectedPaths: string[];
    actualPaths?: string[] | null;
    /** action=rename 时的旧组名 */
    from?: string;
    reason?: string;
}
export interface GroupFixResult {
    notebook: string;
    changed: boolean;
    /** 写前备份的路径（没有改动就是 null） */
    backup: string | null;
    updates: GroupFixUpdate[];
    warnings: string[];
}
/**
 * 显式修复 group 配置（`zk-kit groups --fix`）：
 *   · 只改 dsh-zdiary-kit 自己写的 group（组头前有 `dsh-zdiary-kit` 注释）；
 *   · 只改 `paths` 行，或把同路径的旧组头改名（dailyGroup 变更）；
 *   · 写下去会让两个 group 用同一条路径时一律不写（父子目录不算）：
 *     期望路径自己就冲突时整轮不改，期望路径被别的 group 占着时只跳过那一个；
 *   · 用户自定义的 template / extra / 注释 / 顺序一律不动；
 *   · 写前备份 `.zk/config.toml.bak`，写临时文件后 rename。
 */
export declare function fixGroupConfig(cfg: Config): GroupFixResult;
