# zk-kit-core

`zk-kit` is a standalone CLI and TypeScript library for notebook initialization, search, wiki links, daily notes, and maintenance. The CLI runs directly in a terminal. Building needs Bun; running needs Node.js 20+.

```bash
bun install --frozen-lockfile
bun run build
node dist/cli.js --help
```

You can also install it into your user directory without cloning or building manually:

```bash
npm install --global --prefix "$HOME/.local" git+https://github.com/DevZjQx/zk-kit-core.git
```

After installation run it as `~/.local/bin/zk-kit`. If `~/.local/bin` is not on `PATH` yet, add `export PATH="$HOME/.local/bin:$PATH"` to your shell config and reopen the terminal. Requires Node.js 20+ and npm.

Run the following in the target workspace, replacing `/path/to/zk-kit-core` with the repository's absolute path. If `zk` is not installed locally, run the same script's `install` subcommand first.

```bash
node /path/to/zk-kit-core/dist/cli.js init
node /path/to/zk-kit-core/dist/cli.js new --title 'Example note' --body 'Body text' --tags demo --type concept
node /path/to/zk-kit-core/dist/cli.js search 'Example'
```

For a first trial, set `DSH_HOME` to a separate directory so it does not share config with an existing plugin. See the CLI guide for config paths and workspace rules.

## Development checks

Install zk 0.15.7 (or set `ZK_BIN` to its executable), then run `bun --bun run typecheck`, `bun test`, and `bun --bun run build`. CI also packs and installs the npm artifact and exercises the installed CLI on Node.js 20.0.0.

## Documentation

- [CLI and config](docs/cli.md) covers zk installation, lookup order, config defaults, and multi-notebook commands.
- [Notebook structure and maintenance](docs/notebook.md) covers flat / layered layouts, templates, group repair, and index refresh.
- For DSH session tools, settings, memory injection, and read-only views see [dsh-zdiary-kit](https://github.com/DevZjQx/dsh-zdiary-kit).

Extracted from dsh-zdiary-kit 3.18.4, MIT licensed.
