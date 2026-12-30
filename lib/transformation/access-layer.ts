/**
 * The SAP objects an original reads, writes or calls — the methods of the RAP
 * scaffold's access layer (roadmap 3.0.12, DSAG ABAP guide review B4; code-draft
 * rule 25).
 *
 * The DSAG ABAP guide (abap/modern_development.md, "Verwendung von SAP Code")
 * asks for SAP code — released APIs included — to be wrapped in an own class,
 * with data access injectable for ABAP Unit and return codes turned into
 * exceptions. The scaffold writes one interface method per SAP object the
 * original touches, named after what it does there (`read_ekko`,
 * `call_bapi_po_create1`), never after an API the package does not call
 * (rule 23). Customer function modules (`Z*`, `Y*`) the original calls get no
 * method; neither do the job, popup and ALV modules (the delivery choice reads
 * those) nor the commit modules (the RAP framework owns the LUW). A customer
 * table the original reads does (3.0.13, acceptance run 14.10.2026): the
 * package does not ship its definition, so a body's `SELECT` on it could not
 * compile — it is read through `read_<table>` like an SAP table, and a body that
 * selects from it is refused with that method's name (`markers.ts`). One the
 * original writes gets `write_<table>` (acceptance run 4, 14.10.2026), and a
 * body's INSERT, MODIFY, UPDATE or DELETE on it is refused the same way.
 *
 * Since scaffold version 26 the RAP route hands in every external effect (`external-effects.ts`): batch input, remote
 * and customer function modules, SUBMIT, a FORM of another program, native SQL, a macro's writes. Then no object is
 * left out — each has a method, or the body could only refuse — and none is listed for code no run reaches. The CAP
 * shell reads the layer as before. Since version 27 a background job has one method, `schedule_job`, whatever modules
 * the original opens, fills and closes it with; the commit modules and the popups are notes, not methods.
 *
 * Since version 28 a database statement the engine can read has a method of its own, named after its table and the
 * columns of its condition (`read_bseg_by_belnr`, `update_bseg_by_belnr`), whose parameters are the condition's values
 * (`access-queries.ts`). `read_<table>` without a condition is left for what cannot be read (ADBC built at run time),
 * `write_<table>` for whole rows.
 *
 * Pure, no network, no model.
 */

import type { CallGraphReport } from '../abap/call-graph';
import type { AbapStatement } from '../abap/statement-reader';
import { queryNames, type AccessQuery } from './access-queries';
import type { EffectKind, EffectPair, EffectView } from './external-effects';

export interface AccessPoint {
  /** The method name in the access interface, ≤ 30 characters. */
  method: string;
  /**
   * `file` (scaffold version 17, RAP only): a file on the application server the original opens, reads, writes
   * (`TRANSFER`) or deletes. ABAP Cloud has no such statement, so the RAP package could not activate (starter
   * examples check, 18.10.2026, E7): the body hands the lines to the layer, and the default implementation is where
   * an interface takes the file over. `object` is the file operand as the original names it (`P_FILE`).
   */
  kind: 'read' | 'write' | 'file' | EffectKind;
  /** For a `file` point: what the original does with the file. */
  file?: 'write' | 'read' | 'delete';
  /** The SAP object as the original names it, upper case. */
  object: string;
  /** Lines of the original where it happens, ascending. */
  lines: number[];
  /** A customer table (`Z*`, `Y*`) of the original's system: not in the package, read or written through the layer all the same. */
  customer?: boolean;
  /** Since version 26: the operands of each call site, for the method's parameters (`call`, `post`, `remote`, …). */
  sites?: Array<{ line: number; pairs: EffectPair[]; query?: AccessQuery }>;
  /** Since version 28: the statement this method stands for, as its first call site writes it. */
  query?: AccessQuery;
  /** The target's name is computed at run time and the source does not close it: what it is stays a decision. */
  open?: boolean;
}

/** At most this many methods: an original touching more is listed in the interface's ABAP Doc. */
export const MAX_ACCESS_POINTS = 20;
/** Customer tables read or written, listed besides the SAP objects (3.0.13). */
export const MAX_CUSTOMER_READS = 10;

const CUSTOMER = /^(?:[ZY]|\/[ZY])/;
const NOT_ACCESS = /^(?:JOB_OPEN|JOB_SUBMIT|JOB_CLOSE|POPUP_|REUSE_ALV_|BAPI_TRANSACTION_COMMIT$|BAPI_TRANSACTION_ROLLBACK$)/;

const methodName = (verb: string, object: string) =>
  `${verb}_${object.toLowerCase().replace(/^\/([^/]+)\//, '$1_').replace(/[^a-z0-9_]/g, '_')}`.slice(0, 30).replace(/_+$/, '');

/** A statement on a file of the application server: what it does and the file operand (upper case), or null. */
function datasetStatementOf(text: string): { op: 'OPEN' | 'READ' | 'TRANSFER' | 'CLOSE' | 'DELETE'; file: string; input: boolean } | null {
  // A string template path (`OPEN DATASET |{ p_dir }/out.csv|`) is a literal path as well: the file "FILE".
  // Without that it had no access method, and the body's statement was refused naming one.
  const t = text.replace(/'(?:[^']|'')*'|`[^`]*`|\|(?:[^|\\]|\\.)*\|/g, "''").trim();
  const ds = /^(OPEN|READ|CLOSE|DELETE)\s+DATASET\s+([\w/<>~-]+|'')/i.exec(t);
  if (ds) return { op: ds[1].toUpperCase() as 'OPEN', file: fileName(ds[2]), input: /\bFOR\s+INPUT\b/i.test(t) };
  const tr = /^TRANSFER\b[\s\S]*?\bTO\s+(?:DATASET\s+)?([\w/<>~-]+|'')/i.exec(t);
  if (tr) return { op: 'TRANSFER', file: fileName(tr[1]), input: false };
  return null;
}

/** The file operand as a name: a literal path is the file "FILE" (its path is the interface's business). */
const fileName = (operand: string) => (/^'/.test(operand) ? 'FILE' : operand.toUpperCase());

/** Every SAP table a statement reads: after `FROM` and `JOIN` of a `SELECT`. */
function tablesRead(text: string): string[] {
  if (!/^(?:SELECT|OPEN\s+CURSOR)\b/i.test(text)) return [];
  const out: string[] = [];
  for (const m of text.matchAll(/\b(?:FROM|JOIN)\s+(\/?[A-Za-z][\w/]*)/gi)) out.push(m[1].toUpperCase());
  return out;
}

/**
 * `customerWrites`: whether a customer table the original writes gets a write method (the RAP route, acceptance
 * run 4). The CAP shell leaves it out: it writes those tables as entities of its own service (`cap-shell.ts`).
 */
export function accessPointsOf(
  facts: { statements: readonly AbapStatement[]; graph: CallGraphReport },
  options: { customerWrites?: boolean; files?: boolean; effects?: EffectView } = {},
): { points: AccessPoint[]; more: string[] } {
  const byKey = new Map<string, AccessPoint>();
  const add = (kind: AccessPoint['kind'], object: string, line: number) => {
    // A customer table the original reads is not part of the package either (acceptance run 14.10.2026, PO:
    // the body wrote `SELECT … FROM zmm_vend_block` and the class did not compile): it is read through the layer.
    // One it writes too (acceptance run 4, 14.10.2026, PO: `INSERT zmm_po_appr FROM ls_appr`): written through
    // `write_<table>`, its rows typed by the structure the contract declares under the table's name. Customer
    // function modules stay the package's own business, as before.
    const customer = CUSTOMER.test(object);
    if (customer && (kind === 'call' || (kind === 'write' && !options.customerWrites))) return;
    const verb = kind === 'read' ? 'read' : kind === 'write' ? 'write' : 'call';
    const key = `${verb}:${object}`;
    const hit = byKey.get(key);
    if (hit) {
      if (!hit.lines.includes(line)) hit.lines.push(line);
      return;
    }
    byKey.set(key, { method: methodName(verb, object), kind, object, lines: [line], ...(customer ? { customer: true } : {}) });
  };
  const view = options.effects;
  if (view) {
    for (const q of view.queries) {
      const key = `query:${q.key}`;
      const site = { line: q.line, pairs: q.pairs.map((p) => ({ ...p, line: q.line })), query: q as AccessQuery };
      const hit = byKey.get(key);
      if (hit) {
        if (!hit.lines.includes(q.line)) hit.lines.push(q.line);
        hit.sites!.push(site);
        continue;
      }
      const table = q.tables[0];
      const change = q.shape === 'change' || q.shape === 'delete';
      byKey.set(key, { method: queryNames(q)[0], kind: change ? 'write' : 'read', object: table, lines: [q.line], ...(CUSTOMER.test(table) ? { customer: true } : {}), sites: [site], query: q, ...(q.dynamic.length > 0 ? { open: true } : {}) });
    }
    // What the reader could not take apart keeps the method of its table, without a condition.
    const read = (table: string, line: number) => view.queries.some((q) => q.line === line && q.tables.includes(table));
    for (const r of view.tableReads) if (!read(r.table, r.line)) add('read', r.table, r.line);
    for (const w of view.databaseWrites) if (!view.queries.some((q) => q.line === w.lineStart && q.tables[0] === w.table && (q.shape === 'change' || q.shape === 'delete'))) add('write', w.table, w.lineStart);
    for (const e of view.effects) {
      if ((e.kind === 'call' || e.kind === 'remote') && NOT_ACCESS.test(e.name)) continue;
      const key = `${e.kind}:${e.verb}:${e.name.toUpperCase()}`;
      const site = { line: e.line, pairs: e.pairs };
      const hit = byKey.get(key);
      if (hit) {
        if (!hit.lines.includes(e.line)) hit.lines.push(e.line);
        hit.sites!.push(site);
        continue;
      }
      byKey.set(key, { method: methodName(e.verb, e.name), kind: e.kind, object: e.object, lines: [e.line], sites: [site], ...(e.open ? { open: true } : {}) });
    }
  } else {
    for (const s of facts.statements) for (const t of tablesRead(s.text)) add('read', t, s.lineStart);
    for (const w of facts.graph.databaseWrites) add('write', w.table, w.lineStart);
    for (const f of facts.graph.functionModules) if (f.name && !NOT_ACCESS.test(f.name)) add('call', f.name, f.lineStart);
  }
  // A file on the application server (scaffold version 17, the RAP route): one method per file and what is done with
  // it, every statement on that file (CLOSE DATASET included) at its lines. `OPEN … FOR INPUT` reads, any other OPEN
  // writes; the statements without a direction take the one their file's OPEN gave it.
  if (options.files) {
    const direction = new Map<string, 'write' | 'read'>();
    for (const s of view?.live ?? facts.statements) {
      const st = datasetStatementOf(s.text);
      if (!st) continue;
      if (st.op === 'OPEN') direction.set(st.file, st.input ? 'read' : 'write');
      const file: 'write' | 'read' | 'delete' =
        st.op === 'DELETE' ? 'delete' : st.op === 'READ' ? 'read' : st.op === 'TRANSFER' ? 'write' : direction.get(st.file) ?? 'write';
      const key = `file-${file}:${st.file}`;
      const hit = byKey.get(key);
      if (hit) {
        if (!hit.lines.includes(s.lineStart)) hit.lines.push(s.lineStart);
        continue;
      }
      byKey.set(key, { method: methodName(`${file}_file`, st.file), kind: 'file', file, object: st.file, lines: [s.lineStart] });
    }
  }
  // The SAP objects up to the cap; the customer tables read (up to their own cap) on top — a body cannot reach
  // them any other way, so they never give way to an SAP object (the PO demo touches 20 SAP objects already).
  const byLine = (a: AccessPoint, b: AccessPoint) => a.lines[0] - b.lines[0] || a.method.localeCompare(b.method);
  const sap = [...byKey.values()].filter((p) => !p.customer).sort(byLine);
  const customer = [...byKey.values()].filter((p) => p.customer).sort(byLine);
  // With every effect handed in nothing gives way: an effect without a method is a unit the model can only refuse.
  const [maxSap, maxCustomer] = view ? [sap.length, customer.length] : [MAX_ACCESS_POINTS, MAX_CUSTOMER_READS];
  const listed = [...sap.slice(0, maxSap), ...customer.slice(0, maxCustomer)].sort(byLine);
  const more = [...sap.slice(maxSap), ...customer.slice(maxCustomer)].sort(byLine);
  // Two objects that cut to the same method name keep the first; the second is numbered.
  const seen = new Set<string>();
  for (const p of [...listed, ...more]) {
    p.lines.sort((a, b) => a - b);
    let name = p.method;
    // Two statements on the same columns: what tells them apart comes before a number.
    if (seen.has(name) && p.query) name = queryNames(p.query).find((n) => !seen.has(n)) ?? name;
    for (let i = 2; seen.has(name); i++) name = `${p.method.slice(0, 27).replace(/_+$/, '')}_${i}`;
    p.method = name;
    seen.add(name);
  }
  return { points: listed, more: more.map((p) => p.object) };
}
