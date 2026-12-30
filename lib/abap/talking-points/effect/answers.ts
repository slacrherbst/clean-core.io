import type { Block, Branch } from '../../../engine4/blocks';
import type { TalkingPoint } from '../types';
import { emptyCase, repeated } from './carried-over';
import { around, body, covers, declarationOf, literalOf, numberOf, programOf, reads, touches, unitAround, writesOf, type Line, type Program } from './program';
import { word } from './words';

/**
 * A case the program lists and gives no answer to.
 *
 * Proof: `CASE` runs the one matching `WHEN` branch and nothing else. Every other branch assigns the same field, the
 * listed one holds no statement, and no assignment before the decision gives the field a value to fall back on.
 */
export function listedWithoutAnswer(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (b.kind !== 'case' || b.opener === null || p.lines[b.opener].dead) continue;
    const arms = b.branches.filter((x) => x.head !== null && p.lines[x.head].kind === 'When');
    const empty = arms.filter((x) => !x.children.length);
    const others = arms.filter((x) => x.children.length);
    if (empty.length !== 1 || others.length < 2 || p.lines[empty[0].head as number].units[1]?.up === 'OTHERS') continue;
    const which = emptyCase(p, b, empty);
    if (!which || askedElsewhere(p, b, empty[0])) continue;
    const name = answers(p, others[0]).filter((x) => others.every((o) => answers(p, o).includes(x))).sort((x, y) => Number(!word(p, x)) - Number(!word(p, y)))[0];
    if (!name || fallback(p, b.opener, name)) continue;
    const said = word(p, name) ?? 'value';
    const end = goesOn(p, b.opener, name, others);
    out.push({
      kind: 'listed-without-answer',
      title: `For ${which} the program states no ${said}`,
      detail: `Every other case has its own ${said}. This one is listed and left empty${end}.`,
      question: `Which ${said} should apply to ${which}?`,
      lineStart: p.lines[empty[0].head as number].row, lineEnd: p.lines[empty[0].head as number].endRow,
      proof: [p.lines[b.opener].row, p.lines[empty[0].head as number].row], weight: end.includes('before') ? 3 : 2,
    });
  }
  return out;
}

/** The fields a branch assigns on its way through, not those it only assigns under a further condition. */
function answers(p: Program, b: Branch): string[] {
  return b.children.flatMap((n) => (n.type === 'statement' && p.lines[n.index].kind === 'Assignment'
    ? writesOf(p.lines[n.index]).filter((w) => w.sure && !reads(p.lines[n.index], w.name)).map((w) => w.name) : []));
}

/** Does the program ask for the same value anywhere else? Then the case has its treatment there. */
function askedElsewhere(p: Program, b: Block, arm: Branch): boolean {
  const field = p.lines[b.opener as number].units[1]?.up.split('-').pop();
  const values = p.lines[arm.head as number].units.slice(1).map((x) => literalOf(p, x, arm.head as number)).filter((x) => x !== null);
  return p.lines.some((s) => !s.dead && (s.index < b.first || s.index > b.last) && ['If', 'ElseIf', 'Check'].includes(s.kind)
    && s.units.some((x) => x.up.split('-').pop() === field) && s.units.some((x) => values.includes(literalOf(p, x, s.index) ?? '')));
}

const empties = (p: Program, s: Line): boolean => s.kind === 'Clear' || (s.kind === 'Assignment' && s.units.length === 3 && ['', 0].includes(numberOf(literalOf(p, s.units[2], s.index)) ?? (literalOf(p, s.units[2], s.index)?.trim() || '-')));

/** Does the routine give the field a value before the decision, so that an empty branch means "keep it"? */
function fallback(p: Program, at: number, name: string): boolean {
  const unit = unitAround(p, at);
  return p.lines.slice(unit.first, at).some((s) => !s.dead && !empties(p, s) && writesOf(s).some((w) => w.sure && touches(w.name, name)));
}

/** What the program goes on with: zero for a result that starts empty, the last value for a field that outlives the pass. */
function goesOn(p: Program, at: number, name: string, others: readonly Branch[]): string {
  const unit = unitAround(p, at);
  const cleared = p.lines.slice(unit.first, at).some((s) => !s.dead && empties(p, s) && writesOf(s).some((w) => covers(w.name, name)));
  const kind = declarationOf(p, name, at)?.kind;
  const counts = others.some((o) => body(p, o).some((s) => s.units[0]?.up === name && s.units.length === 3 && numberOf(literalOf(p, s.units[2], s.index)) !== null));
  if (cleared || (kind === 'methodParameter' && unit.kind === 'method')) return counts ? ', so it counts as zero' : '';
  // `FORM f USING k CHANGING r`: the caller's own field keeps what the record before left in it.
  if (unit.kind !== 'form' || kind !== 'formParameter' || !counts) return '';
  const head = p.lines[unit.first].units.map((x) => x.up).filter((x) => !['USING', 'CHANGING'].includes(x));
  const from = p.lines[unit.first].units.findIndex((x) => x.up === 'CHANGING');
  if (from < 0 || !head.includes(name)) return '';
  const calls = p.calls.get(unit.name ?? '') ?? [];
  const last = calls.length === 1 && repeated(p, calls[0].index) ? calls[0] : null;
  const actual = last && last.units.findIndex((x) => x.up === 'CHANGING') === last.units.length - 2 ? last.units[last.units.length - 1].up : null;
  if (!last || !actual || declarationOf(p, actual, last.index)?.scope !== 'global') return '';
  if (p.lines.some((s) => !s.dead && s.index !== last.index && writesOf(s).some((w) => covers(w.name, actual) && !around(p, s.index).some((x) => x.id === unit.id)))) return '';
  return ', so the one of the record before stays in force';
}
