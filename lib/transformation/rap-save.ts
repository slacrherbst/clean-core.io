/**
 * The RAP implementation type of a writing program follows the original (scaffold version 18, roadmap 3.0.18 item 14).
 *
 * Until scaffold version 17 every writing program became `managed implementation … persistent table`: the framework
 * writes the records to the package's own table and nothing else. That fits a program that writes its own Z table and
 * nothing more. It does not fit:
 *   - a program that writes through a BAPI, a standard business object (`MODIFY ENTITIES OF I_…`) or into a standard
 *     SAP table (`UPDATE EBAN`): SAP's data is SAP's to save, so the business object is `managed with unmanaged save`
 *     — no persistent table, a saver class whose `save_modified` is where the access layer writes;
 *   - a program that writes its own Z table and, besides it, a change document or an update function module
 *     (`CALL FUNCTION … IN UPDATE TASK`): `managed with additional save` — the framework saves the records, the
 *     saver's `save_modified` does the rest in the same save phase.
 * Only where the engine reads the reason in the statements; otherwise the type stays `managed`. TRACE.md names the
 * reason (`@cc-save` in the behavior definition, `rapSaveIn`).
 *
 * Since scaffold version 26 a batch input transaction is a write of SAP's data as well, writes in macros and native
 * SQL count, and the saver is wired: what the run hands to the access layer's writing methods is written in the save
 * phase, through those methods (`rap-persistence.ts`).
 *
 * Pure: statements and the call graph's writes in, the decision out. No network, no model.
 */

import type { AbapStatement } from '../abap/statement-reader';
import type { CallGraphReport } from '../abap/call-graph';
import { isDatasetDeletion, isEntityManipulation } from '../abap/open-sql-discrimination';
import type { ExternalEffect } from './external-effects';

export type RapSaveKind = 'managed' | 'unmanaged-save' | 'additional-save';

export interface RapSave {
  kind: RapSaveKind;
  /** What the engine read, each with its line: `BAPI_PO_CREATE1 (L420)`, `UPDATE EBAN (L246)`. Empty for `managed`. */
  reasons: string[];
  /** The SAP objects behind the reasons, upper case — the access layer's methods for them carry the writes. */
  objects: string[];
}

/** A BAPI that reads or only steers the transaction is no write. */
const READING_BAPI = /^BAPI_TRANSACTION_|_(?:GET\w*|GETDETAIL\w*|GETLIST|LIST\w*|READ\w*|EXISTENCECHECK|DISPLAY\w*|CHECK\w*)$/;
const CHANGE_DOCUMENT = /^(?:CHANGEDOCUMENT_\w+|\w+_WRITE_DOCUMENT)$/;
const customer = (table: string) => /^[ZY]/i.test(table) || /^\/\w+\//.test(table);

export function rapSaveOf(facts: { statements: readonly AbapStatement[]; graph: Pick<CallGraphReport, 'databaseWrites'> }, effects: readonly ExternalEffect[] = []): RapSave {
  const unmanaged: Array<{ what: string; object: string }> = [];
  const additional: Array<{ what: string; object: string }> = [];
  for (const st of facts.statements) {
    const fm = /^CALL\s+FUNCTION\s+'([\w/]+)'/i.exec(st.text);
    if (fm) {
      const name = fm[1].toUpperCase();
      if (/^BAPI_/.test(name) && !READING_BAPI.test(name)) unmanaged.push({ what: `${name} (L${st.lineStart})`, object: name });
      else if (CHANGE_DOCUMENT.test(name)) additional.push({ what: `change document ${name} (L${st.lineStart})`, object: name });
      else if (/\bIN\s+UPDATE\s+TASK\b/i.test(st.text)) additional.push({ what: `${name} IN UPDATE TASK (L${st.lineStart})`, object: name });
      continue;
    }
    const bo = /^MODIFY\s+ENTITIES\s+OF\s+([\w/]+)/i.exec(st.text);
    if (bo && !customer(bo[1])) unmanaged.push({ what: `MODIFY ENTITIES OF ${bo[1].toUpperCase()} (L${st.lineStart})`, object: bo[1].toUpperCase() });
  }
  for (const e of effects) {
    if (e.kind === 'post') unmanaged.push({ what: `CALL TRANSACTION ${e.object} (L${e.line})`, object: e.object });
    if (e.kind === 'sql' && e.verb === 'write') unmanaged.push({ what: `a write to ${e.object} (L${e.line})`, object: e.object });
    // A module named at run time whose name the source closes: the statement alone does not say it.
    if (e.kind === 'call' && /^BAPI_/.test(e.object) && !READING_BAPI.test(e.object) && !unmanaged.some((x) => x.what === `${e.object} (L${e.line})`)) unmanaged.push({ what: `${e.object} (L${e.line})`, object: e.object });
  }
  for (const w of facts.graph.databaseWrites) {
    // `MODIFY ENTITIES OF …` is read above, by its business object; `DELETE DATASET` is a file.
    if (isEntityManipulation(w.text ?? '') || isDatasetDeletion(w.text ?? '')) continue;
    if (!customer(w.table)) unmanaged.push({ what: `${w.keyword} ${w.table} (L${w.lineStart})`, object: w.table });
  }
  const pick = unmanaged.length > 0 ? { kind: 'unmanaged-save' as const, list: unmanaged } : additional.length > 0 ? { kind: 'additional-save' as const, list: additional } : null;
  if (!pick) return { kind: 'managed', reasons: [], objects: [] };
  // One reason per statement form, its lines together: `UPDATE EBAN (L246, L455)`.
  const byLabel = new Map<string, number[]>();
  for (const x of pick.list) {
    const m = /^(.*) \(L(\d+)\)$/.exec(x.what)!;
    byLabel.set(m[1], [...(byLabel.get(m[1]) ?? []), Number(m[2])]);
  }
  const reasons = [...byLabel].map(([label, lines]) => `${label} (L${[...new Set(lines)].sort((a, b) => a - b).join(', L')})`);
  return { kind: pick.kind, reasons, objects: [...new Set(pick.list.map((x) => x.object))] };
}

/** The tag of the reason in the behavior definition, read back by the trace (`rapSaveIn`). */
export const RAP_SAVE_TAG = '@cc-save';

/**
 * The behavior definition's header line for the kind. `cleanup`: the saver redefines `cleanup`, which a managed
 * business object allows only with the addition `and cleanup`.
 */
export function rapSaveHeader(kind: RapSaveKind, pool: string, cleanup = false): string {
  const and = cleanup ? ' and cleanup' : '';
  if (kind === 'unmanaged-save') return `managed with unmanaged save${and} implementation in class ${pool} unique;`;
  if (kind === 'additional-save') return `managed with additional save${and} implementation in class ${pool} unique;`;
  return `managed implementation in class ${pool} unique;`;
}

/** The comment line of the behavior definition that names the reason. */
export function rapSaveTagLine(save: RapSave): string {
  return `// ${RAP_SAVE_TAG} ${rapSaveWords(save)}`;
}

/**
 * The plain statement that the saver is not wired (owner decision 18.10.2026): STATUS.md and the file's manifest note
 * say it of a package generated before scaffold version 26, whose saver names the methods and calls none.
 */
export const RAP_SAVE_NOT_WIRED = 'save_modified names the access-layer methods but does not call them yet; changes are not persisted until it is wired';

/** The marker of the saver's open step (`@cc-open SAVE:`), by which the delivery reads that the saver is not wired. */
export const RAP_SAVE_OPEN = '@cc-open SAVE:';

/** True when an ABAP source holds a saver whose save_modified is not wired yet. */
export const rapSaverUnwired = (content: string) => /^\s*METHOD\s+save_modified\s*\./im.test(content) && content.includes(RAP_SAVE_OPEN);

export function rapSaveWords(save: RapSave): string {
  if (save.kind === 'unmanaged-save') return `managed with unmanaged save — the original writes SAP's data through ${save.reasons.join(', ')}: no persistent table, the saver writes the records of the run and hands the original's writes to the access layer`;
  if (save.kind === 'additional-save') return `managed with additional save — the original writes its own table and, besides it, ${save.reasons.join(', ')}: the framework writes the records, the saver hands the rest to the access layer`;
  return 'managed — the original writes only its own tables';
}

/** The `@cc-save` line of a behavior definition, for TRACE.md; null when there is none. */
export function rapSaveIn(content: string): string | null {
  const m = new RegExp(`^\\s*//\\s*${RAP_SAVE_TAG} (.+)$`, 'm').exec(content);
  return m ? m[1].trim() : null;
}

/** The tag where a caller of the logic hands it no input although the logic takes the original's input tables (QM-03, FI-F09). */
export const RAP_NO_INPUT_TAG = '@cc-no-input';

/** The input tables a package's callers leave empty (`@cc-no-input` lines of its classes), for TRACE.md and STATUS.md. */
export function rapNoInputIn(files: ReadonlyArray<{ path: string; content: string }>): string[] {
  const out = new Set<string>();
  const re = new RegExp(`"\\s*${RAP_NO_INPUT_TAG} ([^:]+):`, 'g');
  for (const f of files) {
    if (!f.path.endsWith('.abap')) continue;
    for (const m of f.content.matchAll(re)) for (const t of m[1].split(',')) out.add(t.trim());
  }
  return [...out];
}

/**
 * The tag on a field of the custom entity whose type the engine could not resolve from the original's declaration
 * (owner decision 22.10.2026: `status TYPE c LENGTH ode` — `ode` is no constant — and the field silently left the
 * entity, so the reader saw neither status nor reason). The field is carried as text with this note, never dropped.
 */
export const RAP_UNRESOLVED_TYPE_TAG = '@cc-type-unresolved';

/** The notes of the custom entity's fields whose type was not resolved (`@cc-type-unresolved` lines), for TRACE.md and STATUS.md. */
export function rapUnresolvedTypesIn(files: ReadonlyArray<{ path: string; content: string }>): string[] {
  const out: string[] = [];
  const re = new RegExp(`^\\s*//\\s*${RAP_UNRESOLVED_TYPE_TAG} (.+)$`, 'gm');
  for (const f of files) {
    if (!f.path.endsWith('.ddls.asddls')) continue;
    for (const m of f.content.matchAll(re)) out.push(m[1].trim());
  }
  return out;
}

/** The plain sentence about the custom entity's fields whose type the engine did not resolve. */
export const rapUnresolvedTypesWords = (notes: readonly string[]) =>
  `Fields of the service entity whose type the engine could not resolve from the original — carried as text so their values stay visible, to be typed by hand: ${notes.join('; ')}.`;

/** The plain sentence about a package whose callers hand the logic no input. */
export const rapNoInputWords = (tables: readonly string[]) =>
  `A business library: the service (its query or action) and the job call the logic class without data until an adapter is written — the logic takes the original's input tables (${tables.join(', ')}) as is_input, and nothing in this package fills them. Connecting the access layer's SAP calls does not change that; an adapter that reads these tables and hands them in as is_input does.`;
