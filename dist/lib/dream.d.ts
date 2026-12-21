import type { Config } from '../config/store.ts';
import type { Completeness, NoteRecord } from './zk.ts';
import type { MemoryUsage } from './memory.ts';
import type { EvidenceStatus, MemoryVerification, VerificationCitation, VerificationVerdict } from './memory-verification.ts';
import type { EvidenceReference, NoteEvidence } from './evidence.ts';
import type { EvidenceIssueReason, SessionLocation } from './session-evidence.ts';
import type { DreamRetireCandidate } from './retire.ts';
export { MAX_RETIRE, STALE_DAYS } from './retire.ts';
export type { DreamRetireCandidate } from './retire.ts';
/** Max items returned per section */
export declare const MAX_ITEMS = 50;
/** topCited takes only top few: a hint of "repeatedly cited this week", not a leaderboard */
export declare const TOP_CITED = 10;
/** Max unpromoted notes outside the window: missing a week must not permanently drop them */
export declare const MAX_BACKLOG = 10;
/** Min length for title containment matches: short titles ("RAG", "quota") collide with arbitrary sentences */
export declare const MIN_TITLE_MATCH = 6;
/** Weekly rhythm: AGENTS.md's "Weekly" uses this many days. No timers; only memory injection reminds when due */
export declare const DREAM_INTERVAL_DAYS = 7;
/**
 * Read the "last dream" date (YYYY-MM-DD) from DREAMS.md.
 * Only a clean standalone line counts: this value is **written by a human/agent**, so if embedded in a sentence
 * prefer "none" over guessing.
 */
export declare function lastDreamDate(body: string): string | null;
/**
 * Days since last dream. Counts **local calendar days** (not ms diff / 86400000 rounded —
 * DST would produce 6.958 days, flooring to 6, so "7 full days" would never arrive).
 */
export declare function daysSinceDream(last: string, now?: Date): number | null;
export interface DreamOptions {
    /** Window days; when omitted = calendar days since DREAMS.md "last dream" (7 if absent) */
    days?: number;
    /** For tests; defaults to now */
    now?: Date;
    /** Override `graphBudgetNotes` (default 2000); tests only, set 0 to exercise the large-library path */
    graphBudget?: number;
}
export interface DreamCandidate {
    title: string;
    path: string;
    type: string;
    authority: string;
    tags: string[];
    created: string;
    /** First-paragraph summary of the body (not zk's lead — that is just the title line) — material without reading full text */
    lead: string;
    /** Inbound link count (how many notes link to it) */
    cited: number;
    /** Inbound sources (up to 5): why these notes cite it; reading them restores context better than the candidate itself */
    citedBy: string[];
    /** true = already in MEMORY.md (link hit or title containment); never enters newNotes */
    promoted: boolean;
    /** How detected: link = `[[link]]` in MEMORY; title = entry contains the title; '' = not promoted */
    promotedBy: 'link' | 'title' | '';
    /** How many journal entries mention it (inbound links measure author centrality; journals are closer to "used") */
    dailyMentions: number;
    /** How many distinct dates those journals cover (recurrence across days is stronger than repeated cites) */
    daysMentioned: number;
    /** Latest date mentioned in a journal (YYYY-MM-DD); empty string if none */
    lastMentioned: string;
}
export interface DreamRejection {
    title: string;
    path: string;
    reason: string;
}
export interface DreamLooseEnds {
    path: string;
    /** Journal date (YYYY-MM-DD) */
    date: string;
    items: string[];
}
export interface DreamCited {
    title: string;
    path: string;
    cited: number;
    dailyMentions: number;
    daysMentioned: number;
    lastMentioned: string;
    /** 15.2: only when recall signal is active — recall days / search kinds that hit */
    recallDays?: number;
    recallKinds?: number;
}
/** Checkable evidence for a conclusion: source notes' reference material; report only, no truth judgment */
export interface DreamEvidenceSource extends NoteEvidence {
    /** Source note relative path */
    path: string;
    /** 1 = directly from MEMORY entry's `[[source]]`; 2 = one more hop from a reference section */
    hop: 1 | 2;
}
export interface DreamEvidenceEntry {
    claimId: string;
    /** One-based line in MEMORY.md at the time of this scan. */
    line: number;
    evidenceStatus: EvidenceStatus;
    citations: VerificationCitation[];
    superseded: boolean;
    verdict: VerificationVerdict;
    lastVerification?: MemoryVerification;
    /** Conclusion first-line summary (up to 100 chars, same rule as retireCandidates) */
    entry: string;
    /** YYYY-MM-DD; empty string when no parseable date */
    date: string;
    /** No checkable material was found within the evidence scan. */
    unverified: boolean;
    sources: DreamEvidenceSource[];
    locations: Array<SessionLocation & {
        from: string;
    }>;
    issues: Array<EvidenceReference & {
        from: string;
        reason: EvidenceIssueReason;
    }>;
}
/**
 * Side-by-side material: live MEMORY.md conclusions → source notes → quotes / external URLs.
 *
 * Notes are lossy compressed judgments; truth is outside them. This does not judge for the model; it puts
 * "what to check against" in front of you and records how many conclusions lack material (gaps are recorded).
 * Appears only when there are live entries and never enters injected payloads.
 */
export interface DreamEvidence {
    /** Total live conclusions */
    total: number;
    /** Scanned conclusions with no checkable evidence (among entries below). */
    unverified: number;
    /** One line per conclusion (including unverified), up to MAX_EVIDENCE_ENTRIES */
    entries: DreamEvidenceEntry[];
    verificationError?: string;
}
export interface DreamResult {
    notebook: string;
    windowDays: number;
    since: string;
    /** true = scan limit hit; window and ranking are incomplete */
    truncated: boolean;
    /** Tri-state: complete / partial (scan limit hit) / unknown (scan output unparseable) */
    completeness: Completeness;
    /** Scan limit for this run (MAX_SCAN) */
    scanLimit: number;
    /**
     * true = library too large (> effective `graphBudget`, default `graphBudgetNotes = 2000`); no full graph built for inbound stats.
     * All `cited` / `citedBy` are 0 and `topCited` is empty — that means "not computed", not "nobody cited it".
     * A 10k full graph takes 26–31 s / 17 MB, and dream produces material; not worth dragging the tool past 60 s for one summary.
     */
    graphSkipped: boolean;
    /** Effective full-graph cap (`graphBudgetNotes` or caller override): graphSkipped is computed against it */
    graphBudget: number;
    /** Stable ID: count of non-journal notes missing `id`; read-only count, never backfilled */
    missingId: number;
    /** Memory usage (same rule as injection / settings): know remaining budget before promoting */
    memory: MemoryUsage;
    counts: {
        window: number;
        daily: number;
        candidates: number;
        rejected: number;
        looseEnds: number;
        /** Notes in window already promoted to MEMORY.md (moved out of candidates into alreadyPromoted) */
        promoted: number;
        /** Notes outside window, unpromoted, passing mechanical gate (only first MAX_BACKLOG returned) */
        backlog: number;
    };
    newNotes: DreamCandidate[];
    /** In window but already in MEMORY.md: not dropped; the agent needs to know "mentioned last week, still here" */
    alreadyPromoted: DreamCandidate[];
    /** Outside window and still unpromoted: missing one run does not permanently drop them */
    backlog: DreamCandidate[];
    rejected: DreamRejection[];
    topCited: DreamCited[];
    dailyLooseEnds: DreamLooseEnds[];
    /** Entries selected by mechanical rules as "consider retiring" (material only, never writes MEMORY.md) */
    retireCandidates: DreamRetireCandidate[];
    /** Only when live MEMORY entries exist: side-by-side material conclusions → source notes → quotes / URLs (read-only, never injected) */
    evidence?: DreamEvidence;
    /** 15.2: only when recall signal is active — fixed-rate, score-independent sampling outside window to add gate positives */
    auditSamples?: DreamCandidate[];
}
/**
 * Extract Loose ends sections from a journal body.
 * `- [x]` is done and skipped; `- [ ]` and plain list items both count (checked state matters more than format).
 */
export declare function looseEndsOf(content: string): string[];
/**
 * Mechanical rejection rules (only two, do not add semantic judgment):
 *   · authority=informal — spoken/unverified source; pollutes conclusions in long-term memory;
 *   · No tags — tags are the only deterministically filterable dimension; untagged notes can only be found
 *     by full-text search after promotion (CJK search no longer drops them, but "by topic" still needs tags).
 */
export declare function rejectionReason(note: NoteRecord): string | null;
/**
 * Calendar date of a note.
 *
 * When backfilling a journal, `zk_daily --date` changes only the filename while zk's `created` stays today —
 * filtering the window by created would count October entries as this week's. So: journals use filename,
 * other notes use frontmatter `date`, falling back to created only when neither exists (old note behavior unchanged).
 */
export declare function noteDate(cfg: Config, note: NoteRecord): string;
/** Record an explicit review for an exact MEMORY entry. Evidence is checked locally at save time. */
export declare function verifyMemoryClaim(cfg: Config, claimId: string, verdict: VerificationVerdict, signal?: AbortSignal): Promise<MemoryVerification>;
export declare function dreamNotebook(cfg: Config, opts?: DreamOptions, signal?: AbortSignal): Promise<DreamResult>;
