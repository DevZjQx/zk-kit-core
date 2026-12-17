/**
 * Root AGENTS.md template: written into the vault on init; never touches an existing file.
 *
 * Two templates: layered uses AGENTS_TEMPLATE (raw / notes subdirectories / group / WORKFLOW paths all exist),
 * flat uses AGENTS_TEMPLATE_FLAT (only notes/ + journal, no raw / archive / WORKFLOW).
 * Flat does not write one by default (0.1.0 vaults upgrading must not gain extra files); users opt in with
 * `zk-kit init --with-agents` or "Write AGENTS.md template" in settings — otherwise a default install has
 * neither conventions nor a weekly rhythm reminder.
 *
 * Why a separate file: it is human-readable documentation, not logic; keeping it here also makes comparison
 * with docs/features/memory.md rules (memory budget / MEMORY entry format) easy.
 * Do not make runtime messages point only to docs/: after publishing, docs live in the profile's node_modules
 * and the agent cannot reach them; lint's outdated-template hint includes the full template text
 * (see LintTemplateBucket.currentText in lib/lint.ts).
 *
 * Length is a design constraint: AGENTS.md counts against the injection budget (default 500 words,
 * 2 CJK chars = 1 word) and is **never truncated**; if the template eats half the budget, USER / MEMORY have
 * no room — so keep rules only, no tutorials.
 * Target ≤190 words (AGENTS_TEMPLATE measured 157, AGENTS_TEMPLATE_FLAT 82), locked by unit tests.
 * The first line `<!-- zdiary-template: vN -->` is the version marker: lint uses it to report
 * "this vault's AGENTS.md is outdated"; report only, never overwrite (users may edit templates).
 */
/** Template version: bump by 1 when the template changes; lint uses it to detect old vault templates */
export declare const TEMPLATE_VERSION = 12;
/** First-line version marker (4 words measured); no date — dated markers cost 6 words, wasting 2 */
export declare const TEMPLATE_MARK = "<!-- zdiary-template: v12 -->";
/**
 * Template version in AGENTS.md; returns 0 when no marker.
 * Reads only the marker, no body sentinel validation — sentinels are lint's job; the memory page just needs a readable version.
 */
export declare function templateVersionOf(body: string): number;
/**
 * WORKFLOW.md template version: **independent** of `TEMPLATE_VERSION`.
 *
 * Why independent: the two files evolve separately (AGENTS is injected, WORKFLOW is read on demand); with one
 * shared number, "AGENTS bumped to v12, WORKFLOW unchanged" would mark WORKFLOW outdated — and someone bumping
 * only AGENTS would not think to touch WORKFLOW, leaving the old number forever. WORKFLOW.md at v12 and earlier
 * used `zdiary-template` on its first line; `workflowVersionOf` returns 0 for those (lint reports "legacy marker",
 * not "v0 template").
 */
export declare const WORKFLOW_VERSION = 1;
export declare const WORKFLOW_MARK = "<!-- zdiary-workflow: v1 -->";
/** WORKFLOW.md version; returns 0 without the new marker (including legacy shared markers up to v12) */
export declare function workflowVersionOf(body: string): number;
/** Legacy WORKFLOW.md first line: shared marker with AGENTS (v12 and earlier) */
export declare const WORKFLOW_LEGACY_MARK_RE: RegExp;
/**
 * Body sentinels for the current WORKFLOW.md version: catch a marker at the new version whose body is still old.
 * Only picks definite "new-only / old-removed" text, no semantic judgment.
 */
export declare const WORKFLOW_SENTINELS: Record<number, TemplateSentinels>;
/** Body sentinels: text conditions the body must satisfy when the marker says current version */
export interface TemplateSentinels {
    /** Text added / kept in current version; missing one = marker does not match content */
    required?: readonly string[];
    /** Text removed in current version; still present = marker does not match content */
    forbidden?: readonly string[];
}
/**
 * Body sentinels for the current version: only checks files whose marker already claims the current version,
 * catching "someone changed the first-line number to vN but the body is still old".
 */
export declare const TEMPLATE_SENTINELS: Record<number, TemplateSentinels>;
export declare const AGENTS_TEMPLATE = "<!-- zdiary-template: v12 -->\n\n# Knowledge Base Conventions\n\n## Layout\n\nraw/ read-only material \u00B7 notes/sources/ sources\nnotes/{concepts,entities,patterns}/ atomic notes \u00B7 archive/ retired (never deleted)\n\n## Before Writing\n\n1. Deduplicate with zk_query / zk_search; one-hop check with zk_walk.\n2. One note per idea; title states the conclusion; filename via zk_new name (8\u201314 chars); sources use type=source, conclusions use type=concept (directory follows type, never notes/ root); connect with zk_link.\n3. Supersede outdated conclusions with zk_supersede (dry run by default, include reason): never delete files or rewrite old conclusions.\n4. Read WORKFLOW.md before editing existing notes: list the scope, wait for confirmation, then apply the three categories.\n\n## Weekly\n\nWeekly: write \"Last dream: YYYY-MM-DD\" in DREAMS.md; when due: zk_lint \u2192 zk_dream \u2192 human decides MEMORY edits.\nEach MEMORY.md entry: conclusion (YYYY-MM-DD) [[source path]]; read the source to verify; retire as - [superseded YYYY-MM-DD] old conclusion \u2192 [[new conclusion]], never delete the line.\nNew entries at top; over budget, drop the oldest by date.\nCheck zk_context headroom before editing MEMORY (see WORKFLOW.md).\n";
/**
 * Template for flat structure: omits raw / archive / WORKFLOW.md paths that flat does not have.
 * Target ≤90 words — it shares the same budget as the server-side copy, and flat users usually just want conventions.
 */
export declare const AGENTS_TEMPLATE_FLAT = "<!-- zdiary-template: v12 -->\n\n# Knowledge Base Conventions\n\n## Before Writing\n\n1. Deduplicate with zk_search; one-hop check with zk_walk.\n2. One note per idea; title states the conclusion; filename 8\u201314 chars.\n3. Supersede outdated conclusions with zk_supersede (dry run by default, include reason).\n\n## Weekly\n\nWrite \"Last dream: YYYY-MM-DD\" in DREAMS.md; when due: zk_lint \u2192 zk_dream \u2192 human decides MEMORY edits.\nEach MEMORY.md entry: conclusion (YYYY-MM-DD) [[source path]]; read the source to verify; retire as - [superseded] old conclusion \u2192 [[new conclusion]].\nCheck zk_context headroom before editing MEMORY.\n";
/**
 * Root WORKFLOW.md: only needed when modifying existing notes, so it is not injected or budgeted.
 * Injecting it would let AGENTS.md bloat displace MEMORY — these rules are low-frequency but important, good for on-demand reading.
 */
export declare const WORKFLOW_TEMPLATE = "<!-- zdiary-workflow: v1 -->\n\n# Workflow for Editing Notes (read on demand)\n\n> Generated by dsh-zdiary-kit. AGENTS.md holds only rules needed every turn; read this page when modifying existing notes.\n> It is excluded from search; do not append to it (rewrite the whole file so git diff stays reviewable).\n\n## Classify First When New Information Conflicts with Old Notes\n\n1. **temporal update** \u2014 facts changed over time: rewrite the current conclusion; move the old value with its date into a Changelog section.\n2. **context variant** \u2014 answers differ by context: keep the original conclusion; add a section \"For X:\" describing the branch.\n3. **contradiction** \u2014 same period and context conflict: change nothing; write both paths and the conflict into DREAMS.md and wait for a human decision.\n\nWhen unsure, treat it as 3: flagging costs far less than silently rewriting.\n\n## Before Editing MEMORY.md\n\nDry-run first with zk_memory_write (default dry_run): it enforces capacity, dates, and [[sources]] by the same rules and never silently truncates.\nThen check zk_context headroom and dropCandidates: if headroom is low, retire / trim old entries first so a new conclusion does not displace the oldest.\nproposed_entry predicts whether truncation triggers; same-day entries are decided by position (sameDateCount), and the plugin does not guess which is more used.\n\n## Produce a Checklist Before Editing\n\n1. Find possibly affected notes with zk_search / zk_query;\n2. List \"which notes to change and which category each change belongs to\";\n3. Wait for user confirmation, then edit one by one.\n\nStarting without an agreed scope = whole-library drift. No exceptions.\n\n## When to Create a New Note\n\n- Concepts / entities likely to recur \u2192 notes/concepts/ or notes/entities/;\n- One-off source \u2192 create only a source note;\n- Outdated old conclusion \u2192 zk_supersede (dry run by default), never delete files.\n\n## Links\n\nzk_link connects only real conceptual relationships, not surface similarity. Link once at a note's first mention.\n\n## Do Not\n\n- Write to raw/: it is read-only source material; writes are unsearchable and the tool rejects them.\n- Run an unscoped \"update the wiki\".\n- Manually edit status or move files \u2014 use zk_supersede.\n- Manually mv / rename files \u2014 use zk_rename (dry run by default; rewrites [[backlinks]] and sources in MEMORY.md).\n";
