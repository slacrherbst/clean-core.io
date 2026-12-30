/**
 * Engine 4.0, L5: what a run reaches (engine 3.9.0, ADR-151). On the product path through one adapter,
 * `lib/abap/reachability.ts`.
 *
 * `reach(list, tree)` answers for every statement and every routine of a read source whether a run can come to it.
 * Two readings, worked until nothing changes:
 *
 *   1. **Inside a routine**, over the L2 block tree. A statement is dead where the flow cannot lead to it:
 *      - an arm whose condition is always false, and every arm after one that is always true. A condition is decided
 *        only by constants and literals (`GC_X = 'X'`, `1 = 2`, `GC_X IS INITIAL`), through `AND`, `OR`, `NOT` and
 *        brackets in three values: `GC_OFF = 'X' AND x` is false whatever `x` is;
 *      - what follows a statement that always leaves: `RETURN`, `EXIT` or `CHECK` of a false constant (in a loop they
 *        end the pass), `STOP`, `RAISE`, an error, abort or exit message, `LEAVE PROGRAM|SCREEN|LIST-PROCESSING`, a
 *        `SUBMIT` that does not return, a decision whose every arm leaves, a `PERFORM` of a FORM that never comes back.
 *   2. **Between routines**, over the call graph (`calls.ts`): from the entries along the calls that are not dead
 *      themselves. A routine whose only call stands in dead code is dead with everything only it calls (`locked`).
 *
 * "Nothing calls it" is said only where the source closes the question. A FORM counts as called where the reached code
 * holds its name as a value (a callback, a table of routine names filled in the source), where a dynamic `PERFORM` can
 * mean it — the name as far as the source writes it (`CONCATENATE 'CHECK_' x INTO f`), any name where it writes none —
 * and where a macro names it. A method counts as called where a call may reach a method of its name unseen
 * (`openMethodNames`), and where something outside the source may call it: a global class's public and protected methods,
 * a friend, an interface or a superclass the source does not define, an event handler, a test, a constructor.
 *
 * A source L2 had to repair (an unclosed block) decides nothing: every statement and routine is reached.
 *
 * Pure: imports only `./`.
 */
import type { Block, BlockNode, BlockTree } from './blocks';
import { callGraph, type CallGraph } from './calls';
import { classModel, methodCalls, methodDeclarationOf, methodSites, resolveMethodCall, type ClassModel } from './dispatch';
import { kindInfo, unitsOf } from './statement-kinds';
import type { Statement } from './statements';
import { classScopeKey, lookup, type SymbolEntry, type SymbolTable } from './symbols';
import type { Token } from './tokens';
import { CANDIDATES_READ, valueAt, valueContext, type ValueContext } from './values';

/** Why no run comes to a statement of a routine that itself may run. */
export interface DeadCause {
  /** `gate`: a condition constants decide; `after`: a statement that always leaves stands before it. */
  kind: 'gate' | 'after';
  /** The deciding condition's statement, or the statement that leaves. */
  statement: number;
  row: number;
  /** For a gate: what the condition always gives, and the constants that decide it (upper-cased; none for `1 = 2`). */
  always?: boolean;
  constants?: string[];
}

export interface UnreachedRoutine {
  key: string;
  kind: 'form' | 'method';
  /** The FORM, or `CLASS=>METHOD`. */
  name: string;
  first: number;
  last: number;
  rowStart: number;
  rowEnd: number;
  /** The source does call it, but only from dead code: the statement of the first such call. */
  lockedBy?: { statement: number; row: number; cause: DeadCause | null };
}

export interface Reach {
  /** Per statement: why it is dead inside its routine, or null. */
  dead: Array<DeadCause | null>;
  unreached: UnreachedRoutine[];
  /** A dynamic `PERFORM` stays open: which FORMs it may call is not decided. */
  openPerform: boolean;
}

export interface ReachOptions {
  /**
   * Who may call a FORM from outside this source: `none`; `uncalled` — every FORM the source itself never performs (a
   * pool of FORMs another program calls); `any` — every FORM (a part of the program is missing). Default `none`.
   */
  outsideForms?: 'none' | 'uncalled' | 'any';
  /** FORMs an SAP program performs by convention (upper-cased). */
  entryForms?: ReadonlySet<string>;
}

type Truth = boolean | null;
type Constant = { text: string } | { number: number };

/* ------------------------------------------------------------------ *
 *  Conditions constants decide
 * ------------------------------------------------------------------ */

const literalText = (t: Token): string => {
  const q = t.text[0];
  const body = t.text.slice(1, t.text.endsWith(q) && t.text.length > 1 ? -1 : undefined);
  return body.split(q + q).join(q);
};

/** The value `SPACE`, `ABAP_TRUE`, a literal or a number written as `token`. */
function written(token: Token): Constant | null {
  if (token.kind === 'textLiteral' || token.kind === 'stringLiteral') return { text: literalText(token).trimEnd() };
  if (token.kind === 'number') return /^\d+$/.test(token.text) ? { number: Number(token.text) } : null;
  const w = token.text.toUpperCase();
  if (w === 'SPACE' || w === 'ABAP_FALSE') return { text: '' };
  return w === 'ABAP_TRUE' ? { text: 'X' } : null;
}

class Conditions {
  private readonly componentNames = new Set<string>();
  private readonly count = new Map<string, number>();
  /** The answers so far, by statement: a routine is walked again when a FORM it performs turns out not to come back. */
  private readonly decided = new Map<number, { always: boolean; constants: string[] } | null>();

  constructor(private readonly list: readonly Statement[], private readonly table: SymbolTable) {
    for (const [path, names] of table.components) for (const n of names.keys()) this.componentNames.add(`${path.split('|')[0]}|${n}`);
    for (const s of table.symbols) if (s.kind !== 'type') this.count.set(`${s.scope}|${s.name}`, (this.count.get(`${s.scope}|${s.name}`) ?? 0) + 1);
  }

  /** The value of an operand: a literal, or a constant declared once in the scope its name means. */
  private operand(tokens: readonly Token[], at: number, depth = 0): { value: Constant; name?: string } | null {
    if (tokens.length === 1) {
      const lit = written(tokens[0]);
      if (lit) return { value: lit };
    }
    const u = unitsOf(tokens);
    if (tokens.length === 2 && tokens[0].text === '-' && tokens[1].kind === 'number') return { value: { number: -Number(tokens[1].text) } };
    if (u.length !== 1 || depth > 3) return null;
    const entry = this.declarationOf(u[0].replace(/^ME->/, ''), at);
    if (!entry || entry.kind !== 'constant' || this.count.get(`${entry.scope}|${entry.name}`) !== 1 || this.componentNames.has(`${entry.scope}|${entry.name}`)) return null;
    const t = this.list[entry.statement].tokens;
    const v = t.findIndex((x) => x.text.toUpperCase() === 'VALUE');
    if (v < 0) return null;
    const rest = t.slice(v + 1);
    if (rest[0]?.text.toUpperCase() === 'IS') return null;
    const value = this.operand(rest, entry.statement, depth + 1);
    return value ? { value: value.value, name: entry.name } : null;
  }

  private declarationOf(name: string, at: number): SymbolEntry | null {
    const arrow = name.indexOf('=>');
    if (arrow > 0) return this.table.byScope.get(classScopeKey(name.slice(0, arrow)))?.get(name.slice(arrow + 2)) ?? null;
    return lookup(this.table, name, at);
  }

  private compare(a: Constant, op: string, b: Constant): Truth {
    if ('number' in a && 'number' in b) {
      const [x, y] = [a.number, b.number];
      switch (op) {
        case '=': case 'EQ': return x === y;
        case '<>': case 'NE': return x !== y;
        case '<': case 'LT': return x < y;
        case '>': case 'GT': return x > y;
        case '<=': case 'LE': return x <= y;
        case '>=': case 'GE': return x >= y;
        default: return null;
      }
    }
    if (!('text' in a) || !('text' in b)) return null;
    // Two texts of digits may be compared as numbers (`TYPE n`, where blank is zero): `'01'` and `'1'` stay open.
    if (a.text !== b.text && /^\d*$/.test(a.text) && /^\d*$/.test(b.text) && Number(a.text) === Number(b.text)) return null;
    return ['=', 'EQ'].includes(op) ? a.text === b.text : ['<>', 'NE'].includes(op) ? a.text !== b.text : null;
  }

  /** One comparison without `AND`, `OR` or an outer `NOT`. */
  private atom(t: readonly Token[], at: number, names: Set<string>): Truth {
    const up = t.map((x) => x.text.toUpperCase());
    const is = up.indexOf('IS');
    if (is > 0 && up[up.length - 1] === 'INITIAL') {
      const o = this.operand(t.slice(0, is), at);
      if (!o || 'number' in o.value) return null;
      // `'0'` is initial for a number type and not for a character: open.
      if (/^0+$/.test(o.value.text)) return null;
      if (o.name) names.add(o.name);
      return (o.value.text === '') !== (up[is + 1] === 'NOT');
    }
    const k = up.findIndex((x, i) => i > 0 && (t[i].kind === 'punct' || t[i].kind === 'word') && ['=', '<>', '<', '>', '<=', '>=', 'EQ', 'NE', 'LT', 'GT', 'LE', 'GE'].includes(x));
    if (k < 0) return null;
    const a = this.operand(t.slice(0, k), at);
    const b = a && this.operand(t.slice(k + 1), at);
    if (!a || !b) return null;
    const out = this.compare(a.value, up[k], b.value);
    if (out !== null) for (const n of [a.name, b.name]) if (n) names.add(n);
    return out;
  }

  /** What the condition of statement `at`, written in `t`, always gives. */
  decide(t: readonly Token[], at: number): { always: boolean; constants: string[] } | null {
    if (!this.decided.has(at)) this.decided.set(at, this.read(t, at));
    return this.decided.get(at)!;
  }

  private read(t: readonly Token[], at: number): { always: boolean; constants: string[] } | null {
    let i = 0;
    type Part = { truth: Truth; names: Set<string> };
    const word = () => t[i]?.kind === 'word' ? t[i].text.toUpperCase() : '';
    const join = (parts: Part[], decisive: boolean): Part => {
      const hit = parts.find((p) => p.truth === decisive);
      if (hit) return hit;
      if (parts.some((p) => p.truth === null)) return { truth: null, names: new Set() };
      return { truth: !decisive, names: new Set(parts.flatMap((p) => [...p.names])) };
    };
    const primary = (): Part => {
      if (word() === 'NOT') {
        i += 1;
        const p = primary();
        return { truth: p.truth === null ? null : !p.truth, names: p.names };
      }
      if (t[i]?.text === '(') {
        const start = i;
        let depth = 0;
        let end = i;
        for (; end < t.length; end++) { if (t[end].text === '(') depth += 1; else if (t[end].text === ')' && --depth === 0) break; }
        const next = t[end + 1]?.text.toUpperCase();
        if (end < t.length && (next === undefined || next === 'AND' || next === 'OR' || next === ')')) {
          i = start + 1;
          const p = or();
          i = end + 1;
          return p;
        }
      }
      const from = i;
      let depth = 0;
      let between = false;
      for (; i < t.length; i++) {
        if (t[i].text === '(') { depth += 1; continue; }
        if (t[i].text === ')') { if (depth === 0) break; depth -= 1; continue; }
        if (depth) continue;
        const w = word();
        if (w === 'BETWEEN') between = true;
        else if (w === 'AND' && between) between = false;
        else if (w === 'AND' || w === 'OR' || w === 'EQUIV') break;
      }
      const names = new Set<string>();
      return { truth: this.atom(t.slice(from, i), at, names), names };
    };
    const and = (): Part => {
      const parts = [primary()];
      while (word() === 'AND') { i += 1; parts.push(primary()); }
      return join(parts, false);
    };
    const or = (): Part => {
      const parts = [and()];
      while (word() === 'OR') { i += 1; parts.push(and()); }
      return join(parts, true);
    };
    const out = or();
    if (i < t.length || out.truth === null) return null;
    return { always: out.truth, constants: [...out.names].sort() };
  }

  /** `CASE gc. WHEN 'A' OR 'B'.`: whether the arm runs. */
  decideWhen(selector: readonly Token[], when: readonly Token[], at: number): { always: boolean; constants: string[] } | null {
    if (!this.decided.has(at)) this.decided.set(at, this.readWhen(selector, when, at));
    return this.decided.get(at)!;
  }

  private readWhen(selector: readonly Token[], when: readonly Token[], at: number): { always: boolean; constants: string[] } | null {
    const a = this.operand(selector, at);
    if (!a?.name) return null;
    const names = new Set([a.name]);
    let truth: Truth = false;
    let part: Token[] = [];
    const close = () => {
      const b = this.operand(part, at);
      const same = b ? this.compare(a.value, '=', b.value) : null;
      truth = truth === true || same === true ? true : same === null ? null : truth;
      part = [];
    };
    for (const t of when) { if (t.kind === 'word' && t.text.toUpperCase() === 'OR') close(); else part.push(t); }
    close();
    return truth === null ? null : { always: truth, constants: [...names] };
  }
}

/* ------------------------------------------------------------------ *
 *  The flow inside a routine
 * ------------------------------------------------------------------ */

const LOOPS = new Set(['loop', 'do', 'while', 'select', 'provide']);
const ROUTINES = new Set(['form', 'method', 'function', 'module', 'event', 'class', 'interface', 'enhancement', 'define']);

/** What a statement does to the flow: `program` — it never comes back; `routine` — the caller goes on; `loop` — the pass ends. */
type Leaving = 'program' | 'routine' | 'loop' | null;

function messageLeaves(s: Statement): boolean {
  const t = s.tokens;
  const up = t.map((x) => (x.kind === 'word' ? x.text.toUpperCase() : ''));
  if (up.includes('INTO')) return false;
  if (/^[EAX]\d{3}$/.test(up[1] ?? '')) return true;
  // The message's own `TYPE`, not the one of `DISPLAY LIKE`, which only changes the icon.
  const type = up.indexOf('TYPE');
  return type > 0 && t[type + 1]?.kind === 'textLiteral' && /^'[EAX]'$/i.test(t[type + 1].text);
}

function leavingOf(s: Statement, inLoop: boolean): Leaving {
  const u = unitsOf(s.tokens);
  switch (s.kind) {
    case 'Return': return 'routine';
    case 'Exit': return u.length > 1 ? null : inLoop ? 'loop' : 'routine';
    case 'Continue': return inLoop ? 'loop' : null;
    case 'Stop': case 'LeaveProgram': case 'LeaveToTransaction': case 'LeaveToScreen': case 'LeaveScreen': case 'LeaveListProcessing': case 'RaiseShortdump':
      return 'program';
    case 'RaiseException': return u[1] === 'RESUMABLE' ? null : 'program';
    case 'Raise': return 'program';
    case 'Message': return messageLeaves(s) ? 'program' : null;
    case 'Submit': return u.includes('RETURN') || u.includes('JOB') ? null : 'program';
    default: return null;
  }
}

class Flow {
  readonly dead: Array<DeadCause | null>;

  constructor(
    private readonly list: readonly Statement[],
    private readonly tree: BlockTree,
    private readonly conditions: Conditions,
    private readonly performed: ReadonlyMap<number, number>,
    /** Routines (block ids) that never give control back to their caller. */
    private readonly noReturn: ReadonlySet<number>,
  ) {
    this.dead = new Array(list.length).fill(null);
  }

  /** Every routine, once `noReturn` is complete. */
  readAll(): this {
    for (const b of this.tree.blocks) if (['form', 'method', 'function', 'module', 'event', 'program', 'enhancement'].includes(b.kind)) this.neverReturns(b);
    return this;
  }

  /** Walks a routine; true when no way through it gives control back to its caller. */
  neverReturns(b: Block): boolean {
    const ctx = { returns: false, loop: false };
    const ends = this.walk(b.branches[0]?.children ?? [], ctx, b.kind === 'program');
    return !!ends && !ctx.returns;
  }

  private kill(node: BlockNode, cause: DeadCause): void {
    const [from, to] = node.type === 'statement' ? [node.index, node.index] : [node.block.first, node.block.last];
    for (let i = from; i <= to; i++) {
      // A declaration holds wherever it stands: ABAP reads it at compile time.
      if (this.list[i].context === 'abap' && kindInfo(this.list[i].kind).effect === 'declaration') continue;
      this.dead[i] ??= cause;
    }
  }

  private after(i: number): DeadCause {
    return { kind: 'after', statement: i, row: this.list[i].start.row };
  }

  /** Walk siblings in order; null when the flow can come out at the end, else what keeps it from doing so. */
  private walk(children: readonly BlockNode[], ctx: { returns: boolean; loop: boolean }, topLevel = false): DeadCause | null {
    let cause: DeadCause | null = null;
    for (const node of children) {
      const routine = node.type === 'block' && ROUTINES.has(node.block.kind);
      // A routine or an event block is code of its own; behind it, program-level statements start afresh.
      if (routine && (topLevel || !cause)) { cause = null; continue; }
      if (cause) { this.kill(node, cause); continue; }
      cause = node.type === 'statement' ? this.statement(node.index, ctx) : this.block(node.block, ctx);
    }
    return cause;
  }

  /** The cause a statement puts on what follows it, or null when the flow goes on. */
  private statement(i: number, ctx: { returns: boolean; loop: boolean }): DeadCause | null {
    const s = this.list[i];
    if (s.context !== 'abap') return null;
    if (s.kind === 'Check') {
      if (!ctx.loop) ctx.returns = true;
      const d = this.conditions.decide(s.tokens.slice(1), i);
      return d && !d.always ? { kind: 'gate', statement: i, row: s.start.row, ...d } : null;
    }
    const callee = this.performed.get(i);
    if (callee !== undefined && this.noReturn.has(callee)) return this.after(i);
    const leaving = leavingOf(s, ctx.loop);
    if (leaving === 'routine') ctx.returns = true;
    return leaving ? this.after(i) : null;
  }

  private block(b: Block, ctx: { returns: boolean; loop: boolean }): DeadCause | null {
    if (b.kind === 'if' || b.kind === 'case') return this.decision(b, ctx);
    if (LOOPS.has(b.kind)) {
      const head = b.opener !== null ? this.list[b.opener] : null;
      const d = head?.kind === 'While' ? this.conditions.decide(head.tokens.slice(1), head.index) : null;
      const inner = { returns: false, loop: true };
      if (d && !d.always) for (const c of b.branches[0].children) this.kill(c, { kind: 'gate', statement: head!.index, row: head!.start.row, ...d });
      else for (const br of b.branches) this.walk(br.children, inner);
      if (inner.returns) ctx.returns = true;
      return null;
    }
    if (b.kind === 'try') {
      const ends = b.branches.map((br) => ({ cause: this.walk(br.children, ctx), cleanup: br.head !== null && this.list[br.head].kind === 'Cleanup' })).filter((x) => !x.cleanup);
      return ends.every((x) => x.cause) ? ends[0]?.cause ?? null : null;
    }
    // AT … ENDAT, ON CHANGE OF, an enhancement, a test seam, CATCH SYSTEM-EXCEPTIONS: the flow may go on behind it.
    for (const br of b.branches) this.walk(br.children, ctx);
    return null;
  }

  private decision(b: Block, ctx: { returns: boolean; loop: boolean }): DeadCause | null {
    let comes = false;
    let taken: DeadCause | null = null;
    let ends: DeadCause | null = null;
    const selector = b.kind === 'case' && b.opener !== null ? this.list[b.opener].tokens.slice(1) : [];
    for (const br of b.branches) {
      const head = br.head !== null ? this.list[br.head] : null;
      if (!head || head.kind === 'Case') continue;
      const cause = (d: { always: boolean; constants: string[] }): DeadCause => ({ kind: 'gate', statement: head.index, row: head.start.row, ...d });
      if (taken) { for (const c of br.children) this.kill(c, taken); continue; }
      const others = head.kind === 'Else' || (head.kind === 'When' && unitsOf(head.tokens)[1] === 'OTHERS');
      const d = others ? { always: true, constants: [] }
        : head.kind === 'When' ? this.conditions.decideWhen(selector, head.tokens.slice(1), head.index)
          : this.conditions.decide(head.tokens.slice(1), head.index);
      if (d && !d.always) { for (const c of br.children) this.kill(c, cause(d)); continue; }
      const end = this.walk(br.children, ctx);
      if (end) ends = end; else comes = true;
      if (d?.always) taken = cause(d);
    }
    if (!taken || comes) return null;
    // Every arm the flow can take leaves; the message names the gate where a constant decided it.
    return taken.constants?.length ? taken : ends;
  }
}

/**
 * The FORMs (block ids) that never give control back, through any number of FORMs that perform them: a FORM is read
 * again whenever one it performs joins the set.
 */
function formsWithoutReturn(list: readonly Statement[], tree: BlockTree, conditions: Conditions, performed: ReadonlyMap<number, number>): Set<number> {
  const out = new Set<number>();
  const flow = new Flow(list, tree, conditions, performed, out);
  const callers = new Map<number, Set<Block>>();
  for (const [statement, callee] of performed) {
    let b: Block | null = tree.blocks[tree.owner[statement]] ?? null;
    while (b && b.kind !== 'form') b = b.parent;
    if (b) (callers.get(callee) ?? callers.set(callee, new Set()).get(callee)!).add(b);
  }
  let waiting = new Set(tree.blocks.filter((b) => b.kind === 'form').reverse());
  while (waiting.size) {
    const next = new Set<Block>();
    for (const b of waiting) {
      waiting.delete(b);
      if (out.has(b.id) || !flow.neverReturns(b)) continue;
      out.add(b.id);
      for (const caller of callers.get(b.id) ?? []) if (!out.has(caller.id) && !waiting.has(caller)) next.add(caller);
    }
    waiting = next;
  }
  return out;
}

/* ------------------------------------------------------------------ *
 *  Between routines
 * ------------------------------------------------------------------ */

/** The names a dynamic `PERFORM (f)` can mean, or null for any. */
function possibleNames(ctx: ValueContext, s: Statement): ((name: string) => boolean) | null {
  const u = unitsOf(s.tokens);
  const name = u[2] ?? '';
  if (!/^[A-Z_][\w/]*$/.test(name)) return null;
  const answer = valueAt(ctx, name, s.index);
  if (answer.name) return (n) => n === answer.name;
  const patterns: RegExp[] = (answer.candidates ?? []).map((c) => new RegExp(`^${escaped(c)}$`));
  const rows = new Set(answer.provenance.filter((p) => p.value === null).map((p) => p.row));
  if (!answer.provenance.length) return null;
  for (const w of ctx.list) {
    if (!rows.has(w.start.row) && !w.tokens.some((t) => rows.has(t.row) && t.text.toUpperCase() === name)) continue;
    if (w.index === s.index || w.context !== 'abap' || !unitsOf(w.tokens).includes(name)) continue;
    const p = writtenPattern(ctx, w, name);
    if (p === 'read') continue;
    if (!p) return null;
    patterns.push(p);
  }
  return patterns.length ? (n) => patterns.some((p) => p.test(n)) : null;
}

const escaped = (x: string) => x.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');

/** What `s` puts into `name`: a pattern of the text as far as it is written, `read` when it only reads it, else null. */
function writtenPattern(ctx: ValueContext, s: Statement, name: string): RegExp | 'read' | null {
  const u = unitsOf(s.tokens);
  const parts = (tokens: readonly Token[]): string => {
    let out = '';
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.text === '&&') continue;
      if (t.kind === 'textLiteral' || t.kind === 'stringLiteral') out += escaped(literalText(t).toUpperCase().trimEnd());
      else if (t.kind === 'template') out += escaped(t.text.slice(1, -1).toUpperCase());
      else if (t.kind === 'templateBegin') out += `${escaped(t.text.slice(1, -1).toUpperCase())}.*`;
      else if (t.kind === 'templateMiddle') out += `${escaped(t.text.slice(1, -1).toUpperCase())}.*`;
      else if (t.kind === 'templateEnd') out += escaped(t.text.slice(1, -1).toUpperCase());
      else {
        const v = t.kind === 'word' && !['-', '->', '=>', '+'].includes(tokens[i + 1]?.text ?? '') && !['-', '->', '=>'].includes(tokens[i - 1]?.text ?? '') ? valueAt(ctx, t.text.toUpperCase(), s.index).name : null;
        out += v ? escaped(v) : '.*';
      }
    }
    return out;
  };
  const pattern = (tokens: readonly Token[]) => {
    const p = parts(tokens);
    return /[^.*]/.test(p) ? new RegExp(`^${p}$`) : null;
  };
  if (s.kind === 'Assignment' && u[0] === name && u[1] === '=') return pattern(s.tokens.slice(2));
  if (s.kind === 'Concatenate') {
    const into = s.tokens.findIndex((t) => t.text.toUpperCase() === 'INTO');
    if (into > 0 && s.tokens[into + 1]?.text.toUpperCase() !== name) return 'read';
    return into > 0 && !u.includes('SEPARATED') ? pattern(s.tokens.slice(1, into)) : null;
  }
  // These read it and put nothing in; `CLEAR` leaves it blank, the name of no FORM.
  return ['Perform', 'Clear', 'If', 'ElseIf', 'Check', 'Case', 'Write', 'Data', 'Translate'].includes(s.kind) && !(s.kind === 'Perform' && u.lastIndexOf(name) > 3)
    && !(s.kind === 'Translate' && !u.includes('UPPER')) ? 'read' : null;
}

/**
 * The method names some call writes without the graph saying which method it is: a later link of a chain
 * (`get( )->find( )`), an abstract method called by its own class, a receiver of an unknown type.
 */
function openMethodNames(list: readonly Statement[], m: ClassModel, table: SymbolTable): Set<string> {
  const out = new Set<string>();
  for (const s of list) {
    if (s.context === 'native') continue;
    const t = s.tokens;
    const resolved = new Set<number>();
    if (s.context === 'abap') {
      for (const call of methodCalls(s, { interfaceQualified: true })) {
        if (resolveMethodCall(m, table, call, s.index, table.classAt[s.index] ?? '').targets.length) resolved.add(call.token);
        else out.add(call.name.replace(/^.*~/, ''));
      }
    }
    for (let i = 0; i < t.length; i++) {
      if (t[i].kind !== 'word' || resolved.has(i)) continue;
      const called = t[i + 1]?.text === '(' && !t[i + 1].spaceBefore;
      const last = s.kind === 'CallMethod' && ['->', '=>', '~'].includes(t[i - 1]?.text ?? '');
      if (called || last || s.context === 'macro') out.add(t[i].text.toUpperCase());
    }
    const u = s.context === 'abap' ? unitsOf(t) : [];
    const task = u.indexOf('CALLING');
    // `CALLING m ON END OF TASK`: the runtime calls the method by its name.
    if (task > 0) out.add((u[task + 1] ?? '').replace(/^.*[-=~]>?/, ''));
  }
  return out;
}

/**
 * Does the source run anything by itself — an event block, a function module, a dialog module, a global class, a
 * program head or a statement at program level? An include with local classes only does not: the program around it calls them.
 */
function runsItself(graph: CallGraph, list: readonly Statement[], tree: BlockTree, m: ClassModel): boolean {
  if (graph.routines.some((r) => r.kind === 'event' || r.kind === 'function' || r.kind === 'module')) return true;
  if ([...m.classes.values()].some((t) => t.isGlobal)) return true;
  return list.some((s) => s.context === 'abap' && (['Report', 'Program', 'FunctionPool'].includes(s.kind)
    || (tree.owner[s.index] === tree.root.id && !['declaration', 'structure', 'ui'].includes(kindInfo(s.kind).effect) && s.kind !== 'Unknown')));
}

/** May a method be called by something the source does not hold? */
function methodFromOutside(list: readonly Statement[], m: ClassModel, d: CallGraph['declarations'], key: string): boolean {
  const hit = /^METHOD (.*?)=>(.+)$/.exec(key);
  const t = hit ? m.classes.get(hit[1]) : undefined;
  if (!hit || !t) return true;
  const name = hit[2];
  // The marker interface of a BAdI implementation: the enhancement framework calls its methods.
  if (t.interfaces.some((i) => i.name === 'IF_BADI_INTERFACE') && !t.methods.some((x) => x.name === name && x.visibility === 'private')) return true;
  if (name.includes('~')) return t.isGlobal || !m.interfaces.has(name.split('~')[0]);
  const own = t.methods.find((x) => x.name === name);
  const decl = methodDeclarationOf(m, key);
  // A redefinition whose declaration the source does not hold: a class outside runs it.
  if (!own || !decl) return true;
  if (decl.handles || decl.isForTesting || decl.isConstructor || decl.isClassConstructor) return true;
  // `METHODS m FOR VALIDATE ON SAVE …`, `FOR MODIFY …`: the RAP runtime calls it.
  const u = unitsOf(list[own.statement]?.tokens ?? []);
  if (u[u.indexOf(name) + 1] === 'FOR') return true;
  if (!t.isGlobal) return false;
  return own.visibility !== 'private' || t.friends.length > 0 || t.globalFriends || d.localFriends.some((f) => f.name === t.name);
}

/** What a run of the source reaches. */
export function reach(list: readonly Statement[], tree: BlockTree, options: ReachOptions = {}): Reach {
  const nothing: Reach = { dead: new Array(list.length).fill(null), unreached: [], openPerform: false };
  if (tree.diagnostics.some((d) => d.code === 'unclosed-block' || d.code === 'unexpected-closer' || d.code === 'unexpected-middle')) return nothing;
  const graph = callGraph(list, tree, { chains: true, limit: { candidates: CANDIDATES_READ, cut: new Set() } });
  const conditions = new Conditions(list, graph.symbols);
  const blockOf = new Map(graph.routines.map((r) => [r.key, r.block]));
  const performed = new Map<number, number>();
  for (const e of graph.edges) if (e.kind === 'perform' && e.how === 'static' && e.to) performed.set(e.statement, blockOf.get(e.to)!);
  const flow = new Flow(list, tree, conditions, performed, formsWithoutReturn(list, tree, conditions, performed)).readAll();
  const { unreached, openPerform } = routinesUnreached(list, tree, graph, flow.dead, options);
  return { dead: flow.dead, unreached, openPerform };
}

/** The macro each statement of a DEFINE stands in, and the macros a statement of the program uses, directly or in another. */
function macrosUsed(list: readonly Statement[], tree: BlockTree): { inside: Map<number, string>; used: Set<string> } {
  const inside = new Map<number, string>();
  const names = new Set<string>();
  for (const b of tree.blocks) if (b.kind === 'define' && b.name) {
    names.add(b.name);
    for (let i = (b.opener ?? b.first) + 1; i <= b.last; i++) if (list[i]?.context === 'macro') inside.set(i, b.name);
  }
  const used = new Set<string>();
  const nested = new Map<string, string[]>();
  for (const s of names.size ? list : []) {
    const name = s.tokens[0]?.text.toUpperCase() ?? '';
    if (!names.has(name)) continue;
    const of = s.context === 'macro' ? inside.get(s.index) : undefined;
    if (of === undefined) used.add(name);
    else (nested.get(of) ?? nested.set(of, []).get(of)!).push(name);
  }
  for (const m of used) for (const n of nested.get(m) ?? []) used.add(n);
  return { inside, used };
}

function routinesUnreached(
  list: readonly Statement[], tree: BlockTree, graph: CallGraph, dead: ReadonlyArray<DeadCause | null>, options: ReachOptions,
): { unreached: UnreachedRoutine[]; openPerform: boolean } {
  const m = classModel(graph.declarations);
  const judged = graph.routines.filter((r) => r.kind === 'form' || r.kind === 'method');
  const forms = new Map(judged.filter((r) => r.kind === 'form').map((r) => [r.name, r.key]));
  const keyOfBlock = new Map(graph.routines.map((r) => [r.block, r.key]));
  const routineAt = (i: number): string => {
    for (let b: Block | null = tree.blocks[tree.owner[i]] ?? null; b; b = b.parent) { const k = keyOfBlock.get(b.id); if (k) return k; }
    return 'PROGRAM';
  };
  const calls: Array<{ from: string; to: string; statement: number }> = [];
  for (const e of graph.edges) if (e.to && list[e.statement].context !== 'macro') calls.push({ from: e.from, to: e.to, statement: e.statement });

  // Calls the graph leaves open or does not see: names held as values, dynamic and cross-program PERFORMs, macros.
  const { inside: macroAt, used: macros } = macrosUsed(list, tree);
  const programName = unitsOf(list.find((s) => s.kind === 'Report' || s.kind === 'Program' || s.kind === 'FunctionPool')?.tokens ?? [])[1] ?? null;
  let context: ValueContext | null = null;
  let openPerform = false;
  for (const s of forms.size ? list : []) {
    const from = routineAt(s.index);
    const to = (name: string) => { const k = forms.get(name); if (k) calls.push({ from, to: k, statement: s.index }); };
    // A FORM a macro names is called where the macro is: by the routines that use it, or by another macro.
    if (s.context === 'macro') {
      const inside = `MACRO ${macroAt.get(s.index) ?? ''}`;
      if (!macros.has(inside.slice(6))) continue;
      const add = (key: string) => calls.push({ from: inside, to: key, statement: s.index });
      for (const t of s.tokens) { const k = forms.get(t.text.toUpperCase()); if (k) add(k); }
      const nested = s.tokens[0]?.text.toUpperCase() ?? '';
      if (macros.has(nested)) add(`MACRO ${nested}`);
      continue;
    }
    if (s.context !== 'abap') continue;
    if (macros.has(s.tokens[0]?.text.toUpperCase() ?? '')) calls.push({ from, to: `MACRO ${s.tokens[0].text.toUpperCase()}`, statement: s.index });
    for (const t of s.tokens) if (t.kind === 'textLiteral' || t.kind === 'stringLiteral') to(literalText(t).trim().toUpperCase());
    const u = unitsOf(s.tokens);
    const task = u.indexOf('PERFORMING');
    if (task > 0) to(u[task + 1] ?? '');
    if (s.kind !== 'Perform') continue;
    const pi = u.indexOf('PROGRAM');
    const target = pi > 0 ? (u[pi + 1] === '(' ? null : u[pi + 1] ?? null) : u[1] !== '(' && u[2] === '(' && !s.tokens[2]?.spaceBefore ? u[3] ?? null : programName ?? '';
    context ??= valueContext(list, tree, new Set(), graph.symbols);
    const named = target ?? valueAt(context, u[pi + 2] ?? '', s.index).name;
    // Another program's FORM: its name is written, or a variable holds it on every path.
    if (named !== null && named !== programName && named !== '' && !/^SY-/.test(named) && !/^['`]/.test(named)) continue;
    if (u[1] !== '(') { to(u[1] ?? ''); continue; }
    const can = possibleNames(context, s);
    if (!can) openPerform = true;
    for (const name of forms.keys()) if (!can || can(name)) to(name);
  }

  const methods = judged.some((r) => r.kind === 'method');
  const openNames = methods ? openMethodNames(list, m, graph.symbols) : new Set<string>();
  // A method whose name stands in a variable (`CALL METHOD lo->(name)`) may be any.
  const anyMethod = methods && methodSites(list, m, graph.symbols).anyOpen;
  const called = new Set(calls.map((c) => c.to));
  const judgedKeys = new Set(judged.map((r) => r.key));
  const isEntry = (key: string): boolean => {
    if (!judgedKeys.has(key)) return true;
    if (key.startsWith('FORM ')) {
      const outside = options.outsideForms ?? 'none';
      return outside === 'any' || !!options.entryForms?.has(key.slice(5)) || (outside === 'uncalled' && !called.has(key));
    }
    const name = key.slice(key.indexOf('=>') + 2);
    return anyMethod || openNames.has(name.replace(/^.*~/, '')) || methodFromOutside(list, m, graph.declarations, key);
  };
  const next = new Map<string, string[]>();
  for (const c of calls) if (!dead[c.statement]) (next.get(c.from) ?? next.set(c.from, []).get(c.from)!).push(c.to);
  const seen = new Set(graph.routines.map((r) => r.key).filter(isEntry));
  const queue = [...seen];
  const follow = () => { while (queue.length) for (const n of next.get(queue.shift()!) ?? []) if (!seen.has(n)) { seen.add(n); queue.push(n); } };
  follow();
  // What the rest of the program enters: a routine nothing here calls, or that only routines call which it calls itself.
  // One whose call stands in unreached code is not entered that way: the source says where it is called.
  const formsOffered = options.outsideForms === 'uncalled';
  const methodsOffered = options.outsideForms === 'any' || !runsItself(graph, list, tree, m);
  const hidden = (key: string) => {
    const [, cls, name] = /^METHOD (.*?)=>(.+)$/.exec(key) ?? [];
    return m.classes.get(cls)?.methods.find((x) => x.name === name)?.visibility === 'private';
  };
  const waiting = judged.map((r) => r.key).filter((k) => !seen.has(k) && (k.startsWith('FORM ') ? formsOffered : methodsOffered && !hidden(k)));
  const reaches = (from: string): Set<string> => {
    const out = new Set<string>();
    const todo = [from];
    while (todo.length) for (const n of next.get(todo.pop()!) ?? []) if (!out.has(n)) { out.add(n); todo.push(n); }
    return out;
  };
  for (const key of waiting) {
    if (seen.has(key)) continue;
    const callers = calls.filter((c) => c.to === key && c.from !== key);
    if (callers.some((c) => dead[c.statement])) continue;
    const below = reaches(key);
    if (callers.every((c) => below.has(c.from))) { seen.add(key); queue.push(key); follow(); }
  }

  const unreached: UnreachedRoutine[] = [];
  for (const r of judged) {
    if (seen.has(r.key)) continue;
    const b = tree.blocks[r.block];
    // A call in dead code of a routine that runs, or in a routine that is locked itself, is why it is dead.
    const lock = calls.filter((c) => c.to === r.key && c.from !== r.key).sort((a, z) => a.statement - z.statement)[0];
    unreached.push({
      key: r.key, kind: r.kind as 'form' | 'method', name: r.key.slice(r.kind === 'form' ? 5 : 7),
      first: b.first, last: b.last, rowStart: b.start.row, rowEnd: b.end.row,
      ...(lock ? { lockedBy: { statement: lock.statement, row: list[lock.statement].start.row, cause: dead[lock.statement] } } : {}),
    });
  }
  return { unreached, openPerform };
}
