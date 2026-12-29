/**
 * The row format of the library's data files: one entry per line, its parts separated by `|`. A line that is empty or
 * starts with `#` is skipped; a duplicate key is an error a test finds (`tests/engine-390-language.spec.ts`).
 */
export function parseRows(block: string): string[][] {
  return block.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split('|').map((p) => p.trim()));
}

/** Rows of `KEY|words` as a frozen lookup. */
export function parsePairs(block: string): Readonly<Record<string, string>> {
  return Object.freeze(Object.fromEntries(parseRows(block).map(([k, v]) => [k, v])));
}
