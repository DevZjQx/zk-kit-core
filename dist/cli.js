#!/usr/bin/env node
/**
 * Human-friendly CLI (uses the same lib as the agent's zk_* tools; no duplicated implementation).
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, writeConfig, selectNotebook, isNotebookName, CONFIG_KEYS } from './config/store.js';
import { CFG_FILE } from './config/paths.js';
import { NOTE_KINDS, ensureNotebook, fixGroupConfig, groupOverlapNotes, newNoteDir, structureStatus } from './lib/notebook.js';
import { buildMemoryPayload, formatFileShares } from './lib/memory.js';
import { installZk, sourceLabel } from './lib/install.js';
import { resolveZk, searchNotesDetailed, queryNotes, createNote, readNote, findNote, appendToNote, ensureDailyNote, appendDaily, linkNotes, notebookStats, indexNotebook, indexPolicy, taglessCjkWarning, hasNotebook, localDate, ZkError, allNotes, parseErrorWarnings, indexLagHint, walkFrom, } from './lib/zk.js';
import { formatLintExtras, formatMemoryLinks, formatOneWay, lintNotebook, personaStatus, timelineStatus } from './lib/lint.js';
import { assembleRecall } from './lib/recall.js';
import { entryPointLines, entryPointsOf } from './lib/entry-points.js';
import { archivedCounterparts, describeCounterEntries } from './lib/archive-probe.js';
import { dreamNotebook, STALE_DAYS, verifyMemoryClaim } from './lib/dream.js';
import { isVerificationVerdict, readMemoryVerifications, VERDICTS } from './lib/memory-verification.js';
import { correctMemoryClaim } from './lib/memory-correction.js';
import { tidyTags } from './lib/tidy.js';
const HELP = `zk-kit — command line for dsh-zdiary-kit

  zk-kit doctor                       Self-check: zk / notebook / templates / groups / index
  zk-kit install [version]            Install managed zk (defaults to configured version)
  zk-kit init [--with-agents] [--with-persona]
                                      Create (or fill in) the notebook; in flat mode AGENTS.md is written only with --with-agents; --with-persona writes the PERSONA.md template (only if missing)
  zk-kit groups [--fix] [--dry-run]  Compare config groups with .zk/config.toml (dry run by default; --fix only changes plugin-created paths and backs up first)
  zk-kit persona                     Persona status: PERSONA.md usage / cap / checks (read-only)
  zk-kit new --title T [--name filename] [--summary summary] [--body B] [--tags a,b] [--dir notes] [--type source|concept|entity|pattern]
  zk-kit search [query] [--tags a,b] [--since date] [--limit 5] [--json]
  zk-kit recall [query] [--budget 500] [--limit 30] [--tags a,b] [--fit whole|degrade] [--json]
                                      Search + assemble context within a word budget (read-only; with --fit degrade, entries that do not fit fall back to index lines and retry)
  zk-kit walk <seed> [--direction both|in|out] [--limit 10] [--json]
                                      One-hop neighbors (reverse lookup per note, no full graph; --limit applies per direction; seed can be path / exact title / id, read-only)
  zk-kit read <path> | --query query [--max-chars n] [--json]
  zk-kit daily [--entry paragraph] [--date yesterday]
  zk-kit append <path> --text paragraph [--heading heading]
  zk-kit link <source path> <target path or title>
  zk-kit lint [--stale-days 90] [--links-only] [--include-provenance] [--max 50]
                                      Checks: broken links / orphans / untagged / one-way links / stale / duplicate titles (read-only)
  zk-kit dream [--days N]             Promotion material: new in window / daily loose ends / most cited (read-only; without days, window follows DREAMS.md last dream)
  zk-kit verify <claim-id> --verdict pending|supported|contradicted|insufficient [--json]
  zk-kit verify --history [--json]   Show saved MEMORY reviews
  zk-kit correct <claim-id> --replacement '- New conclusion' [--confirm] [--json]
                                      Preview by default; --confirm writes and reruns Recall
  zk-kit tidy [--fix]                 Remove body tag paragraphs duplicated in frontmatter (dry run by default; --fix writes, idempotent)
  zk-kit query [-- <zk list args>]    Pass through to zk list (--notebook-dir / --format / -x are replaced)
  zk-kit index                        Rebuild index
  zk-kit notebooks                    List all notebooks (* is active; [flat/layered] is each structure)
  zk-kit notebooks add name path      Add a notebook (empty path = <workspace>/zdiary; structure matches current notebook)
  zk-kit notebooks use name           Switch default notebook (applies to new sessions; auto-initializes target, idempotent)
  zk-kit notebooks remove name        Remove a notebook from config (config only; disk dirs and notes kept; keep at least one; removing active switches to first remaining)
  zk-kit config [get [key]]           Show config (no key = all; unknown key errors)
  zk-kit config set key=value [...]   Change config (writes config only, no mkdir; structure edits current notebook, then run zk-kit init)

All subcommands except doctor / help / config set support --json for structured output.`;
function parse(argv) {
    const out = { pos: [], flags: {} };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--') {
            out.pos.push(...argv.slice(i + 1));
            break;
        }
        if (!a.startsWith('--')) {
            out.pos.push(a);
            continue;
        }
        const eq = a.indexOf('=');
        if (eq > 0) {
            out.flags[a.slice(2, eq)] = a.slice(eq + 1);
            continue;
        }
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
            out.flags[key] = next;
            i++;
        }
        else {
            out.flags[key] = true;
        }
    }
    return out;
}
const str = (v) => (v === true || v === undefined ? '' : String(v));
const list = (v) => str(v).split(/[,\uFF0C]/).map((s) => s.trim()).filter(Boolean);
const print = (value, asJson) => {
    console.log(asJson || typeof value !== 'string' ? JSON.stringify(value, null, 2) : value);
};
/** Human-readable config value: flatten arrays, notebooks as name=path [structure], others as-is (`print` JSONifies non-strings) */
const fmtValue = (v) => {
    if (Array.isArray(v))
        return v.length ? v.join(', ') : '[]';
    if (v && typeof v === 'object') {
        return Object.entries(v)
            .map(([k, val]) => {
            const entry = val;
            if (entry && typeof entry === 'object' && 'path' in entry) {
                return `${k}=${String(entry.path ?? '') || '(default)'} [${String(entry.structure ?? '')}]`;
            }
            return `${k}=${String(val ?? '') || '(default)'}`;
        })
            .join(', ');
    }
    return String(v);
};
const KEYS = CONFIG_KEYS;
const isKey = (k) => KEYS.includes(k);
const USAGE_CONFIG = `Usage: zk-kit config [get [key]] | zk-kit config set key=value [key=value ...] (keys: ${KEYS.join(' / ')})`;
const USAGE_NOTEBOOKS = 'Usage: zk-kit notebooks [add name path | use name | remove name]';
/** List notebooks: resolved path + structure + whether it is a zk notebook (switching changes active; subdirectories are global) */
function notebookList(cfg) {
    const names = Object.keys(cfg.notebooks);
    const width = Math.max(7, ...names.map((n) => n.length));
    const lines = [`${names.length} notebook${names.length === 1 ? '' : 's'} (active: ${cfg.active}):`];
    for (const name of names) {
        const target = selectNotebook(cfg, name);
        const mark = name === cfg.active ? '*' : ' ';
        lines.push(`${mark} ${name.padEnd(width)}  ${target.notebook} [${target.structure}]${hasNotebook(target) ? '' : ' (not a zk notebook — run zk-kit init)'}`);
    }
    return lines.join('\n');
}
/**
 * Auto-initialize the target notebook after switching (ensureNotebook is idempotent, fills gaps only).
 * Failure only warns and does not change exit code — the switch is already persisted; the return value is appended to human output.
 */
async function autoInit(next) {
    try {
        const r = await ensureNotebook(next);
        return r.initialized ? ' (auto-initialized)' : '';
    }
    catch (err) {
        console.error(`⚠️ Auto-initialization failed: ${err instanceof Error ? err.message : String(err)} — run zk-kit init to retry`);
        return '';
    }
}
/** Error when a notebook name is missing: list existing ones so a typo does not need another list run */
function missingNotebook(name, cfg) {
    return new ZkError(`No such notebook: ${name || '(empty)'} (existing: ${Object.keys(cfg.notebooks).join(', ')})`);
}
function noteList(notes) {
    if (!notes.length)
        return 'No matching notes';
    const lines = [`${notes.length} note${notes.length === 1 ? '' : 's'}:`];
    for (const [i, n] of notes.entries()) {
        const tags = n.tags.length ? ' · ' + n.tags.map((t) => '#' + t).join(' ') : '';
        lines.push(`${i + 1}. ${n.title || n.path}\n   ${n.path} · ${localDate(n.created)}${tags}${n.lead ? '\n   ' + n.lead : ''}`);
    }
    return lines.join('\n');
}
function lintReport(r) {
    const sample = (items) => {
        const head = items.slice(0, 5).map((n) => n.path).join(', ');
        return items.length > 5 ? head + ' …' : head;
    };
    const row = (label, total, items) => total === 0 ? `✓ ${label}: 0` : `✗ ${label}: ${total} note${total === 1 ? '' : 's'} — ${sample(items)}`;
    const lines = [`Lint ${r.notebook}: ${r.notes} note${r.notes === 1 ? '' : 's'} (stale threshold ${r.staleDays} days)`];
    lines.push(r.parseErrors.total === 0
        ? '✓ Parse failures: 0'
        : `✗ Parse failures: ${r.parseErrors.total} note${r.parseErrors.total === 1 ? '' : 's'} — ` +
            r.parseErrors.items.slice(0, 5).map((e) => `${e.path} (${e.reason})`).join(', ') +
            (r.parseErrors.total > 5 ? ' …' : '') +
            ' | these notes are not indexed: unsearchable and absent from other checks; fix frontmatter and rerun');
    lines.push(row('Broken links', r.brokenLinks.total, r.brokenLinks.items));
    lines.push(row('Orphans', r.orphans.total, r.orphans.items));
    lines.push(row('Untagged', r.tagless.total, r.tagless.items));
    const oneWay = r.oneWayLinks;
    lines.push(formatOneWay(oneWay));
    lines.push(r.stale.total === 0
        ? '✓ Stale: 0'
        : `✗ Stale: ${r.stale.total} note${r.stale.total === 1 ? '' : 's'} — ` + r.stale.items.slice(0, 5).map((s) => `${s.path} (${s.modified})`).join(', '));
    lines.push(r.duplicateTitles.total === 0
        ? '✓ Duplicate titles: 0'
        : `✗ Duplicate titles: ${r.duplicateTitles.total} group${r.duplicateTitles.total === 1 ? '' : 's'} — ` + r.duplicateTitles.items.slice(0, 3).map((d) => `"${d.title}" → ${d.paths.join(' / ')}`).join('; '));
    const memLine = formatMemoryLinks(r.memoryLinks);
    if (memLine)
        lines.push(memLine);
    lines.push(...formatLintExtras(r));
    if (r.similarTitles.completeness === 'partial') {
        lines.push('⚠️ Similar-title check compared only some notes: possible misses' +
            (r.similarTitles.droppedGroups > 0 ? ` (${r.similarTitles.droppedGroups} group${r.similarTitles.droppedGroups === 1 ? '' : 's'} over 300 notes; only first 300 compared)` : '') +
            (r.completeness === 'partial' ? ' (note scan limit hit)' : ''));
    }
    if (r.completeness === 'partial')
        lines.push(`⚠️ Note count hit scan limit (${r.scanLimit} notes): results incomplete (can only miss, never false-positive)`);
    else if (r.completeness === 'unknown')
        lines.push('⚠️ Scan output could not be fully parsed: numbers below may not be complete (possible underreport)');
    if (oneWay.completeness === 'partial')
        lines.push('⚠️ Graph note load hit its limit: one-way links may be false positives (backlink edges not loaded)');
    else if (oneWay.completeness === 'unknown')
        lines.push('⚠️ Cannot confirm the one-way link edge set is complete (old zk did not report loaded note count): possible false positives');
    lines.push('(Report only; no files were modified)');
    return lines.join('\n');
}
function tidyReport(r) {
    const skipped = r.skipped > 0 ? ` (skipped ${r.skipped} note${r.skipped === 1 ? '' : 's'}: too large or unreadable)` : '';
    const head = r.dryRun
        ? `Dry run: ${r.notes} note${r.notes === 1 ? '' : 's'} cleanable / ${r.paragraphs} paragraph${r.paragraphs === 1 ? '' : 's'} (no files changed)`
        : `Cleaned ${r.changed} note${r.changed === 1 ? '' : 's'} / ${r.paragraphs} paragraph${r.paragraphs === 1 ? '' : 's'}`;
    const lines = [`Clean body tags: scanned ${r.scanned} note${r.scanned === 1 ? '' : 's'}${skipped} — ${head}`];
    if (r.truncated)
        lines.push('⚠️ Note count hit scan limit: results incomplete (can only miss, never over-clean)');
    if (r.notes === 0 && r.drift.length === 0) {
        lines.push('✓ No body tag paragraphs to clean');
        return lines.join('\n');
    }
    for (const item of r.items.slice(0, 20)) {
        lines.push(`  ${item.path} (${item.paragraphs} paragraph${item.paragraphs === 1 ? '' : 's'}: ${item.tags.map((t) => '#' + t).join(' ')})`);
    }
    if (r.items.length > 20)
        lines.push(`  … ${r.items.length - 20} more note${r.items.length - 20 === 1 ? '' : 's'}`);
    if (r.drift.length > 0) {
        lines.push(`⚠️ Body tags missing from frontmatter: ${r.drift.length} note${r.drift.length === 1 ? '' : 's'} — untouched (deleting loses tags, union revives old words)`);
        for (const item of r.drift.slice(0, 5)) {
            lines.push(`  ${item.path} (${item.tags.map((t) => '#' + t).join(' ')})`);
        }
        if (r.drift.length > 5)
            lines.push(`  … ${r.drift.length - 5} more note${r.drift.length - 5 === 1 ? '' : 's'}`);
    }
    if (r.dryRun && r.notes > 0)
        lines.push('Add --fix to write (removes only tag paragraphs and extra blank lines, never conclusions)');
    else if (!r.dryRun && r.notes > 0)
        lines.push('(Cleaned notes disappear next run; index marked dirty and refreshed on next search)');
    return lines.join('\n');
}
function dreamReport(r) {
    const lines = [
        `Dream: last ${r.windowDays} days (since ${r.since}) — window ${r.counts.window} notes (journal ${r.counts.daily}) · candidates ${r.counts.candidates} · rejected ${r.counts.rejected} · loose ends ${r.counts.looseEnds} · promoted ${r.counts.promoted} · backlog ${r.counts.backlog}`,
    ];
    // Headroom uses memory-side total words: reporting content words only says "10 left" when frame and notices already ate it;
    // persona is injected separately and not budgeted, so subtract it from totalWords, do not call it "prompt".
    const memoryTotal = r.memory.totalWords - r.memory.personaWords;
    const promptWords = Math.max(0, memoryTotal - r.memory.words);
    lines.push(`Memory: content ${r.memory.words}/${r.memory.budget} words + prompts ${promptWords} = ${memoryTotal} words (headroom ${r.memory.headroom})` +
        (r.memory.personaWords > 0 ? ` · persona ${r.memory.personaWords} words (injected separately, not in memory budget)` : ''));
    if (r.missingId > 0)
        lines.push(`· Stable ID: ${r.missingId} note${r.missingId === 1 ? '' : 's'} missing id — new notes get one automatically; old notes warned only, never backfilled`);
    if (r.retireCandidates.length) {
        lines.push('Consider retiring:');
        for (const c of r.retireCandidates.slice(0, 10)) {
            const when = c.date ? `${c.date} (${c.age} days)` : 'undated';
            const why = c.reason === 'stale'
                ? `not reviewed for over ${STALE_DAYS} days`
                : c.reason === 'source-superseded' ? 'source archived' : 'source missing';
            lines.push(`  · ${c.entry} — ${when} · ${why}`);
        }
    }
    if (r.evidence) {
        const e = r.evidence;
        lines.push(`Evidence check: ${e.total} live conclusion${e.total === 1 ? '' : 's'} · ${e.unverified} without checkable material`);
        if (e.verificationError)
            lines.push(`  ⚠ ${e.verificationError}`);
        for (const x of e.entries.slice(0, 10)) {
            lines.push(`  · ${x.entry}${x.unverified ? '  ⚠ no checkable material' : ''}`);
            lines.push(`      MEMORY.md:${x.line} · ${x.claimId} · ${x.verdict} · evidence ${x.evidenceStatus}${x.superseded ? ' · superseded' : ''}${x.lastVerification ? ` · reviewed ${x.lastVerification.checkedAt}` : ''}`);
            for (const s of x.sources.slice(0, 3)) {
                const bits = [];
                if (s.urls.length)
                    bits.push('source ' + s.urls.join(', '));
                if (s.quotes.length)
                    bits.push('quotes ' + s.quotes.join(' / '));
                if (s.links.length)
                    bits.push('one more hop ' + s.links.join(', '));
                lines.push(`      ${s.hop === 2 ? '↳ ' : ''}${s.path}${bits.length ? ': ' + bits.join(' · ') : ''}`);
            }
            for (const loc of x.locations) {
                const detail = loc.toolName ?? loc.role ?? loc.type;
                lines.push(`      ${loc.path}:${loc.line} · session ${loc.sessionId} · event ${loc.eventId} (${detail}) · via ${loc.from}`);
            }
            for (const issue of x.issues) {
                const target = issue.anchor === undefined ? issue.target : `${issue.target}#${issue.anchor}`;
                lines.push(`      ⚠ ${issue.from}: ${target} (${issue.reason})`);
            }
        }
        lines.push('  Review the cited material to assess each conclusion.');
    }
    if (r.newNotes.length) {
        lines.push('Promotion candidates:');
        for (const [i, n] of r.newNotes.slice(0, 10).entries()) {
            const tags = n.tags.length ? ' · ' + n.tags.map((t) => '#' + t).join(' ') : '';
            const lead = n.lead ? `\n     ${n.lead}` : '';
            const citedBy = n.citedBy.length ? `\n     cited by: ${n.citedBy.join(', ')}` : '';
            const used = n.daysMentioned > 0 ? ` · journal ${n.daysMentioned} day${n.daysMentioned === 1 ? '' : 's'}` : '';
            lines.push(`  ${i + 1}. ${n.title || n.path}  [${n.type || '—'} · ${n.authority || '—'}]  ${n.path}${tags} · cited ${n.cited}${used}${lead}${citedBy}`);
        }
        if (r.newNotes.length > 10)
            lines.push(`  … ${r.newNotes.length - 10} more note${r.newNotes.length - 10 === 1 ? '' : 's'}`);
    }
    if (r.alreadyPromoted.length) {
        lines.push('Already in MEMORY (not repeated):');
        for (const n of r.alreadyPromoted.slice(0, 10)) {
            lines.push(`  · ${n.title || n.path} (${n.path}) · ${n.promotedBy === 'link' ? 'matched by link' : 'title appears in an entry'}`);
        }
        if (r.alreadyPromoted.length > 10)
            lines.push(`  … ${r.alreadyPromoted.length - 10} more note${r.alreadyPromoted.length - 10 === 1 ? '' : 's'}`);
    }
    if (r.backlog.length) {
        lines.push('Outside window and still unpromoted (by citations):');
        for (const n of r.backlog.slice(0, 10))
            lines.push(`  · ${n.title || n.path} (${n.path}) · cited ${n.cited}`);
        if (r.counts.backlog > r.backlog.length)
            lines.push(`  … ${r.counts.backlog - r.backlog.length} more note${r.counts.backlog - r.backlog.length === 1 ? '' : 's'}`);
    }
    if (r.rejected.length) {
        lines.push('Rejected by mechanical rules (not candidates):');
        for (const x of r.rejected.slice(0, 10))
            lines.push(`  · ${x.title || x.path} (${x.path}): ${x.reason}`);
        if (r.rejected.length > 10)
            lines.push(`  … ${r.rejected.length - 10} more note${r.rejected.length - 10 === 1 ? '' : 's'}`);
    }
    if (r.dailyLooseEnds.length) {
        lines.push('Loose ends (daily):');
        for (const d of r.dailyLooseEnds.slice(0, 10))
            lines.push(`  · ${d.path}: ${d.items.join('; ')}`);
    }
    if (r.topCited.length) {
        lines.push('Most cited:');
        for (const [i, c] of r.topCited.slice(0, 5).entries()) {
            lines.push(`  ${i + 1}. ${c.title || c.path} (${c.path}) · cited ${c.cited} time${c.cited === 1 ? '' : 's'}` +
                (c.daysMentioned > 0 ? ` · journal ${c.daysMentioned} day${c.daysMentioned === 1 ? '' : 's'} (latest ${c.lastMentioned})` : ''));
        }
    }
    if (!r.newNotes.length && !r.dailyLooseEnds.length && !r.topCited.length)
        lines.push('No new material in this window.');
    if (r.completeness === 'partial')
        lines.push(`⚠️ Note count hit scan limit (${r.scanLimit} notes): window and ranking are incomplete`);
    else if (r.completeness === 'unknown')
        lines.push('⚠️ Scan output could not be fully parsed: window and ranking may be incomplete');
    if (r.graphSkipped) {
        lines.push(`⚠️ Library exceeds full-graph cap (${r.graphBudget} notes); inbound links not computed this run: cited counts and topCited are empty, not proof of no citations; tune "Full graph cap (notes)" (graphBudgetNotes) in settings`);
    }
    lines.push('(Report only: write MEMORY.md / DREAMS.md yourself per AGENTS.md)');
    return lines.join('\n');
}
/** Group path overlap: config = config itself conflicts (⚠️), file = already colliding in config.toml (✗) */
function overlapLines(st) {
    return groupOverlapNotes(st).map((note) => `${note.level === 'file' ? '✗' : '⚠️'} ${note.text}`);
}
function groupsReport(cfg, st, fixed) {
    if (fixed) {
        if (!fixed.changed) {
            // A skip is not "nothing to fix" — it is "wanted to fix but could not"; say which one was not changed
            const skipped = fixed.updates.filter((update) => update.action === 'skip');
            const lines = [`Group config: ${fixed.notebook} — ${skipped.length ? 'no files written' : 'nothing to fix (no files written)'}`];
            for (const update of skipped)
                lines.push(`  · ${update.name}: unchanged — ${update.reason ?? ''}`);
            for (const warning of fixed.warnings)
                lines.push('⚠️ ' + warning);
            return lines.join('\n');
        }
        const lines = [`Fixed group config: ${fixed.notebook} (backup ${fixed.backup})`];
        for (const update of fixed.updates) {
            if (update.action === 'paths') {
                lines.push(`  ✓ ${update.name}: ${update.actualPaths?.join(', ') ?? 'unparseable'} → ${update.expectedPaths.join(', ')}`);
            }
            else if (update.action === 'rename') {
                lines.push(`  ✓ ${update.from} → ${update.name} (header only; paths and templates unchanged)`);
            }
            else if (update.action === 'append') {
                lines.push(`  + ${update.name}: appended ${update.expectedPaths.join(', ')}`);
            }
            else {
                lines.push(`  · ${update.name}: unchanged — ${update.reason ?? ''}`);
            }
        }
        lines.push(...overlapLines(st));
        for (const warning of fixed.warnings)
            lines.push('⚠️ ' + warning);
        lines.push('(Only plugin-created group paths / headers changed; template / extra / custom groups untouched)');
        return lines.join('\n');
    }
    const lines = [`Group config: ${cfg.notebook}${st.groupsOk ? ' (matches config)' : ''}`];
    if (!fs.existsSync(path.join(cfg.notebook, '.zk', 'config.toml'))) {
        lines.push('✗ No .zk/config.toml yet — run zk-kit init first');
        return lines.join('\n');
    }
    for (const group of st.groups) {
        if (!group.present) {
            lines.push(group.conflict
                ? `✗ ${group.name}: missing (path ${group.expectedPaths.join(', ')} is occupied by group "${group.conflict}")`
                : `✗ ${group.name}: missing (expected ${group.expectedPaths.join(', ')})`);
        }
        else if (group.duplicate) {
            lines.push(`⚠️ ${group.name}: appears multiple times, cannot parse`);
        }
        else if (!group.pathsOk) {
            lines.push(`⚠️ ${group.name}: expected ${group.expectedPaths.join(', ')}, actual ${group.actualPaths?.join(', ') ?? 'unparseable'}` +
                (group.actualPaths === null ? ' (possibly a multiline array; edit .zk/config.toml manually)' : ''));
        }
        else {
            const template = group.templateOk ? '' : ` · template=${group.actualTemplate ?? '(none)'} (config expects ${group.expectedTemplate})`;
            lines.push(`✓ ${group.name}: ${group.actualPaths?.join(', ')}${template}`);
        }
    }
    lines.push(...overlapLines(st));
    lines.push('(Dry run: no file changes; --fix only changes paths of dsh-zdiary-kit groups and backs up .zk/config.toml.bak first)');
    return lines.join('\n');
}
async function doctor() {
    const cfg = config();
    const zk = await resolveZk(cfg);
    const rows = [];
    rows.push(`${zk ? '✓' : '✗'} zk: ${zk ? `${zk.version} (${zk.source}) ${zk.bin}` : 'not found — run zk-kit install'}`);
    const exists = hasNotebook(cfg);
    rows.push(`${exists ? '✓' : '✗'} Notebook: ${cfg.notebook}${exists ? '' : ' (not a zk notebook — run zk-kit init)'}`);
    const template = path.join(cfg.notebook, '.zk', 'templates', 'daily.md');
    rows.push(`${fs.existsSync(template) ? '✓' : '✗'} Journal template: ${template}`);
    const st = structureStatus(cfg);
    for (const group of st.groups) {
        if (!group.present) {
            rows.push(group.conflict
                ? `✗ group ${group.name}: missing (expected ${group.expectedPaths.join(', ')}, occupied by group "${group.conflict}"; run zk-kit groups --fix)`
                : `✗ group ${group.name}: missing (expected ${group.expectedPaths.join(', ')}; run zk-kit groups --fix)`);
        }
        else if (group.duplicate) {
            rows.push(`⚠️ group ${group.name}: appears multiple times, cannot parse — inspect .zk/config.toml manually`);
        }
        else if (!group.pathsOk) {
            rows.push(`⚠️ group ${group.name}: expected ${group.expectedPaths.join(', ')}, actual ${group.actualPaths?.join(', ') ?? 'unparseable'}` +
                (group.actualPaths === null ? ' (possibly a multiline array — edit .zk/config.toml manually)' : ' (run zk-kit groups --fix)'));
        }
        else {
            const templateNote = group.templateOk ? '' : ` · template=${group.actualTemplate ?? '(none)'}`;
            rows.push(`✓ group ${group.name}: ${group.actualPaths?.join(', ')}${templateNote}`);
        }
    }
    rows.push(...overlapLines(st));
    const structureOk = st.ready && (!st.agents.required || st.agents.present);
    const drift = st.mode === 'flat' && st.extra.length
        ? ` · ⚠️ layered directories on disk ${st.extra.join(', ')}: new notes land in ${cfg.notesDir}/ root`
        : '';
    rows.push(`${structureOk ? '✓' : '✗'} Structure: ${st.mode} · ` +
        (st.ready ? `all ${st.dirs.length} directories present` : `missing ${st.missing.join(', ')} (run zk-kit init)`) +
        (st.agents.required ? (st.agents.present ? ' · AGENTS.md ready' : ' · missing AGENTS.md (run zk-kit init)') : '') +
        drift);
    if (exists) {
        const timeline = timelineStatus(cfg);
        // Name skipped notes too: omitting them equals "checked, no problems"
        const skipped = timeline.skipped > 0 ? `; skipped ${timeline.skipped} note${timeline.skipped === 1 ? '' : 's'}` : '';
        rows.push(timeline.total > 0
            ? `· Timeline: ${timeline.total} issue${timeline.total === 1 ? '' : 's'} (${timeline.notes} notes${skipped}; see zk_lint for details)`
            : `· Timeline: 0 issues${skipped}`);
    }
    const payload = buildMemoryPayload(cfg);
    const present = payload.files.filter((f) => f.present);
    rows.push(present.length === 0
        ? '✓ Memory: not enabled (no AGENTS.md / USER.md / MEMORY.md at root)'
        : `${payload.words <= payload.budget ? '✓' : '✗'} Memory: ${payload.words}/${payload.budget} words (${formatFileShares(payload.files, payload.tocWords)})` +
            (payload.truncatedWords > 0 ? `, truncated ${payload.truncatedWords} words` : '') +
            (payload.retiredWords > 0 ? `, ${payload.retiredWords} words omitted as retired` : ''));
    const c = payload.persona;
    rows.push(c.present
        ? `${c.overBudget ? '⚠️' : '✓'} Persona: body (incl. heading) ${c.contentWords}/${c.budget} words (${c.files.filter((f) => f.present).map((f) => `${f.name} ${f.words} words`).join(' · ')})` +
            (c.overBudget ? `, over by ${c.overWords} words (persona not truncated)` : '')
        : '· Persona: not enabled (no PERSONA.md at root — run zk-kit init --with-persona)');
    // Missing file = not enabled; no need to repeat the line above with ⚠️; only check old versions / placeholders
    if (c.present) {
        const personaIssues = personaStatus(cfg).items;
        if (personaIssues.length > 0) {
            rows.push(`⚠️ Persona checks: ${personaIssues.map((i) => `${i.file} ${i.detail}`).join('; ')}`);
        }
    }
    if (exists) {
        // Memory in use but no working conventions: normal in default installs (flat does not write AGENTS.md automatically),
        // at the cost of "each conclusion with source / read source to verify / weekly consolidation" and weekly reminders not applying.
        const hasMemory = fs.existsSync(path.join(cfg.notebook, 'MEMORY.md'));
        const hasAgents = fs.existsSync(path.join(cfg.notebook, 'AGENTS.md'));
        if (hasMemory && !hasAgents) {
            rows.push(`⚠️ Memory active but AGENTS.md missing: conventions and weekly reminder disabled — run zk-kit init --with-agents (or settings "Write AGENTS.md template")`);
        }
    }
    if (zk && exists) {
        try {
            const s = await notebookStats(cfg);
            rows.push(`✓ Index: ${s.notes} notes / ${s.tags} tags / broken links ${s.brokenLinks} / orphans ${s.orphans}`);
            // External edits (not through tools) set no dirty flag: coarse check via db and directory mtimes; hint only, never auto-rebuild
            const lag = indexLagHint(cfg);
            if (lag)
                rows.push(`⚠️ Index may be stale: ${lag}`);
            // Notes with malformed frontmatter are not indexed: zk only mutters on stderr; collect proactively or nobody knows
            const warnings = [];
            await allNotes(cfg, { warnings });
            const parseErrors = parseErrorWarnings(cfg, warnings);
            if (parseErrors.length > 0) {
                rows.push(`⚠️ Parse failures: ${parseErrors.length} note${parseErrors.length === 1 ? '' : 's'} — ` +
                    parseErrors.slice(0, 3).map((e) => `${e.path} (${e.reason})`).join(', ') +
                    ' (not indexed: unsearchable and absent from all checks)');
            }
        }
        catch (err) {
            rows.push('✗ Index: ' + (err instanceof Error ? err.message : String(err)));
        }
    }
    console.log(rows.join('\n'));
    // ⚠️ is a content issue (bad notes), not a broken install — do not let it flip doctor's exit code;
    // · is "not enabled / not configured" (e.g. missing persona file): also not a broken install
    return rows.every((r) => r.startsWith('✓') || r.startsWith('⚠️') || r.startsWith('·'));
}
async function main() {
    const argv = process.argv.slice(2);
    const cmd = argv[0] ?? 'doctor';
    const raw = argv.slice(1);
    const { pos, flags } = parse(raw);
    const json = flags.json === true;
    const cfg = config();
    switch (cmd) {
        case 'doctor':
        case 'status':
            if (!(await doctor()))
                process.exitCode = 1;
            return;
        case 'install': {
            const version = (str(flags.version) || pos[0] || cfg.zkVersion).replace(/^v/i, '');
            // Same validation as settings /install: version enters URL and cache filename
            if (!/^\d+\.\d+\.\d+$/.test(version))
                throw new ZkError('Invalid version: ' + version);
            const result = await installZk(version);
            print(json ? result : `Installed zk ${result.version} → ${result.path}\nSource: ${sourceLabel(result.mirror)} (${result.url})`, json);
            return;
        }
        case 'init': {
            const withAgents = flags['with-agents'] === true || flags['with-agents'] === 'true';
            const withPersona = flags['with-persona'] === true || flags['with-persona'] === 'true';
            const r = await ensureNotebook(cfg, undefined, { withAgents, withPersona });
            print(json ? r : `Notebook ${r.notebook} (structure ${cfg.structure})\n` +
                `Init: ${r.initialized ? 'yes' : 'already a notebook'} · Dirs: ${r.dirsCreated.length ? 'created ' + r.dirsCreated.join(', ') : 'complete'}\n` +
                `Templates: ${r.templatesWritten.length ? r.templatesWritten.join(' / ') : 'already present'} · Groups: ${r.groupsAdded.length ? r.groupsAdded.join(' / ') : 'already present'} · AGENTS.md: ${r.agentsWritten ? 'written' : (cfg.structure === 'layered' || withAgents ? 'already present' : 'not written (flat needs --with-agents)')} · WORKFLOW.md: ${r.workflowWritten ? 'written' : (cfg.structure === 'layered' ? 'already present' : 'not written in flat')} · Persona: ${withPersona ? (r.personaWritten ? 'wrote PERSONA.md' : 'PERSONA.md already present') : 'not written (needs --with-persona)'}` +
                (r.groupWarnings.length ? `\n⚠️ ${r.groupWarnings.join('\n⚠️ ')}` : ''), json);
            return;
        }
        case 'persona': {
            const payload = buildMemoryPayload(cfg);
            const c = payload.persona;
            const issues = personaStatus(cfg);
            if (!json) {
                if (!c.present) {
                    print(`Persona: not enabled (no PERSONA.md at root)\nWrite template: zk-kit init --with-persona; after that missing file = not enabled and not an error; placeholders {{...}} are filled by humans.`, false);
                }
                else {
                    const files = c.files.filter((f) => f.present).map((f) => `${f.name} ${f.words} words`).join(' · ');
                    const lines = [
                        `Persona: body (incl. heading) ${c.contentWords}/${c.budget} words (${files})` +
                            (c.overBudget ? ` · over by ${c.overWords} words (persona not truncated)` : ''),
                        `Injection: ${c.words} words${c.noticeWords > 0 ? ` (body ${c.contentWords} + notices ${c.noticeWords})` : ''} · before memory, always injected, never truncated`,
                        `Total: body persona ${c.contentWords} + memory ${payload.words} = ${c.contentWords + payload.words} words; memory payload ${payload.totalWords} words`,
                    ];
                    for (const i of issues.items)
                        lines.push(`⚠️ ${i.file} ${i.detail}`);
                    print(lines.join('\n'), false);
                }
            }
            else {
                print({ persona: c, issues }, true);
            }
            return;
        }
        case 'groups': {
            const fix = flags.fix === true || flags.fix === 'true';
            const dryRun = flags['dry-run'] === true || flags['dry-run'] === 'true';
            if (fix && !dryRun) {
                const result = fixGroupConfig(cfg);
                print(json ? { ...structureStatus(cfg), fix: result } : groupsReport(cfg, structureStatus(cfg), result), json);
                return;
            }
            const st = structureStatus(cfg);
            print(json ? { ...st, dryRun: true } : groupsReport(cfg, st, null), json);
            return;
        }
        case 'new': {
            const title = str(flags.title) || pos[0] || '';
            if (!title)
                throw new ZkError('Usage: zk-kit new --title title [--summary summary] [--name filename] [--body body] [--tags a,b] [--dir dir] [--type type]');
            const type = str(flags.type) || undefined;
            if (type && !NOTE_KINDS.includes(type)) {
                throw new ZkError(`--type must be one of: ${NOTE_KINDS.join(' / ')}`);
            }
            const tags = [...new Set([...cfg.defaultTags, ...list(flags.tags)]
                    .map((t) => t.trim().replace(/^#+/, ''))
                    .filter(Boolean))];
            const body = str(flags.body);
            const created = await createNote(cfg, {
                title,
                name: str(flags.name) || undefined,
                summary: str(flags.summary) || undefined,
                content: body,
                dir: newNoteDir(cfg, { dir: str(flags.dir) || undefined, type }),
                type,
                tags,
            });
            const archived = created.archived;
            print(json ? { ...created, tags } : `Created ${created.path}${tags.length ? ' · ' + tags.map((t) => '#' + t).join(' ') : ''}`, json);
            if (created.summaryWarning)
                console.error('⚠️ ' + created.summaryWarning);
            const tagWarning = taglessCjkWarning(title, body, tags);
            if (tagWarning)
                console.error('⚠️ ' + tagWarning);
            for (const hit of created.tagHints) {
                console.error(`⚠️ Similar tag: ${hit.kind === 'case' ? 'case variant' : 'similar'} #${hit.input} ≈ #${hit.tag} (${hit.count} notes) — edit this note's tags to unify`);
            }
            for (const hit of archived) {
                console.error(`⚠️ Archive has an old conclusion with the same title: ${hit.path}${hit.reason ? ` (retired because: ${hit.reason})` : ' (no retirement reason recorded)'} — read it first; reuse the title only if it is not the same conclusion`);
            }
            return;
        }
        case 'search': {
            const query = pos[0] || str(flags.query) || undefined;
            const result = await searchNotesDetailed(cfg, {
                query,
                tags: list(flags.tags),
                since: str(flags.since) || undefined,
                limit: Number(str(flags.limit)) || 10,
                // R1: with query and no --sort, preserve FTS relevance order
                sort: str(flags.sort) || (query ? 'relevance' : 'created-desc'),
            });
            const how = result.matchStrategy === 'mixed'
                ? '\n(CJK query: full-text + substring merged, filling in what full-text index missed)'
                : result.matchStrategy === 'regex' ? '\n(no full-text results, fell back to substring matching)' : '';
            // Same rule as zk_search: MEMORY entry points + dead-end probe (both zero-child-process local reads), shared wording
            const entryPoints = entryPointsOf(cfg, result.notes, { query });
            const entryLines = entryPointLines(entryPoints.points, { truncated: entryPoints.truncated });
            const counters = describeCounterEntries(archivedCounterparts(cfg, result.notes, { query }), { zeroHit: !result.notes.length });
            const counterLines = counters ? '\n\n' + counters : '';
            print(json ? result.notes : noteList(result.notes) + how + entryLines + counterLines, json);
            return;
        }
        case 'recall': {
            await ensureNotebook(cfg);
            const r = await assembleRecall(cfg, {
                query: pos[0] || str(flags.query) || undefined,
                tags: list(flags.tags),
                since: str(flags.since) || undefined,
                until: str(flags.until) || undefined,
                limit: Number(str(flags.limit)) || undefined,
                budget: Number(str(flags.budget)) || undefined,
                // Same rule as zk_recall tool: only recognize degrade (whole is default behavior; omitting is equivalent)
                fit: str(flags.fit) === 'degrade' ? 'degrade' : undefined,
            });
            const kept = r.notes.filter((n) => n.included).length;
            const counters = describeCounterEntries({ entries: r.counterEntries, truncated: r.counterEntriesTruncated }, { zeroHit: !r.notes.length });
            // If entry block does not fit budget (entryPointsInText === false), restore it outside the body: same rule as tool, never silently drop
            const entries = entryPointLines(r.entryPoints, { truncated: r.entryPointsTruncated, skipQuery: r.entryPointsInText });
            // Hits all blocked by budget != no matches: never say "not in library" for "does not fit"
            const body = r.text || (r.notes.length
                ? `${r.notes.length} notes matched but none fit the ${r.budget}-word budget (--json notes[].reason explains each)`
                : 'No matching notes');
            print(json ? r : body +
                `\n\n(${r.used}/${r.budget} words · included ${kept}/${r.notes.length} notes)` +
                // Same as tool render: degradation is explicit state, not silent truncation (only with --fit degrade and actual degradation)
                (r.degraded ? `\n(${r.degraded} only listed as index lines (resolution=line); read full text with native read)` : '') +
                entries + (counters ? '\n\n' + counters : ''), json);
            return;
        }
        case 'walk': {
            const seed = pos[0] || str(flags.path);
            if (!seed)
                throw new ZkError('Usage: zk-kit walk <path / exact title / id> [--direction both|in|out] [--limit 10]');
            await ensureNotebook(cfg);
            const direction = (str(flags.direction) || 'both');
            if (!['both', 'in', 'out'].includes(direction))
                throw new ZkError(`Direction must be both / in / out: ${direction}`);
            const r = await walkFrom(cfg, {
                seed,
                direction,
                limit: Number(str(flags.limit)) || undefined,
                includeArchived: flags.include_archived === true,
            });
            if (json) {
                print(r, true);
                return;
            }
            if (!r.seed) {
                print(`Seed note not found: ${seed}\nProvide a path, exact title, or id; no guessing on partial matches`, false);
                return;
            }
            const head = `${r.notes.length} one-hop neighbor${r.notes.length === 1 ? '' : 's'} (seed ${r.seed.path})`;
            const lines = r.notes.map((n) => {
                const why = n.linkLine ? `\n   [${n.section || 'no section'}] ${n.linkLine}` : '';
                return `${n.relation === 'in' ? '←' : '→'} ${n.path}  ${n.title}${why}`;
            });
            print([head, ...lines, r.truncated ? '(neighbors truncated: limit reached)' : ''].filter(Boolean).join('\n'), false);
            return;
        }
        case 'read': {
            const target = str(flags.query) ? '' : (pos[0] ?? '');
            if (!target && !flags.query)
                throw new ZkError('Usage: zk-kit read <path> or zk-kit read --query query');
            const doc = target ? await readNote(cfg, target) : await findNote(cfg, str(flags.query));
            if (!doc)
                throw new ZkError('Note not found');
            const limit = Number(str(flags.maxChars)) || cfg.maxReadChars;
            const content = doc.content.length > limit ? doc.content.slice(0, limit) + '\n\n…(truncated)' : doc.content;
            print(json ? { ...doc, content } : `# ${doc.title}\n${doc.path}\n\n${content}`, json);
            return;
        }
        case 'daily': {
            const daily = await ensureDailyNote(cfg, { date: str(flags.date) || undefined });
            if (str(flags.entry))
                appendDaily(cfg, daily.path, str(flags.entry));
            print(json ? daily : `Journal ${daily.created ? 'created' : 'exists'}: ${daily.path}${str(flags.entry) ? ' (appended entry)' : ''}`, json);
            return;
        }
        case 'append': {
            const p = pos[0];
            if (!p || !str(flags.text))
                throw new ZkError('Usage: zk-kit append <path> --text paragraph');
            const r = appendToNote(cfg, p, str(flags.text), { heading: str(flags.heading) || undefined });
            print(json ? r : `Appended → ${r.path} (${r.bytes} bytes)`, json);
            return;
        }
        case 'link': {
            const [from, to] = [pos[0], pos[1]];
            if (!from || !to)
                throw new ZkError('Usage: zk-kit link <source path> <target path or title>');
            const r = await linkNotes(cfg, from, to);
            print(json ? r : `${r.from} → ${r.link}${r.added ? ' (added)' : ' (already present)'}`, json);
            return;
        }
        case 'lint': {
            await ensureNotebook(cfg);
            const r = await lintNotebook(cfg, {
                staleDays: Number(str(flags['stale-days'])) || 90,
                linksOnly: flags['links-only'] === true || flags['links-only'] === 'true',
                includeProvenance: flags['include-provenance'] === true || flags['include-provenance'] === 'true',
                oneWayMax: Number(str(flags['max'])) || undefined,
            });
            print(json ? r : lintReport(r), json);
            return;
        }
        case 'dream': {
            await ensureNotebook(cfg);
            // Without --days pass nothing: window follows DREAMS.md "last dream"; do not hard-code 7 days here
            const days = Number(str(flags.days));
            const r = await dreamNotebook(cfg, Number.isFinite(days) && days > 0 ? { days } : {});
            print(json ? r : dreamReport(r), json);
            return;
        }
        case 'verify': {
            const usage = `Usage: zk-kit verify <claim-id> --verdict ${VERDICTS.join('|')} [--json] or zk-kit verify --history [--json]`;
            if (flags.help === true) {
                print(usage, false);
                return;
            }
            if (Object.keys(flags).some((key) => !['json', 'history', 'verdict'].includes(key)) ||
                (flags.json !== undefined && !json))
                throw new ZkError(usage);
            if (flags.history === true && pos.length === 0 && flags.verdict === undefined) {
                const records = readMemoryVerifications(cfg);
                print(json ? records : records.map((record) => {
                    const refs = record.evidence.map(({ target, anchor, status }) => `    ${target}${anchor === undefined ? '' : `#${anchor}`} (${status})`);
                    return [`${record.checkedAt} · ${record.verdict} · evidence ${record.evidenceStatus}${record.superseded ? ' · superseded' : ''} · ${record.claimId}`, `  ${record.claim}`, ...refs].join('\n');
                }).join('\n') || 'No MEMORY verification records.', json);
                return;
            }
            const verdict = flags.verdict;
            if (pos.length !== 1 || flags.history !== undefined || !isVerificationVerdict(verdict))
                throw new ZkError(usage);
            const r = await verifyMemoryClaim(cfg, pos[0], verdict);
            print(json ? r : `Recorded ${r.verdict} · evidence ${r.evidenceStatus}${r.superseded ? ' · superseded' : ''} · ${r.checkedAt}`, json);
            return;
        }
        case 'correct': {
            const usage = `Usage: zk-kit correct <claim-id> --replacement "- New conclusion" [--confirm] [--json]`;
            const replacement = str(flags.replacement);
            if (pos.length !== 1 || !replacement || Object.keys(flags).some((key) => !['json', 'replacement', 'confirm'].includes(key))) {
                throw new ZkError(usage);
            }
            const result = await correctMemoryClaim(cfg, {
                claimId: pos[0], replacement,
                confirm: flags.confirm === true || flags.confirm === 'true',
            });
            print(json ? result : `${result.dryRun ? 'Preview' : 'Applied'} correction: ${result.affectedEntries} claim → ${result.replacement}` +
                `\nLinked notes to review (not modified): ${result.affectedNotes.join(', ') || 'none detected'}` +
                `\nExact policy-text matches (not modified): ${result.affectedRules.join(', ') || 'none detected'}` +
                `\nImpact scope: ${result.impact.scope}; ${result.impact.complete ? 'files checked' : `incomplete; unreadable: ${result.impact.unreadable.join(', ')}`}` +
                (result.dryRun ? '\nRe-run with --confirm to write.' : `\nRecall: replacement ${result.recall.foundReplacement ? 'found' : 'not found'}; stale claim ${result.recall.staleClaimPresent ? 'still found' : 'not found'}`), json);
            return;
        }
        case 'tidy': {
            await ensureNotebook(cfg);
            const fix = flags.fix === true || flags.fix === 'true';
            const r = await tidyTags(cfg, { dryRun: !fix });
            print(json ? r : tidyReport(r), json);
            return;
        }
        case 'query': {
            await ensureNotebook(cfg);
            // Pass through without parse(): args after -- go to zk verbatim
            const notes = await queryNotes(cfg, raw.filter((a) => a !== '--'));
            print(json ? notes : noteList(notes), json);
            return;
        }
        case 'index': {
            // Explicit rebuild: wait for another indexing process (up to waitMs) instead of starting a second zk index
            await indexNotebook(cfg, undefined, { lockWaitMs: indexPolicy.waitMs });
            print(json ? { ok: true } : '✓ Index rebuilt', json);
            return;
        }
        case 'notebooks': {
            const sub = pos[0] ?? 'list';
            if (sub === 'list') {
                const items = Object.keys(cfg.notebooks).map((name) => {
                    const target = selectNotebook(cfg, name);
                    return { name, path: target.notebook, structure: target.structure, initialized: hasNotebook(target) };
                });
                print(json ? { active: cfg.active, notebooks: items } : notebookList(cfg), json);
                return;
            }
            if (sub === 'add') {
                const name = pos[1] ?? '';
                const p = pos.slice(2).join(' ');
                if (!isNotebookName(name)) {
                    throw new ZkError(`Invalid notebook name: ${name || '(empty)'} (letters, digits, _ and - only, 1-32 chars)\n${USAGE_NOTEBOOKS}`);
                }
                // New notebook inherits current notebook's structure (structure used to be global; this is its migration semantics)
                const next = writeConfig({ notebooks: { ...cfg.notebooks, [name]: { path: p, structure: cfg.structure } } });
                const target = selectNotebook(next, name);
                if (!hasNotebook(target))
                    console.error(`⚠️ ${target.notebook} is not a zk notebook yet — switching to it (zk-kit notebooks use ${name}) will create it`);
                const tail = next.active === name ? '' : ` (active remains ${next.active})`;
                print(json ? { name, notebook: target.notebook, structure: target.structure } : `Added notebook ${name} → ${target.notebook} (structure ${target.structure})${tail}`, json);
                return;
            }
            if (sub === 'use') {
                const name = pos[1] ?? '';
                if (!(name in cfg.notebooks))
                    throw missingNotebook(name, cfg);
                const next = writeConfig({ active: name });
                // Switching makes it ready: ensureNotebook is idempotent, fills gaps only; failure only warns (config already saved)
                const tail = await autoInit(next);
                print(json ? { active: next.active, notebook: next.notebook } : `Default notebook → ${next.active} (${next.notebook})${tail}\n(applies to new sessions only; running sessions follow with zk_use)`, json);
                return;
            }
            if (sub === 'remove') {
                const name = pos[1] ?? '';
                if (!(name in cfg.notebooks))
                    throw missingNotebook(name, cfg);
                const map = { ...cfg.notebooks };
                delete map[name];
                const rest = Object.keys(map);
                if (!rest.length)
                    throw new ZkError('At least one notebook must remain');
                const patch = { notebooks: map };
                const switched = cfg.active === name;
                if (switched)
                    patch.active = rest[0];
                const next = writeConfig(patch);
                const tail = switched ? await autoInit(next) : '';
                print(json ? { removed: name, active: next.active, diskKept: true } : `Removed notebook ${name} from config (active ${next.active}) · disk directory and notes kept${tail}`, json);
                return;
            }
            throw new ZkError(USAGE_NOTEBOOKS);
        }
        case 'config': {
            const sub = pos[0] ?? 'get';
            if (sub === 'get') {
                const key = pos[1] ?? '';
                if (!key) {
                    const lines = KEYS.map((k) => `${k} = ${fmtValue(cfg[k])}`);
                    lines.push('', `Config: ${CFG_FILE}`);
                    print(json ? cfg : lines.join('\n'), json);
                    return;
                }
                if (!isKey(key))
                    throw new ZkError(`Unknown config key ${key} — ${USAGE_CONFIG}`);
                print(json ? { [key]: cfg[key] } : fmtValue(cfg[key]), json);
                return;
            }
            if (sub === 'set') {
                const patch = {};
                for (const item of pos.slice(1)) {
                    const at = item.indexOf('=');
                    const key = at > 0 ? item.slice(0, at) : '';
                    if (!key)
                        throw new ZkError(USAGE_CONFIG);
                    // Derived keys have special semantics; single-key assignment would create a second source of truth — reject and point the way
                    if (key === 'notebook') {
                        throw new ZkError('notebook is derived (= resolved notebooks[active]), neither persisted nor writable — change path: zk-kit notebooks add name path; switch: zk-kit notebooks use name');
                    }
                    if (key === 'notebooks') {
                        throw new ZkError('notebooks is a whole map and cannot be assigned per key — manage with zk-kit notebooks add / use / remove');
                    }
                    if (!isKey(key))
                        throw new ZkError(USAGE_CONFIG);
                    patch[key] = item.slice(at + 1);
                }
                if (!Object.keys(patch).length)
                    throw new ZkError(USAGE_CONFIG);
                const next = writeConfig(patch);
                const touched = Object.keys(patch).filter(isKey);
                console.log(touched.map((k) => `${k} = ${fmtValue(next[k])}`).join('\n'));
                // Normalization silently replaces invalid values with safe ones (e.g. structure=xyz → flat); not echoing means "succeeded but had no effect"
                const normalized = touched.filter((k) => fmtValue(next[k]) !== String(patch[k]).trim());
                if (normalized.length) {
                    console.error('⚠️ Normalized: ' + normalized.map((k) => `${k} written as "${String(patch[k])}" → actual "${fmtValue(next[k])}"`).join('; '));
                }
                // Same warnings as settings: saving config does not create directories; run init after switching structure
                const warn = [];
                if (next.zkPath && !fs.existsSync(next.zkPath))
                    warn.push('zk path does not exist: ' + next.zkPath);
                if (!hasNotebook(next)) {
                    warn.push('This directory is not a zk notebook yet — run zk-kit init');
                }
                else {
                    const st = structureStatus(next);
                    if (st.missing.length)
                        warn.push(`Structure is ${st.mode} but directories are missing: ${st.missing.join(', ')} — run zk-kit init`);
                    if (st.agents.required && !st.agents.present)
                        warn.push('layered structure is missing AGENTS.md — run zk-kit init');
                }
                for (const line of warn)
                    console.error('⚠️ ' + line);
                return;
            }
            throw new ZkError(USAGE_CONFIG);
        }
        case 'help':
        case '--help':
        case '-h':
            console.log(HELP);
            return;
        default:
            throw new ZkError(`Unknown command: ${cmd} (run zk-kit help for usage)`);
    }
}
main().catch((err) => {
    const msg = err instanceof ZkError && err.hint ? `${err.message}\nHint: ${err.hint}` : err instanceof Error ? err.message : String(err);
    console.error('✗ ' + msg);
    process.exitCode = 1;
});
