import { lookup, type SymbolEntry, type SymbolTable } from '../../../engine4/symbols';
import type { StatementKind } from '../../../engine4/statement-kinds';

/**
 * What a statement does with the names it holds: which variable it reads, writes, fills or clears. The rule per
 * statement is the ABAP syntax of its operands; an operand whose direction the syntax does not say (a `CHANGING`
 * argument, a field symbol assignment, a form parameter) is `open`: read and written. Every reader of this list
 * stays silent where a use is open.
 */
export type UseMode =
  /** The content is taken: shown, copied, passed on, compared with something else. */
  | 'read'
  /** Only looked at to decide: empty or not, how many rows. */
  | 'test'
  | 'write'
  /** A row is added to a table, a number is raised. */
  | 'fill'
  | 'clear'
  | 'open';

export interface Use { key: string; name: string; mode: UseMode; statement: number }

const NAME = /^(?:<[A-Z_/][\w/]*>|[A-Z_/][\w/]*)(?:(?:-|->|=>|~)[\w/<>]+)*$/;
const WORDS = new Set([
  'INTO', 'TABLE', 'OF', 'FROM', 'TO', 'WHERE', 'AND', 'OR', 'NOT', 'IS', 'INITIAL', 'EQ', 'NE', 'GT', 'LT', 'GE', 'LE', 'IN', 'BETWEEN', 'WITH',
  'KEY', 'BY', 'USING', 'CHANGING', 'EXPORTING', 'IMPORTING', 'TABLES', 'EXCEPTIONS', 'RECEIVING', 'OTHERS', 'SPACE', 'ABAP_TRUE', 'ABAP_FALSE',
  'VALUE', 'NEW', 'COND', 'SWITCH', 'LET', 'THEN', 'ELSE', 'WHEN', 'FOR', 'LINE', 'LINES', 'INDEX', 'ASSIGNING', 'REFERENCE', 'SEPARATED', 'TYPE',
  'BASE', 'CP', 'CS', 'CO', 'CA', 'NS', 'NP', 'CN', 'NA', 'MOD', 'DIV', 'SINGLE', 'SELECT', 'UP', 'ROWS', 'ORDER', 'ASCENDING', 'DESCENDING',
]);

/** The name a use is counted under: its scope and its base, without component, `ME->` and host mark. */
export function keyOf(t: SymbolTable, unit: string, at: number): string {
  const base = baseOf(unit);
  return `${lookup(t, base, at)?.scope ?? 'global'}|${base}`;
}

export const baseOf = (unit: string): string => unit.replace(/^ME->/, '').split(/->|=>|-|~/)[0];

export const entryOf = (t: SymbolTable, unit: string, at: number): SymbolEntry | null => lookup(t, baseOf(unit), at);

export const isName = (unit: string | undefined): unit is string => !!unit && NAME.test(unit) && !WORDS.has(unit);

type Put = (unit: string | undefined, mode: UseMode) => void;

/** Every name from `from` to `to` in one mode; the arguments of a call by its sections. */
function each(u: readonly string[], from: number, to: number, mode: UseMode, put: Put): void {
  const sections: string[] = [];
  let section = '';
  for (let i = from; i < to; i++) {
    const w = u[i];
    if (w === '(') { sections.push(section); section = ''; continue; }
    if (w === ')') { section = sections.pop() ?? ''; continue; }
    if (['EXPORTING', 'IMPORTING', 'CHANGING', 'RECEIVING', 'TABLES', 'EXCEPTIONS'].includes(w)) { section = w; continue; }
    if (!isName(w) || u[i + 1] === '(') continue;
    // `name = value` inside a call or a constructor expression: the left side is a formal parameter or a component.
    if (u[i + 1] === '=' && (sections.length > 0 || section !== '')) continue;
    const named = u[i - 1] === '=';
    put(w, section === 'IMPORTING' || section === 'RECEIVING' ? (named ? 'write' : mode) : section === 'CHANGING' || section === 'TABLES' ? 'open' : mode);
  }
}

const at = (u: readonly string[], word: string, from = 0): number => u.indexOf(word, from);

/** The target behind `INTO`: `x`, `@x`, `@DATA(x)`, `TABLE x`, `CORRESPONDING FIELDS OF TABLE x`, `( a, b )`. */
function targets(u: readonly string[], from: number, put: Put, mode: UseMode): number {
  let i = from;
  while (['CORRESPONDING', 'FIELDS', 'OF', 'TABLE', '@'].includes(u[i])) i += 1;
  if (u[i] === '(' ) {
    for (i += 1; i < u.length && u[i] !== ')'; i++) if (isName(u[i])) put(u[i], mode);
    return i + 1;
  }
  if ((u[i] === 'DATA' || u[i] === 'FINAL' || u[i] === 'FIELD-SYMBOL') && u[i + 1] === '(') { put(u[i + 2], mode); return i + 4; }
  put(u[i], mode);
  return i + 1;
}

/** The uses of one statement. `u`: its units (`unitsOf`). `isTable`: whether a name is an internal table of the source. */
export function usesOf(kind: StatementKind, u: readonly string[], isVariable: (name: string) => boolean, put: Put): void {
  const n = u.length;
  switch (kind) {
    case 'Data': case 'Statics': case 'Constants': case 'Parameters': case 'SelectOptions': case 'Tables': case 'Types': case 'FieldSymbols': case 'Ranges':
    case 'ClassData': case 'Methods': case 'ClassMethods': case 'Form': case 'Method': case 'Function': case 'Module': case 'SelectionScreen':
      return;
    case 'Assignment': {
      let eq = u.findIndex((x, i) => i > 0 && /^(?:[-+*/]|&&)?=$|^\?=$/.test(x) && !u.slice(0, i).includes('('));
      if (eq < 0) eq = u.findIndex((x) => x === '=');
      const inline = u[1] === '(' && ['DATA', 'FINAL', '@DATA'].includes(u[0]);
      const target = inline ? u[2] : u[0];
      // `t[ 1 ]-x = …` and an offset write part of it; `n = n + 1` raises it.
      const self = u.slice(eq + 1).includes(target);
      const base = u.slice(eq + 1).join(' ').startsWith(`VALUE # ( BASE ${target} `);
      put(target, base || (self && u.length <= eq + 4) || u[eq] === '+=' ? 'fill' : 'write');
      const rest = u.slice(eq + 1);
      each(rest, 0, rest.length, 'read', (x, m) => { if (!(x === target && (base || (self && u.length <= eq + 4)))) put(x, m); });
      return;
    }
    case 'Append': case 'Collect': {
      const to = at(u, 'TO') > 0 ? at(u, 'TO') : at(u, 'INTO');
      if (to < 0) { put(u[1], 'fill'); return; }
      put(u[to + 1], 'fill');
      if (at(u, 'ASSIGNING') > 0 || at(u, 'REFERENCE') > 0) put(u[to + 1], 'open');
      each(u, 1, to, 'read', put);
      return;
    }
    case 'Insert': {
      const into = at(u, 'INTO');
      if (into > 0 && u[into + 1] === 'TABLE') { put(u[into + 2], 'fill'); each(u, 1, into, 'read', put); return; }
      if (into > 1 && isVariable(u[into + 1] ?? '')) { put(u[into + 1], 'fill'); each(u, 1, into, 'read', put); return; }
      if (into < 0 && n > 1 && isVariable(u[1]) && !u.includes('FROM')) { put(u[1], 'fill'); return; }
      each(u, 1, n, 'read', put);
      return;
    }
    case 'Modify': case 'Delete': {
      const t = u[1] === 'TABLE' ? u[2] : u[1] === 'ADJACENT' ? u[4] : u[1];
      // A row changed or taken out: the content is not looked at by a reader.
      if (isVariable(t ?? '') && u[1] !== 'FROM') { put(t, 'clear'); each(u, 2, n, 'read', (x, m) => { if (x !== t) put(x, m); }); return; }
      each(u, 1, n, 'read', put);
      return;
    }
    case 'Clear': case 'Refresh': case 'Free':
      put(u[1], 'clear');
      return;
    case 'Sort':
      put(u[1], 'clear');
      return;
    case 'Describe':
      put(u[2], 'test');
      if (at(u, 'LINES') > 0) put(u[at(u, 'LINES') + 1], 'write');
      return;
    case 'If': case 'ElseIf': case 'Check': case 'While': case 'Assert':
      for (let i = 1; i < n; i++) {
        if (!isName(u[i]) || u[i + 1] === '(') continue;
        // `t IS [NOT] INITIAL`, `lines( t )`: only whether there is something.
        const look = u[i + 1] === 'IS' || (u[i + 1] === '[' && u[i + 2] === ']' && u[i + 3] === 'IS') || (u[i - 1] === '(' && u[i - 2] === 'LINES') || /^\d+$/.test(u[i + 2] ?? '');
        put(u[i], look ? 'test' : 'read');
      }
      return;
    case 'ReadTable': {
      const line = u.includes('NO') && u.includes('FIELDS') && u.includes('TRANSPORTING');
      put(u[2], line ? 'test' : 'read');
      for (const w of ['INTO', 'ASSIGNING'] as const) if (at(u, w) > 0) targets(u, at(u, w) + 1, put, 'write');
      return;
    }
    case 'Loop': {
      const t = u[1] === 'AT' ? u[2] : u[1];
      put(t, 'read');
      for (const w of ['INTO', 'ASSIGNING'] as const) if (at(u, w) > 0) targets(u, at(u, w) + 1, put, 'write');
      if (at(u, 'WHERE') > 0) each(u, at(u, 'WHERE'), n, 'read', put);
      return;
    }
    case 'Select': case 'SelectLoop': case 'With': case 'WithLoop': case 'Fetch': {
      const into = Math.max(at(u, 'INTO'), at(u, 'APPENDING'));
      const after = into > 0 ? targets(u, into + 1, put, 'write') : 0;
      for (let i = 1; i < n; i++) if ((i < into || i >= after) && isName(u[i]) && isVariable(baseOf(u[i])) ) put(u[i], 'read');
      return;
    }
    case 'Concatenate': case 'Split': case 'Move': case 'MoveCorresponding': case 'Convert': case 'Unpack': case 'Pack': case 'ReadDataset': case 'Message': case 'GetTime': {
      const cut = Math.max(at(u, 'INTO'), at(u, 'TO'));
      each(u, 1, cut > 0 ? cut : n, 'read', put);
      if (cut > 0) for (let i = cut + 1; i < n && !['SEPARATED', 'RESPECTING', 'LENGTH', 'IN'].includes(u[i]); i++) if (isName(u[i])) put(u[i], 'write');
      return;
    }
    case 'Write': {
      const to = at(u, 'TO');
      each(u, 1, to > 0 ? to : n, 'read', put);
      if (to > 0) put(u[to + 1], 'write');
      return;
    }
    case 'Add': case 'Subtract': {
      const to = Math.max(at(u, 'TO'), kind === 'Subtract' ? at(u, 'FROM') : -1);
      each(u, 1, to, 'read', put);
      put(u[to + 1], 'fill');
      return;
    }
    case 'CallFunction':
    case 'MethodCall': case 'CallMethod': {
      // At the call, `EXPORTING` gives and `IMPORTING` takes, for a function module and a method alike.
      let section = kind === 'MethodCall' ? 'EXPORTING' : '';
      for (let i = kind === 'MethodCall' ? 0 : 2; i < n; i++) {
        const w = u[i];
        if (['EXPORTING', 'IMPORTING', 'CHANGING', 'TABLES', 'RECEIVING', 'EXCEPTIONS', 'DESTINATION'].includes(w)) { section = w; continue; }
        if (!isName(w) || u[i + 1] === '(' || (u[i + 1] === '=' && section !== '')) continue;
        put(w, section === 'IMPORTING' || section === 'RECEIVING' ? 'write' : section === 'CHANGING' || section === 'TABLES' ? 'open' : 'read');
      }
      return;
    }
    case 'Perform': {
      let section = '';
      for (let i = 2; i < n; i++) {
        if (['USING', 'CHANGING', 'TABLES'].includes(u[i])) { section = u[i]; continue; }
        if (isName(u[i])) put(u[i], section ? 'open' : 'read');
      }
      return;
    }
    case 'Transfer': case 'Export': case 'Hide': case 'Case': case 'When': case 'Raise': case 'RaiseException': case 'Return': case 'Submit': case 'OpenDataset': case 'CloseDataset':
      each(u, 1, n, kind === 'Case' ? 'read' : 'read', put);
      return;
    default:
      for (let i = 1; i < n; i++) if (isName(u[i])) put(u[i], 'open');
  }
}
