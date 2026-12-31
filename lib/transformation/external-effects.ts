/**
 * Every effect the original has outside its own memory, for the RAP access layer (scaffold version 26).
 *
 * Until version 25 the access layer had a method for the Open SQL reads and writes, for SAP's function modules and
 * for the application server files. A routine that posts through batch input, calls another system or a customer
 * function module, writes with native SQL or through a macro, or starts another program had none — the body may not
 * do it itself (`markers.ts` refuses CALL TRANSACTION, CALL FUNCTION, SUBMIT, PERFORM and EXEC SQL), so the model
 * could only refuse, and the unit stayed a stub. The refusal was right; the scaffold was the cause.
 *
 * What is read, each at the line where it happens (for a macro, the call site):
 *   - batch input (`CALL TRANSACTION … USING`, or a session's `BDC_INSERT`) → `post_<tcode>`, a parameter per screen
 *     field the original fills; a transaction called without rows → `start_<tcode>`;
 *   - a function module with a `DESTINATION` to another system → `remote_<module>`; any other one, the customer's own
 *     and a name computed at run time included → `call_<module>`;
 *   - `SUBMIT` of another program → `submit_<program>`; `PERFORM` in another program → `perform_<form>`;
 *   - native SQL (`EXEC SQL`, ADBC) and Open SQL inside a macro → `read_<table>` / `write_<table>`, the same method as
 *     for Open SQL on that table; a database procedure or a text that cannot be read → `call_<procedure>`,
 *     `run_native_sql`; a table named at run time → `read_<variable>` / `write_<variable>`;
 *   - a background job (JOB_OPEN, JOB_SUBMIT, JOB_CLOSE, `SUBMIT … VIA JOB`) → one `schedule_job`; `CALL
 *     CUSTOMER-FUNCTION` → `exit_<name>`; `CALL TRANSFORMATION` of anything but `id` → `transform_<name>`;
 *   - HTTP (`CL_HTTP_CLIENT`), mail (`CL_BCS`) and the SAP GUI's PC files (`CL_GUI_FRONTEND_SERVICES`).
 * Left out: what no run reaches (the lines the plan does not carry), `MODIFY ENTITIES` (EML is ABAP Cloud language and
 * stays in the body), the popup and ALV modules (`access-layer.ts`), a `SUBMIT` or `PERFORM` of itself.
 *
 * What gets no method because there is nothing to call in its place is read as well (`notes`, scaffold version 27): the
 * end of the transaction (RAP's save sequence owns it), the state of the user's session, and screens. Each is said at
 * its place in the package, as an omission with its reason or as an open decision (`unit-checklist.ts`).
 *
 * Pure: the engine's facts in, no network, no model.
 */

import type { CallGraphReport, DatabaseWrite } from '../abap/call-graph';
import { maskLiterals, type AbapStatement } from '../abap/statement-reader';
import { readBatchInputFrom } from '../abap/batch-input';
import { closedNameAt, resolveDynamicCalls } from '../abap/dynamic-call-resolution';
import { databaseWriteIn, isDatasetDeletion, isEntityManipulation, writesDatabaseOnly } from '../abap/open-sql-discrimination';
import { containerAt, readBlocks, type Container } from '../abap/block-structure';
import { localDataObjectsOf, readTableDependencies } from '../abap/table-dependencies';
import { readChange, readQuery, type AccessQuery } from './access-queries';

/** One operand the original hands over or gets back at a call. */
export interface EffectPair {
  section: 'exporting' | 'importing' | 'changing' | 'tables';
  /** The name of the access method's parameter. */
  formal: string;
  /** The operand as the original writes it. */
  actual: string;
  /** The line whose scope the operand is read in. */
  line: number;
  /** The parameter's type phrase where the engine sets it, not the operand's declaration. */
  phrase?: string;
  /** May be left out at a call even where every call site has it. */
  optional?: boolean;
}

export type EffectKind = 'post' | 'start' | 'call' | 'remote' | 'submit' | 'perform' | 'sql' | 'service' | 'job' | 'exit' | 'transform' | 'luw';

export interface ExternalEffect {
  kind: EffectKind;
  /** The first word of the method's name. */
  verb: string;
  /** What the method is named after. */
  name: string;
  /** The object as a reader knows it: `VA02`, `Z_PRICE_CHECK`, `CALC_REFERENCE in Z_HELPER`. */
  object: string;
  line: number;
  pairs: EffectPair[];
  /** The name is computed at run time and the source does not close it. */
  open?: boolean;
}

/** An effect with no method in the access layer: what it is and what becomes of it (scaffold version 27). */
export interface EffectNote {
  /** `omitted`: the framework does it, or it has no meaning there; `decision`: somebody has to say what replaces it. */
  kind: 'omitted' | 'decision';
  /** The statement as a reader knows it: `COMMIT WORK`, `GET PARAMETER ID 'BLS'`. */
  what: string;
  line: number;
  why: string;
  /** The attributes this note's reason names, and the reason where the class cannot type one of them (`EffectView.kept`). */
  kept?: { attributes: string[]; otherwise: string };
}

export interface EffectView {
  /** The program's statements (indexes unchanged), then the ones a macro call or native SQL stands for, at the line where they take effect. */
  statements: AbapStatement[];
  /** Those of `statements` a run reaches: no macro body, no native SQL text, no line the plan does not carry. */
  live: AbapStatement[];
  databaseWrites: DatabaseWrite[];
  tableReads: Array<{ table: string; line: number }>;
  /** The SELECTs, UPDATE … SET and DELETE FROM a run reaches, each with its condition (scaffold version 28, `access-queries.ts`). */
  queries: Array<AccessQuery & { line: number }>;
  /** Values the run leaves in the session and takes back itself (scaffold version 28). */
  kept: KeptValue[];
  effects: ExternalEffect[];
  /** What has no method: the transaction's end, the session's state, screens. */
  notes: EffectNote[];
}

/** One value of the ABAP memory or a SET PARAMETER the same run reads back: the class keeps it in an attribute. */
export interface KeptValue {
  attribute: string;
  /** The operand as the original writes it: what is stored, or where the value goes back to. */
  operand: string;
  stored: boolean;
  /** The statement: `EXPORT GT_ROWS TO MEMORY ID 'X'`. */
  what: string;
  line: number;
}

export interface EffectFacts {
  source: string;
  statements: readonly AbapStatement[];
  graph: Pick<CallGraphReport, 'databaseWrites'>;
}

interface Range {
  lineStart: number;
  lineEnd: number;
}

/** The `formal = actual` pairs of a CALL FUNCTION or CALL METHOD statement, by section. */
export function callPairs(text: string): Array<Omit<EffectPair, 'line'>> {
  const out: Array<Omit<EffectPair, 'line'>> = [];
  const rest = text.replace(/^(?:CALL\s+(?:FUNCTION|CUSTOMER-FUNCTION)|RECEIVE\s+RESULTS\s+FROM\s+FUNCTION)\s+\S+/i, '');
  let section: EffectPair['section'] | 'other' = 'other';
  const tokens = rest.match(/'(?:[^']|'')*'|`[^`]*`|\S+/g) ?? [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].toUpperCase();
    if (t === 'EXPORTING' || t === 'IMPORTING' || t === 'CHANGING' || t === 'TABLES') {
      section = t.toLowerCase() as EffectPair['section'];
      continue;
    }
    if (t === 'EXCEPTIONS' || t === 'DESTINATION' || t === 'STARTING' || t === 'IN' || t === 'PARAMETER-TABLE' || t === 'EXCEPTION-TABLE') {
      section = 'other';
      continue;
    }
    if (section !== 'other' && tokens[i + 1] === '=' && tokens[i + 2]) {
      out.push({ section, formal: tokens[i].toLowerCase(), actual: tokens[i + 2] });
      i += 2;
    }
  }
  return out;
}

/**
 * A call that leaves this system: any `DESTINATION` but `'NONE'` and `IN GROUP`. The same rule as `rfcDestinationOf`
 * of the evidence model, which a page that reads this layer in the browser must not import (it brings the catalogs).
 */
function leavesTheSystem(text: string): boolean {
  const masked = maskLiterals(text);
  const end = masked.search(/\b(?:EXPORTING|IMPORTING|TABLES|CHANGING|EXCEPTIONS|PARAMETER-TABLE|EXCEPTION-TABLE)\b/i);
  const at = /\bDESTINATION\s+(?!=)/i.exec(end < 0 ? masked : masked.slice(0, end));
  return !!at && !/^(?:IN\s+GROUP\b|'\s*NONE\s*'(?!')|`\s*NONE\s*`)/i.test(text.slice(at.index + at[0].length));
}

/** A name a METHODS parameter can carry. */
const formalName = (text: string) => {
  const n = text.toLowerCase().replace(/^<|>$/g, '').replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
  return /^[a-z]/.test(n) ? n : `p_${n}`.slice(0, 30).replace(/_+$/, '');
};

/** The operands of a statement tail, a literal as one. */
const operands = (text: string) => text.match(/'(?:[^']|'')*'|`[^`]*`|[^\s,]+/g) ?? [];

/* ------------------------------------------------------------- macros */

function macroBodies(statements: readonly AbapStatement[]): { bodies: Map<string, string[]>; inBody: Set<number> } {
  const bodies = new Map<string, string[]>();
  const inBody = new Set<number>();
  let open: string[] | null = null;
  for (const s of statements) {
    if (s.keyword === 'DEFINE') {
      open = [];
      bodies.set((/^DEFINE\s+([\w/-]+)/i.exec(s.text)?.[1] ?? '').toUpperCase(), open);
      inBody.add(s.index);
    } else if (s.keyword === 'END-OF-DEFINITION') {
      open = null;
      inBody.add(s.index);
    } else if (open) {
      open.push(s.text);
      inBody.add(s.index);
    }
  }
  return { bodies, inBody };
}

/** As far as the analysis reads (`macro` limit of the engine); past it the map says so. */
const MAX_EXPANDED = 20_000;

function expandMacros(live: readonly AbapStatement[], bodies: ReadonlyMap<string, string[]>): Array<{ text: string; line: number }> {
  const out: Array<{ text: string; line: number }> = [];
  if (bodies.size === 0) return out;
  const expand = (text: string, line: number, depth: number) => {
    const head = /^([\w/-]+)(?:\s+([\s\S]*))?$/.exec(text.trim());
    const body = head ? bodies.get(head[1].toUpperCase()) : undefined;
    if (!body) {
      if (depth > 0) out.push({ text, line });
      return;
    }
    if (depth >= 4) return;
    const args = operands(head![2] ?? '');
    for (const b of body) {
      if (out.length >= MAX_EXPANDED) return;
      expand(b.replace(/&([1-9])/g, (_x, n: string) => args[Number(n) - 1] ?? ''), line, depth + 1);
    }
  };
  for (const s of live) expand(s.text, s.lineStart, 0);
  return out;
}

/* --------------------------------------------------------- native SQL */

interface NativeSql {
  line: number;
  sql: string;
}

function nativeSqlOf(statements: readonly AbapStatement[], lines: readonly string[]): NativeSql[] {
  const out: NativeSql[] = [];
  for (const s of statements) {
    if (s.keyword !== 'EXEC' || !/^EXEC\s+SQL\b/i.test(s.text)) continue;
    const text: string[] = [];
    for (let i = s.lineEnd; i < lines.length && !/^\s*ENDEXEC\b/i.test(lines[i]); i++) if (!/^\*/.test(lines[i])) text.push(lines[i]);
    out.push({ line: s.lineStart, sql: text.join(' ').replace(/"([\w/$]+)"/g, '$1').replace(/\s+/g, ' ').trim().replace(/[.;]$/, '') });
  }
  return out;
}

const T = String.raw`(?:[\w$]+\.)*(\/?[A-Za-z][\w/]*)`;
const VALUE = String.raw`:\s*[\w/<>]+(?:-[\w/]+)*|'(?:[^']|'')*'|-?\d+(?:\.\d+)?`;
/** `COL = :host`, `COL = 'X'` pairs of a SET list or a WHERE condition. */
const comparisons = (text: string) =>
  [...text.matchAll(new RegExp(String.raw`(?:[\w$]+\.)?([A-Za-z_]\w*)\s*(?:=|>=|<=|<>|<|>|\bLIKE\b)\s*(${VALUE})`, 'gi'))].map((m) => ({ column: m[1].toLowerCase(), value: m[2].replace(/^:\s*/, '') }));

interface NativeReading {
  reads: string[];
  writes: Array<{ table: string; keyword: DatabaseWrite['keyword']; columns: Array<{ column: string; value: string }> }>;
  procedure: { name: string; hosts: string[] } | null;
  /** Nothing in it could be read. */
  unread: boolean;
}

function readNative(sql: string): NativeReading {
  const r: NativeReading = { reads: [], writes: [], procedure: null, unread: false };
  let m: RegExpExecArray | null;
  const write = (table: string, keyword: DatabaseWrite['keyword'], columns: Array<{ column: string; value: string }>) => r.writes.push({ table: table.toUpperCase(), keyword, columns });
  const hosts = [...sql.matchAll(/:\s*([\w/<>]+(?:-[\w/]+)*)/g)].map((x) => x[1]);
  if ((m = new RegExp(`^UPDATE\\s+${T}\\s+(?:AS\\s+\\w+\\s+)?SET\\s+(.*)$`, 'i').exec(sql))) write(m[1], 'UPDATE', comparisons(m[2]));
  else if ((m = new RegExp(`^(?:INSERT|UPSERT|REPLACE|MERGE)\\s+(?:INTO\\s+)?${T}\\s*(?:\\(([^)]*)\\)\\s*VALUES\\s*\\((.*)\\))?`, 'i').exec(sql))) {
    const values = m[3] ? m[3].split(/,(?=(?:[^']*'[^']*')*[^']*$)/).map((v) => v.trim()) : [];
    const columns = (m[2] ?? '').split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
    write(m[1], /^INSERT/i.test(sql) ? 'INSERT' : 'MODIFY', columns.map((c, i) => ({ column: c, value: (values[i] ?? "''").replace(/^:\s*/, '') })));
  } else if ((m = new RegExp(`^DELETE\\s+(?:FROM\\s+)?${T}(.*)$`, 'i').exec(sql))) write(m[1], 'DELETE', comparisons(m[2]));
  else if ((m = /^(?:EXECUTE\s+PROCEDURE|CALL|EXEC)\s+(?:[\w$]+\.)*([\w/]+)/i.exec(sql))) r.procedure = { name: m[1], hosts };
  else if (/^(?:COMMIT|ROLLBACK|CONNECT|DISCONNECT|SET\s+CONNECTION|CLOSE|FETCH)\b/i.test(sql)) return r;
  if (/\bSELECT\b/i.test(sql)) for (const x of sql.matchAll(new RegExp(`\\b(?:FROM|JOIN)\\s+${T}`, 'gi'))) if (!r.writes.some((w) => w.keyword === 'DELETE' && w.table === x[1].toUpperCase())) r.reads.push(x[1].toUpperCase());
  r.unread = r.reads.length + r.writes.length === 0 && !r.procedure;
  return r;
}

/* ------------------------------------------------------- the reading */

/** The pairs of a list of positional operands (PERFORM), named after what the original hands over. */
function positional(list: string, section: EffectPair['section'], line: number, taken: Set<string>): EffectPair[] {
  return operands(list).map((actual) => {
    const base = /^['`\d-]/.test(actual) ? 'value' : formalName(actual.split('-').pop()!);
    let formal = base;
    for (let i = 2; taken.has(formal); i++) formal = `${base.slice(0, 27)}_${i}`;
    taken.add(formal);
    return { section, formal, actual, line };
  });
}

/**
 * The view of the program the access layer, the row types and the save read — see the file comment. `notCarried`:
 * the lines no run reaches; `program`: the program's own name, whose own FORMs and SUBMIT are not external.
 */
export function readExternalEffects(facts: EffectFacts, options: { notCarried?: readonly Range[]; program?: string | null } = {}): EffectView {
  const dead = options.notCarried ?? [];
  const carried = (line: number) => !dead.some((r) => line >= r.lineStart && line <= r.lineEnd);
  const own = (options.program ?? '').toUpperCase();
  const { bodies, inBody } = macroBodies(facts.statements);
  const plain = facts.statements.filter((s) => !s.nativeSql && !inBody.has(s.index) && carried(s.lineStart));
  const statements = [...facts.statements];
  const live = [...plain];
  const append = (text: string, line: number) => {
    const s: AbapStatement = { text, keyword: (/^[\w-]+/.exec(text)?.[0] ?? '').toUpperCase(), fromChain: false, nativeSql: false, index: statements.length, lineStart: line, lineEnd: line };
    statements.push(s);
    return s;
  };

  const databaseWrites = facts.graph.databaseWrites.filter((w) => !isEntityManipulation(w.text) && !isDatasetDeletion(w.text) && carried(w.lineStart));
  const tableReads: EffectView['tableReads'] = [];
  const queries: EffectView['queries'] = [];
  const addWrite = (table: string, keyword: DatabaseWrite['keyword'], text: string, line: number) =>
    databaseWrites.push({ table: table.toUpperCase(), keyword, text, caller: null, callerKind: 'program', lineStart: line, lineEnd: line });
  const localData = localDataObjectsOf(facts.statements);
  for (const x of expandMacros(plain, bodies)) {
    live.push(append(x.text, x.line));
    if (isEntityManipulation(x.text) || isDatasetDeletion(x.text)) continue;
    const w = /^(?:INSERT|UPDATE|MODIFY|DELETE)\b/i.test(x.text) ? databaseWriteIn(x.text) : null;
    if (w && (writesDatabaseOnly(w) || !localData.has(w.table.toUpperCase()))) addWrite(w.table, w.keyword, x.text, x.line);
  }

  const effects: ExternalEffect[] = [];
  const lines = facts.source.split('\n');
  for (const n of nativeSqlOf(facts.statements, lines)) {
    if (!carried(n.line)) continue;
    const r = readNative(n.sql);
    // Native SQL in the words of Open SQL (`:host` escaped, the schema left out): its condition is read the same way.
    const open = n.sql.replace(/:\s*(?=[\w/<])/g, '@').replace(/\b(FROM|JOIN|UPDATE|INTO)\s+(?:[\w$]+\.)+(?=[\w/])/gi, '$1 ');
    const native = readQuery(open) ?? readChange(open);
    if (native && native.tables.length > 0) queries.push({ ...native, line: n.line });
    for (const t of new Set(r.reads)) tableReads.push({ table: t, line: n.line });
    for (const w of r.writes) {
      if (native && w.keyword === 'UPDATE') {
        append(open, n.line);
        addWrite(w.table, w.keyword, open, n.line);
        continue;
      }
      // The same write as Open SQL would say it: the row types and the record table read its fields from there.
      const text = `UPDATE ${w.table.toLowerCase()} SET ${w.columns.map((c) => `${c.column} = ${c.value}`).join(', ')}`;
      if (w.columns.length > 0) append(text, n.line);
      addWrite(w.table, w.keyword, w.columns.length > 0 ? text : n.sql, n.line);
    }
    if (r.procedure) effects.push({ kind: 'sql', verb: 'call', name: r.procedure.name, object: r.procedure.name.toUpperCase(), line: n.line, pairs: positional(r.procedure.hosts.join(' '), 'changing', n.line, new Set()) });
    else if (r.unread && n.sql && !/^(?:COMMIT|ROLLBACK|CONNECT|DISCONNECT|SET\s+CONNECTION|CLOSE|FETCH)\b/i.test(n.sql)) effects.push(nativeRun(n.line));
  }
  if (/\bCL_SQL_(?:STATEMENT|CONNECTION)\b/i.test(facts.source)) {
    const deps = readTableDependencies(facts.source);
    for (const d of deps.dependencies) {
      if (d.route !== 'adbc' || !carried(d.line)) continue;
      if (d.access === 'read') tableReads.push({ table: d.table, line: d.line });
      else if (d.access === 'write') addWrite(d.table, 'MODIFY', d.snippet, d.line);
    }
    for (const a of deps.adbc) if (carried(a.line) && !deps.dependencies.some((d) => d.route === 'adbc' && d.line === a.line)) effects.push(nativeRun(a.line));
  }

  // ---- batch input: the transaction's fields, not its screens
  const sessionLines = new Set<number>();
  const batch = readBatchInputFrom([...facts.statements]).filter((c) => carried(c.line));
  for (const c of batch) {
    const st = facts.statements[c.statementIndex];
    const computed = /^CALL\s+TRANSACTION\s+([\w/<>-]+)/i.exec(st?.text ?? '')?.[1] ?? 'transaction';
    const pairs: EffectPair[] = [];
    if (!c.transaction) pairs.push({ section: 'exporting', formal: 'iv_transaction', actual: computed, line: c.line, phrase: 'TYPE csequence' });
    const seen = new Set<string>();
    for (const f of c.fields) {
      const formal = formalName(f.raw.replace(/\((\d+)\)$/, '_$1'));
      if (seen.has(formal)) continue;
      seen.add(formal);
      pairs.push({ section: 'exporting', formal, actual: f.value, line: f.line, optional: true });
    }
    if (c.unreadRows || c.fields.length === 0) pairs.push({ section: 'tables', formal: 'it_fields', actual: c.table ?? 'the batch input rows', line: c.line, phrase: 'TYPE STANDARD TABLE', optional: true });
    const messages = /\bMESSAGES\s+INTO\s+([\w/<>]+)/i.exec(st?.text ?? '')?.[1];
    if (messages && namedAfter(live, messages, st!)) pairs.push({ section: 'changing', formal: 'ct_messages', actual: messages, line: c.line, phrase: 'TYPE string_table', optional: true });
    if (c.via === 'session') sessionLines.add(c.line);
    effects.push({ kind: 'post', verb: 'post', name: c.transaction ?? computed, object: c.transaction ?? `the transaction in ${computed.toUpperCase()}`, line: c.line, pairs, ...(c.transaction ? {} : { open: true }) });
  }

  const resolved = resolveDynamicCalls(facts.statements);
  /** The name in a variable at a statement of the source; a statement out of a macro has no place to read it from. */
  const closed = (s: AbapStatement, name: string) => (s.index < facts.statements.length ? closedNameAt(facts.statements, s.index, name.replace(/^@/, '')) : null);
  const loops = new Set(readBlocks([...facts.statements]).blocks.filter((b) => b.kind === 'select').map((b) => b.openIndex));
  for (const s of live) {
    const t = s.text;
    let m: RegExpExecArray | null;
    if ((m = /^CALL\s+FUNCTION\s+(?:'([^']+)'|`([^`]+)`|([\w/<>-]+))/i.exec(t))) {
      const literal = m[1] ?? m[2] ?? resolved.get(s.index) ?? closed(s, m[3]);
      const name = (literal ?? m[3]).trim().toUpperCase();
      if (/^BDC_/.test(name) && sessionLines.size > 0) continue;
      if (/^BAPI_TRANSACTION_(?:COMMIT|ROLLBACK)$/.test(name) || /^POPUP_/.test(name)) continue; // a note, below
      const pairs = callPairs(t).map((p) => ({ ...p, formal: formalName(p.formal), line: s.lineStart }));
      if (/^JOB_(?:OPEN|SUBMIT|CLOSE)$/.test(name)) {
        effects.push({ kind: 'job', verb: 'schedule', name: 'job', object: 'the background job', line: s.lineStart, pairs });
        continue;
      }
      if (!literal) pairs.unshift({ section: 'exporting', formal: 'iv_function', actual: m[3], line: s.lineStart, phrase: 'TYPE csequence' } as EffectPair & { line: number });
      const remote = leavesTheSystem(t);
      effects.push({ kind: remote ? 'remote' : 'call', verb: remote ? 'remote' : 'call', name, object: literal ? name : `the function module in ${name}`, line: s.lineStart, pairs, ...(literal ? {} : { open: true }) });
    } else if ((m = /^CALL\s+CUSTOMER-FUNCTION\s+'([^']+)'/i.exec(t))) {
      const name = m[1].trim().toUpperCase();
      effects.push({ kind: 'exit', verb: 'exit', name, object: `CUSTOMER-FUNCTION ${name}`, line: s.lineStart, pairs: callPairs(t).map((p) => ({ ...p, formal: formalName(p.formal), line: s.lineStart })) });
    } else if ((m = /^CALL\s+TRANSFORMATION\s+(?:\(\s*([\w/]+)\s*\)|([\w/]+))/i.exec(t))) {
      const name = m[2] ?? closed(s, m[1]);
      if (name && /^id$/i.test(name)) continue; // the identity transformation is ABAP Cloud language: the body calls it
      const pairs = transformationPairs(t.slice(m[0].length), s.lineStart);
      if (!name) pairs.unshift({ section: 'exporting', formal: 'iv_transformation', actual: m[1], line: s.lineStart, phrase: 'TYPE csequence' });
      effects.push({ kind: 'transform', verb: 'transform', name: name ?? m[1], object: (name ?? `the transformation in ${m[1]}`).toUpperCase(), line: s.lineStart, pairs, ...(name ? {} : { open: true }) });
    } else if ((m = /^CALL\s+TRANSACTION\s+(?:'([^']+)'|([\w/<>-]+))/i.exec(t)) || (m = /^LEAVE\s+TO\s+TRANSACTION\s+(?:'([^']+)'|([\w/<>-]+))/i.exec(t))) {
      if (/\bUSING\s+/i.test(t)) {
        // In a macro, or rows the reader could not follow: the transaction still gets its method.
        if (!effects.some((e) => e.kind === 'post' && e.line === s.lineStart)) {
          const code = m[1] ?? closed(s, m[2]);
          const pairs: EffectPair[] = [{ section: 'tables', formal: 'it_fields', actual: 'the batch input rows', line: s.lineStart, phrase: 'TYPE STANDARD TABLE', optional: true }];
          if (!code) pairs.unshift({ section: 'exporting', formal: 'iv_transaction', actual: m[2], line: s.lineStart, phrase: 'TYPE csequence' });
          effects.push({ kind: 'post', verb: 'post', name: code ?? m[2], object: code ? code.toUpperCase() : `the transaction in ${m[2].toUpperCase()}`, line: s.lineStart, pairs, ...(code ? {} : { open: true }) });
        }
        continue;
      }
      const code = m[1] ?? closed(s, m[2]);
      effects.push({ kind: 'start', verb: 'start', name: code ?? m[2], object: (code ?? `the transaction in ${m[2]}`).toUpperCase(), line: s.lineStart, pairs: code ? [] : [{ section: 'exporting', formal: 'iv_transaction', actual: m[2], line: s.lineStart, phrase: 'TYPE csequence' }], ...(code ? {} : { open: true }) });
    } else if ((m = /^SUBMIT\s+(?:\(\s*([\w/]+)\s*\)|([\w/<>%-]+))/i.exec(t))) {
      const variable = m[1] ?? (/^SY-/i.test(m[2]) ? m[2] : null);
      if (variable && /^SY-(?:REPID|CPROG)$/i.test(variable)) continue;
      const name = (variable ? closed(s, variable) : m[2])?.toUpperCase() ?? null;
      if (name && name === own) continue;
      const pairs: EffectPair[] = name ? [] : [{ section: 'exporting', formal: 'iv_program', actual: variable!, line: s.lineStart, phrase: 'TYPE csequence' }];
      for (const w of t.matchAll(/\bWITH\s+(?!SELECTION-TABLE\b|FREE\b)([\w/]+)\s+(=|EQ|IN|NE|GE|LE|GT|LT|CP|NP|INCL)\s+('(?:[^']|'')*'|[\w/<>-]+)/gi)) {
        pairs.push({ section: /^IN$/i.test(w[2]) ? 'tables' : 'exporting', formal: formalName(w[1]), actual: w[3], line: s.lineStart, ...(/^IN$/i.test(w[2]) ? { phrase: 'TYPE STANDARD TABLE' } : {}) });
      }
      const variant = /\bUSING\s+SELECTION-SET\s+('(?:[^']|'')*'|[\w/<>-]+)/i.exec(t);
      if (variant) pairs.push({ section: 'exporting', formal: 'iv_variant', actual: variant[1], line: s.lineStart });
      const table = /\bWITH\s+SELECTION-TABLE\s+([\w/<>]+)/i.exec(t);
      if (table) pairs.push({ section: 'tables', formal: 'it_selection', actual: table[1], line: s.lineStart, phrase: 'TYPE STANDARD TABLE' });
      const job = /\bVIA\s+JOB\s+('(?:[^']|'')*'|[\w/<>-]+)(?:\s+NUMBER\s+([\w/<>-]+))?/i.exec(t);
      if (job) {
        // A step of a background job, not a run in this one: the same method as JOB_OPEN and JOB_CLOSE.
        pairs.push({ section: 'exporting', formal: 'jobname', actual: job[1], line: s.lineStart }, ...(job[2] ? [{ section: 'exporting' as const, formal: 'jobcount', actual: job[2], line: s.lineStart }] : []));
        if (name) pairs.push({ section: 'exporting', formal: 'report', actual: `'${name}'`, line: s.lineStart });
        effects.push({ kind: 'job', verb: 'schedule', name: 'job', object: 'the background job', line: s.lineStart, pairs });
        continue;
      }
      effects.push({ kind: 'submit', verb: 'submit', name: name ?? variable!, object: name ?? `the program in ${variable!.toUpperCase()}`, line: s.lineStart, pairs, ...(name ? {} : { open: true }) });
    } else if ((m = /^PERFORM\s+(?:\(\s*([\w/]+)\s*\)|([\w/]+))(?:\(\s*([\w/]+)\s*\))?/i.exec(t))) {
      const inside = /\b(?:IN|OF)\s+PROGRAM(?:\s+(?:\(\s*([\w/<>-]+)\s*\)|([\w/<>-]+)))?/i.exec(t);
      if (!m[3] && !inside?.[1] && !inside?.[2]) continue;
      const program = (m[3] ?? inside?.[2] ?? closed(s, inside![1]!))?.toUpperCase() ?? null;
      if (program === own || /^SY-(?:REPID|CPROG)$/i.test(program ?? inside?.[1] ?? '') || program === 'IF') continue;
      const form = (m[2] ?? closed(s, m[1]))?.toUpperCase() ?? null;
      const tail = t.slice(m[0].length).replace(/\b(?:IN|OF)\s+PROGRAM(?:\s+(?:\([^)]*\)|[\w/<>-]+))?/i, ' ').replace(/\bIF\s+FOUND\b|\bON\s+(?:COMMIT|ROLLBACK)\b[\s\S]*$/gi, ' ');
      const taken = new Set<string>();
      const pairs: EffectPair[] = [];
      if (!form) pairs.push({ section: 'exporting', formal: 'iv_form', actual: m[1], line: s.lineStart, phrase: 'TYPE csequence' });
      if (!program) pairs.push({ section: 'exporting', formal: 'iv_program', actual: inside![1]!, line: s.lineStart, phrase: 'TYPE csequence' });
      for (const p of pairs) taken.add(p.formal);
      for (const part of tail.matchAll(/\b(TABLES|USING|CHANGING)\b([\s\S]*?)(?=\b(?:TABLES|USING|CHANGING)\b|$)/gi)) {
        const word = part[1].toUpperCase();
        pairs.push(...positional(part[2], word === 'USING' ? 'exporting' : word === 'CHANGING' ? 'changing' : 'tables', s.lineStart, taken));
      }
      const words = `${form ?? `the FORM in ${m[1].toUpperCase()}`} of ${program ?? `the program in ${inside![1]!.toUpperCase()}`}`;
      effects.push({ kind: 'perform', verb: 'perform', name: form ?? m[1], object: words, line: s.lineStart, pairs, ...(form && program ? {} : { open: true }) });
    } else if ((m = /^(INSERT|UPDATE|MODIFY|DELETE)\s+(?:INTO\s+|FROM\s+)?\(\s*([\w/]+)\s*\)/i.exec(t))) {
      const table = closed(s, m[2]);
      const change = table ? readChange(t, { resolve: () => table }) : null;
      if (change) queries.push({ ...change, line: s.lineStart });
      if (table) addWrite(table, m[1].toUpperCase() as DatabaseWrite['keyword'], t, s.lineStart);
      else effects.push({ kind: 'sql', verb: 'write', name: m[2], object: `the table in ${m[2].toUpperCase()}`, line: s.lineStart, open: true, pairs: [{ section: 'exporting', formal: 'iv_table', actual: m[2], line: s.lineStart, phrase: 'TYPE csequence' }, { section: 'tables', formal: 'it_rows', actual: 'the rows written', line: s.lineStart, phrase: 'TYPE STANDARD TABLE' }] });
    } else if (/^(?:UPDATE|DELETE\s+FROM)\b/i.test(t) && databaseWrites.some((w) => w.lineStart === s.lineStart)) {
      const change = readChange(t, { resolve: (name) => closed(s, name) });
      if (change && databaseWrites.some((w) => w.lineStart === s.lineStart && w.table === change.tables[0])) queries.push({ ...change, line: s.lineStart });
    } else if (/^(?:SELECT|OPEN\s+CURSOR)\b/i.test(t)) {
      const query = readQuery(t, { loop: loops.has(s.index), resolve: (name) => closed(s, name) });
      if (query && query.tables.length > 0) queries.push({ ...query, line: s.lineStart });
      for (const f of t.matchAll(/\b(?:FROM|JOIN)\s+(?:\(\s*([\w/]+)\s*\)|(\/?[A-Za-z][\w/]*))/gi)) {
        const table = f[2] ?? closed(s, f[1]);
        if (table) tableReads.push({ table: table.toUpperCase(), line: s.lineStart });
        else effects.push({ kind: 'sql', verb: 'read', name: f[1], object: `the table in ${f[1].toUpperCase()}`, line: s.lineStart, open: true, pairs: [{ section: 'exporting', formal: 'iv_table', actual: f[1], line: s.lineStart, phrase: 'TYPE csequence' }, { section: 'changing', formal: 'ct_rows', actual: 'the rows read', line: s.lineStart, phrase: 'TYPE STANDARD TABLE' }, ...(query?.pairs ?? []).map((p) => ({ ...p, line: s.lineStart }))] });
      }
    }
    if (/\bcl_http_client=>create/i.test(t)) {
      effects.push({ kind: 'service', verb: 'send', name: 'http_request', object: 'CL_HTTP_CLIENT', line: s.lineStart, pairs: [service('iv_target'), service('iv_body'), { ...service('cv_response'), section: 'changing' as const }].map((p) => ({ ...p, line: s.lineStart })) });
    } else if (/\bcl_bcs=>create_persistent/i.test(t)) {
      effects.push({ kind: 'service', verb: 'send', name: 'mail', object: 'CL_BCS', line: s.lineStart, pairs: [service('iv_subject'), { ...service('it_recipients'), phrase: 'TYPE string_table' }, { ...service('it_body'), phrase: 'TYPE string_table' }].map((p) => ({ ...p, line: s.lineStart })) });
    } else if ((m = /\bcl_gui_frontend_services=>([a-z_]\w*)/i.exec(t))) {
      const text = t.replace(/([()])/g, ' $1 ').replace(/\)\s*$/, '');
      effects.push({ kind: 'service', verb: 'frontend', name: m[1], object: `CL_GUI_FRONTEND_SERVICES=>${m[1].toUpperCase()}`, line: s.lineStart, pairs: callPairs(text).map((p) => ({ ...p, formal: formalName(p.formal), line: s.lineStart })) });
    }
  }
  // An asynchronous call's answer arrives in the RECEIVE of its callback.
  for (const s of live) {
    const m = /^RECEIVE\s+RESULTS\s+FROM\s+FUNCTION\s+'([^']+)'/i.exec(s.text);
    const call = m ? effects.find((e) => (e.kind === 'remote' || e.kind === 'call') && e.name === m[1].toUpperCase()) : undefined;
    if (call) call.pairs.push(...callPairs(s.text).filter((p) => !call.pairs.some((x) => x.formal === p.formal)).map((p) => ({ ...p, line: s.lineStart })));
  }
  // A ROLLBACK the run goes on after: what the run had written before it must not reach the save. The writes wait in
  // the save buffer, so the body says where they are dropped, and a COMMIT before it says which are not.
  const undoes = (databaseWrites.length > 0 || effects.some((e) => /^(?:post|call|remote|sql|perform)$/.test(e.kind))) && live.some((s) => transactionEndOf(s, resolved)?.kind === 'rollback');
  if (undoes) {
    for (const s of live) {
      const end = transactionEndOf(s, resolved);
      if (end) effects.push({ kind: 'luw', verb: end.kind === 'rollback' ? 'discard' : 'keep', name: 'writes', object: end.what, line: s.lineStart, pairs: [] });
    }
  }
  const { notes, kept } = notesOf(live, resolved, facts.statements, undoes);
  notes.push(...emptyDriverNotes(queries, live, facts.statements));
  return { statements, live, databaseWrites, tableReads, queries, effects, notes, kept };
}

/** SOURCE goes in, RESULT comes back; `XML x` is the document, `name = x` a data object under its own name. */
function transformationPairs(tail: string, line: number): EffectPair[] {
  const out: EffectPair[] = [];
  for (const part of tail.matchAll(/\b(SOURCE|RESULT|PARAMETERS)\s+([\s\S]*?)(?=\b(?:SOURCE|RESULT|PARAMETERS|OPTIONS|OBJECTS)\s|$)/gi)) {
    const back = /^RESULT$/i.test(part[1]);
    const xml = /^XML\s+(\S+)/i.exec(part[2]);
    const pairs = xml ? [[back ? 'cv_xml' : 'iv_xml', xml[1]]] : [...part[2].matchAll(/([\w/]+)\s*=\s*('(?:[^']|'')*'|[\w/<>-]+)/g)].map((m) => [formalName(m[1]), m[2]]);
    for (const [formal, actual] of pairs) if (!out.some((p) => p.formal === formal)) out.push({ section: back ? 'changing' : 'exporting', formal, actual, line });
  }
  return out;
}

/** How the note on a FOR ALL ENTRIES over a table that may be empty starts. */
export const EMPTY_DRIVER = 'AN EMPTY';

const OWNS_LUW = "RAP's save sequence owns the transaction";

/** COMMIT WORK, ROLLBACK WORK and the two BAPI modules that stand for them. */
function transactionEndOf(s: AbapStatement, resolved: ReadonlyMap<number, string>): { kind: 'commit' | 'rollback'; what: string } | null {
  const plain = /^(COMMIT|ROLLBACK)\s+WORK\b/i.exec(s.text);
  if (plain) return { kind: plain[1].toLowerCase() as 'commit' | 'rollback', what: `${plain[1].toUpperCase()} WORK` };
  const called = /^CALL\s+FUNCTION\s+(?:'([^']+)'|`([^`]+)`|\S)/i.exec(s.text);
  const fm = called ? (called[1] ?? called[2] ?? resolved.get(s.index) ?? '').toUpperCase() : '';
  const bapi = /^BAPI_TRANSACTION_(COMMIT|ROLLBACK)$/.exec(fm);
  return bapi ? { kind: bapi[1].toLowerCase() as 'commit' | 'rollback', what: fm } : null;
}

/** What is stored or taken back at one statement: a name of the ABAP memory (or a SET PARAMETER's ID) and its operand. */
interface Slot {
  line: number;
  stored: boolean;
  store: string;
  id: string;
  values: Array<{ name: string; operand: string }>;
}

/** `EXPORT a p = b c FROM d TO MEMORY`, `IMPORT a p = b c TO d FROM MEMORY`, `SET PARAMETER ID 'X' FIELD f`. */
function slotOf(s: AbapStatement): Slot | null {
  const p = /^(SET|GET)\s+PARAMETER\s+ID\s+('(?:[^']|'')*'|[\w/<>-]+)\s+FIELD\s+([\w/<>-]+)/i.exec(s.text);
  if (p) return { line: s.lineStart, stored: /^SET$/i.test(p[1]), store: 'PARAMETER', id: p[2], values: [{ name: p[2].replace(/'/g, ''), operand: p[3] }] };
  const m = /^(EXPORT|IMPORT)\b([\s\S]*?)\b(?:TO|FROM)\s+(MEMORY|SHARED\s+(?:MEMORY|BUFFER)|DATABASE)\b([\s\S]*)$/i.exec(s.text);
  if (!m) return null;
  const id = /\bID\s+('(?:[^']|'')*'|[\w/<>-]+)/i.exec(m[4])?.[1] ?? '';
  const words = m[2].replace(/=/g, ' = ').trim().split(/\s+/).filter(Boolean);
  const values: Slot['values'] = [];
  for (let i = 0; i < words.length; i++) {
    if (!/^[\w/<>-]+$/.test(words[i])) continue;
    const named = /^(?:=|FROM|TO|INTO)$/i.test(words[i + 1] ?? '') && words[i + 2];
    values.push({ name: words[i], operand: named ? words[i + 2] : words[i] });
    if (named) i += 2;
  }
  return { line: s.lineStart, stored: /^EXPORT$/i.test(m[1]), store: m[3].toUpperCase().replace(/\s+/g, ' '), id, values };
}

/** The order in which a run first comes to each line: the events in turn, a routine where it is first called. Lines no call here leads to are left out. */
function firstTurns(live: readonly AbapStatement[], containers: Container[]): Map<number, number> {
  const routine = (c: Container | null) => (c && (c.kind === 'form' || c.kind === 'method') ? c : null);
  const lines = new Map<Container | null, AbapStatement[]>();
  for (const s of live) {
    const c = routine(containerAt(containers, s.lineStart));
    (lines.get(c) ?? lines.set(c, []).get(c)!).push(s);
  }
  const named = new Map<string, Container[]>();
  for (const c of lines.keys()) if (c) {
    const key = `${c.kind} ${c.name.toUpperCase().replace(/^.*(?:~|=>)/, '')}`;
    named.set(key, [...(named.get(key) ?? []), c]);
  }
  const turn = new Map<number, number>();
  const entered = new Set<Container | null>([null]);
  const stack = [(lines.get(null) ?? []).values()];
  while (stack.length > 0) {
    const next = stack[stack.length - 1].next();
    if (next.done) { stack.pop(); continue; }
    const s = next.value;
    if (!turn.has(s.lineStart)) turn.set(s.lineStart, turn.size);
    const form = /^PERFORM\s+([\w/-]+)/i.exec(s.text)?.[1];
    const methods = form ? [] : [...s.text.matchAll(/(?:->|=>|~|^|[\s(])([a-z_]\w*)\s*\(|^CALL\s+METHOD\s+(?:[\w/]+(?:->|=>))?(?:\w+~)?(\w+)/gi)].map((m) => m[1] ?? m[2]);
    const inside = [...(form ? named.get(`form ${form.toUpperCase()}`) ?? [] : []), ...methods.flatMap((m) => named.get(`method ${m.toUpperCase()}`) ?? [])];
    for (const c of [...new Set(inside)].reverse()) if (!entered.has(c)) { entered.add(c); stack.push(lines.get(c)!.values()); }
  }
  return turn;
}

/** The effects with no method: the end of the transaction, the state of the user's session, screens. In source order. */
function notesOf(live: readonly AbapStatement[], resolved: ReadonlyMap<number, string>, all: readonly AbapStatement[], undoes: boolean): { notes: EffectNote[]; kept: KeptValue[] } {
  const out: EffectNote[] = [];
  const kept: KeptValue[] = [];
  const { containers } = readBlocks([...all]);
  const slots = live.flatMap((s) => slotOf(s) ?? []);
  const turn = slots.length > 1 ? firstTurns(live, containers) : new Map<number, number>();
  /** The other end in the same run; a value read before the run stores it was left by somebody else. */
  const partner = (slot: Slot) =>
    slots.find((x) => {
      if (x.stored === slot.stored || x.store !== slot.store || x.id.toUpperCase() !== slot.id.toUpperCase()) return false;
      if (!x.values.some((v) => slot.values.some((w) => w.name.toUpperCase() === v.name.toUpperCase()))) return false;
      const [out0, back] = slot.stored ? [slot, x] : [x, slot];
      if (containerAt(containers, out0.line) === containerAt(containers, back.line)) return out0.line < back.line;
      // Another routine: only where the calls show that the run comes to the store first.
      return (turn.get(out0.line) ?? Infinity) < (turn.get(back.line) ?? -1);
    });
  const attribute = (slot: Slot, name: string) => formalName(`mem_${slot.store === 'PARAMETER' ? 'par_' : ''}${name}`);
  for (const s of live) {
    const t = s.text;
    const add = (kind: EffectNote['kind'], what: string, why: string) => out.push({ kind, what: what.replace(/\s+/g, ' ').toUpperCase(), line: s.lineStart, why });
    let m: RegExpExecArray | null;
    const called = /^CALL\s+FUNCTION\s+(?:'([^']+)'|`([^`]+)`|\S)/i.exec(t);
    const fm = called ? (called[1] ?? called[2] ?? resolved.get(s.index) ?? '').toUpperCase() : '';
    if (undoes && transactionEndOf(s, resolved)) continue; // a method of the access layer: `discard_writes`, `keep_writes`
    if ((m = /^(?:COMMIT\s+WORK|SET\s+UPDATE\s+TASK\s+LOCAL)\b/i.exec(t)) || fm === 'BAPI_TRANSACTION_COMMIT') {
      add('omitted', m?.[0] ?? fm, /^SET/i.test(t) ? `${OWNS_LUW}: there is no update task to switch.` : `${OWNS_LUW}: it commits what the run wrote, once, after the run.`);
    } else if (/^ROLLBACK\s+WORK\b/i.test(t) || fm === 'BAPI_TRANSACTION_ROLLBACK') {
      add('omitted', fm || 'ROLLBACK WORK', `${OWNS_LUW}: a run that raises the refusal exception saves nothing. That holds for the whole run, not only for what the original had written before this line.`);
    } else if (/^POPUP_/.test(fm)) {
      add('decision', fm, 'a dialog in the middle of the run. The app asks before it starts the run - decide what it asks and which parameter carries the answer.');
    } else if (slotOf(s)) {
      const slot = slotOf(s)!;
      const parameter = slot.store === 'PARAMETER';
      const names = slot.values.map((v) => v.name.toUpperCase());
      const what = parameter
        ? `${slot.stored ? 'SET' : 'GET'} PARAMETER ID ${slot.id}`
        : `${slot.stored ? 'EXPORT' : 'IMPORT'} ${names.slice(0, 4).join(' ')} ${slot.stored ? 'TO' : 'FROM'} ${slot.store} ${slot.id ? `ID ${slot.id}` : ''}`.trim();
      const alone = parameter
        ? slot.stored
          ? "the value goes to the user's session for another transaction. ABAP Cloud does not write it - decide whether the app hands it on in its navigation."
          : "the value comes from the user's session, which ABAP Cloud does not read. It becomes a parameter of the run - decide who hands it in; until then it is initial."
        : slot.stored
          ? 'the value is left for another program. Decide whether that program is still there and how it gets the value.'
          : 'the value was left by another program. It becomes a parameter of the run - decide who hands it in; until then it is initial.';
      const other = partner(slot);
      if (!other) {
        add('decision', what, alone);
        continue;
      }
      const both = slot.values.filter((v) => other.values.some((o) => o.name.toUpperCase() === v.name.toUpperCase()));
      const attributes = both.map((v) => attribute(slot, v.name));
      for (const [i, v] of both.entries()) kept.push({ attribute: attributes[i], operand: v.operand.toLowerCase(), stored: slot.stored, what: what.replace(/\s+/g, ' '), line: s.lineStart });
      const list = attributes.join(', ');
      add(
        slot.stored ? 'decision' : 'omitted',
        what,
        slot.stored
          ? `the same run reads it back at L${other.line}: the class keeps the value in ${list}. Decide whether another program reads it too.`
          : `the same run stored it at L${other.line}: the class kept the value in ${list}, so it comes back unchanged and sy-subrc is 0.`,
      );
      out[out.length - 1].kept = {
        attributes,
        otherwise: slot.stored
          ? `the same run reads it back at L${other.line}: the body keeps the value in a variable of its own. Decide whether another program reads it too.`
          : `the same run stored it at L${other.line}: the body takes it from the variable it kept the value in.`,
      };
    } else {
      if ((m = /^(?:CALL\s+(?:SCREEN|SELECTION-SCREEN|DIALOG)(?:\s+['\w/]+)?|SET\s+SCREEN(?:\s+\w+)?|LEAVE\s+(?:SCREEN|TO\s+SCREEN(?:\s+\w+)?|TO\s+LIST-PROCESSING))/i.exec(t))) {
        add('decision', m[0], 'screens and the way between them belong to the app, not to the run - decide whether the step stays, as a page of the app.');
      }
    }
  }
  return { notes: out, kept };
}

/**
 * FOR ALL ENTRIES over a table that may be empty (scaffold version 28): ABAP then drops the whole condition on the
 * table and reads every row. Whether that is wanted is a decision, said at the place; nobody guards it silently. An
 * original that asks first (`IF lt IS NOT INITIAL`, `CHECK lt IS NOT INITIAL`, `IF lt IS INITIAL. RETURN`) needs none.
 */
function emptyDriverNotes(queries: EffectView['queries'], live: readonly AbapStatement[], all: readonly AbapStatement[]): EffectNote[] {
  const structure = readBlocks([...all]);
  return queries.flatMap((q): EffectNote[] => {
    if (!q.driver) return [];
    const at = all.find((s) => s.lineStart === q.line && /^(?:SELECT|OPEN)$/i.test(s.keyword));
    const name = q.driver.replace(/[.*+?^${}()|[\]\\/<>]/g, '\\$&');
    const filled = new RegExp(`(?<![\\w/-])(?:${name}(?:\\[\\])?\\s+IS\\s+NOT\\s+INITIAL|NOT\\s+${name}(?:\\[\\])?\\s+IS\\s+INITIAL|lines\\(\\s*${name}\\s*\\)\\s*(?:>|<>|GT|NE)\\s*0)`, 'i');
    const empty = new RegExp(`^IF\\s+(?:${name}(?:\\[\\])?\\s+IS\\s+INITIAL|lines\\(\\s*${name}\\s*\\)\\s*(?:=|EQ)\\s*0)\\s*$`, 'i');
    if (at) {
      const enclosing = (structure.enclosing[at.index] ?? []).map((b) => all[b.openIndex]?.text ?? '');
      if (enclosing.some((t) => /^IF\b/i.test(t) && !/\bOR\b/i.test(t) && filled.test(t))) return [];
      const container = containerAt(structure.containers, q.line);
      const before = live.filter((s) => s.lineStart < q.line && containerAt(structure.containers, s.lineStart) === container);
      if (before.some((s) => /^CHECK\b/i.test(s.text) && !/\bOR\b/i.test(s.text) && filled.test(s.text))) return [];
      if (before.some((s) => empty.test(s.text) && /^(?:RETURN|EXIT|LEAVE|STOP)\b/i.test(all.slice(s.index + 1).find((x) => x.keyword !== 'MESSAGE' && x.keyword !== 'CLEAR')?.keyword ?? ''))) return [];
    }
    const table = q.tables[0];
    return [{ kind: 'decision', what: `${EMPTY_DRIVER} ${q.driver.toUpperCase()} IN FOR ALL ENTRIES`, line: q.line, why: `the original does not ask first, and then reads every row of ${table}. The method does the same - decide whether an empty ${q.driver.toUpperCase()} should read nothing.` }];
  });
}

const service = (formal: string): Omit<EffectPair, 'line'> => ({ section: 'exporting', formal, actual: formal, phrase: 'TYPE string', optional: true });

const nativeRun = (line: number): ExternalEffect => ({
  kind: 'sql',
  verb: 'run',
  name: 'native_sql',
  object: 'native SQL the engine could not read',
  line,
  open: true,
  pairs: [{ section: 'exporting', formal: 'iv_purpose', actual: 'what the statement does', line, phrase: 'TYPE string', optional: true }],
});

/** Whether the program reads `name` in a statement after (or in a loop around) `at`: more than its declaration, a CLEAR and the call itself. */
export function namedAfter(live: readonly AbapStatement[], name: string, at: Pick<AbapStatement, 'index' | 'text'>): boolean {
  const n = name.replace(/[.*+?^${}()|[\]\\/<>]/g, '\\$&');
  const word = new RegExp(`(?<![\\w/-])${n}(?![\\w/])`, 'i');
  return live.some((s) => s.index !== at.index && !/^(?:DATA|STATICS|CLASS-DATA|TYPES|CLEAR|REFRESH|FREE|FORM|METHODS)\b/i.test(s.text) && word.test(s.text));
}

/** Whether the original writes anything a run reaches that the call graph does not name: native SQL, a macro, a table named at run time. */
export function writesBesideTheCallGraph(view: Pick<EffectView, 'databaseWrites' | 'effects'>): boolean {
  return view.databaseWrites.length > 0 || view.effects.some((e) => e.kind === 'post' || (e.kind === 'sql' && e.verb === 'write'));
}

/** The lines of FORMs no entry point reaches, where that is certain — for a caller without a plan. */
export function unreachedRanges(graph: Pick<CallGraphReport, 'forms' | 'unreachable' | 'reachabilityCertain'>): Range[] {
  return graph.reachabilityCertain ? graph.forms.filter((f) => graph.unreachable.includes(f.name)) : [];
}

