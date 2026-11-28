export declare function readJson<T>(file: string, fallback: T): T;
/** 写临时文件再 rename：中途崩了也不会留下半个 JSON */
export declare function writeJson(file: string, value: unknown, mode?: number): void;
