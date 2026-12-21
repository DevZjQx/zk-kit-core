interface SessionEvent {
    line: number;
    type: string;
    timestamp?: string;
    role?: string;
    toolName?: string;
}
export interface SessionLocation extends SessionEvent {
    path: string;
    sessionId: string;
    eventId: string;
}
type SessionFailure = 'missing-file' | 'unreadable-file' | 'outside-raw' | 'invalid-session' | 'session-too-large';
export type EvidenceIssueReason = SessionFailure | 'invalid-anchor' | 'missing-event' | 'ambiguous-event' | 'missing-note' | 'unresolved-note' | 'unreadable-note' | 'metadata-file';
/** Reuse recent session parses without retaining every session scanned by Dream. */
export declare function sessionEvidenceResolver(notebook: string): (target: string, anchor: string) => SessionLocation | EvidenceIssueReason;
export {};
