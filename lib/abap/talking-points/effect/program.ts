import { blocks, type Block, type BlockTree, type Branch } from '../../../engine4/blocks';
import type { Statement } from '../../../engine4/statements';
import { symbols, type SymbolEntry, type SymbolTable, lookup } from '../../../engine4/symbols';
import type { Token } from '../../../engine4/tokens';
import { sourceForEngine } from '../../input-hygiene';
import { plainContext, type PlainContext } from '../../plain-language';
import { engineReads392Apply } from '../../engine-reads-392-gate';
import { engineReads395Apply } from '../../engine-reads-395-gate';
import { readReachability, type Reachability } from '../../reachability';
import { parsedSourceOf, withParsedSource } from '../../statement-reader';

/** The one door of the talking points to the layers of engine 4: every other file of this folder takes them from here. */
export { lookup, typeOf, typeOfPath, type SymbolTable } from '../../../engine4/symbols';
export type { TypeUse } from '../../../engine4/declarations';
export type { Block, BlockNode, Branch } from '../../../engine4/blocks';

/**
 * One program as the detectors of this folder read it: the statements and blocks of engine 4 with each statement cut
 * into units (a name with its components, a literal, a word), what each statement writes and reads, and which
 * statements a run reaches. Read once per source; every detector shares it.
 */
export interface Unit {
  /** Upper-cased, components joined: `GS_ITEM-WERKS`, `SY-SUBRC`, `=`, `AND`. */
  up: string;
  kind: 'name' | 'text' | 'number' | 'other';
  /** The content of a literal. */
  value?: string;
  /** Only a part of the field: `x+6(2)`, `x(3)`. */
  part?: boolean;
  /** A method or a built-in function follows with its arguments. */
  call?: boolean;
  /** The body of an internal table: `t[]`. */
  body?: boolean;
}

export interface Line {
  index: number;
  kind: Statement['kind'];
  units: Unit[];
  row: number;
  endRow: number;
  /** No run comes here. */
  dead: boolean;
}

export interface Write {
  name: string;
  /** The value is replaced whenever the statement runs; false where the statement may leave it as it was (nothing found). */
  sure: boolean;
}

export interface Program {
  source: string;
  lines: Line[];
  tokens: readonly Token[];
  statements: readonly Statement[];
  tree: BlockTree;
  table: SymbolTable;
  words: PlainContext;
  reach: Reachability;
  forms: Map<string, Block>;
  /** FORM name → the live statements that perform it. */
  calls: Map<string, Line[]>;
  /** From 3.9.2: the nouns the points of this program have used. Its presence asks `word` for a noun that a sentence can carry. */
  nouns?: Set<string>;
  /** From 3.9.5: a character field against a quoted value is no range of numbers. */
  reads395?: boolean;
}

const LITERAL = new Set(['textLiteral', 'stringLiteral', 'template']);
const JOINERS = new Set(['-', '->', '=>', '~']);

const isName = (t: Token | undefined): boolean => t?.kind === 'word' || t?.kind === 'fieldSymbol';

export function unitsOf(tokens: readonly Token[]): Unit[] {
  const out: Unit[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (LITERAL.has(t.kind)) {
      const q = t.text[0];
      const body = t.text.slice(1, t.text.length > 1 && t.text.endsWith(q) ? -1 : undefined);
      out.push({ up: t.text.toUpperCase(), kind: 'text', value: q === '|' ? body : body.split(q + q).join(q) });
      i += 1;
      continue;
    }
    if (t.kind === 'number') { out.push({ up: t.text, kind: 'number', value: t.text }); i += 1; continue; }
    // `-10` behind an operator or a word is a sign, `a - 10` a difference.
    if (t.text === '-' && t.spaceBefore && tokens[i + 1]?.kind === 'number' && !tokens[i + 1].spaceBefore && (out[out.length - 1]?.kind === 'other' && out[out.length - 1].up !== ')')) {
      out.push({ up: `-${tokens[i + 1].text}`, kind: 'number', value: `-${tokens[i + 1].text}` });
      i += 2;
      continue;
    }
    if (!isName(t)) { out.push({ up: t.text.toUpperCase(), kind: 'other' }); i += 1; continue; }
    let text = t.text;
    i += 1;
    while (tokens[i]?.kind === 'punct' && JOINERS.has(tokens[i].text) && !tokens[i].spaceBefore && tokens[i + 1] && !tokens[i + 1].spaceBefore
      && (isName(tokens[i + 1]) || (tokens[i].text === '-' && tokens[i + 1].kind === 'number'))) {
      text += tokens[i].text + tokens[i + 1].text;
      i += 2;
    }
    const unit: Unit = { up: text.toUpperCase().replace(/^!/, '').replace(/^ME->/, ''), kind: 'name' };
    if (tokens[i]?.text === '+' && !tokens[i].spaceBefore && tokens[i + 1] && !tokens[i + 1].spaceBefore && (tokens[i + 1].kind === 'number' || tokens[i + 1].kind === 'word')) {
      unit.part = true;
      i += 2;
    }
    if (tokens[i]?.text === '(' && !tokens[i].spaceBefore) {
      const inner = tokens[i + 1];
      if (inner && !inner.spaceBefore && (inner.kind === 'number' || inner.kind === 'word' || inner.text === '*') && tokens[i + 2]?.text === ')' && !tokens[i + 2].spaceBefore) {
        if (!/^(?:DATA|FINAL|FIELD-SYMBOL)$/.test(unit.up)) {
          unit.part = true;
          i += 3;
        } else {
          out.push({ up: inner.text.toUpperCase(), kind: 'name' });
          i += 3;
          continue;
        }
      } else unit.call = true;
    } else if (tokens[i]?.text === '[' && !tokens[i].spaceBefore && tokens[i + 1]?.text === ']') {
      unit.body = true;
      i += 2;
    }
    out.push(unit);
  }
  return out;
}

const KEYWORDS_READ = new Set(['If', 'ElseIf', 'Check', 'Case', 'When', 'While', 'Message', 'Assert', 'AuthorityCheck', 'Exit', 'Continue', 'Return', 'Append', 'Insert', 'Update', 'Modify', 'Delete', 'Collect', 'Sort', 'Transfer', 'Submit']);

const after = (u: readonly Unit[], word: string, from = 0): number => u.findIndex((x, i) => i >= from && x.kind !== 'text' && x.up === word);

const AGGREGATE = /^(?:COUNT|SUM|MAX|MIN|AVG)$/;

/** What a statement writes. A target that is also read (`ADD 1 TO x`, `x = x + 1`) is in `reads` too. */
export function writesOf(s: Line): Write[] {
  const u = s.units;
  const out: Write[] = [];
  const put = (x: Unit | undefined, sure: boolean) => { if (x?.kind === 'name') out.push({ name: x.up, sure: sure && !x.part }); };
  const into = (sure: boolean) => {
    let i = after(u, 'INTO');
    if (i < 0) i = after(u, 'APPENDING');
    if (i < 0) return false;
    i += 1;
    while (['TABLE', 'CORRESPONDING', 'FIELDS', 'OF', '@'].includes(u[i]?.up ?? '')) { if (u[i].up === 'TABLE') sure = true; i += 1; }
    if (u[i]?.up === '(') { for (i += 1; u[i] && u[i].up !== ')'; i++) put(u[i], sure); return true; }
    put(u[i], sure);
    return true;
  };
  switch (s.kind) {
    case 'Assignment': {
      const op = u.findIndex((x) => x.kind === 'other' && /^(?:=|\?=|\+=|-=|\*=|\/=|&&=)$/.test(x.up));
      const target = u[0]?.up === 'DATA' || u[0]?.up === 'FINAL' ? u[1] : u[0];
      if (op > 0) put(target, true);
      break;
    }
    case 'Compute': put(u[1], true); break;
    case 'Move': { const i = after(u, 'TO'); put(u[i + 1], i > 0); break; }
    case 'MoveCorresponding': { const i = after(u, 'TO'); if (i > 0) put(u[i + 1], false); break; }
    case 'Clear': case 'Refresh': case 'Free': put(u[1]?.up === 'MEMORY' ? undefined : u[1], true); break;
    case 'Add': case 'Subtract': { const i = after(u, s.kind === 'Add' ? 'TO' : 'FROM'); if (i > 0) put(u[i + 1], true); break; }
    case 'Multiply': case 'Divide': put(u[1], true); break;
    case 'Concatenate': case 'Split': into(true); break;
    case 'Write': { const i = after(u, 'TO'); if (i > 0) put(u[i + 1], true); break; }
    case 'Select': case 'SelectLoop': {
      const from = after(u, 'FROM');
      const aggregate = u.slice(1, Math.max(from, 1)).some((x) => (x.call || x.part) && AGGREGATE.test(x.up)) && after(u, 'GROUP') < 0;
      if (!into(aggregate) && from > 0) put(u[from + 1], false);
      break;
    }
    case 'ReadTable': case 'Loop': {
      const i = u.findIndex((x) => x.up === 'INTO' || x.up === 'ASSIGNING');
      if (i > 0) put(u[i + 1]?.up === 'FIELD-SYMBOL' || u[i + 1]?.up === 'DATA' ? u[i + 2] : u[i + 1], false);
      else if (after(u, 'TRANSPORTING') < 0) put(s.kind === 'Loop' ? u[2] : u[2], false);
      break;
    }
    case 'Fetch': into(false); break;
    case 'CallFunction': {
      let section = '';
      u.forEach((x, i) => {
        if (/^(?:EXPORTING|IMPORTING|CHANGING|TABLES|EXCEPTIONS)$/.test(x.up)) section = x.up;
        else if (section && section !== 'EXPORTING' && section !== 'EXCEPTIONS' && u[i - 1]?.up === '=') put(x, false);
      });
      break;
    }
    case 'Get': case 'GetTime': case 'GetParameter': case 'Describe': case 'Convert': for (const x of u.slice(1)) put(x, false); break;
    default:
  }
  return out;
}

const SELF = new Set(['Add', 'Subtract', 'Multiply', 'Divide', 'Condense', 'Replace', 'Translate', 'Shift']);

/** Does one of the names mean the other, or a part of it? */
export const touches = (a: string, b: string): boolean => a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`);
/** Writing `a` replaces all of `b`. */
export const covers = (a: string, b: string): boolean => a === b || b.startsWith(`${a}-`);

/** Does the statement read `name` (its own target does not count, unless it is read as well)? */
export function reads(s: Line, name: string): boolean {
  if (/^(?:Data|Constants|Parameters|SelectOptions|Tables|Types|Statics|Ranges|FieldSymbols|ClassData|Form|Method|Function|SelectionScreen)$/.test(s.kind)) return false;
  const targets = writesOf(s);
  let skipped = KEYWORDS_READ.has(s.kind) ? targets.length : 0;
  for (const x of s.units) {
    if (x.kind !== 'name' || !touches(x.up, name)) continue;
    if (!SELF.has(s.kind) && skipped < targets.length && targets.some((w) => w.name === x.up)) { skipped += 1; continue; }
    return true;
  }
  return false;
}


export function read(source: string, engineVersion: string | null): Program {
  const clean = sourceForEngine(source, engineVersion);
  return withParsedSource(() => {
    const parsed = parsedSourceOf(clean);
    const reach = readReachability(clean);
    const lines = parsed.statements.map((s): Line => ({
      index: s.index, kind: s.kind, units: s.context === 'native' ? [] : unitsOf(s.tokens), row: s.start.row, endRow: s.end.row, dead: reach.at(s.start.row) !== null,
    }));
    const tree = parsed.tree ?? blocks(parsed.statements);
    const forms = new Map(tree.blocks.filter((b) => b.kind === 'form' && b.name).map((b) => [b.name as string, b]));
    const calls = new Map<string, Line[]>();
    for (const s of lines) {
      if (s.kind !== 'Perform' || s.dead || !s.units[1]) continue;
      const name = s.units[1].up;
      calls.set(name, [...(calls.get(name) ?? []), s]);
    }
    return {
      source: clean, lines, tokens: parsed.tokens, statements: parsed.statements, tree, table: symbols(parsed.statements, tree),
      words: plainContext(clean, { engineVersion }), reach, forms, calls, ...(engineReads392Apply(engineVersion) ? { nouns: new Set<string>() } : {}),
    };
  });
}

let last: { source: string; engine: string | null; program: Program } | null = null;

/** The reading of the last source asked about: every detector of one run asks for the same one. */
export function programOf(source: string, engineVersion: string | null): Program {
  if (last?.source !== source || last.engine !== engineVersion) last = { source, engine: engineVersion, program: { ...read(source, engineVersion), reads395: engineReads395Apply(engineVersion) } };
  return last.program;
}

export const declarationOf = (p: Program, name: string, at: number): SymbolEntry | null => lookup(p.table, name.split('-')[0], at);

/** The constant value of a unit: a literal, or a constant declared with one. */
export function literalOf(p: Program, x: Unit | undefined, at: number): string | null {
  if (!x || x.part || x.call) return null;
  if (x.kind === 'number' || x.kind === 'text') return x.value ?? null;
  if (x.kind !== 'name') return null;
  if (x.up === 'SPACE' || x.up === 'ABAP_FALSE') return '';
  if (x.up === 'ABAP_TRUE') return 'X';
  const d = x.up.includes('-') ? null : lookup(p.table, x.up, at);
  if (d?.kind !== 'constant' || d.value === undefined) return null;
  return /^['`]/.test(d.value) ? d.value.slice(1, -1) : /^-?[\d.]+$/.test(d.value) ? d.value : null;
}

/** A value read as a number, or null. */
export const numberOf = (text: string | null): number | null => (text !== null && /^\s*-?\d+(?:\.\d+)?\s*$/.test(text) ? Number(text) : null);

/** Every live statement of a branch or block, in source order. */
export const inside = (p: Program, r: { first: number; last: number }): Line[] => p.lines.slice(r.first, r.last + 1).filter((s) => !s.dead);

/** The branches of a decision with their heads left out: only what runs. */
export const body = (p: Program, b: Branch): Line[] => inside(p, b).filter((s) => s.index !== b.head);

const LOOPS = new Set(['loop', 'do', 'while', 'select', 'provide']);
export const isLoop = (b: Block): boolean => LOOPS.has(b.kind);

/** The blocks around a statement, innermost first, up to its routine or event. */
export function around(p: Program, index: number): Block[] {
  const out: Block[] = [];
  for (let b: Block | null = p.tree.blocks[p.tree.owner[index]] ?? null; b && b.kind !== 'program'; b = b.parent) out.push(b);
  return out;
}

/** The routine or event a statement stands in, or the program. */
export function unitAround(p: Program, index: number): Block {
  return around(p, index).find((b) => ['form', 'function', 'method', 'module', 'event'].includes(b.kind)) ?? p.tree.root;
}

const ENDS = new Set(['Return', 'Stop', 'Leave', 'LeaveProgram', 'LeaveScreen', 'LeaveListProcessing', 'Raise', 'RaiseException', 'Exit', 'Continue', 'LeaveToScreen', 'LeaveToTransaction', 'Reject']);

/** A message that ends the step: type E, A or X. */
export function messageType(s: Line): string | null {
  if (s.kind !== 'Message') return null;
  const m = /^([A-Z])\d{3}$/.exec(s.units[1]?.up ?? '');
  if (m) return m[1];
  const i = s.units.findIndex((x) => x.up === 'TYPE');
  return i > 0 ? (s.units[i + 1]?.value ?? null)?.toUpperCase() ?? null : null;
}

export const leaves = (s: Line): boolean => ENDS.has(s.kind) || /^[EAX]$/.test(messageType(s) ?? '');
