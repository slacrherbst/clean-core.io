import type { Block, BlockNode } from '../../../engine4/blocks';
import type { TalkingPoint } from '../types';
import { conditionOf, subjectOf } from './conditions';
import {
  around, body, covers, declarationOf, isLoop, leaves, literalOf, messageType, numberOf, programOf, reads, touches, writesOf, type Line, type Program,
} from './program';
import { upper, value, word } from './words';

/**
 * A value somebody typed or stated that is replaced before anything reads it.
 *
 * Proof: ABAP keeps a value until the next statement that assigns the whole field. The reading follows every path from
 * the value to the end of the step; when each of them assigns the field before one reads it, the first value has no
 * effect. A path that may leave the field as it was (nothing found, no `ELSE`) decides nothing, and the point is not made.
 */
type Fate =
  | { k: 'open' }
  | { k: 'read' }
  | { k: 'gone' }
  | { k: 'replaced'; by: Line[] };

const OPEN: Fate = { k: 'open' };
const DEPTH = 6;

/** What becomes of `name` over a list of statements and blocks, from position `from` on. */
export function fateOver(p: Program, nodes: readonly BlockNode[], name: string, from = 0, depth = 0): Fate {
  for (let i = from; i < nodes.length; i++) {
    const n = nodes[i];
    const f = n.type === 'statement' ? fateAt(p, p.lines[n.index], name, depth) : fateIn(p, n.block, name, depth);
    if (f.k !== 'open') return f;
  }
  return OPEN;
}

function fateAt(p: Program, s: Line, name: string, depth: number): Fate {
  if (s.dead) return OPEN;
  if (s.kind === 'Perform') return fateOfCall(p, s, name, depth);
  if (reads(s, name)) return { k: 'read' };
  const w = writesOf(s).find((x) => touches(x.name, name));
  if (w && w.sure && covers(w.name, name)) return { k: 'replaced', by: [s] };
  // A type E message on a selection screen comes back to the screen, elsewhere it ends the run.
  if (leaves(s) && s.kind !== 'Continue' && s.kind !== 'Exit') return { k: 'gone' };
  if (s.kind === 'Exit' || s.kind === 'Continue') return { k: 'read' };
  if (s.kind === 'MacroCall' || s.kind === 'Unknown' || s.kind === 'Submit' || s.kind === 'Include') return { k: 'read' };
  return OPEN;
}

function fateOfCall(p: Program, s: Line, name: string, depth: number): Fate {
  const form = p.forms.get(s.units[1]?.up ?? '');
  const passed = s.units.findIndex((x, i) => i > 1 && x.kind === 'name' && touches(x.up, name));
  if (!form || depth >= DEPTH) return passed > 0 || !form ? { k: 'read' } : { k: 'read' };
  if (passed > 0) {
    const formal = parameterAt(p, s, form, passed);
    if (!formal || s.units[passed].up !== name) return { k: 'read' };
    return stay(fateOver(p, form.branches[0].children, formal, 0, depth + 1));
  }
  // The FORM sees the field only when it is global and has no name of its own for it.
  if (declarationOf(p, name, s.index)?.scope !== 'global') return OPEN;
  if (form.opener !== null && declarationOf(p, name, Math.min(form.opener + 1, form.last))?.scope !== 'global') return OPEN;
  return stay(fateOver(p, form.branches[0].children, name, 0, depth + 1));
}

/** Leaving a FORM early comes back to the caller, with the field as it is. */
const stay = (f: Fate): Fate => (f.k === 'gone' ? { k: 'read' } : f);

/** The name a FORM gives the argument at unit `at` of the PERFORM, matched by section and position. */
export function parameterAt(p: Program, call: Line, form: Block, at: number): string | null {
  const read = (s: Line): Array<{ section: string; name: string; unit: number }> => {
    const out: Array<{ section: string; name: string; unit: number }> = [];
    let section = '';
    let skip = false;
    s.units.forEach((x, i) => {
      if (i < 2) return;
      if (/^(?:USING|CHANGING|TABLES)$/.test(x.up) && x.kind === 'name') { section = x.up; skip = false; return; }
      if (/^(?:TYPE|LIKE|STRUCTURE)$/.test(x.up)) { skip = true; return; }
      if (!section || x.kind === 'other') return;
      if (skip) { if (!/^(?:REF|TO|TABLE|OF|STANDARD|SORTED|HASHED)$/.test(x.up)) skip = false; return; }
      if (s.kind === 'Form' && x.up === 'VALUE') return;
      out.push({ section, name: x.up, unit: i });
    });
    return out;
  };
  if (form.opener === null) return null;
  const given = read(call);
  const k = given.findIndex((g) => g.unit === at);
  const named = read(p.lines[form.opener]);
  if (k < 0 || named.length !== given.length) return null;
  return named[k].name;
}

function fateIn(p: Program, b: Block, name: string, depth: number): Fate {
  if (b.opener !== null && p.lines[b.opener].dead) return OPEN;
  if (b.kind === 'if' || b.kind === 'case') {
    const heads = b.branches.map((x) => x.head).filter((x): x is number => x !== null);
    if (b.opener !== null && reads(p.lines[b.opener], name)) return { k: 'read' };
    if (heads.some((h) => reads(p.lines[h], name))) return { k: 'read' };
    const complete = heads.some((h) => p.lines[h].kind === 'Else' || (p.lines[h].kind === 'When' && p.lines[h].units[1]?.up === 'OTHERS'));
    const arms = b.branches.filter((x) => x.head === null || p.lines[x.head].kind !== 'Case').map((x) => fateOver(p, x.children, name, 0, depth));
    if (arms.some((f) => f.k === 'read')) return { k: 'read' };
    const by = arms.flatMap((f) => (f.k === 'replaced' ? f.by : []));
    if (complete && arms.length && arms.every((f) => f.k !== 'open')) return by.length ? { k: 'replaced', by } : { k: 'gone' };
    return OPEN;
  }
  // The body of a loop may run zero times: it can read the value, it cannot be relied on to replace it.
  const whole = p.lines.slice(b.first, b.last + 1).filter((s) => !s.dead);
  if (isLoop(b)) return whole.some((s) => reads(s, name) || s.kind === 'Perform' && fateOfCall(p, s, name, depth).k === 'read') ? { k: 'read' } : OPEN;
  if (b.kind === 'at' || b.kind === 'try') return whole.some((s) => reads(s, name) || writesOf(s).some((w) => touches(w.name, name)) || s.kind === 'Perform') ? { k: 'read' } : OPEN;
  return OPEN;
}

/** The value a set of assignments puts in, when each is a value the source states: "40", "20,000". */
function given(p: Program, by: readonly Line[]): string[] | null {
  const out: string[] = [];
  for (const s of by) {
    if (s.kind !== 'Assignment' && s.kind !== 'Move') continue;
    const eq = s.units.findIndex((x) => x.up === '=');
    const right = s.kind === 'Move' ? [s.units[1]] : s.units.slice(eq + 1);
    const lit = right.length === 1 ? literalOf(p, right[0], s.index) : null;
    if (lit !== null && lit.trim()) out.push(value(lit));
  }
  return out.length ? [...new Set(out)] : null;
}

const event = (p: Program, name: RegExp): Block[] => p.tree.blocks.filter((b) => b.kind === 'event' && name.test(b.name ?? ''));

/** Everything a report runs after its selection screen was left, in the order it runs. */
function afterScreen(p: Program): BlockNode[] {
  const start = event(p, /^START-OF-SELECTION$/);
  const own = start.length ? start.flatMap((b) => b.branches.flatMap((x) => x.children)) : p.tree.root.branches.flatMap((x) => x.children).filter((n) => n.type === 'statement' || !['event', 'form', 'class', 'interface', 'define', 'function', 'module'].includes(n.block.kind));
  return [...own, ...event(p, /^END-OF-SELECTION$/).flatMap((b) => b.branches.flatMap((x) => x.children))];
}

/** An input of the selection screen whose proposal or typed value never counts. */
export function replacedInputs(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const run = afterScreen(p);
  for (const d of p.table.symbols) {
    if (d.kind !== 'parameter') continue;
    const line = p.lines[d.statement];
    const units = line.units;
    if (units.some((x) => /^(?:CHECKBOX|RADIOBUTTON|NO-DISPLAY)$/.test(x.up))) continue;
    const at = units.findIndex((x) => x.up === 'DEFAULT');
    const proposal = at > 0 ? literalOf(p, units[at + 1], d.statement) : null;
    const said = word(p, d.name);
    const the = said ? `the ${said}` : 'a value';
    const used = p.lines.some((s) => !s.dead && reads(s, d.name));
    if (!used) continue;

    const typed = fateOver(p, run, d.name);
    if (typed.k === 'replaced') {
      const by = typed.by;
      const lits = given(p, by);
      const fixed = lits?.length === 1 ? lits[0] : null;
      const only = by.length === 1 && fixed;
      out.push({
        kind: 'typed-value-replaced',
        title: `${upper(the)} typed on the start screen never counts`,
        detail: only
          ? `Right after the start the program replaces it with ${fixed}, whatever was entered.`
          : fixed
            ? `Before the value is used, the program replaces it with the maintained setting, or with ${fixed} where none is maintained.`
            : 'Before the value is used, the program replaces it with one of its own.',
        question: `Should ${said ? `the ${said}` : 'the value'} be a free choice on the screen, or can the field go?`,
        lineStart: line.row, lineEnd: line.endRow, proof: sorted([line.row, ...by.map((s) => s.row)]), weight: 3,
      });
      continue;
    }

    const init = event(p, /^INITIALIZATION$/).flatMap((b) => b.branches.flatMap((x) => x.children));
    const first = proposal !== null && numberOf(proposal) !== null && Number(proposal) !== 0 ? fateOver(p, init, d.name) : OPEN;
    if (first.k === 'replaced') {
      const lits = given(p, first.by);
      const by = value(proposal as string);
      if (lits?.length === 1 && lits[0] === by) continue;
      out.push({
        kind: 'proposal-replaced',
        title: `The proposed ${said && !/days$/.test(said) ? `${said} of ` : 'value of '}${by} never appears on the start screen`,
        detail: lits?.length === 1 ? `When the program starts it replaces the proposal with the maintained setting or with ${lits[0]}.` : 'When the program starts it replaces the proposal with a value of its own.',
        question: 'Which proposal should people see, and who maintains it?',
        lineStart: line.row, lineEnd: line.endRow, proof: sorted([line.row, ...first.by.map((s) => s.row)]), weight: 2,
      });
      continue;
    }

    const clamp = clampOf(p, d.name);
    if (clamp) {
      const limit = value(clamp.limit);
      const beyond = proposal !== null && numberOf(proposal) !== null && (clamp.low ? Number(proposal) < Number(clamp.limit) : Number(proposal) > Number(clamp.limit));
      const quiet = !clamp.told;
      out.push({
        kind: 'typed-value-raised',
        title: beyond
          ? `The proposed ${said && !/days$/.test(said) ? `${said} of ` : 'value of '}${value(proposal as string)} is never used`
          : `${upper(said ?? 'a value')} ${clamp.low ? 'below' : 'above'} ${limit} cannot be chosen`,
        detail: `${beyond ? 'The start screen offers it, but the' : 'The'} program changes every entry ${clamp.low ? 'below' : 'above'} ${limit} to ${limit}${quiet ? ' without telling the user' : ' and only shows a note'}.`,
        question: `Is ${limit} still the right ${clamp.low ? 'lowest' : 'highest'} value, and should the screen say so?`,
        lineStart: clamp.line.row, lineEnd: clamp.line.endRow, proof: sorted([line.row, clamp.line.row, clamp.set.row]), weight: 2,
      });
    }
  }
  return out;
}

const sorted = (rows: number[]): number[] => [...new Set(rows)].sort((a, b) => a - b);

/** `IF p < 40. p = 40. ENDIF.`: a value beyond the limit becomes the limit. */
function clampOf(p: Program, name: string): { line: Line; set: Line; limit: string; low: boolean; told: boolean } | null {
  for (const b of p.tree.blocks) {
    if (b.kind !== 'if' || b.opener === null || b.branches.length !== 1 || p.lines[b.opener].dead) continue;
    const s = p.lines[b.opener];
    const c = conditionOf(s.units.slice(1));
    if (c.k !== 'test' || subjectOf(c.test) !== name || !['<', '<=', '>', '>='].includes(c.test.op) || c.test.right.length !== 1) continue;
    const limit = literalOf(p, c.test.right[0], s.index);
    if (limit === null || numberOf(limit) === null) continue;
    const lines = body(p, b.branches[0]);
    if (lines.some(leaves)) continue;
    const set = lines.find((x) => x.kind === 'Assignment' && x.units[0].up === name && x.units[1]?.up === '=' && x.units.length === 3 && numberOf(literalOf(p, x.units[2], x.index)) === Number(limit));
    if (set) return { line: s, set, limit, low: c.test.op.startsWith('<'), told: lines.some((x) => x.kind === 'Message' && messageType(x) !== null) };
  }
  return null;
}

/**
 * A value set in the program itself and replaced before its first use: a start value of the declaration, or an
 * assignment of a stated number or of an input directly followed by another one.
 */
export function replacedValues(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const inputs = new Set(p.table.symbols.filter((d) => d.kind === 'parameter').map((d) => d.name));
  for (const s of p.lines) {
    if (s.dead || s.kind !== 'Assignment' || s.units.length !== 3 || s.units[1].up !== '=' || s.units[0].part) continue;
    const name = s.units[0].up;
    const from = s.units[2];
    const lit = literalOf(p, from, s.index);
    const n = numberOf(lit);
    const input = from.kind === 'name' && !from.part && inputs.has(from.up);
    // 0, 1 and texts are how a program starts a counter or a flag; a stated number is a decision.
    if (!input && (n === null || Math.abs(n) <= 1)) continue;
    const owner = around(p, s.index)[0] ?? p.tree.root;
    const nodes = owner.branches.map((b) => b.children).find((c) => c.some((x) => x.type === 'statement' && x.index === s.index));
    if (!nodes) continue;
    const at = nodes.findIndex((x) => x.type === 'statement' && x.index === s.index);
    const fate = fateOver(p, nodes, name, at + 1);
    if (fate.k !== 'replaced' || fate.by.some((x) => x.index === s.index)) continue;
    const lits = given(p, fate.by);
    if (!input && !lits) continue;
    const said = word(p, name) ?? (input ? word(p, from.up) : null);
    const now = lits?.length === 1 ? lits[0] : null;
    if (n !== null && now === value(String(lit))) continue;
    const single = fate.by.length === 1 && now;
    out.push({
      kind: input ? 'typed-value-replaced' : 'start-value-replaced',
      title: input
        ? `The ${word(p, from.up) ?? 'value'} typed on the start screen never counts`
        : `The ${said ?? 'value'} of ${value(lit as string)} written in the program never applies`,
      detail: single ? `It is replaced with ${now} before anything uses it.` : now ? `It is replaced before anything uses it: by the maintained setting, or by ${now} where none is maintained.` : 'It is replaced before anything uses it.',
      question: input ? 'Should people be able to choose this value themselves, or can the field go?' : `Does everybody know which ${said ?? 'value'} really applies?`,
      lineStart: s.row, lineEnd: s.endRow, proof: sorted([s.row, ...fate.by.map((x) => x.row)]), weight: input ? 3 : 1,
    });
  }
  return out;
}
