import type { TalkingPoint } from '../types';
import { conditionOf, subjectOf, tests } from './conditions';
import { around, body, inside, literalOf, messageType, numberOf, programOf, reads, touches, unitAround, writesOf, type Line } from './program';
import { fateOver } from './replaced';
import { article, conditionWords, value, word } from './words';

const right = (s: Line): Line['units'] => s.units.slice(s.units.findIndex((x) => x.up === '=') + 1);

const HOW_LONG: Readonly<Record<number, string>> = { 60: 'hour', 3600: 'hour', 24: 'day', 86400: 'day', 7: 'week', 30: 'month', 365: 'year' };

/**
 * Time that is cut to whole units before anything is decided with it.
 *
 * Proof: `DIV` gives the whole part only; a result kept in a whole-number field is rounded to the nearest whole. The
 * point is silent where the program looks at the remainder (`MOD`) as well.
 */
export function onlyWholeUnits(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || (s.kind !== 'Assignment' && s.kind !== 'Compute')) continue;
    const u = right(s);
    const i = u.findIndex((x) => x.up === 'DIV' || x.up === '/');
    if (i < 1 || i !== u.length - 2) continue;
    const n = numberOf(literalOf(p, u[i + 1], s.index));
    const unit = n === null ? undefined : HOW_LONG[n];
    if (!unit || told.has(unit)) continue;
    const from = u[i - 1].kind === 'name' ? u[i - 1].up : null;
    const named = (x: string | null) => (x ? `${x} ${word(p, x) ?? ''}` : '');
    // Rounding by 60 says hours only where minutes go in or hours come out: seconds become minutes the same way.
    if (n === 60 && !/hour|hrs|std|stund/i.test(named(s.units[0].up)) && !/min/i.test(named(from))) continue;
    if (n === 24 && !/hour|hrs|std|stund/i.test(`${from} ${from ? word(p, from) : ''}`)) continue;
    const target = s.units[0].up;
    if (p.lines.some((x) => !x.dead && x.units.some((y, k) => y.up === 'MOD' && numberOf(literalOf(p, x.units[k + 1], x.index)) === n))) continue;
    const cut = u[i].up === 'DIV';
    if (!cut) {
      const d = p.table.symbols.find((x) => x.name === target && x.type.name === 'I');
      // A rounded number matters where it decides or is paid, not where it is shown.
      if (!d || unit !== 'hour' || !p.lines.some((x) => !x.dead && ['If', 'ElseIf', 'Check'].includes(x.kind) && reads(x, target))) continue;
    }
    told.add(unit);
    const an = article(unit);
    out.push({
      kind: 'only-whole-units',
      title: cut ? `Only full ${unit}s count, a started ${unit} is dropped` : `Time is rounded to whole ${unit}s before it is checked`,
      detail: cut ? `The program divides by ${value(String(n))} and keeps only the whole number. What is left over, up to almost ${an}, is lost.` : `Half ${an} or more counts as a full one, less than that not at all. The limits are compared with the rounded number.`,
      question: cut ? `Should a started ${unit} count for nothing, in part or in full?` : 'Is this rounding agreed for the limits that follow?',
      lineStart: s.row, lineEnd: s.endRow, proof: [s.row], weight: 2,
    });
  }
  return out;
}

/**
 * A difference that is checked in one direction only.
 *
 * Proof: the compared value is a plain difference, so it is negative on one side; the allowed deviation is worked out
 * as a share of one of the two amounts; the difference is never turned positive (`ABS`, times minus one) and never
 * compared on the other side.
 */
export function oneDirectionOnly(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const s of p.lines) {
    if (s.dead || s.kind !== 'Assignment') continue;
    const u = right(s);
    const name = s.units[0].up;
    if (u.length !== 3 || u[1].up !== '-' || u[0].kind !== 'name' || u[2].kind !== 'name' || s.units[0].part) continue;
    if (/^SY-DATUM$/.test(u[0].up) || /^SY-DATUM$/.test(u[2].up)) continue;
    const unit = unitAround(p, s.index);
    const lines = inside(p, unit);
    if (lines.some((x) => x.index > s.index && writesOf(x).some((w) => w.name === name))) continue;
    if (lines.some((x) => x.units.some((y, i) => y.call && y.up === 'ABS' && x.units.slice(i).some((z) => z.up === name)))) continue;
    const uses = lines.filter((x) => x.index > s.index && ['If', 'ElseIf', 'Check'].includes(x.kind) && reads(x, name))
      .flatMap((x) => tests(conditionOf(x.units.slice(1))).filter((t) => subjectOf(t) === name).map((t) => ({ line: x, test: t })));
    if (uses.length !== 1 || !['>', '>=', '<=', '<'].includes(uses[0].test.op) || uses[0].test.right.length !== 1) continue;
    const { line, test } = uses[0];
    const limit = test.right[0];
    // More than a budget or a maximum is one-sided by its nature: less of it needs no check.
    if ([u[0].up, u[2].up].some((x) => /budget|limit|maximum|plan|capacity/i.test(word(p, x) ?? x))) continue;
    // The allowed deviation: a share of one of the two amounts, or a value the program itself calls a tolerance.
    const tol = limit.kind === 'name' && (lines.some((x) => x.index < line.index && x.kind === 'Assignment' && x.units[0].up === limit.up && right(x).some((y) => touches(y.up, u[0].up) || touches(y.up, u[2].up)))
      || /tolerance/.test(word(p, limit.up) ?? ''));
    if (!tol) continue;
    // `CHECK NOT d <= t` and `IF d > t` both let through what is too high.
    const [a, b] = [word(p, u[0].up, true), word(p, u[2].up, true)];
    out.push({
      kind: 'only-one-direction-checked',
      title: a && b && a !== b ? `Only ${article(a)} above the ${b} is checked, one below it never` : 'A difference is only checked upwards, never downwards',
      detail: `The allowed deviation is compared with the difference as it comes out. ${a && b && a !== b ? `When the ${a} is lower, however much, it passes.` : 'When the first value is the lower one, however much, it passes.'}`,
      question: 'Should a value that is much too low be looked at as well?',
      lineStart: line.row, lineEnd: line.endRow, proof: [s.row, line.row], weight: 2,
    });
  }
  return out;
}

/**
 * A quantity rounded to full packs first and cut to the maximum afterwards.
 *
 * Proof: the program rounds to a pack size and then replaces the result by the maximum, which nothing rounds again.
 */
export function capAfterRounding(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (b.kind !== 'if' || b.opener === null || b.branches.length !== 1 || p.lines[b.opener].dead) continue;
    const s = p.lines[b.opener];
    const caps = tests(conditionOf(s.units.slice(1))).filter((t) => (t.op === '>' || t.op === '>=') && t.right.length === 1 && subjectOf(t));
    const set = body(p, b.branches[0]).find((x) => x.kind === 'Assignment' && x.units.length === 3 && caps.some((t) => x.units[0].up === subjectOf(t) && x.units[2].up === t.right[0].up));
    if (!set) continue;
    const name = set.units[0].up;
    const unit = unitAround(p, s.index);
    const before = inside(p, { first: unit.first, last: s.index - 1 });
    const last = [...before].reverse().find((x) => writesOf(x).some((w) => w.name === name) || (x.kind === 'Perform' && x.units.slice(2).some((y) => y.up === name)));
    if (!last) continue;
    const rounds = (lines: readonly Line[]) => lines.some((x) => x.units.some((y) => (y.call && y.up === 'CEIL') || y.up === 'MOD'));
    const full = last.kind === 'Perform'
      ? (() => { const f = p.forms.get(last.units[1]?.up ?? ''); return !!f && rounds(inside(p, f)); })()
      : right(last).length === 3 && right(last)[1].up === '*' && before.some((x) => x.units.some((y, i) => y.up === 'MOD' && right(last).some((z) => z.up === x.units[i + 1]?.up)));
    if (!full) continue;
    const said = word(p, name) ?? 'quantity';
    out.push({
      kind: 'cut-after-rounding',
      title: 'A quantity cut to the maximum may no longer be a full pack',
      detail: `The program first rounds the ${said} to full packs and cuts it to the maximum afterwards. Nothing rounds it again.`,
      question: 'Can a broken pack be handled, or should the maximum itself be a multiple of the pack?',
      lineStart: s.row, lineEnd: s.endRow, proof: [last.row, s.row, set.row], weight: 2,
    });
  }
  return out;
}

/**
 * A maintained value that a fixed one of the program overrules.
 *
 * Proof: the field gets the value read from the settings, then a later decision that does not look at it puts a stated
 * value in, and the first use comes after both.
 */
export function settingOverruled(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const b of p.tree.blocks) {
    if (b.kind !== 'if' || b.opener === null || b.branches.length !== 1 || p.lines[b.opener].dead) continue;
    const s = p.lines[b.opener];
    const lines = body(p, b.branches[0]);
    if (lines.length !== 1 || lines[0].kind !== 'Assignment' || lines[0].units.length !== 3) continue;
    const name = lines[0].units[0].up;
    const lit = literalOf(p, lines[0].units[2], s.index);
    if (numberOf(lit) === null || Number(lit) === 0 || told.has(name) || reads(s, name) || s.units.some((x) => x.up === 'SY-SUBRC')) continue;
    const parent = b.parent?.branches.find((x) => x.children.some((n) => n.type === 'block' && n.block.id === b.id));
    if (!parent) continue;
    const at = parent.children.findIndex((n) => n.type === 'block' && n.block.id === b.id);
    // The closest earlier decision that takes the value of a record just read.
    for (let i = at - 1; i >= 0; i--) {
      const n = parent.children[i];
      const own = n.type === 'statement' ? [p.lines[n.index]] : inside(p, n.block);
      if (own.some((x) => reads(x, name))) break;
      const from = own.find((x) => x.kind === 'Assignment' && x.units[0].up === name && x.units.length === 3 && x.units[2].kind === 'name' && x.units[2].up.includes('-')
        && p.lines.some((y) => y.index < x.index && y.kind === 'Select' && writesOf(y).some((w) => touches(w.name, x.units[2].up)) && /^[ZY]/.test(y.units[y.units.findIndex((z) => z.up === 'FROM') + 1]?.up ?? '')));
      if (!from) { if (fateOver(p, [n], name).k === 'replaced') break; continue; }
      const said = word(p, name) ?? 'value';
      const when = conditionWords(p, s);
      told.add(name);
      out.push({
        kind: 'setting-overruled',
        title: `The maintained ${said} is overruled by a fixed ${value(lit as string)} in some cases`,
        detail: `${when ? `When ${when}, the` : 'In one case the'} program puts ${value(lit as string)} in place of the maintained ${said}, also where the maintained one is stricter.`,
        question: `Which ${said} should win in this case?`,
        lineStart: s.row, lineEnd: s.endRow, proof: [from.row, s.row, lines[0].row], weight: 2,
      });
      break;
    }
  }
  return out;
}

/**
 * A second-person rule that asks who changed the record last instead of who entered it.
 *
 * Proof: the comparison with the signed-in user names the "changed by" field of the record; the field of its creator is
 * never compared. A change by anybody else moves the ban away from the person who entered it.
 */
export function secondPersonByLastChange(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const asked = p.lines.filter((s) => !s.dead && ['If', 'ElseIf', 'Check'].includes(s.kind) && s.units.some((x) => x.up === 'SY-UNAME'));
  // The two stand on the two sides of one `=`; both named in one condition says nothing.
  const changedBy = /-(?:AENAM|CHANGED_BY|LAST_CHANGED_BY|LAEDA_BY)$/;
  const last = asked.find((s) => s.units.some((x, i, u) => /^(?:=|EQ)$/.test(x.up) && u[i - 2]?.up !== 'NOT'
    && ((u[i - 1]?.up === 'SY-UNAME' && changedBy.test(u[i + 1]?.up ?? '')) || (changedBy.test(u[i - 1]?.up ?? '') && u[i + 1]?.up === 'SY-UNAME'))));
  if (!last || asked.some((s) => s.units.some((x) => /-(?:ERNAM|CREATED_BY|ERFNAM|USNAM|ERNAME)$/.test(x.up)))) return [];
  const block = around(p, last.index)[0];
  if (!block || !body(p, block.branches[0]).some((x) => /^[EAX]$/.test(messageType(x) ?? ''))) return [];
  return [{
    kind: 'second-person-by-last-change',
    title: 'The second-person rule looks at who changed the record last, not at who entered it',
    detail: 'As soon as somebody else changes the record, the person who entered it can also approve it.',
    question: 'Must the person who entered the record be shut out in every case?',
    lineStart: last.row, lineEnd: last.endRow, proof: [last.row], weight: 3,
  }];
}

/**
 * A key on the screen that does nothing.
 *
 * Proof: the program lists the key among those it reacts to and gives it no instruction.
 */
export function keyWithoutFunction(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (b.kind !== 'case' || b.opener === null || p.lines[b.opener].dead || !/^(?:SY-UCOMM|\w*OK_?CODE\w*|\w*SAVE_OK\w*|\w*UCOMM\w*|\w*FCODE\w*)$/.test(p.lines[b.opener].units[1]?.up ?? '')) continue;
    for (const x of b.branches) {
      if (x.head === null || x.children.length || p.lines[x.head].kind !== 'When' || p.lines[x.head].units.length !== 2) continue;
      const key = literalOf(p, p.lines[x.head].units[1], x.head);
      if (!key || !/^[A-Z]{3,}$/.test(key) || /^(?:ENTE?R?|DUMMY)$/.test(key)) continue;
      out.push({
        kind: 'key-without-function', title: `The key “${key}” on the screen does nothing`,
        detail: 'The program knows the key but has no instruction for it. Whoever presses it gets no answer.', question: 'What do people expect from this key?',
        lineStart: p.lines[x.head].row, lineEnd: p.lines[x.head].endRow, proof: [p.lines[b.opener].row, p.lines[x.head].row], weight: 1,
      });
    }
  }
  return out;
}
