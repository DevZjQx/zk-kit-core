import type { Config } from '../config/store.ts';
export interface MemoryCorrectionOptions {
    claimId: string;
    replacement: string;
    /** Explicit confirmation required before any write. */
    confirm?: boolean;
}
export interface MemoryCorrectionResult {
    dryRun: boolean;
    claimId: string;
    replacement: string;
    affectedEntries: number;
    archivedEntries: number;
    affectedNotes: string[];
    affectedRules: string[];
    impact: {
        scope: 'direct-wikilinks-and-exact-policy-text';
        complete: boolean;
        unreadable: string[];
    };
    memoryChanged: boolean;
    recall: {
        checked: boolean;
        foundReplacement: boolean;
        staleClaimPresent: boolean;
    };
}
/** Preview or apply a narrow correction: replace one exact claim and retire it, preserving the old text as history. */
export declare function correctMemoryClaim(cfg: Config, opts: MemoryCorrectionOptions): Promise<MemoryCorrectionResult>;
