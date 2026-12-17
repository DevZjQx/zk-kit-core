export declare function readJson<T>(file: string, fallback: T): T;
/** Write a temp file then rename: a crash midway never leaves half a JSON file */
export declare function writeJson(file: string, value: unknown, mode?: number): void;
