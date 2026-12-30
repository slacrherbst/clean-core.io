import { conjuncts, disjuncts, subjectOf, type Condition } from '../effect/conditions';
import { covers, declarationOf, programOf, reads, touches, writesOf, type Line, type Program } from '../effect/program';
import { NEUTRAL, value, word } from '../effect/words';
import { some } from '../nouns';
import type { TalkingPoint } from '../types';
import { around, body, branchOf, capital, condition, leaves, literalOf, notes, numberOf, OWN_SIGN, point, readBefore, readWhat, unitAround } from './base';

type Options = { engineVersion: string | null };

/** `sy-subrc` against zero: against another number, "equal" is the way of the missing record, not of the found one. */
const asksZero = (p: Program, s: Line, c: Condition, op: '=' | '<>'): boolean =>
  c.k === 'test' && subjectOf(c.test) === 'SY-SUBRC' && c.test.op === op && c.test.right.length === 1 && numberOf(literalOf(p, c.test.right[0], s.index)) === 0;
/** `IF sy-subrc <> 0`, `IF sy-subrc <> 0 OR x = 0`. */
const asksMissing = (p: Program, s: Line): boolean => disjuncts(condition(s)).some((c) => asksZero(p, s, c, '<>'));
const asksFound = (p: Program, s: Line): boolean => asksZero(p, s, condition(s), '=');

/**
 * Where an entry is missing, the program goes on with a value of its own.
 *
 * Proof: a read looks for a record, the branch for "not found" gives a field another value and neither leaves nor
 * notes anything, and the field is read afterwards.
 */
export function defaultWhenNotFound(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const found: Array<{ point: TalkingPoint; sure: boolean }> = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || s.kind !== 'If') continue;
    const read = readBefore(p, s.index);
    if (!read) continue;
    const at = branchOf(p, s);
    if (!at) continue;
    let branch = asksMissing(p, s) ? at.branch : null;
    if (!branch && asksFound(p, s)) branch = at.block.branches.find((b) => b.head !== null && p.lines[b.head].kind === 'Else') ?? null;
    if (!branch) continue;
    const lines = body(p, branch);
    if (lines.some((x) => leaves(x) || notes(x) || ['Perform', 'CallFunction', 'Select', 'MethodCall', 'Insert', 'Add'].includes(x.kind))) continue;
    const set = lines.find((x) => x.kind === 'Assignment' && x.units.length === 3 && !/^(?:'X'|SPACE|ABAP_TRUE|ABAP_FALSE|''|' ')$/.test(x.units[2].up) && !OWN_SIGN.test(x.units[0].up));
    if (!set) continue;
    const name = set.units[0].up;
    const lit = literalOf(p, set.units[2], set.index);
    const what = readWhat(p, read);
    const target = word(p, name);
    if ((!what && !target) || told.has(name)) continue;
    const used = p.lines.some((x) => !x.dead && x.index > set.index && reads(x, name)) || /parameter/i.test(declarationOf(p, name, set.index)?.kind ?? '');
    if (!used) continue;
    told.add(name);
    const other = set.units[2].kind === 'name' && lit === null ? word(p, set.units[2].up) : null;
    const goes = lit !== null && lit.trim() ? `${/[a-z]/.test(lit) ? `“${lit.trim()}”` : value(lit)}${target && target !== NEUTRAL ? ` for the ${target}` : ' instead'}` : other ? `the ${other}` : 'another value';
    found.push({ sure: !!what, point: point('default-when-not-found', numberOf(lit) === null && !other ? 1 : 2, s, [read, set],
      `Where no ${what ?? `${target === NEUTRAL ? '' : `${target} `}entry`} is found, the program goes on with ${goes}`,
      'The program does not say that nothing was found. The result does not show that this value is a stand-in.',
      'Is this the right answer when the entry is missing, or should somebody hear about it?') });
  }
  return found.sort((a, b) => Number(b.sure) - Number(a.sure)).slice(0, 2).map((x) => x.point);
}

/** Fields that say which part of the company a record belongs to. */
const ORG: Readonly<Record<string, string>> = { WERKS: 'plant', BUKRS: 'company code', VKORG: 'sales organization', EKORG: 'purchasing organization', KOKRS: 'controlling area', LGNUM: 'warehouse', BWKEY: 'plant', LGORT: 'storage location', VSTEL: 'shipping point', KKBER: 'credit control area', VTWEG: 'distribution channel', PERSA: 'personnel area' };

/**
 * One part of the company stands in the program itself.
 *
 * Proof: a read compares the plant, company code or sales organization with a text or a constant.
 */
export function fixedOrganization(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const at = new Map<string, { said: string; lines: Line[]; what: string | null }>();
  for (const s of p.lines) {
    if (s.dead || !['Select', 'SelectLoop'].includes(s.kind)) continue;
    const from = s.units.findIndex((x) => x.up === 'WHERE');
    if (from < 0) continue;
    s.units.forEach((x, i) => {
      const field = x.up.split(/[~-]/).pop() ?? '';
      // In the tables of the employees the same field is the personnel area.
      const staff = field === 'WERKS' && s.units.some((y, k) => s.units[k - 1]?.up === 'FROM' && /^PA\d{4}$/.test(y.up));
      const org = i > from && x.kind === 'name' && /^(?:=|EQ)$/.test(s.units[i + 1]?.up ?? '') ? (staff ? ORG.PERSA : ORG[field]) : undefined;
      const right = s.units[i + 2]?.up === '@' ? s.units[i + 3] : s.units[i + 2];
      const lit = org ? literalOf(p, right, s.index) : null;
      if (!org || !lit?.trim() || !/\d/.test(lit)) return;
      const key = `${org} ${lit.trim()}`;
      const have = at.get(key) ?? { said: key, lines: [], what: null };
      have.lines.push(s);
      have.what ??= readWhat(p, s);
      at.set(key, have);
    });
  }
  // A program written for one plant names it everywhere; the point is the read that names it beside others.
  const best = [...at.values()].sort((a, b) => Number(!!b.what) - Number(!!a.what) || a.lines[0].index - b.lines[0].index)[0];
  if (!best) return [];
  const others = [...at.values()].filter((x) => x !== best).map((x) => x.said).slice(0, 2);
  return [point('fixed-organization', 2, best.lines[0], best.lines.slice(1, 3),
    `The program always uses ${best.said}${best.what ? ` when it looks for the ${best.what}` : ''}`,
    `The value stands in the program itself, not in a setting. For another ${best.said.replace(/ \S+$/, '')} somebody has to change the program.${others.length ? ` ${capital(others.join(' and '))} ${others.length > 1 ? 'are' : 'is'} fixed the same way.` : ''}`,
    'Is this still right for every part of the company that uses the program?')];
}

/**
 * Something is read once and kept until the user signs off.
 *
 * Proof: the field outlives the call (`STATICS`, `CLASS-DATA`, the global data of a function group), and the read that
 * fills it stands behind the question whether it is already filled.
 */
export function keptForTheSession(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const pool = p.lines.some((s) => s.kind === 'Function' || s.kind === 'FunctionPool');
  for (const s of p.lines) {
    if (s.dead || !['Select', 'SelectLoop'].includes(s.kind)) continue;
    const unit = unitAround(p, s.index);
    const names = [...writesOf(s).map((w) => w.name)];
    const kept: Line[] = [];
    // Put into the kept table right behind the read.
    for (const x of p.lines.slice(s.index + 1, s.index + 8)) if (x.kind === 'Insert' || x.kind === 'Append') { const t = x.units[x.units.findIndex((y) => y.up === 'TABLE' || y.up === 'TO') + (x.units.some((y) => y.up === 'TABLE') ? 1 : 1)]; if (t?.kind === 'name') { names.push(t.up); kept.push(x); } }
    for (const name of names) {
      const d = declarationOf(p, name, s.index);
      if (!d) continue;
      const decl = p.lines[d.statement];
      const lasting = decl.kind === 'Statics' || decl.kind === 'ClassData' || (pool && d.scope === 'global' && decl.kind === 'Data');
      if (!lasting) continue;
      const signs = p.lines.filter((x) => (x.kind === 'Statics' || x.kind === 'ClassData') && x !== decl).map((x) => x.units[1]?.up ?? '');
      const guard = around(p, s.index).filter((b) => b.kind === 'if' && b.opener !== null).map((b) => p.lines[b.opener!]).find((h) => {
        const c = conjuncts(condition(h));
        return c.some((x) => x.k === 'test' && (() => {
          const n = subjectOf(x.test);
          if (!n) return false;
          if (touches(n, name)) return true;
          if (signs.includes(n)) return true;
          return n === 'SY-SUBRC' && readBefore(p, h.index)?.units.some((y) => y.up === name) === true;
        })());
      });
      if (!guard) continue;
      // Emptied somewhere: not kept.
      if (p.lines.some((x) => !x.dead && ['Clear', 'Refresh', 'Free'].includes(x.kind) && x.units[1] && covers(x.units[1].up, name) && unitAround(p, x.index) !== unit)) continue;
      const what = readWhat(p, s);
      return [point('kept-for-the-session', 2, s, [decl, guard, ...kept.slice(0, 1)],
        `${what && what !== 'entry' ? `The ${what} is` : 'Settings are'} read once and then kept in memory`,
        'The program reads this the first time it is needed. A correction made meanwhile has no effect until the work is started anew.',
        'Does a correction have to count at once, or is it enough at the next start?')];
    }
  }
  return [];
}

/** Only the record without an end date is taken. */
export function onlyOpenEnded(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of p.lines) {
    if (s.dead || !['Select', 'SelectLoop'].includes(s.kind)) continue;
    const i = s.units.findIndex((x, k) => x.kind === 'name' && /^(?:=|EQ)$/.test(s.units[k + 1]?.up ?? '') && s.units[k + 2] && literalOf(p, s.units[k + 2], s.index) === '99991231');
    if (i < 0) continue;
    const what = readWhat(p, s);
    return [point('only-open-ended', 2, s, [],
      `Only ${some(what ?? 'record')} without an end date counts`,
      'The program looks for the entry that is valid until 31.12.9999. An entry that is valid today but ends on a known date is treated as if it did not exist.',
      'Do entries with a planned end occur, and should they count until then?')];
  }
  return [];
}

