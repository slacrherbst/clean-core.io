import { engineReads340Apply } from './engine-reads-340-gate';
import { engineReads380Apply } from './engine-reads-380-gate';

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

/**
 * From 3.9.0 (`ENGINE_READS_390_FROM`): which table of the `EXEC SQL` blocks stands in which schema that is not SAP's —
 * asked of the source as written, before `withoutNativeSchemas` blanks them.
 */
export function nativeSchemas(code: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of code.matchAll(/^\s*EXEC\s+SQL\b[\s\S]*?^\s*ENDEXEC\b/gim)) {
    for (const m of block[0].matchAll(/\b(?:UPDATE|INTO|FROM|JOIN|UPSERT|REPLACE)\s+((?:"[^"\s]+"|[A-Z_][\w$]*)\.(?:"[^"\s]+"|[A-Z_/][\w/]*))/gi)) {
      const schema = foreignSchema(m[1]);
      if (schema) out.set(m[1].replace(/"/g, '').split('.').pop()!.toUpperCase(), schema);
    }
  }
  return out;
}

/** The source as the given engine reads it: cleaned from 3.4.0, without schemas in native SQL from 3.8.0, untouched before. */
export function sourceForEngine(code: string, engineVersion: string | null): string {
  const clean = engineReads340Apply(engineVersion) ? cleanSource(code) : code;
  return engineReads380Apply(engineVersion) ? withoutNativeSchemas(clean) : clean;
}
