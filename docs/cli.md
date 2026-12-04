# CLI 与配置

以下命令使用 `zk-kit`。如果它不在 PATH 中，将命令前缀换成 `node /path/to/zk-kit-core/dist/cli.js`。构建方法见 [README](../README.md)。

## zk 安装与查找

依次试用配置项 `zkPath`、环境变量 `ZK_BIN`、PATH 中的 `zk`、配置根目录下的托管二进制 `<DSH_HOME>/zdiary/bin/zk`（Windows 为 `zk.exe`）。首个能以 `--version` 返回版本号的候选项生效。`DSH_HOME` 未设置时取 `~/.dsh`。

本机没有 zk 时，运行 `zk-kit install`，也可以传版本号，例如 `zk-kit install 0.15.7`。默认版本取配置项 `zkVersion`（初始值 `0.15.7`）。安装器从 [zk 官方 release](https://github.com/zk-org/zk/releases) 下载平台对应的压缩包，用系统 `tar` 解包，再执行 `zk --version` 验证可运行。`ZK_DOWNLOAD_BASE` 可更换下载源，安装结果会显示实际 URL。这一步检查可执行性，压缩包没有上游校验和供核对。

## 笔记本与配置

配置文件是 `<DSH_HOME>/zdiary/zdiary.config.json`。独立使用时可把 `DSH_HOME` 指向自己的目录以隔离配置。笔记本路径为空时取 `<工作区>/zdiary`，相对路径也按工作区解析。工作区先取 `$DSH_WORKSPACE`，其次取当前目录。固定位置可填写绝对路径。

```bash
zk-kit notebooks
zk-kit notebooks add work work-zdiary
zk-kit notebooks use work
zk-kit config set structure=layered
zk-kit init
```

`notebooks` 保存名称到 `{path, structure}` 的映射，`active` 选择 CLI 使用的笔记本。名称可用字母、数字、下划线、连字符，共 1–32 个字符。`add` 新增或更新条目，结构沿用当前笔记本的结构，目录等到 `use` 或显式 `init` 才建。`use` 先保存选择，再尝试自动初始化。初始化失败会告警，之后可用 `init` 重试。`notebooks remove work` 只移除配置，保留磁盘目录和笔记。至少保留一本，移除当前本时自动切到剩下的第一本并尝试初始化。

`zk-kit config get` 查看完整配置，后接键名查看单项。`config set 键=值` 只写配置并回显归一化后的值。`notebook` 和顶层 `structure` 是从当前条目计算出的值。用 `config set structure=…` 更新当前条目的结构，路径和笔记本映射通过 `notebooks` 子命令管理。目录名、日记 group、默认标签和预算等配置由各笔记本共享。

| 配置 | 初始值 |
|---|---|
| `notesDir` / `dailyDir` / `archiveDir` / `dailyGroup` | `notes` / `journal` / `archive` / `daily` |
| `defaultTags` / `maxReadChars` | `[]` / 20000 字符 |
| `memoryBudgetWords` / `personaBudgetWords` | 500 / 240 词 |
| `graphBudgetNotes` | 2000 篇，可设 0–10000，0 表示禁用全图统计 |

结构、模板、group 修复和索引维护见 [笔记本指南](notebook.md)。

## 每日操作

在已初始化的笔记本运行：

```bash
zk-kit new --title '示例笔记' --body '正文' --tags demo --type concept
zk-kit search '示例' --tags demo --limit 5
zk-kit recall '示例' --budget 200
zk-kit daily --entry '记一条日记'
zk-kit walk '示例笔记' --direction both --limit 10
zk-kit query -- -t demo --limit 5
zk-kit lint --stale-days 90
zk-kit dream --days 7
zk-kit tidy
```

- `new` 可用 `--name` 指定短文件名，用 `--summary` 为支持 Summary 的模板填摘要。新建普通笔记写入稳定 `id`，已有笔记和日记保持原样；正文里自己写的 `## Summary` / `## Key claims` / `## Quotes` 会并进模板对应的槽。可用 `read --query 示例` 查读，或从检索结果复制实际路径，代入 `zk-kit read <路径>`、`zk-kit append <路径> --text '追一段' --heading 后续` 或 `zk-kit link <来源路径> <目标路径或标题>`。
- `search` 在有查询词时默认按相关性排序，含中文时合并全文与子串结果。`recall` 默认用 500 词装配检索结果，`--fit degrade` 允许把装不下的详情降为索引行再试。`walk` 只走一跳，种子可以是路径、精确标题或稳定 `id`，`--limit` 按方向计。
- `query -- …` 传参给 `zk list`，由本工具控制笔记本、格式与排除项。`lint` 和 `dream` 给出诊断与整理材料。`dream` 未给 `--days` 时按 `DREAMS.md` 的上次做梦日期定窗口，缺记录时取 7 天。`tidy` 默认预演，`tidy --fix` 仅删除整段只有 `#tag` 且标签已全部在 frontmatter 里的段落。
- `doctor` 检查可执行文件、笔记本、模板、group、结构、记忆、人格与索引。`persona` 查看人格模板状态和用量。检索或写入可用 `--json` 获取结构化结果，例如 `search '示例' --json`。可用 `zk-kit --help` 查看命令概览。
