/** 平台 → 官方 release 资源名（zk 的 GitHub Actions 文件名，别再猜）。 */
export interface ZkAsset {
    asset: string;
    bin: string;
    url: string;
}
export declare function zkAsset(version: string): ZkAsset | null;
