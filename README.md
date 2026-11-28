# zk-kit-core

从 `dsh-zdiary-kit` 提取的独立 CLI，提供笔记本初始化、笔记检索和日记记录。构建需要 Bun，运行需要 Node.js 20+。

```bash
bun install --frozen-lockfile
bun run build
node dist/cli.js --help
```

在笔记本所在工作区运行以下命令，将 `/path/to/zk-kit-core` 换成仓库路径。本机没有 `zk` 时先运行 `install`。

```bash
node /path/to/zk-kit-core/dist/cli.js init
node /path/to/zk-kit-core/dist/cli.js new --title '示例笔记' --body '正文' --type concept
node /path/to/zk-kit-core/dist/cli.js search '示例'
```

默认配置目录为 `~/.dsh/zdiary`，可用 `DSH_HOME` 指定独立的配置根目录。笔记本路径留空时，默认使用 `$DSH_WORKSPACE/zdiary`，未设置 `DSH_WORKSPACE` 时使用当前目录下的 `zdiary/`。

源码来自 [dsh-zdiary-kit](https://github.com/DevZjQx/dsh-zdiary-kit) 3.18.4，使用 MIT 许可证。
