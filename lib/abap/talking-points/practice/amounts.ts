import { subjectOf } from '../effect/conditions';
import { programOf, reads, type Line, type Program } from '../effect/program';
import { value, NEUTRAL, word } from '../effect/words';
import type { TalkingPoint } from '../types';
import { around, body, condition, conjunctsOf, headOf, innerLoop, isLoop, literalOf, notes, numberOf, point, unitAround } from './base';

type Options = { engineVersion: string | null };

/**
 * Days are counted by the calendar, weekends and holidays included.
 *
 * Proof: a date of the record is worked out from, or compared with, the day of the run plus a few days, and the source
 * calls no function of the factory calendar.
 */
export function calendarDays(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  if (p.lines.some((s) => s.units.some((x) => /FACTORYDATE|HOLIDAY|WORKDAY|WORKINGDAY/.test((x.value ?? x.up).toUpperCase())))) return [];
  for (const s of p.lines) {
    if (s.dead) continue;
    const u = s.units;
    const i = u.findIndex((x, k) => x.up === 'SY-DATUM' && !x.part && u[k + 1]?.up === '+' && u[k + 2] && (k + 3 === u.length || /^(?:AND|OR|\)|\.)$/.test(u[k + 3].up)));
    if (i < 0) continue;
    const n = numberOf(literalOf(p, u[i + 2], s.index));
    if (n === null || n < 1 || n > 10) continue;
    const set = s.kind === 'Assignment' && i === 2;
    const name = set ? u[0].up : ['If', 'ElseIf', 'Check'].includes(s.kind) ? conjunctsOf(condition(s)).map(subjectOf).find((x) => x && u[i - 2]?.up === x) ?? null : null;
    const said = name?.includes('-') ? word(p, name) : null;
    if (!said) continue;
    const days = n === 1 ? 'one calendar day' : `${n} calendar days`;
    return [point('calendar-days-counted', 1, s, [],
      set ? `The ${said} can fall on a weekend or a holiday` : `Weekends and holidays count as days for the ${said}`,
      set ? `The program adds ${days} to the day of the run. It does not ask the calendar of the plant whether anybody works on that day.` : `The program looks ${days} ahead from the day of the run. Around a weekend or a holiday fewer working days are left.`,
      'Should working days count here instead of calendar days?')];
  }
  return [];
}

/**
 * A division that keeps whole numbers only.
 *
 * Proof: `a DIV b`, and the source asks nowhere for what is left over (`MOD` with the same number).
 */
export function restIsDropped(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of p.lines) {
    if (s.dead || s.kind !== 'Assignment' || s.units.length !== 5 || s.units[3].up !== 'DIV') continue;
    const by = s.units[4];
    const n = numberOf(literalOf(p, by, s.index));
    if (n !== null && (n < 2 || [7, 12, 24, 30, 60, 365, 1440, 3600].includes(n)) || n === null && by.kind !== 'name') continue;
    if (p.lines.some((x) => !x.dead && x.units.some((y, k) => y.up === 'MOD' && x.units[k + 1]?.up === by.up))) continue;
    const what = word(p, s.units[2].up);
    const with_ = n !== null ? value(String(n)) : word(p, by.up);
    if (!with_) continue;
    return [point('only-whole-units', 2, s, [], 'Only whole numbers count, the rest is dropped',
      `The program divides ${what ? `the ${what}` : 'a number'} by ${n !== null ? with_ : `the ${with_}`} and keeps only the whole number. It does not look at what is left over.`,
      'Does somebody need the rest, for example for a last pallet or box that is not full?')];
  }
  return [];
}

/** A branch that refuses the record: it notes something and goes on to the next one. */
const refuses = (p: Program, s: Line): boolean => {
  if (s.kind !== 'If') return false;
  const block = around(p, s.index).find((b) => b.branches.some((x) => x.head === s.index));
  const branch = block?.branches.find((x) => x.head === s.index);
  const lines = branch ? body(p, branch) : [];
  return lines.some((x) => ['Continue', 'Exit', 'Return'].includes(x.kind)) && lines.some((x) => notes(x) || (x.kind === 'Add' && x.units[1]?.up === '1'));
};

/**
 * A record is added to a total before the program knows whether it is good.
 *
 * Proof: the amount is added at the start of the pass, outside every condition; behind it, on the same level, a
 * condition notes the record as refused and goes on to the next one, and nothing takes the amount off again.
 */
export function addedBeforeTheCheck(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of p.lines) {
    if (s.dead) continue;
    const u = s.units;
    const add = s.kind === 'Add' && u[2]?.up === 'TO' ? { what: u[1], to: u[3]?.up } : s.kind === 'Assignment' && u.length === 5 && u[0].up === u[2].up && u[3].up === '+' ? { what: u[4], to: u[0].up } : null;
    if (!add?.to || add.what.kind !== 'name' || !add.what.up.includes('-') || headOf(p, s)) continue;
    const loop = innerLoop(p, s);
    const unit = unitAround(p, s.index);
    if (loop && !isLoop(p.tree.blocks[p.tree.owner[s.index]])) continue;
    if (!loop && !p.lines.some((x) => x.kind === 'Perform' && x.units[1]?.up === unit.name?.toUpperCase() && innerLoop(p, x))) continue;
    const last = loop ? loop.last : unit.last;
    const check = p.lines.slice(s.index + 1, last + 1).find((x) => !x.dead && p.tree.blocks[p.tree.owner[x.index]]?.parent?.id === (loop ?? unit).id && refuses(p, x));
    if (!check || !p.lines.some((x) => !x.dead && x.index > last && x.index !== s.index && reads(x, add.to!))) continue;
    if (p.lines.some((x) => !x.dead && (x.kind === 'Subtract' || (x.kind === 'Assignment' && x.units[0]?.up === add.to && x.units[3]?.up === '-')) && x.units.some((y) => y.up === add.to))) continue;
    const named = word(p, add.what.up);
    const what = named === NEUTRAL ? null : named;
    return [point('added-before-the-check', 2, s, [check], `Refused records are already in the total${what ? ` of the ${what}` : ''}`,
      `The program adds ${what ? `the ${what}` : 'the record'} first and checks the record afterwards. A record that it then refuses stays in the total.`,
      'Should the total show everything that came in, or only what was accepted?')];
  }
  return [];
}

/** A step the program still calls although nothing is left in it. */
export function emptyStep(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const b of p.tree.blocks) {
    if (b.kind !== 'form' || b.opener === null || !b.name || p.lines.slice(b.opener + 1, b.last).some((x) => x.kind !== 'EndForm')) continue;
    const call = p.lines.find((x) => !x.dead && x.kind === 'Perform' && x.units[1]?.up === b.name!.toUpperCase() && !x.units.some((y) => y.up === 'PROGRAM'));
    if (!call) continue;
    return [point('step-is-empty', 2, call, [p.lines[b.opener]], 'The program calls a step that does nothing',
      `The step “${b.name.toLowerCase()}” is still called, but there is no work left in it.`,
      'Was this step dropped on purpose, and does something else do its work today?')];
  }
  return [];
}
