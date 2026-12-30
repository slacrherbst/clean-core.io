/**
 * What the RAP business object persists, and how its save reaches the access layer (scaffold version 26).
 *
 * Until version 25 the record table held a key and a timestamp, whatever the original wrote, and `save_modified` only
 * named the access methods it should call. Now:
 *
 *   - **the record's fields come from the original**: the columns it writes (its own tables, native SQL, SAP's tables,
 *     the screen fields of a batch input transaction, the row type of `… FROM TABLE itab`), its PARAMETERS (a test-run
 *     flag among them), its ranges as from and to, the results it writes to its list, the columns of the rows it lists
 *     (scaffold version 27: a listed row is a record, run_effect LISTED), and what every run has: the
 *     effect, the status, a message, and who created and changed the record when;
 *   - **the run hands its writes to a buffer**, a local class behind the access interface. A write to the original's
 *     own table becomes a record of this business object. A write of SAP's data is kept until the save phase, the only
 *     place RAP allows it — unless the original reads the call's answer, then it runs where the original runs it. Every
 *     read and every other call goes straight to the default access layer;
 *   - **`run_process` creates the records** (`MODIFY ENTITIES … IN LOCAL MODE`), also for a refused run, and
 *     **`save_modified` calls the access methods**. A write that fails there ends in a short dump: the save phase
 *     cannot refuse any more, and a record that says DONE over a lost write would be worse.
 *
 * Pure: the contract and the access methods in, ABAP lines out.
 */

import type { AbapStatement } from '../abap/statement-reader';
import type { AccessPoint } from './access-layer';
import type { ListedTable } from './unit-checklist';
import type { TableField } from './abapgit-files';
import { ddicFieldName } from './ddic-reserved';
import { namedAfter, type EffectView } from './external-effects';
import { NOT_RELEASED_FIELD_TYPES, simpleTypeName, structureComponents, tableLineOf, typeDefinition, type RapContract, type RapParam } from './rap-contract';
import type { RapSave } from './rap-save';

export interface PersistedField {
  /** The element's name in the views and the behavior, and the column's. */
  name: string;
  field: TableField;
  /** Where its value comes from. */
  source: 'row' | 'parameter' | 'selection' | 'from' | 'to' | 'result' | 'engine';
  /** The name of that value: a component, a parameter, a global. */
  of: string;
  /** Said beside the element in the root view. */
  note: string;
  semantics?: string;
  /** Parameters of access methods that carry this column's value under another name (scaffold version 27: one value, one column). */
  also?: Array<{ method: string; param: string }>;
  /** The table has this column already, from the plan's record fields: it is filled, not declared again (scaffold version 27; it stayed empty before). */
  existing?: true;
}

/** One access method as the scaffold declares it. */
export interface PersistMethod {
  point: AccessPoint;
  params: ReadonlyArray<RapParam & { optional: boolean }>;
}

/** Elements the engine gives every record; an original's column of the same name gets `_orig`. */
const ENGINE_FIELDS: readonly PersistedField[] = [
  { name: 'run_effect', field: { name: 'run_effect', builtin: 'CHAR', length: 60 }, source: 'engine', of: 'effect', note: 'what the run wrote: the table, transaction or module; LISTED and the table for a row it lists; empty when it did neither' },
  { name: 'run_status', field: { name: 'run_status', builtin: 'CHAR', length: 10 }, source: 'engine', of: 'status', note: 'DONE, REFUSED (run_message says why) or INCOMPLETE (a function is still a stub)' },
  { name: 'run_message', field: { name: 'run_message', builtin: 'CHAR', length: 255 }, source: 'engine', of: 'message', note: 'the refusal, or the last message the original showed' },
];

const ADMIN_FIELDS: readonly PersistedField[] = [
  { name: 'created_by', field: { name: 'created_by', dataElement: 'ABP_CREATION_USER' }, source: 'engine', of: 'admin', note: 'set by the framework', semantics: '@Semantics.user.createdBy: true' },
  { name: 'created_at', field: { name: 'created_at', dataElement: 'ABP_CREATION_TSTMPL' }, source: 'engine', of: 'admin', note: 'set by the framework', semantics: '@Semantics.systemDateTime.createdAt: true' },
  { name: 'local_last_changed_by', field: { name: 'local_last_changed_by', dataElement: 'ABP_LOCINST_LASTCHANGE_USER' }, source: 'engine', of: 'admin', note: 'set by the framework', semantics: '@Semantics.user.localInstanceLastChangedBy: true' },
];

export const RUN_FIELDS = ENGINE_FIELDS;
export const RECORD_ADMIN_FIELDS = ADMIN_FIELDS;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/<>]/g, '\\$&');

/** SAP's date fields (DATS wherever a table has them): a range on one is a key date of the run. */
const DATE_FIELD = /^(?:aedat|audat|augdt|bedat|begda|bldat|budat|cpudt|datab|datbi|datum|eindt|endda|erdat|fkdat|gltrp|gstrp|laufd|lfdat|prsdt|vdatu|wadat|wadat_ist|zfbdt)$/i;
/** Data elements of an amount or a quantity: a table field of one needs a currency or unit field beside it, so the digits are kept instead. */
const AMOUNT_ELEMENT = /^(?:wrbtr|dmbtr|netwr|brtwr|bwert|kbetr|wertv\d+|betrg|dmbe2|dmbe3|wmwst|fwste|hwste|rbetr)\w*$/i;
const QUANTITY_ELEMENT = /^(?:menge(?:_d)?|kwmeng|lfimg|labst|bstmg|erfmg|gamng|bdmng)$/i;

/** The type of a field by its name, where every table SAP has it in agrees (`vbeln`, `kunnr`, …). */
function phraseByFieldName(field: string): string | null {
  const found = new Set(Object.entries(NOT_RELEASED_FIELD_TYPES).filter(([k]) => k.split('-')[1] === field.toLowerCase()).map(([, v]) => v));
  return found.size === 1 ? `TYPE ${[...found][0]}` : null;
}

/** Data elements whose built-in type their name says, or that every release has the same. */
const ELEMENT_TYPES: ReadonlyArray<[RegExp, (m: RegExpExecArray) => string]> = [
  [/^char(\d{1,3})$/i, (m) => `TYPE c LENGTH ${m[1]}`],
  [/^numc(\d{1,3})$/i, (m) => `TYPE n LENGTH ${m[1]}`],
  [/^(?:xubname|syuname|uname|usnam|ernam|aenam)$/i, () => 'TYPE c LENGTH 12'],
  [/^bapicurext?$/i, () => 'TYPE p LENGTH 12 DECIMALS 4'],
];

/**
 * The table field of an elementary ABAP type phrase; null for a table, a structure, a reference or a type that says
 * nothing. A dictionary name the engine does not know (`BAPIMEPOHEADER`) may be a structure or an element ABAP Cloud
 * does not release, and a table over it would not activate: null, or text where the caller knows the value is
 * elementary (`elementary`: a PARAMETER, a field a WRITE lists).
 */
export function tableFieldOfPhrase(rawName: string, phrase: string, contract: Pick<RapContract, 'types' | 'namedTypes'>, elementary = false): TableField | null {
  const name = ddicFieldName(rawName.toLowerCase().slice(0, 30));
  // A parameter names the type through its class or interface (`TYPE zif_x_access=>ty_belnr`): the contract knows it by its own name.
  let p = phrase.trim().replace(/^(TYPE\s+)[\w/]+=>/i, '$1');
  for (let i = 0; i < 8; i++) {
    const named = simpleTypeName(p);
    const def = named && !named.includes('-') ? typeDefinition(contract, named) : null;
    if (def === 'STRUCTURE') return null;
    if (!def) break;
    p = def;
  }
  if (/\bTABLE\b|\bRANGE\s+OF\b|\bREF\s+TO\b|\bLINE\s+OF\b/i.test(p)) return null;
  let m: RegExpExecArray | null;
  if (/^TYPE\s+(?:i|int1|int2|int4|b|s)$/i.test(p)) return { name, builtin: 'INT4' };
  if (/^TYPE\s+int8$/i.test(p)) return { name, builtin: 'INT8' };
  if (/^TYPE\s+(?:d|dats|datum|sydatum|sy-datum)$/i.test(p)) return { name, builtin: 'DATS' };
  if (/^TYPE\s+(?:t|tims|uzeit|sy-uzeit)$/i.test(p)) return { name, builtin: 'CHAR', length: 6 };
  if (/^TYPE\s+(?:string|csequence|clike)$/i.test(p)) return { name, builtin: 'CHAR', length: 255 };
  if (/^TYPE\s+(?:abap_bool|abap_boolean|boolean|flag|xfeld|char1)$/i.test(p)) return { name, builtin: 'CHAR', length: 1 };
  if ((m = /^TYPE\s+n(?:\s+LENGTH\s+(\d+))?$/i.exec(p))) return { name, builtin: 'NUMC', length: Math.min(Number(m[1] ?? 1), 255) };
  if ((m = /^TYPE\s+c(?:\s+LENGTH\s+(\d+))?$/i.exec(p))) return { name, builtin: 'CHAR', length: Math.min(Number(m[1] ?? 1), 1333) };
  if ((m = /^TYPE\s+p(?:\s+LENGTH\s+(\d+))?(?:\s+DECIMALS\s+(\d+))?$/i.exec(p))) return { name, builtin: 'DEC', length: 2 * Number(m[1] ?? 8) - 1, decimals: Number(m[2] ?? 0) };
  // A number whose places the code does not say (field-types.ts): the widest packed column, not text.
  if (/^TYPE\s+decfloat34$/i.test(p)) return { name, builtin: 'DEC', length: 31, decimals: 9 };
  if (/^TYPE\s+(?:any|data|simple|numeric|xsequence|x|xstring|f|decfloat\d*|utclong)\b/i.test(p)) return null;
  const element = simpleTypeName(p);
  if (!element) return null;
  if (element.includes('-')) {
    const known = NOT_RELEASED_FIELD_TYPES[element.toLowerCase()] ?? phraseByFieldName(element.split('-')[1])?.slice(5);
    return known ? tableFieldOfPhrase(rawName, `TYPE ${known}`, contract) : null;
  }
  if (AMOUNT_ELEMENT.test(element)) return { name, builtin: 'DEC', length: 23, decimals: 2 };
  if (QUANTITY_ELEMENT.test(element)) return { name, builtin: 'DEC', length: 13, decimals: 3 };
  for (const [re, type] of ELEMENT_TYPES) if ((m = re.exec(element))) return tableFieldOfPhrase(rawName, type(m), contract);
  const known = phraseByFieldName(element);
  if (known) return tableFieldOfPhrase(rawName, known, contract);
  return elementary ? { name, builtin: 'CHAR', length: 255 } : null;
}

/** A SELECT-OPTIONS as the caller of the action names it: from and to, of the type its field has. */
export interface RangeInput {
  name: string;
  /** The type of one value, as a table field named after the range. */
  field: TableField;
}

/**
 * The range selections the action takes as from and to (`s_erdat FOR vbak-erdat`). Until scaffold version 26 only the
 * ranges on a date; since 27 any range whose field has an elementary type the engine knows, so the service and the
 * application job hand the run the same selection. The type is the declared one, else what the field's name says.
 */
export function rangeInputsOf(contract: Pick<RapContract, 'selection' | 'types' | 'namedTypes' | 'globalScope'>, statements: readonly AbapStatement[]): RangeInput[] {
  return contract.selection
    .filter((f) => f.kind === 'range' && f.name.length <= 25)
    .flatMap((f) => {
      const st = statements.find((s) => new RegExp(`^(?:SELECT-OPTIONS|RANGES)\\s*:?\\s*${escapeRe(f.name)}\\s+(?:FOR|TYPE|LIKE)\\s`, 'i').test(s.text));
      const of = /\b(?:FOR|TYPE|LIKE)\s+([\w/]+(?:-[\w/]+)?)/i.exec(st?.text ?? '')?.[1]?.toLowerCase();
      if (!of) return [];
      if (of.includes('-') && DATE_FIELD.test(of.split('-')[1])) return [{ name: f.name, field: { name: f.name, builtin: 'DATS' as const } }];
      const declared = contract.globalScope.get(of) ?? (f.rangeOf && f.rangeOf !== 'string' ? `TYPE ${f.rangeOf}` : `TYPE ${of}`);
      const field = tableFieldOfPhrase(f.name, declared, contract);
      return field ? [{ name: f.name, field: { ...field, name: f.name } }] : [];
    });
}

/** The CDS type of a table field, for a parameter of the action. */
export function cdsTypeOfField(f: TableField): string {
  if ('dataElement' in f && f.dataElement) return f.dataElement.toLowerCase();
  const { builtin, length, decimals } = f as { builtin: string; length?: number; decimals?: number };
  if (builtin === 'DATS') return 'abap.dats';
  if (builtin === 'INT4' || builtin === 'INT8') return `abap.${builtin.toLowerCase()}`;
  if (builtin === 'DEC') return `abap.dec( ${length ?? 15}, ${decimals ?? 0} )`;
  if (builtin === 'NUMC') return `abap.numc( ${length ?? 1} )`;
  return `abap.char( ${length ?? 1} )`;
}

/** The columns one database write names, each with the type phrase where the program says it. */
function writtenColumns(text: string, table: string, line: number, contract: RapContract, routineOf: (line: number) => string | null): Array<{ name: string; phrase: string | null }> {
  const known = (contract.sapRows.find((r) => r.table === table) ?? contract.customerTables.find((t) => t.name === table))?.components ?? [];
  const phraseOf = (column: string) => {
    const declared = known.find((c) => c.name === column)?.phrase;
    if (declared && !/^TYPE\s+string$/i.test(declared)) return declared;
    const builtin = NOT_RELEASED_FIELD_TYPES[`${table}-${column}`];
    return builtin ? `TYPE ${builtin}` : phraseByFieldName(column) ?? declared ?? null;
  };
  const out: Array<{ name: string; phrase: string | null }> = [];
  const add = (name: string, phrase: string | null) => {
    const n = name.toLowerCase();
    if (/^[a-z_]\w*$/.test(n) && !/^(?:and|or|not|where|set|mandt|client)$/.test(n) && !out.some((c) => c.name === n)) out.push({ name: n, phrase });
  };
  const flat = text.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`/g, "''");
  const source = /\bFROM\s+(?:TABLE\s+)?@?([\w/]+)\s*(?:$|ACCEPTING|WHERE|\.)/i.exec(flat)?.[1]?.toLowerCase();
  if (source && source !== table && !/^DELETE\s+FROM\b/i.test(flat)) {
    const routine = routineOf(line);
    const scope = routine ? contract.scopeOf(routine, line).locals : undefined;
    let p: string | null = scope?.get(source) || contract.globalScope.get(source) || null;
    if (p) p = contract.resolve(p, scope);
    for (let i = 0; p && i < 6; i++) {
      const name: string | null = tableLineOf(p) ?? simpleTypeName(p);
      if (!name) break;
      const comps = structureComponents(contract, name);
      if (comps) {
        // The row's own column wins: a type the program gives a field is what it writes.
        for (const c of comps) add(c.name, c.phrase);
        break;
      }
      p = typeDefinition(contract, name);
      if (p === 'STRUCTURE') break;
    }
  }
  const row = /\bVALUE\s+(?:#|[\w/]+)\(([\s\S]*)\)/i.exec(flat)?.[1] ?? '';
  const set = /\bSET\s+([\s\S]*)$/i.exec(flat)?.[1] ?? '';
  for (const part of [row, set, /\bWHERE\s+([\s\S]*)$/i.exec(flat)?.[1] ?? '']) for (const m of part.matchAll(/(?:^|[\s(,])([a-z_]\w*)\s*(?:=|\bEQ\b)\s*\S/gi)) add(m[1], phraseOf(m[1].toLowerCase()));
  return out;
}

export interface PersistInput {
  contract: RapContract;
  view: EffectView;
  methods: readonly PersistMethod[];
  save: RapSave;
  ranges: readonly RangeInput[];
  /** The global tables the original lists: their rows are records of the run. */
  listed: readonly ListedTable[];
  routineOf(line: number): string | null;
  /** The columns the table has already: the plan's own record fields. */
  taken: readonly string[];
}

/** At most this many columns and results: a wider row is the original table's business, and the note says it. */
const MAX_COLUMNS = 80;
const MAX_RESULTS = 10;

/** `REGUH` read and `REGUH` written are two methods: a read never waits for the save. */
const isWriting = (m: PersistMethod, save: RapSave) => m.point.kind === 'write' || m.point.kind === 'post' || (m.point.kind !== 'read' && m.point.kind !== 'file' && save.objects.includes(m.point.object));

/** The fields of the record the original's own code gives — see the file comment. In a fixed order, each name once. */
export function persistedFieldsOf(input: PersistInput): PersistedField[] {
  const { contract, view } = input;
  const reserved = new Set([...ENGINE_FIELDS, ...ADMIN_FIELDS].map((f) => f.name).concat(['client', 'rec_uuid', 'recuuid', 'local_last_changed']));
  const out: PersistedField[] = [];
  const at = new Map<string, number>();
  const add = (source: PersistedField['source'], of: string, field: TableField, note: string, certain = true) => {
    const original = field.name;
    if (reserved.has(field.name)) field = { ...field, name: `${field.name.slice(0, 25)}_orig` };
    const hit = at.get(field.name);
    if (hit !== undefined) {
      // The same column twice: the one whose type the program says stays.
      if (certain && 'builtin' in out[hit].field && (out[hit].field as { length?: number }).length === 255 && out[hit].source === source) out[hit] = { ...out[hit], field };
      return;
    }
    if (out.length >= MAX_COLUMNS) return;
    at.set(field.name, out.length);
    out.push({ name: field.name, field, source, of: of || original, note, ...(input.taken.includes(field.name) ? { existing: true as const } : {}) });
  };
  const column = (name: string, phrase: string | null, note: string) => {
    if (/^(?:mandt|client)$/i.test(name)) return; // the table's own CLIENT
    const field = phrase ? tableFieldOfPhrase(name, phrase, contract) : null;
    add('row', name, field ?? { name: ddicFieldName(name.slice(0, 30)), builtin: 'CHAR', length: 255 }, field && phrase && !/^TYPE\s+string$/i.test(phrase) ? note : `${note}; its length is not in the source`, !!field);
  };
  for (const w of view.databaseWrites) {
    const table = w.table.toLowerCase();
    for (const c of writtenColumns(w.text, table, w.lineStart, contract, input.routineOf)) column(c.name, c.phrase, `written to ${w.table}, L${w.lineStart}`);
    if (contract.customerTables.some((t) => t.name === table)) for (const c of contract.customerTables.find((t) => t.name === table)!.components) column(c.name, c.phrase, `written to ${w.table}, L${w.lineStart}`);
  }
  // One column per value (scaffold version 27): `iv_belnr = p_belnr` is the selection's P_BELNR, and what two calls are
  // handed under two names is one value. A selection input the program assigns is no longer the same value.
  const assigned = (name: string) => view.live.some((s) => new RegExp(`^${escapeRe(name)}\\s*=(?!=)|\\b(?:INTO|TO|CHANGING)\\s+(?:TABLE\\s+)?@?${escapeRe(name)}(?![\\w-])`, 'i').test(s.text));
  const inputs = new Set(contract.selection.filter((f) => f.kind === 'parameter' && !assigned(f.name) && tableFieldOfPhrase(f.name, f.phrase, contract, true)).map((f) => f.name));
  const columnOf = new Map<string, PersistedField>();
  for (const l of input.listed) {
    const type = contract.globals.find((g) => g.name === l.table)?.phrase ?? '';
    const line = tableLineOf(type) ?? tableLineOf(typeDefinition(contract, simpleTypeName(type) ?? '') ?? '');
    for (const c of line ? structureComponents(contract, line) ?? [] : []) {
      if (!l.components.includes(c.name.toLowerCase())) continue;
      const phrase = /^TYPE\s+string$/i.test(c.phrase) ? phraseByFieldName(c.name) ?? c.phrase : c.phrase;
      if (tableFieldOfPhrase(c.name, phrase, contract, true)) column(c.name, phrase, `listed from ${l.table.toUpperCase()}, L${l.line}`);
    }
  }
  for (const m of input.methods) {
    if (m.point.kind === 'write' || !isWriting(m, input.save)) continue;
    for (const p of m.params) {
      if (p.direction !== 'importing') continue;
      // `vbak_vbeln` of a batch input field is the column VBELN; a module's parameter keeps its own name.
      const name = m.point.kind === 'post' ? p.name.replace(/^[a-z0-9]+_(?=[a-z])/, '') : p.name;
      const field = tableFieldOfPhrase(name, m.point.kind === 'post' ? phraseByFieldName(name) ?? p.phrase : p.phrase, contract);
      if (!field || /^i[tv]_(?:fields|transaction|function)$/.test(p.name)) continue;
      const actuals = new Set((m.point.sites ?? []).flatMap((x) => x.pairs.filter((q) => q.formal === p.name).map((q) => q.actual.replace(/^@/, '').toLowerCase())));
      const actual = actuals.size === 1 && !/^['`\d|-]/.test([...actuals][0]) ? [...actuals][0] : null;
      if (actual && inputs.has(actual)) continue; // the selection's own column, below
      const component = actual?.split('-')[1];
      const same = actual ? columnOf.get(actual) ?? (component ? out.find((c) => c.source === 'row' && c.of.toLowerCase() === component) : undefined) : undefined;
      if (same && m.point.kind !== 'post' && !out.some((c) => c.source === 'parameter' && c.of === p.name)) {
        same.also = [...(same.also ?? []), { method: m.point.method, param: p.name }];
        continue;
      }
      add('parameter', p.name, field, `handed to ${m.point.object}, L${m.point.lines[0]}`);
      const column0 = out[at.get(field.name) ?? -1];
      if (actual && column0?.of === p.name && !columnOf.has(actual)) columnOf.set(actual, column0);
    }
  }
  for (const f of contract.selection) {
    if (f.kind !== 'parameter') continue;
    const field = tableFieldOfPhrase(f.name, f.phrase, contract, true);
    if (field) add('selection', f.name, field, `the selection's ${f.name.toUpperCase()}, L${f.line}`);
  }
  for (const r of input.ranges) {
    add('from', r.name, { ...r.field, name: `${r.name}_from` }, `the selection's ${r.name.toUpperCase()}, from`);
    add('to', r.name, { ...r.field, name: `${r.name}_to` }, `the selection's ${r.name.toUpperCase()}, to`);
  }
  let results = 0;
  for (const g of contract.globals) {
    if (results >= MAX_RESULTS) break;
    const listed = view.live.find((s) => s.keyword === 'WRITE' && new RegExp(`(?<![\\w/-])${escapeRe(g.name)}(?![\\w/-])`, 'i').test(s.text.replace(/'(?:[^']|'')*'/g, "''")));
    const field = listed ? tableFieldOfPhrase(g.name, g.phrase, contract, true) : null;
    if (!field) continue;
    results++;
    add('result', g.name, field, `the result the original lists at L${listed!.lineStart}`);
  }
  return out;
}

/* ------------------------------------------------------------- the ABAP */

/** Whether the original reads what this call gives back: then it runs where the original runs it, not in the save phase. */
export function answerIsRead(m: PersistMethod, view: EffectView): boolean {
  const back = m.params.filter((p) => p.direction === 'changing').map((p) => p.name);
  if (back.length === 0) return false;
  if (!m.point.sites) return true;
  return m.point.sites.some((site) =>
    site.pairs.some((p) => {
      if (!back.includes(p.formal) || p.formal === 'ct_messages') return p.formal === 'ct_messages';
      const call = view.live.find((s) => s.lineStart === site.line && /^CALL\b/i.test(s.text));
      return !call || namedAfter(view.live, p.actual.split('-')[0], call);
    }),
  );
}

/** The methods whose calls wait for the save phase: SAP's data, and no answer the run reads. */
export function savedMethods(methods: readonly PersistMethod[], save: RapSave, view: EffectView): PersistMethod[] {
  return methods.filter((m) => isWriting(m, save) && !m.point.customer && answerIsRead(m, view) === false);
}

export interface BufferNames {
  table: string;
  accessIf: string;
  accessCl: string;
  accessCx: string;
}

const delegate = (params: PersistMethod['params']): string => {
  const imp = params.filter((p) => p.direction === 'importing').map((p) => `${p.name} = ${p.name}`);
  const chg = params.filter((p) => p.direction === 'changing').map((p) => `${p.name} = ${p.name}`);
  return chg.length === 0 ? imp.join(' ') : [...(imp.length ? ['EXPORTING', ...imp] : []), 'CHANGING', ...chg].join(' ');
};

/** The local class `lcl_save_buffer` of the behavior pool: the access layer as the action's run sees it. */
export function saveBufferClass(n: BufferNames, methods: readonly PersistMethod[], fields: readonly PersistedField[], save: RapSave, view: EffectView): { defs: string[]; impls: string[] } {
  const saved = new Set(savedMethods(methods, save, view));
  const values = Math.max(0, ...[...saved].map((m) => m.params.length));
  const rows = methods.some((m) => m.point.kind === 'write' && !m.point.query);
  const renamed = fields.filter((f) => f.source === 'row' && f.name !== f.of);
  const undoes = methods.some((m) => m.point.kind === 'luw');
  const ranHere = methods.some((m) => m.point.kind !== 'write' && isWriting(m, save) && !saved.has(m));
  const defs = [
    `"! The access layer as run_process sees it: a write to the original's own table becomes a record of ${n.table.toUpperCase()},`,
    '"! a write of SAP\'s data waits for the save phase, everything else goes straight to the default access layer.',
    'CLASS lcl_save_buffer DEFINITION FINAL CREATE PUBLIC.',
    '  PUBLIC SECTION.',
    `    INTERFACES ${n.accessIf}.`,
    `    TYPES tt_record TYPE STANDARD TABLE OF ${n.table} WITH EMPTY KEY.`,
    '    "! Takes the default access layer for what is not buffered.',
    '    METHODS constructor.',
    '    "! The records of this run, one per row or call written.',
    '    METHODS records RETURNING VALUE(rt_records) TYPE tt_record.',
    ...(saved.size > 0
      ? [
          "    \"! The run ended as the original's does: its writes go to the save phase. A refused run never confirms.",
          '    METHODS confirm.',
          "    \"! Calls the access layer's writing methods with what the confirmed runs handed over, in their order.",
          `    CLASS-METHODS flush IMPORTING io_access TYPE REF TO ${n.accessIf} RAISING ${n.accessCx}.`,
          '    "! Drops what waits for the save: the transaction ended, saved or rolled back.',
          '    CLASS-METHODS forget.',
        ]
      : []),
    '  PRIVATE SECTION.',
    ...(saved.size > 0
      ? [
          '    TYPES BEGIN OF ty_write.',
          '    TYPES method TYPE string.',
          ...Array.from({ length: values }, (_, i) => `    TYPES value_${i + 1} TYPE REF TO data.`),
          '    TYPES END OF ty_write.',
          '    TYPES tt_write TYPE STANDARD TABLE OF ty_write WITH EMPTY KEY.',
          '    CLASS-DATA gt_confirmed TYPE tt_write.',
          '    DATA mt_writes TYPE tt_write.',
        ]
      : []),
    ...(undoes ? ['    "! How many writes and records a COMMIT of the original has made final: a later ROLLBACK keeps them.', ...(saved.size > 0 ? ['    DATA mv_kept_writes TYPE i.'] : []), '    DATA mv_kept_records TYPE i.'] : []),
    `    DATA mo_access TYPE REF TO ${n.accessIf}.`,
    '    DATA mt_records TYPE tt_record.',
    ...(rows ? ['    METHODS add_record IMPORTING iv_effect TYPE csequence is_row TYPE any.'] : []),
    'ENDCLASS.',
  ];
  const impls = [
    'CLASS lcl_save_buffer IMPLEMENTATION.',
    '',
    '  METHOD constructor.',
    `    mo_access = NEW ${n.accessCl}( ).`,
    '  ENDMETHOD.',
    '',
    '  METHOD records.',
    '    rt_records = mt_records.',
    '  ENDMETHOD.',
    '',
  ];
  if (rows) {
    impls.push(
      '  METHOD add_record.',
      `    DATA ls_record TYPE ${n.table}.`,
      '    " The columns by name, where the row has them.',
      '    IF cl_abap_typedescr=>describe_by_data( is_row )->kind = cl_abap_typedescr=>kind_struct.',
      '      MOVE-CORRESPONDING is_row TO ls_record.',
      ...renamed.flatMap((f, i) => [
        `      ASSIGN COMPONENT '${f.of.toUpperCase()}' OF STRUCTURE is_row TO FIELD-SYMBOL(<lv_renamed_${i + 1}>).`,
        '      IF sy-subrc = 0.',
        `        ls_record-${f.name} = <lv_renamed_${i + 1}>.`,
        '      ENDIF.',
      ]),
      '    ENDIF.',
      '    ls_record-run_effect = iv_effect.',
      '    APPEND ls_record TO mt_records.',
      '  ENDMETHOD.',
      '',
    );
  }
  for (const m of methods) {
    const name = `${n.accessIf}~${m.point.method}`;
    impls.push(`  METHOD ${name}.`);
    if (m.point.kind === 'luw') {
      impls.push(
        ...(m.point.method.startsWith('discard')
          ? [
              '    " The original takes its writes back here and goes on: what waits for the save since the last COMMIT is dropped.',
              ...(ranHere ? ['    " A call whose answer the original reads has run already: this cannot take it back.'] : []),
              ...(saved.size > 0 ? ['    DELETE mt_writes FROM mv_kept_writes + 1.'] : []),
              '    DELETE mt_records FROM mv_kept_records + 1.',
            ]
          : ['    " The original commits here: a later ROLLBACK leaves these writes alone.', ...(saved.size > 0 ? ['    mv_kept_writes = lines( mt_writes ).'] : []), '    mv_kept_records = lines( mt_records ).']),
        '  ENDMETHOD.',
        '',
      );
      continue;
    }
    if (m.point.kind === 'write') {
      impls.push(
        m.point.customer
          ? `    " The original's own table: its rows are records of ${n.table.toUpperCase()} here, not rows of ${m.point.object}.`
          : `    " SAP's data: written in the save phase (save_modified), recorded here.`,
      );
      if (m.point.query) {
        // `UPDATE … SET … WHERE` hands over values, not rows (scaffold version 28): the values set, then those asked for.
        const values = new Map<string, string>();
        for (const p of [...m.point.query.pairs].sort((a, b) => Number(b.formal.startsWith('iv_set_')) - Number(a.formal.startsWith('iv_set_')))) {
          const column = fields.find((f) => f.source === 'row' && f.of === p.column);
          if (column && !values.has(column.name)) values.set(column.name, p.formal);
        }
        impls.push(`    APPEND VALUE #( run_effect = '${m.point.query.shape === 'delete' ? 'DELETE ' : ''}${m.point.object}'${[...values].map(([f, v]) => ` ${f} = ${v}`).join('')} ) TO mt_records.`);
      } else {
      if (m.params.some((p) => p.name === 'is_row')) impls.push('    IF is_row IS SUPPLIED.', `      add_record( iv_effect = '${m.point.object}' is_row = is_row ).`, '    ENDIF.');
      impls.push('    LOOP AT it_rows ASSIGNING FIELD-SYMBOL(<ls_row>).', `      add_record( iv_effect = '${m.point.object}' is_row = <ls_row> ).`, '    ENDLOOP.');
      }
    } else if (isWriting(m, save)) {
      const own = fields.filter((f) => f.source === 'parameter' && m.params.some((p) => p.name === f.of));
      const alias = fields.filter((f) => f.source === 'row').flatMap((f) => (m.point.kind === 'post' ? m.params.filter((p) => p.direction === 'importing' && p.name.replace(/^[a-z0-9]+_(?=[a-z])/, '') === f.name && !/TABLE/i.test(p.phrase)).slice(0, 1).map((p) => ({ name: f.name, of: p.name })) : []));
      impls.push(
        `    APPEND VALUE #( run_effect = '${m.point.object.replace(/'/g, "''").slice(0, 60)}'${[...own, ...alias].map((f) => ` ${f.name} = ${f.of}`).join('')}${fields.flatMap((f) => (f.also ?? []).filter((a) => a.method === m.point.method).slice(0, 1).map((a) => ` ${f.name} = ${a.param}`)).join('')} ) TO mt_records.`,
        ...(saved.has(m) ? ["    \" SAP's data: written in the save phase (save_modified)."] : ["    \" The original reads this call's answer, so it runs here; what it writes must reach the database only with the", '    " save: connect an API that works on a transactional buffer and never commits.']),
      );
    }
    if (saved.has(m)) {
      impls.push(`    DATA(ls_write) = VALUE ty_write( method = '${m.point.method}' ).`, ...(m.params.length > 0 ? ['    FIELD-SYMBOLS <lv_value> TYPE any.'] : []));
      m.params.forEach((p, i) => impls.push(`    CREATE DATA ls_write-value_${i + 1} LIKE ${p.name}.`, `    ASSIGN ls_write-value_${i + 1}->* TO <lv_value>.`, `    <lv_value> = ${p.name}.`));
      impls.push('    APPEND ls_write TO mt_writes.');
    } else if (m.point.kind !== 'write') {
      impls.push(`    mo_access->${m.point.method}( ${delegate(m.params)} ).`.replace('(  )', '( )'));
    }
    impls.push('  ENDMETHOD.', '');
  }
  if (saved.size > 0) {
    impls.push('  METHOD confirm.', '    APPEND LINES OF mt_writes TO gt_confirmed.', '    CLEAR mt_writes.', '  ENDMETHOD.', '', '  METHOD flush.');
    const list = [...saved];
    list.forEach((m, k) => m.params.forEach((p, i) => impls.push(`    FIELD-SYMBOLS <lv_${k + 1}_${i + 1}> ${p.phrase}.`)));
    impls.push('    DATA(lt_writes) = gt_confirmed.', '    CLEAR gt_confirmed.', '    LOOP AT lt_writes INTO DATA(ls_write).', '      CASE ls_write-method.');
    list.forEach((m, k) => {
      const actual = m.params.map((p, i) => ({ ...p, text: `${p.name} = <lv_${k + 1}_${i + 1}>` }));
      const imp = actual.filter((p) => p.direction === 'importing').map((p) => p.text);
      const chg = actual.filter((p) => p.direction === 'changing').map((p) => p.text);
      impls.push(
        `        WHEN '${m.point.method}'.`,
        ...m.params.map((_, i) => `          ASSIGN ls_write-value_${i + 1}->* TO <lv_${k + 1}_${i + 1}>.`),
        `          io_access->${m.point.method}( ${chg.length ? [...(imp.length ? ['EXPORTING', ...imp] : []), 'CHANGING', ...chg].join(' ') : imp.join(' ')} ).`.replace('(  )', '( )'),
      );
    });
    impls.push('      ENDCASE.', '    ENDLOOP.', '  ENDMETHOD.', '', '  METHOD forget.', '    CLEAR gt_confirmed.', '  ENDMETHOD.', '');
  }
  impls.push('ENDCLASS.', '');
  return { defs, impls };
}

/** The saver: the business object's own records where the framework writes no table, then the access layer's writes. */
export function saverClass(n: BufferNames, save: RapSave, saved: readonly PersistMethod[], direct: readonly PersistMethod[]): string[] {
  if (save.kind === 'managed') return [];
  return [
    'CLASS lsc_rec IMPLEMENTATION.',
    '',
    '  METHOD save_modified.',
    `    " The original writes through ${save.reasons.join(', ')}.`,
    ...(save.kind === 'unmanaged-save'
      ? [
          "    \" Unmanaged save: the framework writes no table, so the business object's own records are written here.",
          '    IF create-rec IS NOT INITIAL.',
          `      DATA lt_new TYPE STANDARD TABLE OF ${n.table} WITH EMPTY KEY.`,
          '      lt_new = CORRESPONDING #( create-rec MAPPING FROM ENTITY ).',
          `      INSERT ${n.table} FROM TABLE @lt_new.`,
          '      ASSERT sy-subrc = 0.',
          '    ENDIF.',
          '    LOOP AT update-rec INTO DATA(ls_update).',
          `      SELECT SINGLE * FROM ${n.table} WHERE rec_uuid = @ls_update-RecUuid INTO @DATA(ls_old).`,
          '      IF sy-subrc = 0.',
          '        ls_old = CORRESPONDING #( BASE ( ls_old ) ls_update MAPPING FROM ENTITY USING CONTROL ).',
          `        UPDATE ${n.table} FROM @ls_old.`,
          '        ASSERT sy-subrc = 0.',
          '      ENDIF.',
          '    ENDLOOP.',
          '    LOOP AT delete-rec INTO DATA(ls_delete).',
          `      DELETE FROM ${n.table} WHERE rec_uuid = @ls_delete-RecUuid.`,
          '      ASSERT sy-subrc = 0.',
          '    ENDLOOP.',
        ]
      : ['    " Additional save: the framework has written the records of the business object\'s own table.']),
    ...(saved.length > 0
      ? [
          `    " What the runs handed to the access layer: ${saved.map((m) => m.point.method).join(', ')}. No COMMIT WORK here. The save phase`,
          "    \" cannot refuse any more: a write that fails (or a method that is not connected yet) ends in a short dump and the",
          '    " whole save is rolled back. EML is not allowed here either: start a business object\'s own save with bgPF',
          '    " (CL_BGMC_PROCESS_FACTORY).',
          '    TRY.',
          `        lcl_save_buffer=>flush( NEW ${n.accessCl}( ) ).`,
          `      CATCH ${n.accessCx} INTO DATA(lx_access).`,
          '        RAISE SHORTDUMP lx_access.',
          '    ENDTRY.',
        ]
      : []),
    ...(direct.length > 0 ? [`    " Called during the run, because the original reads the answer: ${direct.map((m) => m.point.method).join(', ')}.`] : []),
    '  ENDMETHOD.',
    '',
    ...(saved.length > 0
      ? [
          '  METHOD cleanup.',
          '    " The transaction ended without this save, or after it: nothing of it may reach a later one in the same session.',
          '    lcl_save_buffer=>forget( ).',
          '  ENDMETHOD.',
          '',
        ]
      : []),
    'ENDCLASS.',
  ];
}
