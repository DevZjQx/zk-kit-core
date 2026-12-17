import type { Config } from '../config/store.ts';
/** Stored in `.zk/`: alongside `dsh-index-state.json`, excluded from the zk index */
export declare const USAGE_FILE: string;
/** Counter keys (only add, never rename, or historical data stops matching) */
export type UsageKey = 'search' | 'query' | 'recall' | 'walk' | 'entryPoints' | 'counterEntries';
export interface Usage {
    /** Timestamp of first count (ISO); empty string = no counts yet */
    since: string;
    counts: Record<string, number>;
}
export declare function readUsage(cfg: Config): Usage;
/**
 * Increment each key by 1. Returns immediately if `keys` is empty (avoids a pointless read).
 * Failures are silent: read-only notebook / full disk / concurrent writer — none should affect the tool call.
 */
export declare function bumpUsage(cfg: Config, keys: UsageKey[]): void;
