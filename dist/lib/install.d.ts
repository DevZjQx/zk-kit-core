export interface InstallResult {
    path: string;
    version: string;
    asset: string;
    /** 实际下载地址：换了镜像时不是 github.com */
    url: string;
    /** 自定义镜像的 base（`ZK_DOWNLOAD_BASE`）；没换就是 null */
    mirror: string | null;
}
/** 给人看的一句话来源：装完要让用户知道刚才信任了谁 */
export declare function sourceLabel(mirror: string | null): string;
export declare function installZk(version: string, signal?: AbortSignal): Promise<InstallResult>;
