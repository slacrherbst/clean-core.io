/**
 * Engine 4, L4: which texts can a name hold here — the companion of `values.ts` for a text that is built, not written
 * as one literal (`CONCATENATE 'DELETE FROM ' lv_t INTO lv_sql`, `lv_from = |{ lv_tab } AS p|`, `a && b`).
 *
 * `valueAt` answers with one proven value or stays open. A dynamic `FROM` clause and the SQL text of an ADBC call are
 * mostly neither: the table name is a literal and only the comparison values behind it are open. So the answer here is
 * the list of texts the writes that reach the use can build, with `OPEN` where the source does not say what stands
 * there. A reader takes from it only what is written out.
 *
 * Which writes reach the use: going back from it, every write of the name in the same scope, up to the first one every
 * path passes (it stands in the same processing unit and in no branch or loop the use is not in). A write only a loop
 * around both can bring back counts too. A name of the whole program that no such write closes has every write of the
 * source as its candidates. A change the reading cannot see into (`CHANGING lv_sql`, `INTO lv_sql`) is one `OPEN`.
 *
 * Pure (ADR-125): imports only within `lib/engine4/`.
 */
import type { Block, BlockTree } from './blocks';
import type { Statement } from './statements';
import { lookup, scopeKey } from './symbols';
import type { Token } from './tokens';
import { valueAt, type ValueAnswer, type ValueContext } from './values';

/** Stands in a text for a part the source leaves open. */
export const OPEN = '\u0001';

/** More texts than this are no answer: the name is open. */
const MOST = 12;
const DEEPEST = 5;

const LOOPS = new Set(['loop', 'do', 'while', 'select', 'provide']);
const up = (t: Token | undefined): string => (t?.text ?? '').toUpperCase();

interface Write { statement: number; texts: (depth: number) => readonly string[] }

/** Every combination of the parts, joined; one `OPEN` when there are too many. */
function joined(parts: ReadonlyArray<readonly string[]>, separator = ''): string[] {
  let out = [''];
  for (const [i, part] of parts.entries()) {
    out = out.flatMap((head) => part.map((p) => (i ? head + separator + p : p)));
    if (out.length > MOST) return [OPEN];
  }
  return [...new Set(out)];
}

const unquoted = (t: Token): string => {
  const q = t.text[0];
  return t.text.slice(1, t.text.endsWith(q) && t.text.length > 1 ? -1 : undefined).split(q + q).join(q);
};

/** A name with its `-component`s from token `i`: the name and the index behind it. */
function nameFrom(t: readonly Token[], i: number): { name: string; next: number } {
  let name = up(t[i]);
  let k = i + 1;
  while (t[k]?.text === '-' && !t[k].spaceBefore && t[k + 1]?.kind === 'word' && !t[k + 1].spaceBefore) { name += `-${up(t[k + 1])}`; k += 2; }
  return { name, next: k };
}

/** The texts of one operand from token `i` on: a literal, a template or a plain name; null for anything else. */
function operand(c: ValueContext, t: readonly Token[], i: number, at: number, depth: number): { texts: readonly string[]; next: number } | null {
  const first = t[i];
  if (!first) return null;
  if (first.kind === 'textLiteral' || first.kind === 'stringLiteral') return { texts: [unquoted(first)], next: i + 1 };
  if (first.kind === 'template') return { texts: [first.text.slice(1, -1)], next: i + 1 };
  if (first.kind === 'templateBegin') {
    const parts: Array<readonly string[]> = [[first.text.slice(1, -1)]];
    let k = i + 1;
    let from = k;
    let nested = 0;
    for (; k < t.length; k++) {
      if (t[k].kind === 'templateBegin') nested += 1;
      const ends = t[k].kind === 'templateEnd';
      if (ends && nested) { nested -= 1; continue; }
      if (nested || (!ends && t[k].kind !== 'templateMiddle')) continue;
      const inner = nameFrom(t, from);
      parts.push(t[from]?.kind === 'word' && inner.next === k ? textsAt(c, inner.name, at, depth + 1) : [OPEN]);
      parts.push([t[k].text.slice(1, -1)]);
      from = k + 1;
      if (ends) return { texts: joined(parts), next: k + 1 };
    }
    return null;
  }
  if (first.kind !== 'word') return null;
  const { name, next } = nameFrom(t, i);
  // A call, an offset, an attribute access: not a plain name.
  if (t[next] && !t[next].spaceBefore && t[next].text !== '.' && t[next].text !== ')') return null;
  return { texts: textsAt(c, name, at, depth + 1), next };
}

/** The texts of `a && b & c` over the tokens `[from, to)`; one `OPEN` where it is not such a chain. */
export function expressionTexts(c: ValueContext, t: readonly Token[], from: number, to: number, at: number, depth = 0): string[] {
  const parts: Array<readonly string[]> = [];
  const own = t.slice(0, to);
  for (let i = from; i < to;) {
    const o = operand(c, own, i, at, depth);
    if (!o) return parts.length ? joined([...parts, [OPEN]]) : [OPEN];
    parts.push(o.texts);
    if (o.next < to && own[o.next].text !== '&&' && own[o.next].text !== '&') return joined([...parts, [OPEN]]);
    i = o.next + 1;
  }
  return parts.length ? joined(parts) : [OPEN];
}

/** What statement `s` puts into `name`, or null when it does not name it (or only declares it). */
function writeIn(c: ValueContext, s: Statement, name: string): Write | null {
  const t = s.tokens;
  const mentioned = t.some((x, i) => x.kind === 'word' && up(x) === name.split('-')[0] && nameFrom(t, i).name === name);
  if (!mentioned) return null;
  const write = (texts: Write['texts']): Write => ({ statement: s.index, texts });
  if (s.kind === 'Assignment') {
    const inline = (up(t[0]) === 'DATA' || up(t[0]) === 'FINAL') && t[1]?.text === '(';
    const target = nameFrom(t, inline ? 2 : 0);
    const eq = inline ? target.next + 1 : target.next;
    // Read on the right: no write.
    if (target.name !== name) return null;
    return write(t[eq]?.text === '=' ? (depth) => expressionTexts(c, t, eq + 1, t.length, s.index, depth) : () => [OPEN]);
  }
  if (s.kind === 'Move') {
    const to = t.findIndex((x) => up(x) === 'TO');
    if (to > 0 && nameFrom(t, to + 1).name === name) return write((depth) => expressionTexts(c, t, 1, to, s.index, depth));
    return null;
  }
  if (s.kind === 'Concatenate') {
    const into = t.findIndex((x) => x.kind === 'word' && up(x) === 'INTO');
    if (into < 0 || up(t[1]) === 'LINES' || nameFrom(t, into + 1).name !== name) return null;
    return write((depth) => {
      const parts: Array<readonly string[]> = [];
      for (let i = 1; i < into;) {
        const o = operand(c, t.slice(0, into), i, s.index, depth);
        if (!o) return joined([...parts, [OPEN]]);
        parts.push(o.texts);
        i = o.next;
      }
      const by = t.findIndex((x, i) => i > into && up(x) === 'SEPARATED');
      return joined(parts, by < 0 ? '' : up(t[by + 2]) === 'SPACE' ? ' ' : /Literal$/.test(t[by + 2]?.kind ?? '') ? unquoted(t[by + 2]) : OPEN);
    });
  }
  if (READING.has(s.kind)) return null;
  // A SELECT names the text it is built from outside its INTO clause.
  if ((s.kind === 'Select' || s.kind === 'SelectLoop') && !t.some((x, i) => i > 0 && up(x) === name && ['INTO', 'TABLE', 'OF'].includes(up(t[i - 1])))) return null;
  // `CHANGING lv_sql`, `INTO lv_sql`, `CLEAR lv_sql`, a call it is passed to.
  if (['Data', 'Statics', 'ClassData', 'Constants', 'Parameters', 'Form', 'Methods', 'ClassMethods', 'Types'].includes(s.kind)) return null;
  if (s.kind === 'Clear') return write(() => ['']);
  return write(() => [OPEN]);
}

/** Statements that read the names they mention; CONDENSE only takes blanks out. */
const READING = new Set(['If', 'ElseIf', 'Case', 'When', 'Check', 'Write', 'Message', 'While', 'MethodCall', 'Condense']);

const branchesAround = (tree: BlockTree, i: number): string[] => {
  const out: string[] = [];
  for (let b: Block | null = tree.blocks[tree.owner[i]] ?? null; b; b = b.parent) out.push(`${b.id}:${b.branches.findIndex((br) => br.first <= i && i <= br.last)}`);
  return out;
};

/** Does every path to `at` pass `w`? It stands in no branch and no loop `at` is not in. */
function passes(tree: BlockTree, w: number, at: number): boolean {
  const around = new Set(branchesAround(tree, at));
  for (let b: Block | null = tree.blocks[tree.owner[w]] ?? null; b; b = b.parent) {
    const branch = b.branches.findIndex((br) => br.first <= w && w <= br.last);
    if (!around.has(`${b.id}:${branch}`)) return false;
  }
  return true;
}

/** Data objects that start blank and are written by this source only; a selection field or a work area is not. */
const STARTS_BLANK = new Set(['data', 'statics', 'inline', 'attribute', 'constant']);

/** A FORM parameter every call of the source passes a literal or a closed name: those values. */
function fromCallers(c: ValueContext, answer: ValueAnswer, at: number): readonly string[] {
  const form = c.routineOf[at]?.name ?? '';
  const seen = answer.provenance.length > 0 && answer.provenance.every((p) => p.value !== null);
  return seen && !c.openPerforms.has('*') && !c.openPerforms.has(form) ? answer.candidates ?? [OPEN] : [OPEN];
}

/** What a context was asked before: the statements that name a word, and the writes of a name in its scope. */
const asked = new WeakMap<ValueContext, { words: Map<string, number[]>; writes: Map<string, Write[]> }>();

/** The writes of `name` in `scope`, in source order — read once per name and scope, over the statements that name it. */
function writesOf(c: ValueContext, name: string, base: string, scope: string): Write[] {
  let memo = asked.get(c);
  if (!memo) {
    const words = new Map<string, number[]>();
    c.list.forEach((s, i) => {
      for (const word of new Set(s.tokens.filter((t) => t.kind === 'word').map(up))) {
        const list = words.get(word);
        if (list) list.push(i);
        else words.set(word, [i]);
      }
    });
    asked.set(c, (memo = { words, writes: new Map() }));
  }
  const key = `${name} ${scope}`;
  const known = memo.writes.get(key);
  if (known) return known;
  const out: Write[] = [];
  for (const i of memo.words.get(base) ?? []) {
    const s = c.list[i];
    if (s.context === 'native' || scopeKey(c.symbols, base, s.index) !== scope) continue;
    const w = writeIn(c, s, name);
    if (w) out.push(w);
  }
  memo.writes.set(key, out);
  return out;
}

/** The texts `name` (upper-cased) can hold at statement `at`. */
export function textsAt(c: ValueContext, name: string, at: number, depth = 0): readonly string[] {
  if (depth > DEEPEST) return [OPEN];
  const plain = valueAt(c, name, at);
  if (plain.name !== null) return [plain.name];
  const base = name.split('-')[0];
  const scope = scopeKey(c.symbols, base, at);
  const kind = lookup(c.symbols, base, at)?.kind;
  if (kind === 'formParameter') return fromCallers(c, plain, at);
  if (kind === 'methodParameter' || kind === 'functionParameter') return [OPEN];
  const inScope = writesOf(c, name, base, scope).filter((w) => w.statement !== at);
  if (!inScope.length) return [OPEN];
  const unit = c.unitOf[at];
  const before = inScope.filter((w) => w.statement < at && c.unitOf[w.statement] === unit);
  const reaching: Write[] = [];
  let closed = false;
  for (let i = before.length - 1; i >= 0 && !closed; i--) {
    reaching.push(before[i]);
    closed = passes(c.tree, before[i].statement, at);
  }
  const from = closed ? reaching[reaching.length - 1].statement : -1;
  // What a loop around the use, but not around the write that closes the search, brings back.
  for (let b: Block | null = c.tree.blocks[c.tree.owner[at]] ?? null; b; b = b.parent) {
    if (!LOOPS.has(b.kind) || (closed && b.first <= from)) continue;
    const { first, last } = b;
    for (const w of inScope) if (w.statement > at && w.statement >= first && w.statement <= last && !reaching.includes(w)) reaching.push(w);
  }
  const candidates = closed ? reaching : scope.startsWith('routine:') ? reaching : inScope;
  const out = new Set<string>(closed || STARTS_BLANK.has(kind ?? '') ? [] : [OPEN]);
  for (const w of candidates) {
    for (const text of w.texts(depth)) out.add(text);
    if (out.size > MOST) return [OPEN];
  }
  out.delete('');
  return out.size ? [...out] : [OPEN];
}
