import { engineReads340Apply } from './engine-reads-340-gate';
import { engineReads380Apply } from './engine-reads-380-gate';
import { engineReads392Apply } from './engine-reads-392-gate';
import { withFromInDeletes } from './delete-without-from';

/**
 * Input hygiene before the engine reads a source — release 3.4.0 (engine review of 22.11.2026, gated
 * `ENGINE_READS_340_FROM`).
 *
 *   - **A byte order mark is dropped.** `﻿` before `REPORT` made the first statement start with an invisible
 *     character, so the first keyword was not recognised.
 *   - **A line ending of a lone carriage return reads as a line ending.** The readers split on `\n` (with an optional
 *     `\r` before it); a file saved with classic Mac line ends (`\r` only) was one single line, a comment from its
 *     first `"` to the end of the file — the 300-line starter `Z_MM_PO_APPROVAL` read that way gave no finding and a
 *     coverage that claimed it was complete: a false clean bill. `\r\n` stays as it is, so no line number of any
 *     other source moves.
 *
 * Neither changes the number of a line. A run of an earlier engine reads the source as it signed it: the hygiene
 * applies only from 3.4.0. Pure.
 */
export function cleanSource(code: string): string {
  const noBom = code.charCodeAt(0) === 0xfeff ? code.slice(1) : code;
  return noBom.includes('\r') ? noBom.replace(/\r(?!\n)/g, '\n') : noBom;
}

/** `UPDATE schema.`, `INTO "schema".`, `FROM schema.`: the keyword, then the schema up to its dot, a name behind it. */
const SCHEMA_PREFIX = /\b(UPDATE|INTO|FROM|JOIN|UPSERT|REPLACE)(\s+)((?:"[^"\s]+"|[A-Z_][\w$]*)\.)(?=["A-Z_/])/gi;

/**
 * From 3.8.0 (`ENGINE_READS_380_FROM`): the schema in front of a table in native SQL is blanked, between `EXEC SQL` and
 * `ENDEXEC` only. The readers cut a statement at every period, so `UPDATE SAPSR3.ZSD_LOG SET …` ended behind SAPSR3 and
 * the schema was read as the table. Blanks of the same length: no line and no offset moves. Text in SQL quotes and
 * comment lines stay as they are.
 */
export function withoutNativeSchemas(code: string): string {
  if (!/\bEXEC\s+SQL\b/i.test(code)) return code;
  let native = false;
  return code
    .split('\n')
    .map((line) => {
      if (/^\s*EXEC\s+SQL\b/i.test(line)) { native = true; return line; }
      if (/^\s*ENDEXEC\b/i.test(line)) { native = false; return line; }
      if (!native || line.startsWith('*')) return line;
      return line
        .split("'")
        .map((part, i) => (i % 2 ? part : part.replace(SCHEMA_PREFIX, (_, verb: string, gap: string, schema: string) => `${verb}${gap}${' '.repeat(schema.length)}`)))
        .join("'");
    })
    .join('\n');
}

/** The schema of `"DWH"."STOCK"` or `REPORTING.OEE`, upper-cased, or null: none, or one SAP's own tables stand in. */
export function foreignSchema(name: string): string | null {
  const parts = name.replace(/["';]/g, '').toUpperCase().split('.');
  const schema = parts.length > 1 ? parts[parts.length - 2] : '';
  return /^[A-Z_][\w$]*$/.test(schema) && !schema.startsWith('SAP') ? schema : null;
}

/** The schemas the `EXEC SQL` blocks of a source write in front of their tables; two blocks may mean two tables of one name. */
export interface NativeSchemas {
  /** For the block whose `EXEC SQL` stands on `line`: per table, the schema at each of its places in order — null for none, or SAP's. */
  at(line: number): ReadonlyMap<string, ReadonlyArray<string | null>> | undefined;
  /** The schema of a table every block names in the same one, else undefined. */
  only(table: string): string | undefined;
}

/**
 * From 3.9.0 (`ENGINE_READS_390_FROM`): which table of the `EXEC SQL` blocks stands in which schema that is not SAP's —
 * asked of the source as written, before `withoutNativeSchemas` blanks them. Comment lines and text in SQL quotes name none.
 */
export function nativeSchemas(code: string): NativeSchemas {
  const blocks = new Map<number, Map<string, Array<string | null>>>();
  const all = new Map<string, Set<string | null>>();
  const read = (line: number, sql: string) => {
    const tables = new Map<string, Array<string | null>>();
    for (const m of sql.matchAll(/\b(?:UPDATE|INTO|FROM|JOIN|UPSERT|REPLACE)(\s+)((?:"[^"\s]+"|[A-Z_][\w$]*)\.)?("[^"\s]+"|[A-Z_/][\w/]*)/gi)) {
      // A schema on the line after its keyword is not blanked: the name is then read with it.
      if (m[2] && m[1].includes('\n')) continue;
      const table = m[3].replace(/"/g, '').toUpperCase();
      const schema = m[2] ? foreignSchema(m[2] + m[3]) : null;
      (tables.get(table) ?? tables.set(table, []).get(table)!).push(schema);
      (all.get(table) ?? all.set(table, new Set()).get(table)!).add(schema);
    }
    blocks.set(line, tables);
  };
  let head = 0;
  let sql: string[] = [];
  cleanSource(code).split('\n').forEach((line, i) => {
    if (/^\s*EXEC\s+SQL\b/i.test(line)) { head = i + 1; sql = []; return; }
    if (!head) return;
    if (/^\s*ENDEXEC\b/i.test(line)) { read(head, sql.join('\n')); head = 0; return; }
    sql.push(line.startsWith('*') ? '' : line.split("'").map((part, k) => (k % 2 ? '' : part)).join("''").replace(/--.*$/, ''));
  });
  return {
    at: (line) => blocks.get(line),
    only: (table) => { const s = all.get(table); return s?.size === 1 ? [...s][0] ?? undefined : undefined; },
  };
}

/** The source as the given engine reads it: cleaned from 3.4.0, without schemas in native SQL from 3.8.0, `DELETE dbtab WHERE` with its FROM from 3.9.2, untouched before. */
export function sourceForEngine(code: string, engineVersion: string | null): string {
  const clean = engineReads340Apply(engineVersion) ? cleanSource(code) : code;
  const native = engineReads380Apply(engineVersion) ? withoutNativeSchemas(clean) : clean;
  return engineReads392Apply(engineVersion) ? withFromInDeletes(native) : native;
}
