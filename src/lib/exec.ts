/** Spawn child processes (zk / tar) with timeout, abort, and stdin input; normalize errors as ZkExecError. */
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

/**
 * In-process counters for the cost table (scripts/bench.ts): how many child processes were spawned and
 * how many bytes they returned. The production path only adds two integer additions; bench resets before each case.
 */
export const execStats = { calls: 0, bytes: 0 }

export interface ExecResult {
  code: number
  stdout: string
  stderr: string
}

export class ExecError extends Error {
  readonly code: number | null
  readonly stderr: string
  /** Killed by our own timeout / abort (not exiting on its own) — used to detect indexing timeouts */
  readonly killed: boolean
  constructor(message: string, code: number | null, stderr: string, killed = false) {
    super(message)
    this.name = 'ExecError'
    this.code = code
    this.stderr = stderr
    this.killed = killed
  }
}

export interface ExecOptions {
  cwd?: string
  input?: string
  env?: NodeJS.ProcessEnv
  signal?: AbortSignal
  timeoutMs?: number
  maxBuffer?: number
}

/** Run an executable and return { code, stdout, stderr }; throws on ENOENT / timeout */
export function run(exe: string, args: string[], opts: ExecOptions = {}): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      exe,
      args,
      {
        cwd: opts.cwd,
        env: opts.env,
        signal: opts.signal,
        timeout: opts.timeoutMs ?? 60_000,
        maxBuffer: opts.maxBuffer ?? 32 * 1024 * 1024,
        encoding: 'utf8',
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        const out = String(stdout ?? '')
        const errText = String(stderr ?? '')
        execStats.calls += 1
        execStats.bytes += Buffer.byteLength(out) + Buffer.byteLength(errText)
        if (err) {
          const code = typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : null
          const hint = code === null ? String((err as Error).message ?? err) : ''
          const killed = (err as { killed?: boolean }).killed === true
          reject(new ExecError(hint || (errText.trim() || `exit ${code}`), code, errText, killed))
          return
        }
        resolve({ code: 0, stdout: out, stderr: errText })
      },
    )
    if (opts.input !== undefined) {
      child.stdin?.on('error', () => { /* EPIPE when zk exits early must not crash the host */ })
      child.stdin?.end(opts.input)
    } else {
      child.stdin?.end()
    }
  })
}

/** Find an executable on PATH (Windows respects PATHEXT) */
export function findOnPath(name: string): string | null {
  const raw = process.env.PATH ?? ''
  const exts = process.platform === 'win32'
    ? (process.env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean)
    : ['']
  for (const dir of raw.split(path.delimiter)) {
    if (!dir) continue
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext)
      try {
        const st = fs.statSync(candidate)
        if (st.isFile()) return candidate
      } catch { /* try next */ }
    }
  }
  return null
}
