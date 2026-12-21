import type { Config } from '../config/store.ts';
export declare const VERDICTS: readonly ['pending', 'supported', 'contradicted', 'insufficient'];
export type VerificationVerdict = typeof VERDICTS[number];
export type EvidenceStatus = 'none' | 'reachable' | 'partial' | 'unreachable' | 'unchecked';
export interface VerificationCitation {
    target: string;
    anchor?: string;
    from?: string;
    reason?: string;
    status: 'reachable' | 'unreachable' | 'unchecked';
}
export interface MemoryVerification {
    claimId: string;
    claim: string;
    checkedAt: string;
    verdict: VerificationVerdict;
    superseded: boolean;
    evidenceStatus: EvidenceStatus;
    evidence: VerificationCitation[];
}
/** Content-address the full entry so editing a claim cannot inherit its previous verdict. */
export declare function memoryClaimId(entry: string): string;
export declare function isVerificationVerdict(value: unknown): value is VerificationVerdict;
export declare function citationStatus(citations: readonly VerificationCitation[]): EvidenceStatus;
export declare function readMemoryVerifications(cfg: Config): MemoryVerification[];
export declare function appendMemoryVerification(cfg: Config, record: MemoryVerification): void;
