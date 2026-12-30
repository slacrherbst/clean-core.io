import type { Block } from './program';
import type { TalkingPoint } from '../types';
import { conditionOf, conjuncts, disjuncts, subjectOf, type Condition } from './conditions';
import { around, body, inside, leaves, literalOf, messageType, numberOf, programOf, unitAround, writesOf, type Line, type Program, type Unit } from './program';
import { value } from './words';

/** Does anything behind the statement in its routine refuse or warn? Only then is something left out by leaving. */
function checksBehind(p: Program, s: Line, unit: Block): Line | null {
  const last = unit.kind === 'program' ? p.lines.length - 1 : unit.last;
  const says = (lines: readonly Line[]) => lines.find((x) => /^[EAW]$/.test(messageType(x) ?? ''));
  for (const x of inside(p, { first: s.index + 1, last })) {
    if (says([x])) return x;
    const form = x.kind === 'Perform' ? p.forms.get(x.units[1]?.up ?? '') : undefined;
    if (form && says(inside(p, form))) return x;
  }
  return null;
}

/** Leaving the routine: `EXIT`, `RETURN` outside a loop. An error message in the branch refuses the user, it exempts nobody. */
function exempts(p: Program, s: Line): boolean {
  if (around(p, s.index).some((b) => ['loop', 'do', 'while', 'select'].includes(b.kind))) return false;
  const b = around(p, s.index)[0];
  if (s.kind !== 'If' || !b) return false;
  const lines = body(p, b.branches[0]);
  return lines.length > 0 && lines.every((x) => ['Exit', 'Return', 'Clear', 'Free'].includes(x.kind)) && lines.some(leaves);
}

const named = (p: Program, u: readonly Unit[], at: number): string | null => (u.length === 1 ? literalOf(p, u[0], at)?.trim() || null : null);

/**
 * Checks that one user, or every background run, does not go through.
 *
 * Proof: `IF sy-uname = '…'. EXIT.` and `CHECK sy-uname <> '…'` leave the routine for that user; the messages that refuse
 * or warn stand behind it in the same routine. `sy-batch` is `X` in every background job, whoever started it.
 */
export function checksLeftOut(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const s of p.lines) {
    if (s.dead || (s.kind !== 'If' && s.kind !== 'Check') || !s.units.some((x) => x.up === 'SY-UNAME' || x.up === 'SY-BATCH')) continue;
    if (s.kind === 'If' ? !exempts(p, s) : around(p, s.index).some((b) => ['loop', 'do', 'while', 'select'].includes(b.kind))) continue;
    const c = conditionOf(s.units.slice(1));
    const parts: Condition[] = s.kind === 'If' ? disjuncts(c) : conjuncts(c);
    let user: string | null = null;
    let batch = false;
    for (const x of parts) {
      if (x.k !== 'test') continue;
      const lit = named(p, x.test.right, s.index);
      if (subjectOf(x.test) === 'SY-UNAME' && lit && x.test.op === (s.kind === 'If' ? '=' : '<>')) user = lit;
      if (subjectOf(x.test) === 'SY-BATCH' && ((s.kind === 'If' && x.test.op === '=' && lit === 'X') || (s.kind === 'Check' && x.test.op === '=' && x.test.right.length === 1 && literalOf(p, x.test.right[0], s.index)?.trim() === ''))) batch = true;
    }
    const check = user || batch ? checksBehind(p, s, unitAround(p, s.index)) : null;
    if (!check) continue;
    out.push({
      kind: 'checks-left-out',
      title: user ? `The user “${user}” skips the checks` : 'In a background run the checks are left out',
      detail: user ? 'The program leaves before the checks when this user is signed in. The name is written into the program.'
        : 'The program leaves before the checks when nobody sits in front of it, whoever planned the run and whatever it brings in.',
      question: user ? 'Who works with this user today, and is the exemption still needed?' : 'Who checks what comes in through background runs?',
      lineStart: s.row, lineEnd: s.endRow, proof: [s.row, check.row], weight: 3,
    });
  }
  return out;
}

/**
 * One entry in the settings that switches all checks off.
 *
 * Proof: the entry is read from a customer table by a name the program states; when it is found with the stated value
 * the routine is left, and the messages that refuse or warn stand behind it.
 */
export function settingSwitchesOff(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const s of p.lines) {
    const read = p.lines[s.index - 1];
    if (s.dead || s.kind !== 'If' || read?.kind !== 'Select' || !exempts(p, s)) continue;
    if (!/^[ZY]|^\//.test(read.units[read.units.findIndex((x) => x.up === 'FROM') + 1]?.up ?? '')) continue;
    const where = read.units.findIndex((x) => x.up === 'WHERE');
    // A setting is asked by its own name, a record by the key of another one.
    if (where < 0 || !read.units.slice(where).some((x) => x.kind === 'text') || read.units.slice(where).some((x) => x.kind === 'name' && x.up.includes('-') && !x.up.startsWith('SY-'))) continue;
    const parts = conjuncts(conditionOf(s.units.slice(1)));
    if (parts.length !== 2 || !parts.every((x) => x.k === 'test' && x.test.op === '=') || !parts.some((x) => x.k === 'test' && subjectOf(x.test) === 'SY-SUBRC')) continue;
    const check = checksBehind(p, s, unitAround(p, s.index));
    if (!check) continue;
    out.push({
      kind: 'setting-switches-checks-off',
      title: 'One entry in the settings switches all checks off',
      detail: 'When the entry says so, the program leaves before the first check and tells nobody.',
      question: 'Who may change this entry, and does anybody notice while the checks are off?',
      lineStart: s.row, lineEnd: s.endRow, proof: [read.row, s.row, check.row], weight: 3,
    });
  }
  return out;
}

/** Amounts SAP keeps in the currency of the document, and what a program names when it looks at that currency. */
const DOCUMENT_AMOUNT = /^(?:NETWR|WRBTR|RMWWR|NETPR|BRTWR|MWSBK|WAVWR|FAKSF)$/;
const CURRENCY = /WAER|CURR|KURS|KURRF|UKURS|EUR|DMBTR/;
/** A share of an amount has no currency. */
const SHARE = /PERC|PROZ|PRZ|PCT|RATIO|QUOTE|ANTEIL/;

/**
 * A limit in one currency held against amounts of any currency.
 *
 * Proof: the compared field is the amount of a document, which SAP keeps in the currency of that document; the limit is
 * a number the program states; no statement of the program looks at a currency or a rate.
 */
export function limitWithoutCurrency(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  if (p.lines.some((s) => s.units.some((x) => x.kind === 'name' && !/^(?:LIKE|TYPE)$/.test(x.up) && CURRENCY.test(x.up)))) return [];
  const last = (n: string): string => n.split(/[-~]/).pop() as string;
  // One step on: `x = item-netwr`, `SELECT SUM( netwr ) … INTO x`.
  const amounts = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || !['Assignment', 'Select', 'Add', 'Compute'].includes(s.kind)) continue;
    const w = writesOf(s);
    if (w.length === 1 && s.units.some((x) => x.kind === 'name' && x.up !== w[0].name && DOCUMENT_AMOUNT.test(last(x.up))) && !w[0].name.includes('-') && (s.kind !== 'Select' || s.units.filter((x) => DOCUMENT_AMOUNT.test(last(x.up))).length === 1 && s.units.length < 60)) amounts.add(w[0].name);
  }
  const found: Array<{ line: Line; n: number; lit: string }> = [];
  for (const s of p.lines) {
    if (s.dead || !['If', 'ElseIf', 'Check'].includes(s.kind)) continue;
    const walk = (c: Condition): Condition[] => (c.k === 'test' ? [c] : c.k === 'open' ? [] : c.parts.flatMap(walk));
    for (const c of walk(conditionOf(s.units.slice(1)))) {
      if (c.k !== 'test' || !['<', '<=', '>', '>='].includes(c.test.op) || c.test.right.length !== 1) continue;
      const name = subjectOf(c.test);
      const lit = literalOf(p, c.test.right[0], s.index);
      const n = numberOf(lit);
      if (!name || SHARE.test(name) || n === null || n < 10 || !(amounts.has(name) || (name.includes('-') && DOCUMENT_AMOUNT.test(last(name))))) continue;
      found.push({ line: s, n, lit: lit as string });
    }
  }
  if (!found.length) return [];
  const top = found.reduce((a, b) => (b.n > a.n ? b : a));
  return [{
    kind: 'limit-without-currency',
    title: `The limit of ${value(top.lit)} is compared without looking at the currency`,
    detail: `The amount is in the currency of the document. ${value(top.lit)} yen and ${value(top.lit)} euro are treated the same.`,
    question: 'Do documents in other currencies occur here, and which currency is the limit meant in?',
    lineStart: top.line.row, lineEnd: top.line.endRow, proof: [top.line.row], weight: 2,
  }];
}
