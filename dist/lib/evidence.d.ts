/** Max quotes / URLs / next-hop links per source */
export declare const MAX_EVIDENCE_QUOTES = 3;
export declare const MAX_EVIDENCE_URLS = 3;
export declare const MAX_EVIDENCE_LINKS = 3;
/** Max source notes read per conclusion (first hop + one more hop from references) */
export declare const MAX_EVIDENCE_SOURCES = 4;
/** Max `[[links]]` followed per conclusion */
export declare const MAX_EVIDENCE_TARGETS = 6;
/** Max conclusions returned by one dream run (MEMORY.md is already budgeted; this is just a cap) */
export declare const MAX_EVIDENCE_ENTRIES = 20;
export interface NoteEvidence {
    /** Quote lines from reference sections (list markers removed, whitespace collapsed), up to MAX_EVIDENCE_QUOTES */
    quotes: string[];
    /** http(s) URLs from reference sections, up to MAX_EVIDENCE_URLS */
    urls: string[];
    /** Raw `[[link]]` targets from reference sections, up to MAX_EVIDENCE_LINKS — one more hop reaches the source material */
    links: string[];
}
export interface EvidenceReference {
    target: string;
    /** Present for raw Pi session references, including an empty fragment. */
    anchor?: string;
}
export declare function evidenceReferencesOf(text: string): EvidenceReference[];
/**
 * Extract the contents of "References / Quotes" sections from a note.
 *
 * Reads only the body (frontmatter and fenced code blocks excluded); multiple matching sections merge,
 * ending at the next heading. Does not judge whether text is a real quote or whether it is correct —
 * that is for humans and the agent.
 */
export declare function noteEvidenceOf(content: string): NoteEvidence & {
    references: EvidenceReference[];
    hasLocalQuote: boolean;
};
