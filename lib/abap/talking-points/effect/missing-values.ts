import type { Block } from '../../../engine4/blocks';
import type { TalkingPoint } from '../types';
import { conditionOf, conjuncts, subjectOf, tests, type Condition } from './conditions';
import { around, body, covers, declarationOf, inside, isLoop, leaves, literalOf, messageType, numberOf, programOf, reads, touches, unitAround, writesOf, type Line, type Program } from './program';
import { lower, recordOf, unitIs, value, without, word } from './words';

/** The field a condition asks to be filled: `x > 0`, `x <> 0`, `NOT x IS INITIAL`. */
function filled(p: Program, c: Condition, at: number): string | null {
  if (c.k !== 'test' || c.test.right.length !== 1 || (c.test.op !== '>' && c.test.op !== '<>')) return null;
  const lit = literalOf(p, c.test.right[0], at);
  const name = subjectOf(c.test);
  return name && !name.startsWith('SY-') && (lit?.trim() === '' || numberOf(lit) === 0) && !(c.test.op === '>' && lit === '') ? name : null;
}

const hasOther = (p: Program, b: Block): boolean => b.branches.length > 1 && b.branches.some((x) => x.head !== null && p.lines[x.head].kind !== 'If');

/** The statement before `s` in the same routine that gave `name` its value. */
function giver(p: Program, s: Line, name: string): Line | null {
  const unit = unitAround(p, s.index);
  for (let i = s.index - 1; i >= unit.first; i--) {
    const x = p.lines[i];
    if (!x.dead && x.kind !== 'Clear' && writesOf(x).some((w) => touches(w.name, name))) return x;
  }
  return null;
}

/** Was the value looked up in the database, directly or as a field of the record that was read? */
const lookedUp = (s: Line | null): boolean => s !== null && ['Select', 'SelectLoop', 'ReadTable'].includes(s.kind);

const divides = (s: Line, name: string): boolean => s.units.some((x, i) => x.up === name && (s.units[i - 1]?.up === '/' || /^(?:DIV|MOD)$/.test(s.units[i - 1]?.up ?? '')));

/** Does a statement say something about the record: a message, a mark on it, a cap? */
const finding = (p: Program, s: Line): boolean => /^[EWAI]$/.test(messageType(s) ?? '') || s.kind === 'MacroCall' || s.kind === 'Append'
  || s.kind === 'Perform' || (s.kind === 'Assignment' && s.units.length === 3);

/**
 * A comparison that is left out when the value to compare with is missing, or a result that then counts as zero or full.
 *
 * Proof: the calculation divides by a looked-up value and is guarded by "more than zero". Without the value nothing
 * inside the guard runs: the check in it is not made, the result keeps its initial value, or the `ELSE` states one.
 */
export function missingBasis(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || (s.kind !== 'If' && s.kind !== 'Check')) continue;
    const condition = conditionOf(s.units.slice(1));
    const names = conjuncts(condition).map((c) => filled(p, c, s.index)).filter((x): x is string => x !== null);
    if (!names.length || condition.k === 'or') continue;
    // `CHECK` in a loop leaves the whole record out: that is no check skipped and no value of zero.
    if (s.kind === 'Check' && around(p, s.index).some(isLoop)) continue;
    const block = s.kind === 'If' ? around(p, s.index)[0] : null;
    const unit = unitAround(p, s.index);
    const loop = around(p, s.index).find(isLoop);
    const guarded = block ? body(p, block.branches[0]) : inside(p, { first: s.index + 1, last: Math.min(loop?.last ?? unit.last, unit.last) });
    const by = names.map((n) => ({ name: n, line: guarded.find((x) => divides(x, n)) })).find((x) => x.line);
    if (!by?.line || told.has(by.name)) continue;
    const { name, line } = by;
    // Without a pack size there is nothing to round to, and nothing is missing.
    if (line.units.some((x) => x.up === 'MOD')) continue;
    const from = giver(p, s, name);
    const said = word(p, name);
    const target = writesOf(line)[0]?.name;
    const wanted = target ? word(p, target) : null;
    if (block && hasOther(p, block)) {
      const other = block.branches.find((b) => b.head !== null && p.lines[b.head].kind === 'Else');
      const set = other && target ? body(p, other).find((x) => x.kind === 'Assignment' && x.units.length === 3 && x.units[0].up === target) : undefined;
      const lit = set ? literalOf(p, set.units[2], set.index) : null;
      if (!set || numberOf(lit) === null || /^9{3,}(?:\.9+)?$/.test((lit as string).trim())) continue;
      told.add(name);
      const zero = Number(lit) === 0;
      out.push({
        kind: 'missing-value-replaced',
        title: `${missing(said)}, ${wanted ? `the ${wanted}` : 'the result'} counts as ${value(lit as string)}`,
        detail: `There is nothing to calculate with, so the program puts in ${value(lit as string)}. ${zero ? 'Nobody sees that something was missing.' : 'The record then looks like a perfectly good one.'}`,
        question: `Is ${value(lit as string)} the right answer when the ${said ?? 'basis'} is missing, or should somebody look at it?`,
        lineStart: set.row, lineEnd: set.endRow, proof: [s.row, set.row], weight: zero ? 1 : 2,
      });
      continue;
    }
    const later = guarded.filter((x) => x.index > line.index && ['If', 'ElseIf'].includes(x.kind) && target && reads(x, target));
    const check = later.find((x) => { const b = around(p, x.index)[0]; return b && body(p, b.branches[0]).some((y) => finding(p, y)); })
;
    // A total of nothing says there are no records, not that something is missing.
    const total = from !== null && (from.kind === 'Add' || (from.kind === 'Assignment' && reads(from, name)));
    if (check && total) continue;
    if (check) {
      told.add(name);
      out.push({
        kind: 'check-skipped-when-missing',
        title: `${missing(said)}, the check is skipped`,
        detail: `The program compares with ${said ? `the ${said}` : 'another value'}. Where there is none, it makes no comparison and the record passes without a note.`,
        question: `Should a record ${lower(missing(said))} pass, or be shown to somebody?`,
        lineStart: s.row, lineEnd: s.endRow, proof: [...new Set([s.row, line.row, check.row])].sort((a, b) => a - b), weight: 2,
      });
    } else if (block && target && unconverted(p, target, line, s)) {
      told.add(name);
      out.push({
        kind: 'unit-not-converted',
        title: `Without a conversion factor, the ${wanted && !wanted.includes('conversion') ? wanted : 'quantity'} is taken as it was entered`,
        detail: 'When the units differ and no factor is maintained, the number goes on unchanged in the other unit, without a note.',
        question: 'Should such an entry be refused, or shown to somebody?',
        lineStart: s.row, lineEnd: s.endRow, proof: [s.row, line.row], weight: 3,
      });
    } else if (said && target && lookedUp(from) && startsAtZero(p, target, s) && !guarded.some((x) => messageType(x)) && usedLater(p, target, line)) {
      told.add(name);
      out.push({
        kind: 'missing-value-is-zero',
        title: `${without(said)}, ${wanted ? `the ${wanted}` : 'the calculated value'} stays at zero`,
        detail: 'The calculation is left out when that information is missing, and nobody is told. Totals and limits then work with zero.',
        question: 'Should such a record go on with zero, or be shown to somebody?',
        lineStart: s.row, lineEnd: s.endRow, proof: [s.row, line.row], weight: 2,
      });
    }
  }
  return out;
}

/**
 * A quantity that keeps its number when no factor is found: the routine first takes the entered number over and replaces
 * it by number times numerator over denominator only when both were read.
 */
function unconverted(p: Program, target: string, line: Line, s: Line): boolean {
  const before = giver(p, s, target);
  if (before?.kind !== 'Assignment' || before.units.length !== 3 || before.units[2].kind !== 'name') return false;
  const factor = line.units.some((x) => /UMREZ|UMREN|NUMERATOR|DENOMINATOR/.test(x.up));
  return factor && line.units.slice(2).some((x) => x.up === before.units[2].up || x.up === target);
}

/**
 * Is the result empty when the calculation is left out? Proven where the routine cleared it (or its record) before, or
 * where it is the result a method hands back. A program that asks for zero afterwards has an answer of its own.
 */
function startsAtZero(p: Program, target: string, s: Line): boolean {
  const unit = unitAround(p, s.index);
  const zero = (x: Line) => ['If', 'ElseIf', 'Check'].includes(x.kind)
    && tests(conditionOf(x.units.slice(1))).some((t) => subjectOf(t) === target && (t.op === '=' || t.op === '<>') && t.right.length === 1 && [null, 0].includes(numberOf(literalOf(p, t.right[0], x.index) || '0')));
  if (p.lines.some((x) => !x.dead && x.index > s.index && x.index <= unit.last && zero(x))) return false;
  for (let i = s.index - 1; i >= unit.first; i--) {
    const x = p.lines[i];
    if (x.dead || !writesOf(x).some((w) => touches(w.name, target))) continue;
    if (x.kind === 'MoveCorresponding') continue;
    return x.kind === 'Clear' || (x.kind === 'Assignment' && x.units.length === 3 && numberOf(literalOf(p, x.units[2], x.index)) === 0);
  }
  return declarationOf(p, target, s.index)?.kind === 'methodParameter';
}

/** "Without a price"; without a word for it "Without a value to compare with". */
const missing = (said: string | null): string => (said ? without(said) : 'Without a value to compare with');

/** Is the result compared or added up anywhere? A value that is only shown says by itself that it is empty. */
function usedLater(p: Program, name: string, line: Line): boolean {
  const field = name.split('-').pop() as string;
  const result = unitAround(p, line.index).kind === 'method' && declarationOf(p, name, line.index)?.kind === 'methodParameter';
  return result || p.lines.some((x) => !x.dead && x.index !== line.index && x.units.some((y) => y.kind === 'name' && y.up.split('-').pop() === field)
    && (['If', 'ElseIf', 'Check', 'Add', 'Collect', 'Sum', 'While'].includes(x.kind) || (x.kind === 'Assignment' && x.units.some((y) => y.up === '+'))));
}

/**
 * A value nobody could convert or find that goes on as zero.
 *
 * Proof: the branch behind the failed conversion or read sets the field to zero, does not leave, and a later comparison
 * reads the field.
 */
export function failureCountsAsZero(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (b.kind !== 'if' || b.opener === null || p.lines[b.opener].dead) continue;
    const s = p.lines[b.opener];
    const c = conditionOf(s.units.slice(1));
    if (c.k !== 'test' || subjectOf(c.test) !== 'SY-SUBRC' || c.test.op !== '<>') continue;
    const before = p.lines[s.index - 1];
    const rate = before?.kind === 'CallFunction' && /CURRENCY|EXCHANGE|RATE/.test(before.units[2]?.value?.toUpperCase() ?? '');
    if (!rate) continue;
    const lines = body(p, b.branches[0]);
    const set = lines.find((x) => (x.kind === 'Clear' && x.units.length === 2) || (x.kind === 'Assignment' && x.units.length === 3 && numberOf(literalOf(p, x.units[2], x.index)) === 0));
    const name = set ? writesOf(set)[0]?.name : undefined;
    if (!set || !name || lines.some((x) => ['Return', 'Continue', 'Exit', 'Stop'].includes(x.kind) || /^[EAX]$/.test(messageType(x) ?? ''))) continue;
    if (!writesOf(before).some((w) => w.name === name)) continue;
    out.push({
      kind: 'failure-counts-as-zero',
      title: 'Without an exchange rate, the amount counts as zero',
      detail: 'When the conversion fails the program goes on with zero. Limits that look at the amount then treat a large one like nothing.',
      question: 'Should such a case stop and wait for the rate?',
      lineStart: set.row, lineEnd: set.endRow, proof: [s.row, set.row], weight: 3,
    });
  }
  return out;
}

const UNIT_FIELD = /(?:^|[-_])(?:MEINS|GEWEI|VRKME|BSTME|ALTME|VOLEH|MEINH|UNIT|EINHEIT|WAERS|WAERK|CURR|CURRENCY|HWAER)$/;

/**
 * One unit is converted, every other one is taken as it is.
 *
 * Proof: the decision tests a unit or currency field for stated values and calculates only in those cases; the other
 * path keeps the number unchanged.
 */
export function onlyOneUnitConverted(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (b.kind !== 'if' || b.opener === null || p.lines[b.opener].dead || b.branches.length > 2) continue;
    const s = p.lines[b.opener];
    const c = conditionOf(s.units.slice(1));
    if (c.k !== 'test' || c.test.op !== '=' || c.test.right.length !== 1) continue;
    const field = subjectOf(c.test);
    const lit = literalOf(p, c.test.right[0], s.index);
    if (!field || !lit?.trim() || !UNIT_FIELD.test(field)) continue;
    const set = body(p, b.branches[0]).find((x) => x.kind === 'Assignment' && x.units.some((y, i) => (y.up === '/' || y.up === '*') && Math.abs(numberOf(literalOf(p, x.units[i + 1], x.index)) ?? 0) > 1));
    if (!set) continue;
    const other = b.branches[1];
    if (other && (p.lines[other.head as number].kind !== 'Else' || body(p, other).some((x) => x.units.some((y) => y.up === '/' || y.up === '*') || messageType(x) || x.kind === 'CallFunction'))) continue;
    // Asked for again elsewhere, another unit may have its own treatment.
    if (p.lines.some((x) => !x.dead && x.index !== s.index && ['If', 'ElseIf', 'Case', 'Check'].includes(x.kind) && x.units.some((y) => y.up.split('-').pop() === field.split('-').pop()))) continue;
    const money = /WAER|CURR/.test(field);
    out.push({
      kind: 'only-one-unit-converted',
      title: `Only ${unitIs(lit)} converted, every other ${money ? 'currency' : 'unit'} is taken as it is`,
      detail: `An entry in a third ${money ? 'currency' : 'unit'} goes on with its number unchanged and without a note.`,
      question: `Which ${money ? 'currencies' : 'units'} really occur, and what should happen with an unexpected one?`,
      lineStart: s.row, lineEnd: s.endRow, proof: [s.row, set.row], weight: 1,
    });
  }
  return out;
}

/**
 * A check that only runs when an entry in the settings switches it on.
 *
 * Proof: the setting is read from a customer table, the check stands behind "found and switched on", and there is no
 * other path: a missing entry means no check.
 */
export function checkBehindSetting(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (b.kind !== 'if' || b.opener === null || b.branches.length !== 1 || p.lines[b.opener].dead) continue;
    const s = p.lines[b.opener];
    const read = p.lines[s.index - 1];
    if (read?.kind !== 'Select') continue;
    const table = read.units[read.units.findIndex((x) => x.up === 'FROM') + 1]?.up ?? '';
    if (!/^[ZY]|^\//.test(table)) continue;
    const parts = conjuncts(conditionOf(s.units.slice(1)));
    const on = parts.filter((c) => c.k === 'test' && c.test.op === '=' && c.test.right.length === 1 && ['X', '1', 'J', 'Y'].includes(literalOf(p, c.test.right[0], s.index) ?? ''));
    const found = parts.some((c) => c.k === 'test' && subjectOf(c.test) === 'SY-SUBRC' && c.test.op === '=');
    if (on.length !== 1 || !found || parts.length !== 2) continue;
    // A setting is asked by its own name, a record by the key of another one.
    const where = read.units.slice(read.units.findIndex((x) => x.up === 'WHERE'));
    if (!where.some((x) => x.kind === 'text')) continue;
    const told = body(p, b.branches[0]).filter((x) => /^[EAWX]$/.test(messageType(x) ?? ''));
    if (!told.length) continue;
    out.push({
      kind: 'check-behind-setting',
      title: 'A check only runs when an entry in the settings switches it on',
      detail: 'If the entry is missing or switched off, the program leaves the check out and says nothing.',
      question: 'Who looks after this setting, and should the check run when nobody maintained it?',
      lineStart: s.row, lineEnd: s.endRow, proof: [read.row, s.row, told[0].row], weight: 2,
    });
  }
  return out;
}

/** What a validity date stands beside in a read: the date the program works for, or today. */
const VALID = /(?:DATAB|DATBI|DATUV|DATUB|BEGDA|ENDDA|VALID_?(?:FROM|TO)|GUELTIG_?(?:AB|BIS)|GUELT|GILT_?(?:AB|BIS)|DATE_?(?:FROM|TO))$/;

/**
 * Prices, rates or conditions read as they are valid today although the program works for another period.
 *
 * Proof: the read compares the validity with the day of the run, or takes only the open-ended record, while the routine
 * gets a date, a month or a period from outside and does not use it in this read.
 */
export function validToday(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || (s.kind !== 'Select' && s.kind !== 'SelectLoop')) continue;
    const i = s.units.findIndex((x, k) => x.kind === 'name' && VALID.test(x.up.split('~').pop() ?? '') && /^(?:=|<=|>=|<|>|EQ|LE|GE|LT|GT)$/.test(s.units[k + 1]?.up ?? '')
      && (s.units[k + 2]?.up === 'SY-DATUM' || s.units[k + 2]?.value === '99991231'));
    if (i < 0) continue;
    const table = s.units[s.units.findIndex((x) => x.up === 'FROM') + 1]?.up ?? '';
    const what = recordOf(p, table);
    if (!what || told.has(table) || !/price|rate|condition|cost|surcharge|discount|tariff|premium|fee/.test(what)) continue;
    const other = period(p, s);
    if (!other || s.units.some((x) => touches(x.up, other.name))) continue;
    told.add(table);
    out.push({
      kind: 'valid-today-not-then',
      title: `The ${what} of today is used, not the one of the ${other.said}`,
      detail: `The program works for a given ${other.said}, but reads the ${what} that is valid on the day it runs. A later run can give another result for the same ${other.said}.`,
      question: `Should an old ${other.said} be calculated with the ${what} of that time?`,
      lineStart: s.row, lineEnd: s.endRow, proof: [...new Set([other.row, s.row])].sort((a, b) => a - b), weight: 2,
    });
  }
  return out;
}

/** The date or period the work is done for: an input of the screen or a parameter of the routine. */
function period(p: Program, s: Line): { name: string; said: string; row: number } | null {
  const unit = unitAround(p, s.index);
  for (const d of p.table.symbols) {
    if (!['parameter', 'functionParameter', 'methodParameter', 'attribute'].includes(d.kind)) continue;
    if (d.kind === 'methodParameter' && !unitNames(unit, d.scope)) continue;
    const said = word(p, d.name);
    if (!said || !/^(?:.* )?(?:month|period|date|year)$/.test(said) || /valid|posting date|to date|from date|changed|created/.test(said)) continue;
    const units = p.lines[d.statement].units;
    if (units.some((x) => x.up === 'SY-DATUM')) continue;
    return { name: d.name, said, row: d.row };
  }
  return null;
}

/** A branch that leaves the pass keeps the records of that currency out. */
const leaving = (p: Program, s: Line): boolean => around(p, s.index)[0]?.branches.some((b) => b.head === s.index && body(p, b).some(leaves)) ?? false;

const unitNames = (unit: Block, scope: string): boolean => !!unit.name && scope.toUpperCase().includes(` ${unit.name.toUpperCase().split('=>').pop()}#`);

/**
 * A total that adds amounts of different currencies.
 *
 * Proof: inside one loop the program treats the records by their currency, so there is more than one, and adds their
 * amounts to one field that is never started again for a new currency. No conversion stands in the program.
 */
export function mixedCurrencyTotal(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  if (p.lines.some((s) => s.kind === 'CallFunction' && /CONVERT|CURRENCY|EXCHANGE/.test(s.units[2]?.value?.toUpperCase() ?? ''))) return [];
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (!isLoop(b)) continue;
    const lines = inside(p, b);
    const test = lines.find((s) => ['If', 'ElseIf', 'Case'].includes(s.kind) && !leaving(p, s) && s.units.some((x) => x.kind === 'name' && /(?:WAERS|WAERK|CURRENCY|CURR)$/.test(x.up)) && s.units.some((x) => x.kind === 'text' && /^[A-Z]{3}$/.test(x.value ?? '')));
    if (!test || lines.some((s) => s.kind === 'AtGroup' || (s.kind === 'Assignment' && s.units.some((x) => x.up === '/' || x.up === '*') && test.index < s.index && around(p, s.index)[0]?.id === around(p, test.index)[0]?.id))) continue;
    for (const s of lines) {
      const sum = s.kind === 'Add' ? s.units[3]?.up : s.kind === 'Assignment' && s.units[2]?.up === s.units[0].up && s.units[3]?.up === '+' ? s.units[0].up : undefined;
      if (!sum || sum.startsWith('<')) continue;
      const added = s.kind === 'Add' ? s.units[1] : s.units[4];
      if (added?.kind !== 'name' || !/amount|value|difference|total|balance|price|cost|fee|tax/.test(word(p, added.up) ?? '')) continue;
      if (lines.some((x) => x.index !== s.index && writesOf(x).some((w) => w.sure && covers(w.name, sum)))) continue;
      out.push({
        kind: 'total-over-currencies',
        title: 'One total adds up amounts of different currencies',
        detail: `The records come in more than one currency, but the program adds the ${word(p, added.up)} of all of them as plain numbers.`,
        question: 'Who works with this total, and should there be one per currency?',
        lineStart: s.row, lineEnd: s.endRow, proof: [test.row, s.row].sort((x, y) => x - y), weight: 3,
      });
      return out;
    }
  }
  return out;
}

