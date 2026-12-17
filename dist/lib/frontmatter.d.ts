/**
 * Minimal frontmatter editor: recognizes only `key: value` scalar lines.
 *
 * Why hand-rolled instead of a YAML library:
 *   · Only scalars like `status` / `superseded-by` need editing; other lines (`tags: []`, `title: with: colon`)
 *     must remain byte-for-byte unchanged;
 *   · Deserializing and reserializing rearranges comments, quoting style, and field order, turning one
 *     supersede into a whole-file diff.
 * So this only does line-level replace / append and never touches unrecognized syntax.
 */
export interface FrontmatterFields {
    [key: string]: string;
}
/** Parse leading frontmatter; returns empty fields if absent (body is the original text) */
export declare function parseFrontmatter(content: string): {
    fields: FrontmatterFields;
    body: string;
};
/**
 * Set scalar fields: replace existing lines in place, append missing ones before the closing delimiter;
 * a value of `undefined` means "delete this field". Creates a minimal block if there is no frontmatter.
 */
export declare function setFrontmatter(content: string, patch: Record<string, string | undefined>): string;
/**
 * Parse / generate YAML flow lists (only for `tags`): `[]`, `[a, b]`, `["a, b", c]`.
 *
 * Why flow form only: templates use `tags: []`, and tools only need to take a union in that field;
 * block lists (`tags:` followed by `- a`) come in indented and continuation forms, and one wrong guess
 * corrupts the whole frontmatter — unknown shapes return null so callers fall back to body hashtag lines
 * without touching a byte.
 */
export declare function parseFlowList(raw: string): string[] | null;
/** `[a, b]`: matches hand-written style when values need no quotes */
export declare function formatFlowList(values: readonly string[]): string;
/**
 * Where tags go (single source of truth): if the template has a frontmatter `tags` field, merge into it and
 * remove the body hashtag line appended when creating the note; if the field is absent (flat / custom
 * templates) or has an unknown shape, keep the body line — it is the only place zk can index.
 *
 * `appendedLine` is the line **we** appended when creating the note (`#a #b`), not user-written:
 * remove only that line; leave any existing tag lines in the body untouched.
 */
export declare function placeTags(content: string, tags: readonly string[], appendedLine: string | null): string;
