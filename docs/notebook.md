# Notebook structure and maintenance

## Initialization and layout

`zk-kit init` creates missing directories, runs `zk init` when `.zk/config.toml` is missing, and fills in templates and groups. `.zk/notebook.db` is zk's SQLite index. Default directory names are `notes`, `journal`, and `archive`; the default journal group name is `daily`.

| Structure | Notes and journal | Templates and groups added | Root templates |
|---|---|---|---|
| `flat` (default) | `notes/`, `journal/` | `daily.md` and `daily` | `init --with-agents` can write a compact `AGENTS.md` |
| `layered` | plus `raw/`, `notes/{sources,concepts,entities,patterns}/`, `archive/` | `daily.md`, `source.md`, `entry.md`; plus four groups `source`, `concept`, `entity`, `pattern` | `AGENTS.md` and `WORKFLOW.md` |

One journal note per day, filename `YYYY-MM-DD.md`. Default journal group config:

```toml
[group."daily"]
paths = ["journal"]

[group."daily".note]
filename = '{{format-date now "%Y-%m-%d"}}'
template = "daily.md"
```

Templates live in `.zk/templates/`. Custom templates should keep `{{content}}` to receive the body. `entry.md` is shared by concept, entity, and pattern; `type` and `authority` come from each group's `.extra`.

Both structures can explicitly create `PERSONA.md` via `init --with-persona`. Existing templates, `AGENTS.md`, `WORKFLOW.md`, and `PERSONA.md` are kept as-is. `AGENTS.md` documents deduplication, memory entry format, and consolidation rhythm. `WORKFLOW.md` describes how to scope impact and classify changes before editing existing notes. `zk-kit lint` separately checks the versions of these three documents. Their first-line markers are `<!-- zdiary-template: vN -->`, `<!-- zdiary-workflow: vN -->`, and `<!-- zdiary-persona: vN -->`. For old templates, merge content manually per the report, then update the marker. If a marker is higher than current, check whether `zk-kit` should be upgraded first.

### Switching structure

`zk-kit config set structure=layered` updates the current notebook's config; run `zk-kit init` afterward to fill gaps. Switching only affects config, directories, and templates; existing notes stay in place. Switching back to `flat` places new notes under `notes/` root by default; existing layered directories remain on disk.

Existing flat journal templates are preserved. To make new journals use layered Events, Observations, and Loose ends sections, back up and move out `<notebook>/.zk/templates/daily.md`, then run `zk-kit init`. Existing journal bodies stay unchanged.

Under layered, `new` requires at least `--type` or `--dir`. `--type source` lands in `notes/sources`; explicit dirs must fall under expected group paths or their subdirectories. `raw/`, archive, and root metadata files are excluded from default search. Source files can be read directly from disk. Library API `searchNotesDetailed` supports `includeArchived: true`; CLI `walk` supports `--include_archived`.

## Repairing groups

After changing `notesDir`, `dailyDir`, or `dailyGroup`, run `zk-kit groups` to compare expectations with `.zk/config.toml`. Initialization only appends missing groups whose paths are unoccupied. A group without `paths` occupies a same-named directory; only identical paths conflict; parent/child directories may coexist.

After confirming differences, run `zk-kit groups --fix`. It only changes `paths` of groups with a `dsh-zdiary-kit` ownership comment, or renames a same-path group header (including `.note` and `.extra` subtables). Custom templates, extra fields, and other groups stay as-is. It backs up `.zk/config.toml.bak` before writing. If expected config conflicts on a shared path, skip the whole round; if an expected path is occupied by another group, skip that group.

If the old archive directory is non-empty, config refuses to change `archiveDir`. Move archived files manually to the target preserving relative paths, then update config. Empty or nonexistent directories allow changes.

## Dream session evidence

Copy a Pi session JSONL export into the notebook's `raw/` directory. In a `MEMORY.md` entry or a linked note's `## References`, `## Quotes`, or `## Evidence` section, cite the top-level ID of the event you want to review, for example `[[raw/sessions/moon.jsonl#event=4cd3a1b2|Map tool result]]`. Each tool result has its own event ID.

Run `zk-kit dream` for the notebook-relative file and 1-based line number. With `zk-kit dream --json`, each `evidence.entries[]` item exposes `locations` with the session ID, event ID, line, and citing file (`from`). The `issues` array identifies references Dream could not resolve and gives the reason. A session file can be up to 8 MiB. Dream follows up to two note hops before resolving session evidence.

`unverified` is true when Dream finds no checkable material within its scan. Deciding whether the material supports the conclusion is a separate review.

## Recording a MEMORY review

Use `zk-kit dream --json` to find an entry's `claimId`, current `evidenceStatus`, and citations. Save your assessment with `zk-kit verify <claim-id> --verdict contradicted --json`. The available verdicts are `pending`, `supported`, `contradicted`, and `insufficient`.

Each review appends the original entry, UTC check time, evidence references, and the superseded status at check time to `.zk/memory-verifications.json`. Use `zk-kit verify --history --json` to read all reviews, including those for edited or retired entries. The claim ID identifies the full entry text, so a changed entry gets its own review history.

Dream shows the latest saved verdict alongside the current evidence and superseded status. Evidence checked on disk is `reachable` or `unreachable`. External URLs are `unchecked`. A mix of statuses appears as `partial`, and an empty set of citations appears as `none`.

## Superseded memory sources

If an active top-level entry in `MEMORY.md` links to a superseded note by notebook-relative path, that entry is omitted from memory injection and Recall entry points. This covers notes moved into the archive, explicit archive paths in active entries, and notes marked `status: superseded` in place. Missing paths and bare titles or IDs are not grounds for blocking an entire entry.

Run `zk-kit lint` (or `zk-kit lint --json`) to locate affected entries and see a live replacement path, if one was recorded. Review and update the claim yourself: the tool does not rewrite `MEMORY.md`. Mark intentionally retired entries with `[superseded YYYY-MM-DD]`; they stay on disk along with historical references.

## Index refresh

After `append`, `link`, `new` summary backfill, and similar writes, core records a pending generation in `.zk/dsh-index-state.json` (`generation` greater than `indexedGeneration`). The next read protected by the index guard tries to refresh the incremental index, waiting up to 15 seconds. On timeout, failure, or another process refreshing, that read may see the old complete index and leave pending state for next time. Missing or interrupted indexes go through the cold-build path. CLI and plugin share `.zk/dsh-index.lock`, so the same notebook never starts two `zk index` runs.

When an editor rewrites an existing note body directly, directory mtime usually stays unchanged, so `doctor`'s directory time check may miss it. Run `zk-kit index` to rebuild, then search again.

See the [CLI guide](cli.md) for standalone installation and path config.

### Correcting a MEMORY entry

Use `zk-kit correct <claim-id> --replacement "- New conclusion [[notes/source]]" --json` to preview a single-line replacement. Review the cited evidence and impact report, then repeat with `--confirm` to write MEMORY.md, retire the original entry, and check Recall entry points. Repeat the confirmed command to retry the Recall check after an interruption. The impact report covers direct path links and exact policy-text matches only. Review related files separately. Recall checks the displayed MEMORY entry points and does not establish semantic correctness of other notes.
