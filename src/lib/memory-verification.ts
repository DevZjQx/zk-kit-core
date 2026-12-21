import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Config } from '../config/store.ts'
import { writeJson } from './json-file.ts'
import { withFileLockSync } from './lock.ts'

export const VERDICTS = ['pending', 'supported', 'contradicted', 'insufficient'] as const
export type VerificationVerdict = typeof VERDICTS[number]
export type EvidenceStatus = 'none' | 'reachable' | 'partial' | 'unreachable' | 'unchecked'

export interface VerificationCitation {
  target: string
  anchor?: string
  from?: string
  reason?: string
  status: 'reachable' | 'unreachable' | 'unchecked'
}

export interface MemoryVerification {
  claimId: string
  claim: string
  checkedAt: string
  verdict: VerificationVerdict
  superseded: boolean
  evidenceStatus: EvidenceStatus
  evidence: VerificationCitation[]
}

/** Content-address the full entry so editing a claim cannot inherit its previous verdict. */
export function memoryClaimId(entry: string): string {
  return createHash('sha256').update(entry.replace(/\r\n/g, '\n').replace(/\r$/, '')).digest('hex')
}

export function isVerificationVerdict(value: unknown): value is VerificationVerdict {
  return VERDICTS.some((verdict) => verdict === value)
}

export function citationStatus(citations: readonly VerificationCitation[]): EvidenceStatus {
  if (!citations.length) return 'none'
  const first = citations[0]!.status
  return citations.every((citation) => citation.status === first) ? first : 'partial'
}

function verificationFile(cfg: Config): string {
  return path.join(cfg.notebook, '.zk', 'memory-verifications.json')
}

function isCitation(value: unknown): value is VerificationCitation {
  if (!value || typeof value !== 'object') return false
  const citation = value as Partial<VerificationCitation>
  return typeof citation.target === 'string' &&
    (citation.status === 'reachable' || citation.status === 'unreachable' || citation.status === 'unchecked') &&
    [citation.anchor, citation.from, citation.reason].every((field) => field === undefined || typeof field === 'string')
}

function isRecord(value: unknown): value is MemoryVerification {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<MemoryVerification>
  return typeof record.claim === 'string' && record.claimId === memoryClaimId(record.claim) &&
    typeof record.checkedAt === 'string' && Number.isFinite(Date.parse(record.checkedAt)) &&
    isVerificationVerdict(record.verdict) && typeof record.superseded === 'boolean' &&
    Array.isArray(record.evidence) && record.evidence.every(isCitation) && record.evidenceStatus === citationStatus(record.evidence)
}

export function readMemoryVerifications(cfg: Config): MemoryVerification[] {
  const file = verificationFile(cfg)
  let text: string
  try { text = fs.readFileSync(file, 'utf8') } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
  try {
    const data = JSON.parse(text)
    if (data?.version === 1 && Array.isArray(data.records) && data.records.every(isRecord)) return data.records
  } catch { /* Surface malformed data and preserve it on disk. */ }
  throw new Error(`Invalid memory verification history at ${file}`)
}

export function appendMemoryVerification(cfg: Config, record: MemoryVerification): void {
  const file = verificationFile(cfg)
  withFileLockSync(`${file}.lock`, () => {
    writeJson(file, { version: 1, records: [...readMemoryVerifications(cfg), record] }, 0o600)
  })
}
