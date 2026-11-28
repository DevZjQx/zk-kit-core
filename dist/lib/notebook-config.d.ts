/**
 * `.zk/config.toml` 的 group 只读解析。
 *
 * 为什么自己解析而不是引入 TOML 依赖：
 *   · 我们只关心 `[group."name"]` 的 `paths` / `template` 与它前面的注释；
 *   · 写回只做「替换 plugin-owned group 的 paths 行 / 组头改名」，用正则逐行改比
 *     整份 TOML 序列化安全 —— 不会把用户的注释、顺序、自定义键重排掉。
 *
 * 约定：**解析不了就返回 null，绝不猜**。调用方把 null 当作「缺失 / 需要修」，
 * 而不是按半份结果去改文件。
 */
export interface GroupBlock {
    name: string;
    /** paths 数组本身；`pathsState !== 'set'` 时是 null（用 pathsState 区分缺键 / 解析失败 / 重复组） */
    paths: string[] | null;
    /**
     * paths 的状态：
     *   · `set` = 文件里写了合法数组；
     *   · `absent` = 根本没写 paths —— zk 按**同名目录**归组（见 effectivePaths）；
     *   · `invalid` = 写了但解析不了（多行数组 / 未加引号的项），或 group 重复出现。
     */
    pathsState: 'set' | 'absent' | 'invalid';
    /** `[group."name".note] template = "..."`；没有就是 null */
    template: string | null;
    /** 组头前紧邻的注释行（原样，含 `#`）；没有就是 null */
    comment: string | null;
    /** 组头原文（`--fix` 改名时用） */
    header: string;
    /** 同一个名字出现多次：TOML 本身不合法，返回 null 而不挑一个 */
    duplicate: boolean;
}
/** 解析整份 config.toml，返回 名字 → GroupBlock（同名重复时保留 duplicate 标记） */
export declare function parseGroupBlocks(text: string): Map<string, GroupBlock>;
/** 组头是否是 dsh-zdiary-kit 自己写的（有它才允许 `--fix` 改） */
export declare function isPluginOwned(block: GroupBlock): boolean;
/**
 * zk 实际用于归组的路径。没写 `paths` 等价于 `[名字]`（zk 生成的 config 注释原话：
 * "Omitting `paths` is equivalent to providing a single path equal to the name of the group"），
 * 所以缺键不是「没有路径」，而是按同名目录占着 —— 冲突判断必须算上它。
 * 解析失败 / 重复组返回 null（没有可信路径，不猜）。
 */
export declare function effectivePaths(block: GroupBlock): string[] | null;
/** 路径归一化：`./notes/` 与 `notes` 是同一个目录 */
export declare function normGroupPath(rel: string): string;
/**
 * 两条路径是不是同一个目录（`./notes/` 与 `notes` 算同一个）。
 *
 * 只认「完全一样」：父子目录是**合法**的 —— zk 0.15 按最具体的路径归组，
 * `notes` 与 `notes/concepts` 共存时，子目录里的笔记走后者（真机验证过）。
 * 只有两条路径一模一样时，zk 命中哪个 group 就只剩实现细节了（实测：先定义的那个赢）。
 */
export declare function sameGroupPath(a: string, b: string): boolean;
/** 两组 paths 是否一致（顺序无关；null 一律不一致） */
export declare function samePaths(actual: string[] | null, expected: string[]): boolean;
