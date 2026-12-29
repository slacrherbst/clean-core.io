/**
 * Engine 4.0, L4: which values can a name hold here — one scoped, sound reading
 * (docs/design/engine4.md, "L4: values"; the engine review of 22.11.2026, A1–A3).
 *
 * The question is asked of a variable at a statement ("which function module
 * does `CALL FUNCTION lv_fm` call?"). The answer is one value only when the
 * source proves it; otherwise it is open and lists every value the source can
 * put in. Soundness is the rule: a change to the source that adds a path — a
 * routine moved, a write wrapped in IF or DO, another call site — may make an
 * answer less certain, never a different single value
 * (`tests/engine4-values.spec.ts`, metamorphic specs).
 *
 *   - **Scope** (from L2): a name declared in a FORM, method, function module or
 *     module (DATA, STATICS, CONSTANTS, inline declarations, its parameters) is
 *     that routine's; an attribute of a class is the class's; everything else is
 *     global. Only writes in the same scope count.
 *   - **Straight path:** the last mention before the use is a literal write in
 *     the same processing unit (routine or event block), in the same branch of
 *     every block around both; no loop around the use but not the write mentions
 *     the name; and, for a name that is not routine-local, no call stands between
 *     them (a call may run a routine that writes it) and no call stands in such a
 *     loop.
 *   - **FORM parameters** are closed over every `PERFORM` call site of the
 *     source: each actual is resolved where the call stands (literal, constant,
 *     or recursively). One value at every site is `parameter`; values that
 *     differ, or a site that stays open, make the answer open.
 *   - **Method parameters** (`IMPORTING`, `CHANGING`) likewise, over every call
 *     site the dispatch of L5 resolves to the method (`dispatch.ts`); an omitted
 *     optional parameter takes its `DEFAULT` literal. Open when the method can
 *     be called from outside the upload (a public or protected method of a
 *     global class, an interface method of an interface the source does not
 *     define, an event handler, a test method, a constructor), when a call may
 *     reach it unseen (an unresolved receiver with the same method name, a
 *     dynamic method name), or when a site passes a parameter table.
 *   - **Every write in scope:** the same literal everywhere is `onlyValue`
 *     (`value` when it is only the declaration's `VALUE`).
 *   - Otherwise **open**: `candidates` lists every value the source can put in.
 *
 * Every answer carries its provenance: the writes (and call sites) it read.
 * Scopes and declarations come from the symbol table (`symbols.ts`): a dialog
 * module is a processing unit of its own but has no local data.
 * Pure (ADR-125): imports only within `lib/engine4/`. On the product path from engine 3.4.0 through
 * `references.ts` (the class gap, ADR-141), which reads its static references only.
 */
import type { Block, BlockTree } from './blocks';
import { classModel, methodDeclarationOf, methodSites, type ClassModel, type MethodSites } from './dispatch';
import type { Statement } from './statements';
import { lookup, scopeKey, symbols as readSymbols, type SymbolTable } from './symbols';
import type { Token } from './tokens';

export type ValueResolution =
  /** A constant of the scope (`CONSTANTS c … VALUE 'X'`). */
  | 'constant'
  /** The variable's start value (`DATA v … VALUE 'X'`), never written again in its scope. */
  | 'value'
  /** A literal assigned on the straight path before the use. */
  | 'assigned'
  /** A FORM parameter that every call site passes the same value. */
  | 'parameter'
  /** Every write in the scope puts the same literal in. */
  | 'onlyValue'
  /** Not one value: `candidates` lists what the source can put in. */
  | 'dynamic';

export interface Provenance {
  row: number;
  /** The literal written, or null for a write the reading cannot see into (INTO, CHANGING, an expression). */
  value: string | null;
  how: 'declaration' | 'constant' | 'assignment' | 'move' | 'other' | 'callSite';
}

export interface ValueAnswer {
  /** Upper-cased; null when open. */
  name: string | null;
  resolution: ValueResolution;
  /** The row the answer rests on (the write, the constant), or null when open or when it rests on several. */
  row: number | null;
  /** Every value the source can put in, upper-cased, in source order (only for `dynamic`, may be empty). */
  candidates?: readonly string[];
  /** The writes and call sites the answer read. */
  readonly provenance: Provenance[];
  /** The scope the name was read in: `global`, `class:<name>` or `routine:<kind> <name>`. */
  scope: string;
}

/** A word unit with `-` joined, or a literal, or another token — as the reference table reads them. */
interface Unit { up: string; kind: 'name' | 'literal' | 'other'; token: Token; value?: string }

const LITERAL_KINDS = new Set(['textLiteral', 'stringLiteral', 'template']);

function literalValue(t: Token): string {
  const q = t.text[0];
  const body = t.text.slice(1, t.text.endsWith(q) && t.text.length > 1 ? -1 : undefined);
  return q === "'" ? body.replace(/''/g, "'") : q === '`' ? body.replace(/``/g, '`') : body;
}

function unitsOf(tokens: readonly Token[]): Unit[] {
  const out: Unit[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t.kind === 'word') {
      let text = t.text;
      i += 1;
      while (i + 1 < tokens.length && tokens[i].kind === 'punct' && tokens[i].text === '-' && !tokens[i].spaceBefore && !tokens[i + 1].spaceBefore && tokens[i + 1].kind === 'word') {
        text += `-${tokens[i + 1].text}`;
        i += 2;
      }
      out.push({ up: text.toUpperCase(), kind: 'name', token: t });
      continue;
    }
    if (LITERAL_KINDS.has(t.kind)) out.push({ up: t.text.toUpperCase(), kind: 'literal', token: t, value: literalValue(t) });
    else out.push({ up: t.text.toUpperCase(), kind: 'other', token: t });
    i += 1;
  }
  return out;
}

const DECLARING = new Set(['Data', 'ClassData', 'Statics', 'Constants', 'Parameters', 'SelectOptions', 'FieldSymbols', 'Ranges', 'Tables', 'Nodes']);
const ROUTINES = new Set(['form', 'function', 'module', 'method']);
const LOOPS = new Set(['loop', 'do', 'while', 'select', 'provide']);
/** Statements that may run another routine, which may write a name that is not routine-local. */
const CALL_KINDS = new Set([
  'Perform', 'CallFunction', 'CallMethod', 'MethodCall', 'CallScreen', 'CallTransaction', 'CallSelectionScreen', 'CallBadi', 'CallDialog',
  'CallCustomerFunction', 'CallDatabaseProcedure', 'Call', 'Submit', 'CreateObject', 'RaiseEvent', 'RaiseException', 'MacroCall', 'Unknown',
]);
const RANK: Record<ValueResolution, number> = { constant: 5, value: 4, assigned: 4, parameter: 3, onlyValue: 2, dynamic: 0 };

/** How certain an answer is: a transformation of the source may only lower it. */
export function certainty(r: ValueResolution): number {
  return RANK[r];
}

/** The units of a statement behind its keyword (a declaration's after `DATA`, a chain part's own). */
function ownUnits(s: Statement): Unit[] {
  const own = unitsOf(s.tokens.slice(s.headCount));
  return s.headCount === 0 && (DECLARING.has(s.kind) || s.kind === 'Types') ? own.slice(1) : own;
}

/** Does the statement call something that may run other code (a call statement, a functional call)? */
function mayCall(s: Statement): boolean {
  if (CALL_KINDS.has(s.kind)) return true;
  if (DECLARING.has(s.kind) || s.kind === 'Types') return false;
  const t = s.tokens;
  for (let i = 1; i < t.length; i++) {
    if (t[i].text !== '(' || t[i].spaceBefore || t[i - 1].kind !== 'word') continue;
    const w = t[i - 1].text.toUpperCase();
    if (w === 'DATA' || w === 'FINAL' || w === 'FIELD-SYMBOL') continue;
    // `lv+6(2)` is an offset, `(name)` a dynamic name: the word before `(` is the callee only without `+`.
    if (i >= 2 && t[i - 2].text === '+' && !t[i - 1].spaceBefore) continue;
    return true;
  }
  return false;
}

interface Mention { statement: number; row: number; value: string | null; how: Provenance['how']; declared: boolean; constant: boolean }

/** What one statement does to `name`: a literal write, another mention, or nothing. */
function mentionIn(s: Statement, name: string): Mention | null {
  const u = ownUnits(s);
  const at = u.findIndex((x) => x.kind === 'name' && x.up === name);
  if (at < 0) {
    // Inline `DATA(name)` is a declaration with a write.
    const all = unitsOf(s.tokens);
    const k = all.findIndex((x, i) => (x.up === 'DATA' || x.up === 'FINAL') && all[i + 1]?.up === '(' && all[i + 2]?.up === name);
    if (k < 0) return null;
    const lit = s.kind === 'Assignment' && all.length === k + 6 && all[k + 4]?.up === '=' && all[k + 5]?.kind === 'literal' ? all[k + 5].value ?? null : null;
    return { statement: s.index, row: all[k + 2].token.row, value: lit, how: lit !== null ? 'assignment' : 'other', declared: true, constant: false };
  }
  const row = u[at].token.row;
  // A signature names its parameters: a declaration, not a write.
  if (s.kind === 'Form' || s.kind === 'Methods' || s.kind === 'ClassMethods') {
    return { statement: s.index, row, value: null, how: 'declaration', declared: true, constant: false };
  }
  if (DECLARING.has(s.kind) && at === 0) {
    const v = u.findIndex((x) => x.up === 'VALUE');
    const value = v > 0 && u[v + 1]?.kind === 'literal' ? (u[v + 1].value ?? null) : null;
    return { statement: s.index, row, value, how: s.kind === 'Constants' ? 'constant' : 'declaration', declared: true, constant: s.kind === 'Constants' };
  }
  if (s.kind === 'Assignment' && at === 0 && u[1]?.up === '=') {
    return { statement: s.index, row, value: u.length === 3 && u[2].kind === 'literal' ? (u[2].value ?? null) : null, how: 'assignment', declared: false, constant: false };
  }
  if (s.kind === 'Move' && u[at - 1]?.up === 'TO') {
    return { statement: s.index, row, value: u.length === 4 && u[1].kind === 'literal' ? (u[1].value ?? null) : null, how: 'move', declared: false, constant: false };
  }
  // Any other mention may write it (INTO, CHANGING, CLEAR, a parameter, …): no literal the reading can see.
  return { statement: s.index, row, value: null, how: 'other', declared: false, constant: false };
}

/** A routine and its parameters, by section (`TABLES`, `USING`, `CHANGING`) for a FORM. */
interface Routine { block: Block; kind: string; name: string; formSections?: Map<string, string[]> }

/**
 * How many candidates of open names one context hands out (engine 3.9.0, `ENGINE_READS_390_FROM`). An open name lists
 * every value the source can put in, at every use, so the lists grow with the uses times the values. Past the limit an
 * open name stays open and lists none.
 */
export const CANDIDATES_READ = 200_000;

/** The limit a reading is given, and the uses whose candidates it left out. */
export interface CandidateLimit { candidates: number; cut: Set<number> }

export interface ValueContext {
  list: readonly Statement[];
  tree: BlockTree;
  /** Statement index → the innermost routine block around it, or null. */
  routineOf: Array<Block | null>;
  /** Statement index → the innermost routine or event block (the unit code runs in), or the program. */
  unitOf: Block[];
  /** Statement index → the innermost CLASS block around it, or null. */
  classOf: Array<Block | null>;
  routines: Map<number, Routine>;
  /** Scopes, declarations and types (`symbols.ts`). */
  symbols: SymbolTable;
  /** Classes of the source, for the method parameters' call sites. */
  model: ClassModel;
  /** Every method call site (built on first use). */
  sites: MethodSites | null;
  /** `PERFORM` statements by the FORM they call. */
  performs: Map<string, Statement[]>;
  /** FORMs called where the reading cannot see the arguments (`IN PROGRAM`, `f(prog)`); `*` after a dynamic `PERFORM (lv)`. */
  openPerforms: Set<string>;
  /** Statement indices that may call other code, as a running count: `calls[k]` of them stand before statement `k`. */
  calls: Uint32Array;
  /** Name → the statements that can mention it, in source order (built on first use, one pass over the source). */
  mentionIndex: Map<string, number[]> | null;
  /** Mentions per name and scope, in source order (built on first use). */
  mentions: Map<string, Map<string, Mentions>>;
  /** What the call sites of one parameter pass, read once per parameter and depth. */
  passed: Map<string, PassedValues>;
  /** The one value of a name at a call site (null when open), read once per name, statement and depth. */
  names: Map<string, string | null>;
  /** Statements that only read the names asked about (the uses themselves, e.g. `CALL FUNCTION lv_fm`): no mention. */
  reads: ReadonlySet<number>;
  limit: CandidateLimit | null;
  /** Candidates handed out so far. */
  listed: number;
}

/** The mentions of one name in one scope, in source order (at most one per statement), and what `valueAt` asks of them. */
interface Mentions {
  all: Mention[];
  /** The constants with a value. */
  constants: Mention[];
  /** The mentions that can put a value in: all but a declaration without one. */
  writes: Mention[];
  /** The mentions a straight path can end at: `writes`, and a constant whose value the reading cannot see. */
  ends: Mention[];
  /** The distinct literals the writes put in, upper-cased, in source order. */
  distinct: string[];
  /** How many writes put in a value the reading cannot see. */
  open: number;
  /** Is one of the writes a declaration with a value? */
  start: boolean;
  /** The literals of the writes and of one parameter's call sites together. */
  joined: Map<PassedValues, string[]>;
}

/** The values and provenance of one parameter over its call sites, and the values' distinct upper-cased spellings. */
interface PassedValues { values: Array<string | null>; provenance: Provenance[]; distinct: string[]; closed: boolean }

/** Build the scopes of a read source once; `valueAt` answers from it. */
export function valueContext(list: readonly Statement[], tree: BlockTree, reads: ReadonlySet<number> = new Set(), table?: SymbolTable, limit: CandidateLimit | null = null): ValueContext {
  const routineOf: Array<Block | null> = new Array(list.length).fill(null);
  const unitOf: Block[] = new Array(list.length).fill(tree.root);
  const classOf: Array<Block | null> = new Array(list.length).fill(null);
  for (let i = 0; i < list.length; i++) {
    let unit: Block | null = null;
    for (let b: Block | null = tree.blocks[tree.owner[i]] ?? null; b; b = b.parent) {
      if (!routineOf[i] && ROUTINES.has(b.kind)) routineOf[i] = b;
      if (!unit && (ROUTINES.has(b.kind) || b.kind === 'event')) unit = b;
      if (!classOf[i] && b.kind === 'class') classOf[i] = b;
    }
    unitOf[i] = unit ?? tree.root;
  }
  const sym = table ?? readSymbols(list, tree);
  const routines = new Map<number, Routine>();
  for (const b of tree.blocks) {
    if (!ROUTINES.has(b.kind) || b.opener === null) continue;
    let formSections: Map<string, string[]> | undefined;
    if (b.kind === 'form') {
      formSections = new Map();
      for (const e of sym.symbols) {
        if (e.kind !== 'formParameter' || !e.section || e.scope !== `routine:form ${b.name ?? ''}#${b.id}`) continue;
        const l = formSections.get(e.section) ?? formSections.set(e.section, []).get(e.section)!;
        l[e.position ?? l.length] = e.name;
      }
    }
    routines.set(b.id, { block: b, kind: b.kind, name: b.name ?? '', formSections });
  }
  const performs = new Map<string, Statement[]>();
  const openPerforms = new Set<string>();
  const calls = new Uint32Array(list.length + 1);
  list.forEach((s, i) => { calls[i + 1] = calls[i] + (mayCall(s) ? 1 : 0); });
  for (const s of list) {
    if (s.kind !== 'Perform') continue;
    const u = unitsOf(s.tokens);
    // `PERFORM (lv) …`: any FORM may be called, with arguments the reading cannot see.
    if (u[1]?.up === '(') { openPerforms.add('*'); continue; }
    const name = u[1]?.up;
    if (!name) continue;
    // `PERFORM f IN PROGRAM x` and `PERFORM f(x)` may call a FORM of this source (x = sy-repid); its arguments
    // are read like any other call site's, but the site stays unresolved for a closed answer.
    if (u.some((x) => x.up === 'PROGRAM') || (u[2]?.up === '(' && !u[2].token.spaceBefore)) { openPerforms.add(name); continue; }
    (performs.get(name) ?? performs.set(name, []).get(name)!).push(s);
  }
  return { list, tree, routineOf, unitOf, classOf, routines, symbols: sym, model: classModel(sym.declarations), sites: null, performs, openPerforms, calls, mentionIndex: null, mentions: new Map(), passed: new Map(), names: new Map(), reads, limit, listed: 0 };
}

/** The scope `name` has at statement `i`: the scope of the declaration it refers to (`symbols.ts`). */
function scopeAt(c: ValueContext, name: string, i: number): string {
  return scopeKey(c.symbols, name, i);
}

/** Every name a statement can mention, as `mentionIn` looks for it: its own units, and an inline `DATA(name)`. */
function indexMentions(c: ValueContext): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const s of c.list) {
    if (s.context === 'native' || c.reads.has(s.index)) continue;
    const names = new Set<string>();
    for (const x of ownUnits(s)) if (x.kind === 'name') names.add(x.up);
    const all = unitsOf(s.tokens);
    for (let i = 0; i + 2 < all.length; i++) if ((all[i].up === 'DATA' || all[i].up === 'FINAL') && all[i + 1].up === '(') names.add(all[i + 2].up);
    for (const n of names) (out.get(n) ?? out.set(n, []).get(n)!).push(s.index);
  }
  return out;
}

function mentionsRead(all: Mention[]): Mentions {
  const writes = all.filter((m) => !(m.declared && m.value === null));
  return {
    all,
    constants: all.filter((m) => m.constant && m.value !== null),
    writes,
    ends: all.filter((m) => !(m.declared && m.value === null && !m.constant)),
    distinct: uniq(writes.map((w) => w.value)),
    open: writes.filter((w) => w.value === null).length,
    start: writes.some((w) => w.declared && w.value !== null),
    joined: new Map(),
  };
}

/** The mentions of `name` in `scope`, in source order. */
function mentionsOf(c: ValueContext, name: string, scope: string): Mentions {
  let byScope = c.mentions.get(name);
  if (!byScope) {
    const found = new Map<string, Mention[]>();
    c.mentionIndex ??= indexMentions(c);
    for (const i of c.mentionIndex.get(name) ?? []) {
      const x = mentionIn(c.list[i], name);
      if (!x) continue;
      const k = scopeAt(c, name, x.statement);
      (found.get(k) ?? found.set(k, []).get(k)!).push(x);
    }
    byScope = new Map([...found].map(([k, all]) => [k, mentionsRead(all)]));
    c.mentions.set(name, byScope);
  }
  return byScope.get(scope) ?? mentionsRead([]);
}

/** How many of `list` (in source order) stand before statement `at`. */
function countBefore(list: readonly Mention[], at: number): number {
  let from = 0;
  let to = list.length;
  while (from < to) {
    const mid = (from + to) >> 1;
    if (list[mid].statement < at) from = mid + 1;
    else to = mid;
  }
  return from;
}

/** Does a statement of `first`…`last` other than `at` mention the name? */
function mentionedWithin(list: readonly Mention[], first: number, last: number, at: number): boolean {
  let n = countBefore(list, last + 1) - countBefore(list, first);
  if (first <= at && at <= last && list[countBefore(list, at)]?.statement === at) n -= 1;
  return n > 0;
}

/** Does a statement of `first`…`last` other than `at` call other code? */
function callsWithin(c: ValueContext, first: number, last: number, at: number): boolean {
  if (last < first) return false;
  let n = c.calls[last + 1] - c.calls[first];
  if (first <= at && at <= last) n -= c.calls[at + 1] - c.calls[at];
  return n > 0;
}

/** For each block around statement `i`, the branch it stands in. */
function branchPath(tree: BlockTree, i: number): string[] {
  const out: string[] = [];
  for (let b: Block | null = tree.blocks[tree.owner[i]] ?? null; b; b = b.parent) {
    const k = b.branches.findIndex((br) => br.first <= i && i <= br.last);
    out.push(`${b.id}:${k}`);
  }
  return out.reverse();
}

/** Loop blocks around statement `i`, innermost first. */
function loopsAround(tree: BlockTree, i: number): Block[] {
  const out: Block[] = [];
  for (let b: Block | null = tree.blocks[tree.owner[i]] ?? null; b; b = b.parent) if (LOOPS.has(b.kind) && b.opener !== i) out.push(b);
  return out;
}

const prov = (m: Mention): Provenance => ({ row: m.row, value: m.value, how: m.how });
const uniq = (xs: Array<string | null>) => [...new Set(xs.filter((x): x is string => x !== null).map((x) => x.toUpperCase()))];

/** The straight-path write of `name` before statement `at`, or null. */
function straight(c: ValueContext, inScope: Mentions, at: number, local: boolean): Mention | null {
  const last = inScope.ends[countBefore(inScope.ends, at) - 1];
  if (!last || last.value === null) return null;
  if (c.unitOf[last.statement] !== c.unitOf[at]) return null;
  const pw = branchPath(c.tree, last.statement);
  const pu = branchPath(c.tree, at);
  if (!pw.every((p, k) => pu[k] === p)) return null;
  // A call between write and use may run a routine that writes a name that is not routine-local.
  if (!local && callsWithin(c, last.statement + 1, at - 1, at)) return null;
  // A loop around the use but not the write runs again: a later mention in it, or a call in it, reaches the use.
  for (const loop of loopsAround(c.tree, at)) {
    if (loop.first <= last.statement && last.statement <= loop.last) break;
    if (mentionedWithin(inScope.all, loop.first, loop.last, at)) return null;
    if (!local && callsWithin(c, loop.first, loop.last, at)) return null;
  }
  return last;
}

/**
 * Which values can `name` (upper-cased) hold at statement `at`? `depth` bounds
 * the recursion through FORM parameters (a parameter's actual is resolved at its
 * call site, whose actual may be a parameter again).
 */
export function valueAt(c: ValueContext, name: string, at: number, depth = 0): ValueAnswer {
  const scope = scopeAt(c, name, at);
  const local = scope.startsWith('routine:');
  let inScope = mentionsOf(c, name, scope);
  // The use itself is no write. One without a literal only counts among the open writes; one with a literal is read anew.
  let own: Mention | null = inScope.all[countBefore(inScope.all, at)] ?? null;
  if (own?.statement !== at) own = null;
  if (own && own.value !== null) { inScope = mentionsRead(inScope.all.filter((m) => m !== own)); own = null; }
  const constant = inScope.constants[0];
  if (constant) return { name: constant.value!.toUpperCase(), resolution: 'constant', row: constant.row, provenance: [prov(constant)], scope };
  const s = straight(c, inScope, at, local);
  if (s) return { name: s.value!.toUpperCase(), resolution: s.declared ? 'value' : 'assigned', row: s.row, provenance: [prov(s)], scope };

  // A FORM parameter: closed over every call site.
  const routine = c.routineOf[at];
  const r = routine ? c.routines.get(routine.id) : undefined;
  const declared = local ? lookup(c.symbols, name, at) : null;
  let passed: PassedValues | null = null;
  if (declared?.kind === 'formParameter' && r?.kind === 'form' && r.formSections) {
    passed = passedToForm(c, r, declared.section ?? '', declared.position ?? -1, depth);
  } else if (declared?.kind === 'methodParameter' && (declared.section === 'IMPORTING' || declared.section === 'CHANGING') && r?.kind === 'method') {
    passed = passedToMethod(c, declared, name, depth);
  }
  const parameter = passed !== null;
  const ownWrite = own && !own.declared ? 1 : 0;
  const count = inScope.writes.length - ownWrite;
  const read = inScope;
  // Read when asked for: the list is as long as the writes and call sites of the name.
  const answer = (a: Omit<ValueAnswer, 'provenance' | 'scope'>): ValueAnswer => ({
    ...a,
    get provenance() { return [...read.writes.filter((m) => m.statement !== at).map(prov), ...(passed?.provenance ?? [])]; },
    scope,
  });
  // Off the straight path, the start value can reach the use too: the declaration's `VALUE`, or the type's
  // initial value (blank, no object name) when it has none. A parameter starts with what its caller passed.
  const startValue = parameter || inScope.start;
  const candidates = candidatesOf(inScope, passed);
  const closed = startValue && inScope.open - ownWrite === 0 && (passed?.closed ?? true) && candidates.length === 1;
  if (closed && parameter && count === 0) return answer({ name: candidates[0], resolution: 'parameter', row: null });
  if (closed) {
    const only = count === 1 ? inScope.writes.find((m) => m.statement !== at)! : null;
    const resolution: ValueResolution = only?.declared && !parameter ? 'value' : 'onlyValue';
    return answer({ name: candidates[0], resolution, row: only ? only.row : null });
  }
  if (depth === 0 && c.limit) {
    if (c.listed + candidates.length > c.limit.candidates) {
      c.limit.cut.add(at);
      return answer({ name: null, resolution: 'dynamic', row: null, candidates: [] });
    }
    c.listed += candidates.length;
  }
  return answer({ name: null, resolution: 'dynamic', row: null, candidates });
}

/** Every value the writes and the call sites of a parameter put in: one list per name, scope and parameter. */
function candidatesOf(m: Mentions, passed: PassedValues | null): string[] {
  if (!passed || passed.distinct.length === 0) return m.distinct;
  if (m.distinct.length === 0) return passed.distinct;
  let out = m.joined.get(passed);
  if (!out) m.joined.set(passed, (out = uniq([...m.distinct, ...passed.distinct])));
  return out;
}

/** The one value of `name` at a call site, or null when it stays open: `valueAt(…).name`, read once. */
function nameAt(c: ValueContext, name: string, at: number, depth: number): string | null {
  const key = `${name}|${at}|${depth}`;
  let v = c.names.get(key);
  if (v === undefined) c.names.set(key, (v = valueAt(c, name, at, depth).name));
  return v;
}

function passedValues(values: Array<string | null>, provenance: Provenance[]): PassedValues {
  return { values, provenance, distinct: uniq(values), closed: values.every((v) => v !== null) };
}

/** What every `PERFORM` of a FORM passes at one position of a section. */
function passedToForm(c: ValueContext, r: Routine, section: string, pos: number, depth: number): PassedValues {
  const key = `FORM ${r.name}|${section}|${pos}|${depth}`;
  const have = c.passed.get(key);
  if (have) return have;
  const sites = c.performs.get(r.name) ?? [];
  // Closed world of the upload: no call site, a site the reading cannot see into, or too deep a chain stays open.
  const values: Array<string | null> = sites.length === 0 || depth >= 4 || c.openPerforms.has(r.name) || c.openPerforms.has('*') ? [null] : [];
  const provenance: Provenance[] = [];
  for (const site of sites) {
    if (depth >= 4) break;
    const actual = actualAt(site, section, pos);
    let v: string | null = null;
    if (actual?.kind === 'literal') v = actual.value ?? null;
    else if (actual?.kind === 'name') v = nameAt(c, actual.up, site.index, depth + 1);
    values.push(v);
    provenance.push({ row: site.start.row, value: v, how: 'callSite' });
  }
  const out = passedValues(values, provenance);
  c.passed.set(key, out);
  return out;
}

/** What every call the dispatch resolves to a method passes for one importing or changing parameter. */
function passedToMethod(c: ValueContext, declared: NonNullable<ReturnType<typeof lookup>>, name: string, depth: number): PassedValues {
  const memo = `${declared.scope}|${name}|${depth}`;
  const have = c.passed.get(memo);
  if (have) return have;
  const scope = c.symbols.scopes.get(declared.scope);
  const key = `METHOD ${scope?.className ?? ''}=>${scope?.name ?? ''}`;
  c.sites ??= methodSites(c.list, c.model, c.symbols);
  const sites = c.sites.byTarget.get(key) ?? [];
  const decl = methodDeclarationOf(c.model, key);
  const full = scope?.name ?? '';
  const short = full.replace(/^.*~/, '');
  const values: Array<string | null> = sites.length === 0 || depth >= 4 || !decl || callableFromOutside(c.model, key) || c.sites.anyOpen || c.sites.openNames.has(short) || c.sites.openNames.has(full) ? [null] : [];
  const provenance: Provenance[] = [];
  const importing = decl?.parameters.filter((p) => p.direction === 'importing') ?? [];
  const positionalTo = importing.length === 1 ? importing[0].name : importing.find((p) => p.preferred)?.name;
  for (const site of sites) {
    if (depth >= 4) break;
    let v: string | null = null;
    const actual = site.opaque ? undefined : site.actuals.get(name) ?? (positionalTo === name ? site.positional : undefined);
    if (!site.opaque && actual === undefined) {
      // Omitted: an optional parameter takes its DEFAULT; a literal is read, anything else stays open.
      v = literalDefault(declared.default);
    } else if (actual?.kind === 'literal') v = actual.value;
    else if (actual?.kind === 'name') v = nameAt(c, actual.name, site.statement, depth + 1);
    values.push(v);
    provenance.push({ row: site.row, value: v, how: 'callSite' });
  }
  const out = passedValues(values, provenance);
  c.passed.set(memo, out);
  return out;
}

/** A `DEFAULT` as written, when it is a literal: its value; otherwise null. */
function literalDefault(d: string | undefined): string | null {
  if (!d || d.length < 2) return null;
  const q = d[0];
  if ((q !== "'" && q !== '`') || !d.endsWith(q)) return null;
  return d.slice(1, -1).split(q + q).join(q);
}

/**
 * Can a method be called from outside the upload, or by the runtime? A public or protected method of a global
 * class, an interface method of an interface the source does not define or of a global class, an event handler,
 * a test method, a constructor or class constructor.
 */
function callableFromOutside(m: ClassModel, key: string): boolean {
  const hit = /^METHOD (.+?)=>(.+)$/.exec(key);
  if (!hit) return true;
  const [, cls, name] = hit;
  const t = m.classes.get(cls);
  if (!t) return true;
  if (name.includes('~')) return t.isGlobal || !m.interfaces.has(name.split('~')[0]);
  const decl = methodDeclarationOf(m, key);
  if (!decl) return true;
  if (decl.handles || decl.isForTesting || decl.isConstructor || decl.isClassConstructor) return true;
  return t.isGlobal && decl.visibility !== 'private';
}

/** The actual parameter at `pos` of section `section` in a PERFORM statement. */
function actualAt(s: Statement, section: string, pos: number): Unit | null {
  const u = unitsOf(s.tokens);
  let sec = '';
  let k = -1;
  for (let i = 2; i < u.length; i++) {
    const w = u[i].up;
    if (['TABLES', 'USING', 'CHANGING'].includes(w) && u[i].kind === 'name') { sec = w; k = -1; continue; }
    if (w === 'IF' && u[i + 1]?.up === 'FOUND') break;
    if (!sec || (u[i].kind !== 'name' && u[i].kind !== 'literal')) continue;
    k += 1;
    if (sec === section && k === pos) return u[i];
  }
  return null;
}
