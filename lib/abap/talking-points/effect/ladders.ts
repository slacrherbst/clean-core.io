import type { Block, Branch } from '../../../engine4/blocks';
import type { TalkingPoint } from '../types';
import { conditionOf, conjuncts, disjuncts, keyOf, meet, rest, spansOf, subjectOf, type Condition, type Span, type Test } from './conditions';
import { body, declarationOf, literalOf, numberOf, programOf, type Line, type Program, type Unit } from './program';
import { range, testWords, upper, value, word } from './words';

/**
 * A step of a ladder that no case can reach, and a value that belongs to two steps of it.
 *
 * Proof: `IF … ELSEIF …` stops at the first condition that is true. The values the earlier steps take are known where
 * each of them tests the same field against a number the source states; when nothing of a later step's own range is
 * left, no value gets there. Between two tests of one ladder nothing is assigned, so the field is the same in all.
 */
interface Step { branch: Branch; head: Line; condition: Condition }

interface Limit { row: number; name: string; proposed: string }

/** Numbers through an input's proposal as well: `x > p_slow … ELSEIF x > p_dead` with 180 and 365 on the screen. */
function limits(p: Program): { value: (u: readonly Unit[], at: number) => number | null; used: Limit[] } {
  const used: Limit[] = [];
  const proposal = (name: string): number | null => {
    const d = p.table.symbols.find((s) => s.kind === 'parameter' && s.name === name);
    const units = d ? p.lines[d.statement].units : [];
    const at = units.findIndex((x) => x.up === 'DEFAULT');
    const lit = at > 0 ? literalOf(p, units[at + 1], d!.statement) : null;
    const n = numberOf(lit);
    if (d && n !== null) used.push({ row: p.lines[d.statement].row, name, proposed: lit as string });
    return n;
  };
  const one = (x: Unit, at: number): number | null => numberOf(literalOf(p, x, at)) ?? (x.kind === 'name' && !x.part && !x.call ? proposal(x.up) : null);
  return {
    used,
    value: (u, at) => {
      if (u.length === 1) return one(u[0], at);
      if (u.length !== 3 || !['*', '/'].includes(u[1].up)) return null;
      const [a, b] = [one(u[0], at), one(u[2], at)];
      return a === null || b === null || !b ? null : u[1].up === '*' ? a * b : a / b;
    },
  };
}

function stepsOf(p: Program, b: Block): Step[] {
  return b.branches.filter((x) => x.head !== null && ['If', 'ElseIf'].includes(p.lines[x.head].kind) && !p.lines[x.head].dead)
    .map((branch) => ({ branch, head: p.lines[branch.head as number], condition: conditionOf(p.lines[branch.head as number].units.slice(1)) }));
}

const pure = (u: readonly Unit[]): boolean => u.length > 0 && !u.some((x) => x.call) && u.some((x) => x.kind === 'name');

export function branchesCaughtBefore(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (b.kind !== 'if' || b.branches.length < 2 || b.opener === null || p.lines[b.opener].dead) continue;
    const steps = stepsOf(p, b);
    const { value: number, used } = limits(p);
    /** Per field: what the steps so far have left, and the step that took each part. */
    const taken = new Map<string, Array<{ spans: Span[]; step: Step; test: Test }>>();
    const texts = new Map<string, Map<string, Step>>();
    for (const step of steps) {
      const at = step.head.index;
      const dead = (c: Condition): { test: Test; by: Step; earlier: Test | null } | null => {
        for (const part of conjuncts(c)) {
          if (part.k !== 'test' || !pure(part.test.left)) continue;
          const key = keyOf(part.test.left);
          const own = spansOf(p, part.test, at, number);
          const before = taken.get(key) ?? [];
          if (own && before.length) {
            const left = before.reduce<Span[]>((l, x) => meet(l, rest(x.spans)), own);
            if (!left.length) {
              const whole = before.find((x) => !meet(own, rest(x.spans)).length) ?? before[before.length - 1];
              return { test: part.test, by: whole.step, earlier: whole.test };
            }
          }
          const lit = part.test.op === '=' && part.test.right.length === 1 ? literalOf(p, part.test.right[0], at) : null;
          const same = lit !== null && lit !== '' ? texts.get(key)?.get(lit) : undefined;
          if (same) return { test: part.test, by: same, earlier: null };
        }
        return null;
      };
      const parts = disjuncts(step.condition);
      const found = parts.map(dead);
      if (found.every((x) => x !== null) && found[0]) {
        const { test, by, earlier } = found[0];
        const said = testWords(p, test, at, number);
        const first = earlier ? range(p, earlier, by.head.index, number) : null;
        const consequence = given(p, step.branch);
        const same = given(p, by.branch);
        const proposals = used.filter((u) => step.head.units.some((x) => x.up === u.name) || by.head.units.some((x) => x.up === u.name));
        const own = [...step.head.units, ...by.head.units].some((x) => proposals.some((u) => u.name === x.up));
        if (said) {
          out.push({
            kind: 'step-caught-before',
            title: `The separate rule for ${said} never applies`,
            detail: `${first ? `The program first asks for ${first} and stops at the first match` : 'The same case already stands further up and the first match counts'}${own ? ', with the limits proposed on the start screen' : ''}. ${same && consequence && same !== consequence ? `These cases get ${same}, never ${consequence}.` : 'The later step is never reached.'}`,
            question: `Should ${said} be treated in its own way, and which limit is the right one today?`,
            lineStart: step.head.row, lineEnd: step.head.endRow, proof: [...new Set([by.head.row, step.head.row, ...proposals.map((x) => x.row)])].sort((x, y) => x - y), weight: 3,
          });
        }
      } else if (parts.length === 1) {
        const point = overlap(p, step, taken, number);
        if (point) out.push(point);
      }
      // What this step takes for certain: a condition on one field alone.
      const all = disjuncts(step.condition);
      const one = all.every((c) => c.k === 'test' && pure(c.test.left) && keyOf(c.test.left) === keyOf((all[0] as { test: Test }).test?.left ?? []));
      for (const c of all) {
        if (c.k !== 'test' || !pure(c.test.left)) continue;
        const key = keyOf(c.test.left);
        const lit = c.test.op === '=' && c.test.right.length === 1 ? literalOf(p, c.test.right[0], at) : null;
        if (lit) texts.set(key, (texts.get(key) ?? new Map<string, Step>()).set(lit, texts.get(key)?.get(lit) ?? step));
      }
      if (all.length === 1 && all[0].k === 'and') {
        // `x >= 10 AND x <= 20`: one range of one field.
        const c = conjuncts(all[0]);
        if (c.every((x) => x.k === 'test' && pure(x.test.left) && keyOf(x.test.left) === keyOf((c[0] as { test: Test }).test?.left ?? []))) {
          const t = c.map((x) => (x as { test: Test }).test);
          const spans = t.map((x) => spansOf(p, x, at, number));
          if (spans.every((x) => x !== null)) add(taken, keyOf(t[0].left), { spans: spans.reduce<Span[]>((l, x) => meet(l, x as Span[]), rest([])), step, test: t[0] });
        }
      } else if (one) {
        for (const c of all) {
          const t = (c as { test: Test }).test;
          const spans = spansOf(p, t, at, number);
          if (spans) add(taken, keyOf(t.left), { spans, step, test: t });
        }
      }
    }
  }
  return out;
}

function add<K, V>(m: Map<K, V[]>, k: K, v: V): void {
  const l = m.get(k);
  if (l) l.push(v); else m.set(k, [v]);
}

/** A range that states its own lower and upper end, of which an earlier step has already taken a part. */
function overlap(p: Program, step: Step, taken: Map<string, Array<{ spans: Span[]; step: Step; test: Test }>>, number: (u: readonly Unit[], at: number) => number | null): TalkingPoint | null {
  const c = step.condition;
  if (c.k !== 'test' || c.test.op !== 'between' || !pure(c.test.left)) return null;
  const at = step.head.index;
  const own = spansOf(p, c.test, at, number);
  if (!own) return null;
  for (const before of taken.get(keyOf(c.test.left)) ?? []) {
    const both = meet(own, before.spans);
    if (!both.length) continue;
    const s = subjectOf(c.test);
    const said = (s ? word(p, s) : null) ?? 'a value';
    const low = both[0].from === both[0].to;
    const lit = c.test.right.length === 1 ? literalOf(p, c.test.right[0], at) : null;
    const stated = c.test.to?.length === 1 ? literalOf(p, c.test.to[0], at) : null;
    if (lit === null || stated === null) return null;
    // `0000410000` is a key, not an amount: no separators in either end.
    const key = /^0/.test(lit) && /^0/.test(stated);
    const show = (n: number): string => (key ? String(n) : value(Number(lit) === n ? lit : String(n)));
    const [a, z] = [show(both[0].from), show(both[0].to)];
    const first = given(p, before.step.branch);
    const second = given(p, step.branch);
    if (first && first === second) return null;
    return {
      kind: 'two-steps-one-value',
      title: low ? `Exactly ${a} belongs to two steps of the ${said === 'a value' ? '' : `${said} `}scale` : `${upper(said)} from ${a} to ${z} stands in two steps of the scale`,
      detail: `Two ranges overlap there, and the program takes the first one that matches${first && second ? `: the result is ${first}, not ${second}` : ''}.`,
      question: `Which of the two steps is meant for ${low ? `exactly ${a}` : 'this range'}?`,
      lineStart: step.head.row, lineEnd: step.head.endRow, proof: [before.step.head.row, step.head.row], weight: low ? 1 : 2,
    };
  }
  return null;
}

/** The one stated value a branch gives, in words a reader can follow: "8", "priority 1". */
function given(p: Program, b: Branch): string | null {
  const sets = body(p, b).filter((s) => s.kind === 'Assignment' && s.units.length === 3 && s.units[1].up === '=');
  if (sets.length !== 1) return null;
  const lit = literalOf(p, sets[0].units[2], sets[0].index);
  if (!lit?.trim()) return null;
  const said = word(p, sets[0].units[0].up);
  const text = value(lit);
  return said ? `${said} ${/\s/.test(text) ? `“${text}”` : text}` : numberOf(lit) !== null || lit.length > 2 ? text : null;
}

/**
 * One limit used in two ways: in one place the exact value belongs to the lower side, in another to the upper side.
 *
 * Proof: the two comparisons test the same field against the same stated number, and at exactly that number one is
 * true where the other is false.
 */
export function limitsReadTwoWays(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const seen = new Map<string, { line: Line; test: Test; low: boolean }>();
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || !['If', 'ElseIf', 'Check'].includes(s.kind)) continue;
    const walk = (c: Condition): Test[] => (c.k === 'test' ? [c.test] : c.k === 'open' ? [] : c.parts.flatMap(walk));
    for (const t of walk(conditionOf(s.units.slice(1)))) {
      const name = subjectOf(t);
      if (!name || !['<', '<=', '>', '>='].includes(t.op) || t.right.length !== 1) continue;
      const lit = literalOf(p, t.right[0], s.index);
      const n = numberOf(lit);
      if (n === null || Math.abs(n) <= 1) continue;
      // Two routines may use one name for two things.
      const key = `${name}|${declarationOf(p, name, s.index)?.statement ?? ''}|${n}`;
      const low = t.op === '<=' || t.op === '>';
      const first = seen.get(key);
      if (!first) { seen.set(key, { line: s, test: t, low }); continue; }
      if (first.low === low || told.has(key)) continue;
      told.add(key);
      const said = word(p, name);
      out.push({
        kind: 'limit-read-two-ways',
        title: `Exactly ${value(lit as string)} is treated in two ways${said ? ` for the ${said}` : ''}`,
        detail: `In one place of the program exactly ${value(lit as string)} still belongs to the lower range, in another place already to the upper one.`,
        question: `On which side should exactly ${value(lit as string)} count?`,
        lineStart: s.row, lineEnd: s.endRow, proof: [first.line.row, s.row], weight: 1,
      });
    }
  }
  return out;
}
