export interface InstallResult {
    path: string;
    version: string;
    asset: string;
    /** Actual download URL: not github.com when a mirror is used */
    url: string;
    /** Custom mirror base (`ZK_DOWNLOAD_BASE`); null when not changed */
    mirror: string | null;
}
/** Human-readable source label: after installation users should know whom they just trusted */
export declare function sourceLabel(mirror: string | null): string;
export declare function installZk(version: string, signal?: AbortSignal): Promise<InstallResult>;
