/** Platform → official release asset name (the actual zk GitHub Actions filenames; do not guess). */
export interface ZkAsset {
    asset: string;
    bin: string;
    url: string;
}
export declare function zkAsset(version: string): ZkAsset | null;
