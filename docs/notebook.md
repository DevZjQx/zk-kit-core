# 笔记本结构与维护

## 初始化与布局

`zk-kit init` 创建缺失的目录，在缺少 `.zk/config.toml` 时执行 `zk init`，补齐模板与 group。`.zk/notebook.db` 是 zk 的 SQLite 索引。目录名的默认值是 `notes`、`journal` 和 `archive`，日记 group 名默认为 `daily`。

| 结构 | 笔记与日记 | 补建的模板和 group | 根目录模板 |
|---|---|---|---|
| `flat`（默认） | `notes/`、`journal/` | `daily.md` 与 `daily` | `init --with-agents` 可写精简版 `AGENTS.md` |
| `layered` | 另加 `raw/`、`notes/{sources,concepts,entities,patterns}/`、`archive/` | `daily.md`、`source.md`、`entry.md`。另加 `source`、`concept`、`entity`、`pattern` 四组 | `AGENTS.md` 与 `WORKFLOW.md` |

日记一天一篇，文件名为 `YYYY-MM-DD.md`。默认日记 group 的配置如下。实际组名和目录跟随 `dailyGroup` 与 `dailyDir`。

```toml
[group."daily"]
paths = ["journal"]

[group."daily".note]
filename = '{{format-date now "%Y-%m-%d"}}'
template = "daily.md"
```

模板位于 `.zk/templates/`。自定义模板应保留 `{{content}}` 以接收正文。`entry.md` 由 concept、entity、pattern 共用，`type` 与 `authority` 由各组的 `.extra` 提供。

两种结构都可以用 `init --with-persona` 显式创建 `PERSONA.md`。已有模板、`AGENTS.md`、`WORKFLOW.md` 和 `PERSONA.md` 保留原样。`AGENTS.md` 写明查重、记忆条目格式与整理节奏。`WORKFLOW.md` 说明修改已有笔记前如何列出影响范围和分类处理。`zk-kit lint` 单独核对三份文档的版本。它们的首行标记分别是 `<!-- zdiary-template: vN -->`、`<!-- zdiary-workflow: vN -->` 和 `<!-- zdiary-persona: vN -->`。旧模板按报告手工合并内容后再更新标记。标记高于当前版本时，先检查是否需要升级 `zk-kit`。

### 切换结构

`zk-kit config set structure=layered` 修改当前笔记本的配置，再运行 `zk-kit init` 补建。切换只涉及配置、目录和模板，原笔记留在原位。切回 `flat` 后新建笔记默认落在 `notes/` 根，已有分层目录仍在磁盘上。

已有 flat 日记模板会保留。若希望新日记采用 layered 的 Events、Observations、Loose ends 三节，先备份并移出 `<笔记本>/.zk/templates/daily.md`，再运行 `zk-kit init`。已有日记正文保留原样。

layered 下 `new` 至少需要 `--type` 或 `--dir`。用 `--type source` 会落在 `notes/sources`，显式目录须落在核心配置预期的 group 路径或其子目录下。`raw/`、归档目录和根目录元数据文件从默认检索中排除。原始资料可直接读磁盘文件。库接口 `searchNotesDetailed` 支持 `includeArchived: true`，CLI 的 `walk` 支持 `--include_archived`。

## 修复 group

修改 `notesDir`、`dailyDir` 或 `dailyGroup` 后，运行 `zk-kit groups` 检查期望值与 `.zk/config.toml` 的差异。初始化只追加缺失且路径未被占用的组。没有 `paths` 的组按同名目录占位，只有相同路径算冲突，父子目录可以共存。

确认差异后运行 `zk-kit groups --fix`。它只修改带 `dsh-zdiary-kit` 所有权注释的组的 `paths`，或在路径相同时改组名（包括 `.note`、`.extra` 子表）。自定义模板、额外字段和其余组保持原样。写入前备份 `.zk/config.toml.bak`。期望配置内有同路径冲突时整轮跳过，遇到其他组占用的期望路径时跳过对应的组。

旧归档目录非空时配置会拒绝更改 `archiveDir`。换目录前先手动迁移归档文件到目标目录，保留原相对路径，再更新配置。空目录或不存在的目录允许变更。

## 索引刷新

`append`、`link`、`new` 的摘要回填等写入完成后，核心会在 `.zk/dsh-index-state.json` 记录待更新的代数（`generation` 大于 `indexedGeneration`）。下次受索引守卫保护的读取会尝试刷新增量索引，最多等 15 秒。刷新超时、失败或另一进程正在刷新时，本次读取可能看到旧的完整索引，待更新标记留到下次。缺失或中断的索引交给冷建流程。CLI 与插件共用 `.zk/dsh-index.lock`，同一笔记本不会同时启动两次 `zk index`。

编辑器直接改写已有笔记正文时，目录的修改时间通常保持原值，`doctor` 的目录时间检查可能看不到这种变更。用 `zk-kit index` 重建索引后再检索。

独立命令的安装与路径配置见 [CLI 指南](cli.md)。
