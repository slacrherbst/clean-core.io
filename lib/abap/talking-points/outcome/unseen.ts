import type { TalkingPoint } from '../types';
import { variableWords } from '../../../business-language/context-words';
import { newTrace } from '../../../business-language/context-words';
import { declared, passedTo } from './assume';
import { keyOf, type Use } from './names';
import { point } from './point';
import { LOOPS, type Program } from './program';
import type { Reading } from './reading';
import { resultNames } from './result';
import { sameBranch } from './settled';

/**
 * Something is collected or counted, and the program never uses it.
 *
 * The rule: a variable declared in this source and visible to nobody outside it is only useful through a statement
 * that reads it. Every use is classified by the syntax of its statement (`names.ts`); one use whose direction is open
 * silences the detector.
 */
const TROUBLE = /(?:^|_)(?:\w*(?:ERR|FEHL|REJ|FAIL|WARN|PROBLEM|REFUS|ABGELEHNT|ABLEHN)\w*|MSG\w*|MESS\w*|RETURN\w*|BAPIRET\w*|PROT\w*|SKIP\w*|MISS\w*)(?:_|$)/;

/** A loop or a read that only looks whether a row is there: nothing of the row is used. */
function onlyLooks(r: Reading, use: Use): boolean {
  const { p } = r;
  const i = use.statement;
  const u = p.units[i];
  if (p.list[i].kind === 'Loop') {
    const block = p.tree.blocks.find((b) => b.opener === i && LOOPS.has(b.kind));
    if (!block) return false;
    const target = p.usesAt(i).filter((x) => x.mode === 'write').map((x) => x.key);
    const own = new Set([use.key, ...target]);
    // `LOOP … INTO wa. EXIT. ENDLOOP.`: the row stands in `wa` behind the loop too.
    if (target.some((k) => (p.uses.get(k) ?? []).some((x) => x.mode === 'open' || x.mode === 'read'))) return false;
    for (let k = i + 1; k < block.last; k++) if (p.usesAt(k).some((x) => own.has(x.key) && x.mode !== 'clear')) return false;
    return true;
  }
  if (p.list[i].kind === 'ReadTable') {
    const into = u.indexOf('INTO');
    if (into < 0) return false;
    const target = keyOf(p.graph.symbols, u[into + 1] ?? '', i);
    return target !== use.key && !(p.uses.get(target) ?? []).some((x) => x.mode === 'read' || x.mode === 'open');
  }
  return false;
}

/** Whether some statement uses the content of a variable, through the FORMs and methods it is handed to. */
function used(r: Reading, key: string, depth = 0): boolean | null {
  const { p } = r;
  for (const x of p.uses.get(key) ?? []) {
    // A list printed behind the end of the program is not printed.
    if (!r.whole.has(x.statement)) continue;
    if (x.mode === 'read' && !onlyLooks(r, x)) return true;
    if (x.mode !== 'open') continue;
    if (depth > 3) return null;
    // Handed to a routine of this source: what that routine does with it.
    const inside = [...passedTo(p)].filter(([, given]) => given.some((g) => g.at === x.statement && g.unit !== '?' && keyOf(p.graph.symbols, g.unit, g.at) === key)).map(([k]) => k);
    if (!inside.length) return null;
    for (const k of inside) { const a = used(r, k, depth + 1); if (a !== false) return a; }
  }
  return false;
}

/** Stands under a question for messages of type E or A. */
function afterFailure(p: Program, i: number): boolean {
  const b = p.tree.blocks[p.tree.owner[i]];
  const head = b?.branches.map((x) => x.head).filter((h): h is number => h !== null && h < i).at(-1) ?? b?.opener;
  return head !== null && head !== undefined && p.units[head].some((x) => /^['`][EA]+['`]$/.test(x)) && !p.units[head].includes('<>');
}

/** The same branch shows, sends or notes the case in another way. */
function reported(p: Program, i: number): boolean {
  const owner = p.tree.owner[i];
  return p.list.some((s) => p.tree.owner[s.index] === owner && Math.abs(s.index - i) < 12 && ['Write', 'Message', 'Append', 'Insert', 'Transfer', 'Perform'].includes(s.kind) && sameBranch(p, i, s.index));
}

export function neverShown(r: Reading): TalkingPoint[] {
  const { p } = r;
  const out: TalkingPoint[] = [];
  // Where calls put their messages.
  const messages = new Set(p.list.flatMap((s) => (['CallFunction', 'CallTransaction'].includes(s.kind) ? resultNames(p, s.index).map((n) => p.key(n, s.index)) : [])));
  const inMacro = new Set(p.list.filter((s) => s.context === 'macro').flatMap((s) => p.units[s.index]));
  for (const [key, uses] of p.uses) {
    const e = declared(p, key);
    if (!e || !['data', 'attribute', 'inline', 'statics'].includes(e.kind) || inMacro.has(e.name)) continue;
    if (e.kind === 'attribute' && e.visibility !== 'private') continue;
    if (e.scope === 'global' && !p.standalone) continue;
    const fills = uses.filter((x) => x.mode === 'fill' && r.whole.has(x.statement) && !p.dead(x.statement));
    if (!fills.length) continue;
    const table = fills.some((x) => ['Append', 'Insert', 'Collect'].includes(p.list[x.statement].kind)) || !!e.type.table;
    if (used(r, key) !== false) continue;
    // The same text elsewhere: an export, a dynamic access by name, a component of a public structure.
    const looked = uses.some((x) => x.mode === 'test' || x.mode === 'read');
    // `READ TABLE … WITH KEY` and `LOOP … WHERE` ask for one kind of entry, not whether there is any.
    const picks = uses.some((x) => x.mode !== 'fill' && ((p.list[x.statement].kind === 'ReadTable' && p.units[x.statement].includes('KEY')) || (p.list[x.statement].kind === 'Loop' && p.units[x.statement].includes('WHERE'))));
    const trouble = TROUBLE.test(e.name) || fills.some((x) => /'E'/.test(p.units[x.statement].join(' ')) || afterFailure(p, x.statement) || p.usesAt(x.statement).some((y) => y.mode === 'read' && messages.has(y.key)));
    const words = r.words.source ? variableWords(e.name, { ...r.words.source, trace: newTrace() }) : null;
    const lead = fills[0].statement;
    const proof = [e.statement, ...fills.map((x) => x.statement), ...uses.filter((x) => x.mode === 'read' && !r.whole.has(x.statement)).map((x) => x.statement)];
    if (table && trouble) {
      out.push(point(p, 'problems-never-shown', 3, lead, proof,
        'The program collects problems in a list that nobody gets to see.',
        `Each time something goes wrong, the program notes it in a list. ${looked ? `It only looks whether ${picks ? 'a certain entry is in the list' : 'the list is empty'}` : 'It never reads that list again'}; no output, file or message shows what was noted.`,
        'Who should hear about these cases, and how do they find out today?'));
    } else if (!table && trouble && !looked && fills.some((x) => !reported(p, x.statement))) {
      const what = words && /reject|refus|skip|miss|fail|error/i.test(words) ? words.toLowerCase() : 'the cases that did not go through';
      out.push(point(p, 'count-never-shown', 2, lead, proof,
        `The program counts ${/^the /.test(what) ? what : 'cases that did not go through'}, but never says how many.`,
        `The number is raised each time such a case comes up. It appears in no list, message or file.`,
        'Should the result of the run name this number?'));
    }
  }
  return out;
}
