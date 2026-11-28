export declare const HOME: string;
/** DSH 自己的 home（尊重 $DSH_HOME，和宿主一致） */
export declare const DSH_HOME: string;
/** 插件工作目录（配置 / zk 二进制 / 缓存） */
export declare const WORK_DIR: string;
export declare const CFG_FILE: string;
/** 写配置时的跨进程锁（读不加锁：writeJson 是临时文件 + rename，读到的要么旧要么新） */
export declare const CFG_LOCK: string;
/** 会话级笔记本选择：一个会话一份小文件，彼此不会覆盖 */
export declare const SESSION_DIR: string;
/** 插件托管的 zk 二进制（resolveZk 找不到系统 zk 时用这里） */
export declare const BIN_DIR: string;
export declare const CACHE_DIR: string;
/**
 * 进程级工作区兜底：$DSH_WORKSPACE → 进程 cwd（每次现读）。
 *
 * 真正该用的是「调用方会话的工作区」：工具执行与提示词装配都由宿主把 agent.id 传进来，
 * 再反查 session cwd（见 lib/workspace.ts）。这里是拿不到会话时的退路 ——
 * 设置页、CLI、以及不带 agent 的裸装配，用的就是它。
 */
export declare function processWorkspace(): string;
/** 默认笔记本位置：工作区内（可写根里），不是 ~/.dsh */
export declare function defaultNotebook(workspace?: string): string;
/** `~` 展开；空值原样返回 */
export declare function expandHome(p: string): string;
/** 相对路径按工作区解析（不是按进程 cwd —— 两者可能不是一回事） */
export declare function resolveInWorkspace(p: string, workspace?: string): string;
