# CLI and config

All commands below use `zk-kit`. If it is not on PATH, replace the prefix with `node /path/to/zk-kit-core/dist/cli.js`. See [README](../README.md) for building.

## zk installation and lookup

Candidates are tried in order: config `zkPath`, environment `ZK_BIN`, `zk` on PATH, then the managed binary under the config root `<DSH_HOME>/zdiary/bin/zk` (`zk.exe` on Windows). The first candidate whose `--version` returns a version wins. When `DSH_HOME` is unset it uses `~/.dsh`.

If `zk` is not installed locally, run `zk-kit install`, optionally with a version, e.g. `zk-kit install 0.15.7`. The default version comes from config `zkVersion` (initial value `0.15.7`). The installer downloads the platform archive from the [official zk release](https://github.com/zk-org/zk/releases), unpacks it with system `tar`, then runs `zk --version` to verify it executes. `ZK_DOWNLOAD_BASE` changes the download source; the install result shows the actual URL. This checks executability only; upstream provides no checksums.

## Notebooks and config

The config file is `<DSH_HOME>/zdiary/zdiary.config.json`. For standalone use, point `DSH_HOME` at your own directory to isolate config. An empty notebook path means `<workspace>/zdiary`; relative paths also resolve against the workspace. Workspace comes from `$DSH_WORKSPACE`, else the current directory. Absolute paths are allowed.

```bash
zk-kit notebooks
zk-kit notebooks add work work-zdiary
zk-kit notebooks use work
zk-kit config set structure=layered
zk-kit init
```

`notebooks` maps names to `{path, structure}`; `active` selects the notebook used by the CLI. Names may contain letters, digits, underscores, and hyphens, 1–32 chars. `add` creates or updates an entry; structure inherits the current notebook's structure; directories are only created on `use` or explicit `init`. `use` saves the selection then tries to auto-initialize. Failure warns and can be retried with `init`. `notebooks remove work` removes config only, keeping disk directories and notes. At least one remains; removing the active one switches to the first remaining and tries to initialize it.

`zk-kit config get` shows full config; passing a key shows one item. `config set key=value` writes config only and echoes normalized values. `notebook` and top-level `structure` are derived from the current entry. Use `config set structure=...` to update the current notebook's structure; paths and notebook mapping are managed via `notebooks` subcommands. Directory names, journal group, default tags, and budgets are shared across notebooks.

| Config | Initial value |
|---|---|
| `notesDir` / `dailyDir` / `archiveDir` / `dailyGroup` | `notes` / `journal` / `archive` / `daily` |
| `defaultTags` / `maxReadChars` | `[]` / 20000 chars |
| `memoryBudgetWords` / `personaBudgetWords` | 500 / 240 words |
| `graphBudgetNotes` | 2000 notes; 0–10000 allowed, 0 disables full-graph stats |

See the [notebook guide](notebook.md) for structure, templates, group repair, and index maintenance.

## Daily operations

In an initialized notebook run:

```bash
zk-kit new --title 'Example note' --body 'Body text' --tags demo --type concept
zk-kit search 'Example' --tags demo --limit 5
zk-kit recall 'Example' --budget 200
zk-kit daily --entry 'Logged an entry'
zk-kit walk 'Example note' --direction both --limit 10
zk-kit query -- -t demo --limit 5
zk-kit lint --stale-days 90
zk-kit dream --days 7
zk-kit tidy
```

- `new` accepts `--name` for a short filename and `--summary` to fill the summary in templates that support Summary. New ordinary notes get a stable `id`; existing notes and journals stay as-is. A `## Summary` / `## Key claims` / `## Quotes` written in the body merges into the template's slot. Read with `read --query Example`, or copy a real path from search results into `zk-kit read <path>`, `zk-kit append <path> --text 'More text' --heading Follow-up`, or `zk-kit link <source path> <target path or title>`.
- `search` sorts by relevance by default when a query is given; CJK queries merge full-text and substring results. `recall` assembles results for a 500-word budget by default; `--fit degrade` retries entries that do not fit as index lines.
- `walk` goes one hop only; seeds may be a path, exact title, or stable `id`; `--limit` applies per direction.
- `query -- ...` passes arguments to `zk list`, with notebook, format, and exclusions controlled by this tool. `lint` and `dream` produce diagnostics and consolidation material. Without `--days`, `dream` derives its window from the last dream date in `DREAMS.md`, defaulting to 7 days. `tidy` is a dry run by default; `tidy --fix` only deletes whole paragraphs containing only `#tag` whose tags are all already in frontmatter.
- `doctor` checks executable, notebook, templates, groups, structure, memory, persona, and index. `persona` shows persona template status and usage. Search and writes accept `--json` for structured results, e.g. `search 'Example' --json`. Run `zk-kit --help` for a command overview.
