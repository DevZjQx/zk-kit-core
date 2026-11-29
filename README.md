# zk-kit-core

`zk-kit` CLI 和 TypeScript 库可独立使用，提供笔记本初始化、检索、双链、日记和维护操作。CLI 可直接在终端运行。构建需要 Bun，运行需要 Node.js 20+。

```bash
bun install --frozen-lockfile
bun run build
node dist/cli.js --help
```

也可以直接安装到用户目录，无需克隆仓库或手动构建：

```bash
npm install --global --prefix "$HOME/.local" git+https://github.com/DevZjQx/zk-kit-core.git
```

安装后可用 `~/.local/bin/zk-kit` 运行。如果 `~/.local/bin` 尚未加入 `PATH`，将 `export PATH="$HOME/.local/bin:$PATH"` 加入 shell 配置文件并重新打开终端。需要 Node.js 20+ 和 npm。

在目标工作区运行以下命令，将 `/path/to/zk-kit-core` 换成仓库的绝对路径。本机没有 `zk` 时，先运行同一脚本的 `install` 子命令。

```bash
node /path/to/zk-kit-core/dist/cli.js init
node /path/to/zk-kit-core/dist/cli.js new --title '示例笔记' --body '正文' --tags demo --type concept
node /path/to/zk-kit-core/dist/cli.js search '示例'
```

首次试用时可设置 `DSH_HOME` 指向单独的目录，以免和已有插件共享配置。配置路径与工作区规则见 CLI 指南。

## 文档

- [CLI 与配置](docs/cli.md) 说明 zk 安装、查找顺序、配置默认值和多笔记本命令。
- [笔记本结构与维护](docs/notebook.md) 说明 flat / layered 布局、模板、group 修复和索引刷新。
- DSH 的会话工具、设置页、记忆注入与只读视图见 [dsh-zdiary-kit](https://github.com/DevZjQx/dsh-zdiary-kit)。

从 dsh-zdiary-kit 3.18.4 提取，使用 MIT 许可证。
