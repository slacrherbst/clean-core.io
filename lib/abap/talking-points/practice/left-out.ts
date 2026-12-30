import { conjuncts, subjectOf, tests } from '../effect/conditions';
import { declarationOf, programOf, type Line, type Program } from '../effect/program';
import { value, word } from '../effect/words';
import { inWords, several, some } from '../nouns';
import type { TalkingPoint } from '../types';
import {
  aboutBusiness, around, body, branchOf, capital, caseWords, condition, headOf, innerLoop, isLoop, listed, literalOf, messageType, notes, numberOf,
  option, OWN_SIGN, point, QUIET, quoted, restOf, runsAgain, unitAround, verdictAsked, whichOnes,
} from './base';

type Options = { engineVersion: string | null };

/** Does the program itself give the field its values, so that no other value can come: fixed texts only, or fixed texts of the callers? */
function settled(p: Program, at: Line, name: string): boolean {
  const tail = name.includes('-') ? name.slice(name.indexOf('-')) : null;
  const sets = p.lines.filter((x) => !x.dead && x.kind === 'Assignment' && x.units[1]?.up === '=' && (x.units[0].up === name || (tail !== null && x.units[0].up.endsWith(tail))));
  // Handed on from the same field of another record.
  const own = sets.filter((x) => !(x.units.length === 3 && tail !== null && x.units[2].up.endsWith(tail)));
  if (own.length > 1 && own.every((x) => x.units.length === 3 && literalOf(p, x.units[2], x.index) !== null)) return true;
  const unit = unitAround(p, at.index);
  if (unit.kind !== 'form' || /parameter/i.test(declarationOf(p, name, at.index)?.kind ?? '') === false) return false;
  const calls = p.lines.filter((x) => !x.dead && x.kind === 'Perform' && x.units[1]?.up === unit.name?.toUpperCase());
  return calls.length > 0 && calls.every((x) => x.units.some((y) => y.kind === 'text'));
}

/** Did the program give the result a value right before the decision? The other cases keep that one. */
function preset(p: Program, s: Line, arms: Line[][]): boolean {
  const before = p.lines.slice(Math.max(0, s.index - 4), s.index).filter((x) => x.kind === 'Assignment').map((x) => x.units[0].up);
  return before.some((n) => arms.every((a) => a.some((x) => x.kind === 'Assignment' && x.units[0].up === n)));
}

/**
 * A kind of record the program lists and does nothing for, or does not know at all.
 *
 * Proof: a `CASE` on a field of the record gives at least two values a treatment of their own, and the `WHEN` of
 * another value, or of all others, holds no statement; or there is no `WHEN OTHERS`.
 */
export function kindsWithoutTreatment(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (b.kind !== 'case' || b.opener === null || p.lines[b.opener].dead) continue;
    const s = p.lines[b.opener];
    const subject = s.units[1];
    if (s.units.length !== 2 || subject.kind !== 'name' || subject.part || option(p, subject.up, s.index)) continue;
    const arms = b.branches.filter((x) => x.head !== null && p.lines[x.head].kind === 'When');
    // A sign of the program itself is worth a word only where the source names "all others" and does nothing for them.
    if (OWN_SIGN.test(subject.up) && (/^SY-|_OK$|UCOMM|OKCODE|OK_CODE|FCODE|SCREEN/.test(subject.up) || !arms.some((x) => p.lines[x.head as number].units[1]?.up === 'OTHERS' && !body(p, x).length))) continue;
    const busy = arms.filter((x) => body(p, x).length > 0);
    if (busy.length < 2) continue;
    const said = OWN_SIGN.test(subject.up) ? null : word(p, subject.up);
    const empty = arms.filter((x) => !body(p, x).length && p.lines[x.head as number].units[1]?.up !== 'OTHERS');
    const others = arms.find((x) => p.lines[x.head as number].units[1]?.up === 'OTHERS');
    const rest = (!others || !body(p, others).length) && !settled(p, s, subject.up) && !preset(p, s, busy.map((x) => body(p, x)));
    if (/decimal/i.test(said ?? '')) continue;
    if (!empty.length && !rest) continue;
    const named = empty.flatMap((x) => { const h = p.lines[x.head as number]; return h.units.slice(1).filter((y) => y.up !== 'OR').map((y) => literalOf(p, y, h.index)); }).filter((x): x is string => !!x?.trim()).map(value);
    const what = said ?? 'kind';
    const heads = [...empty, ...(others && rest ? [others] : [])].map((x) => p.lines[x.head as number]);
    const last = p.lines[arms[arms.length - 1].head as number];
    out.push(point('kind-without-treatment', 2, s, heads.length ? heads : [last],
      named.length && !rest ? `${named.length > 1 ? `${listed(named)} are listed as ${what}, but the program does nothing for them` : `${capital(what)} ${named[0]} is listed, but the program does nothing for it`}` : `An unknown ${several(what) ? `value of the ${what}` : what} passes without a rule and without a note`,
      `${capital(inWords(busy.length))} cases of the ${what} have a rule of their own${named.length && !rest ? `, ${named.length > 1 ? 'these have' : 'this one has'} none` : ''}.${named.length && rest ? ` ${capital(listed(named))} ${named.length > 1 ? 'are' : 'is'} listed, but nothing happens there.` : ''}${rest ? ' For every other value the program goes on as if there were nothing to decide.' : ''}`,
      `Which other ${said ? `values of the ${said}` : 'kinds'} really occur, and should somebody hear about them?`));
  }
  // The decision that does most is the one worth a word; the rest says the same again.
  return out.slice(0, 2);
}

/** `IF … CONTINUE.`, `CHECK …`: the condition under which a record is left, and nothing else is done. */
function silentWay(p: Program, s: Line): { head: Line; not: boolean } | null {
  if (s.kind === 'Check') return { head: s, not: true };
  if (!['Continue', 'Exit', 'Return'].includes(s.kind)) return null;
  const head = headOf(p, s);
  if (!head || (head.kind !== 'If' && head.kind !== 'ElseIf')) return null;
  const at = branchOf(p, head);
  if (!at || body(p, at.branch).some((x) => x !== s && !QUIET.has(x.kind))) return null;
  // An `EXIT` in a loop ends the loop, not the record.
  if (s.kind === 'Exit' && around(p, s.index).find((b) => isLoop(b) || ['form', 'method', 'function'].includes(b.kind)) && isLoop(around(p, s.index).find((b) => isLoop(b) || ['form', 'method', 'function'].includes(b.kind))!)) return null;
  return { head, not: false };
}

/** Does leaving here end the work on the record: directly in the pass over the records, or in a routine that is all the pass does last? */
function leavesTheRecord(p: Program, s: Line): boolean {
  const loop = innerLoop(p, s);
  if (loop) return loop.kind === 'loop' || loop.kind === 'select';
  const unit = unitAround(p, s.index);
  if (unit.kind !== 'form') return false;
  const calls = p.lines.filter((x) => !x.dead && x.kind === 'Perform' && x.units[1]?.up === unit.name?.toUpperCase());
  return calls.length === 1 && innerLoop(p, calls[0]) !== null && ['EndLoop', 'EndSelect'].includes(p.lines[calls[0].index + 1]?.kind ?? '');
}

/**
 * Records are left out, and the program says so nowhere.
 *
 * Proof: inside the pass over the records a `CHECK`, `CONTINUE` or `EXIT` leaves the record on a condition about the
 * record, and its branch holds no message, no list line, no count and no reason.
 */
export function leftOutSilently(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const found: Array<{ line: Line; said: string; which: string; missing: boolean }> = [];
  for (const s of p.lines) {
    if (s.dead) continue;
    const way = silentWay(p, s);
    if (!way || !runsAgain(p, s) || !leavesTheRecord(p, s)) continue;
    const c = condition(way.head, way.not);
    if (verdictAsked(p, c, way.head.index) || way.head.units.some((x) => x.up.endsWith('[]'))) continue;
    if (!aboutBusiness(c) || tests(c).some((t) => t.right.some((x) => /^['`][EAWIS]['`]$/.test(x.up)))) continue;
    const said = caseWords(p, c, way.head.index);
    if (!said || found.some((f) => f.said === said)) continue;
    // Its own row of a table of messages, or the deletion mark every program looks at.
    if (/message|deletion|deleted|already there/i.test(said)) continue;
    // Nothing to do for it, or the same one as before.
    if (/ zero(?: or less)?$/.test(said) || way.head.units.some((x) => /(?:^|_)(?:LAST|PREV|OLD|ALT)$/.test(x.up))) continue;
    found.push({ line: way.head, said, which: whichOnes(p, c, way.head.index) as string, missing: /^no .* found$/.test(said) });
  }
  if (!found.length) return [];
  const top = [...found.filter((f) => f.missing), ...found.filter((f) => !f.missing)].slice(0, 3).sort((a, b) => a.line.index - b.line.index);
  const more = found.length - top.length;
  return [point('left-out-without-a-note', top.some((f) => f.missing) ? 2 : 1, top[0].line, top.map((f) => f.line),
    top.length > 1 ? 'Several kinds of records are skipped, and nobody is told' : `Records ${top[0].which} are skipped, and nobody is told`,
    `${top.length > 1 ? `It skips ${listed([...top.map((f) => `records ${f.which}`), ...(more ? [`${inWords(more)} more ${more > 1 ? 'kinds' : 'kind'}`] : [])])}.` : 'The program simply goes on to the next record.'} At that place it writes no message, no line and no count.`,
    'Who would notice today that such a record is missing in the result?')];
}

/** What a check does to the record: it refuses, warns, or writes a finding in words. */
const checks = (p: Program, s: Line): boolean => /^[EWA]$/.test(messageType(s) ?? '') || s.kind === 'Raise' || (s.kind === 'Perform' && /CHECK|PRUEF|PRF|VALID|KONTROLL/.test(s.units[1]?.up ?? ''))
  || (notes(s) && !['Write', 'Append'].includes(s.kind) && !(s.kind === 'Perform' && !/CHECK|ERR|FEHL|REJECT|PROT|LOG|MSG/.test(s.units[1]?.up ?? '')) && (s.kind !== 'Assignment' || quoted(s) !== null) && headOf(p, s) !== null);

/**
 * For one kind of case the routine ends early, and the checks that follow are not made.
 *
 * Proof: a branch about the record leaves the routine without refusing anything, and behind it, in the same routine,
 * stand conditions that refuse, warn or give a reason.
 */
export function endsBeforeTheChecks(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: Array<{ said: string; proof: Line[]; after: Line[] }> = [];
  const exit = !p.lines.some((x) => ['Report', 'Program', 'StartOfSelection', 'FunctionPool'].includes(x.kind));
  for (const s of p.lines) {
    if (s.dead || !['Exit', 'Return', 'Check'].includes(s.kind) || s.units.length > 1 && s.kind !== 'Check') continue;
    const unit = unitAround(p, s.index);
    if (!['form', 'method', 'function'].includes(unit.kind) && !exit) continue;
    if (around(p, s.index).some(isLoop)) continue;
    const head = s.kind === 'Check' ? s : headOf(p, s);
    if (!head || head.kind === 'Else') continue;
    const at = s.kind === 'Check' ? null : branchOf(p, head);
    if (s.kind !== 'Check' && (!at || body(p, at.branch).some((x) => notes(x) || x.kind === 'Add' || (x.kind === 'Assignment' && quoted(x) !== null) || /^[EWAIS]$/.test(messageType(x) ?? '')))) continue;
    let said: string | null = null;
    if (head.kind === 'When') {
      const subject = at?.block.opener !== null && at ? p.lines[at.block.opener!].units[1] : undefined;
      const values = head.units.slice(1).filter((x) => x.up !== 'OR').map((x) => literalOf(p, x, head.index));
      const w = subject?.kind === 'name' && !OWN_SIGN.test(subject.up) ? word(p, subject.up) : null;
      if (!subject || OWN_SIGN.test(subject.up)) continue;
      said = head.units[1]?.up === 'OTHERS' ? (w ? `with an unknown ${w}` : null) : w && values.every((v) => v?.trim()) ? `with ${w} ${listed(values.map((v) => value(v as string)), 'or')}` : null;
    } else {
      const c = condition(head, s.kind === 'Check');
      if (!aboutBusiness(c) || tests(c).some((t) => { const n = subjectOf(t); return n !== null && option(p, n, head.index); })) continue;
      // "Nothing there" and "already done" end the work: there is nothing left to check.
      if (tests(c).some((t) => subjectOf(t) === 'SY-SUBRC') || verdictAsked(p, c, head.index) || tests(c).some((t) => /AMPEL|STATUS|RESULT|ERGEBNIS/.test(subjectOf(t) ?? ''))) continue;
      // Its own result, found a few lines before.
      if (tests(c).some((t) => { const n = subjectOf(t); return n !== null && t.right.length === 1 && (literalOf(p, t.right[0], head.index) ?? '-').trim() === '' && p.lines.some((x) => x.index < head.index && x.kind === 'Assignment' && x.units[0].up === n && unitAround(p, x.index) === unit); })) continue;
      // Neither does "nothing left": a number of the program itself that is zero.
      if (tests(c).some((t) => !subjectOf(t)?.includes('-') && t.right.length === 1 && numberOf(literalOf(p, t.right[0], head.index)) === 0)) continue;
      said = whichOnes(p, c, head.index);
    }
    if (!said) continue;
    const after = restOf(p, s).filter((x) => x.index > (at?.block.last ?? s.index) && checks(p, x));
    if (!after.length) continue;
    out.push({ said, proof: [head, s], after });
  }
  // Two ways past the same checks are one matter.
  const [a, b] = out;
  const both = !!b && b.after.some((x) => a.after.includes(x));
  return (both ? [[a, b]] : out.slice(0, 2).map((x) => [x])).map((ways) => {
    const after = ways[0].after;
    return point('ends-before-the-checks', 2, ways[0].proof[0], [...ways.flatMap((x) => x.proof), ...ways.flatMap((x) => x.after.slice(0, 2))],
      ways.length > 1 ? 'Later checks are left out for two kinds of cases' : `Later checks are left out for cases ${ways[0].said}`,
      `${ways.length > 1 ? `This concerns ${listed(ways.map((x) => `cases ${x.said}`))}. ` : ''}The step ends early${after.length > 1 ? `, before ${inWords(after.length)} more checks or findings` : ', before the check that follows'}. These cases never get that far.`,
      'Should these cases really be free of the other checks?');
  });
}

/** Does the condition ask for the field to be there: `x <> space`, `x > 0`? */
function askedFor(p: Program, s: Line): string | null {
  for (const c of conjuncts(condition(s))) {
    if (c.k !== 'test' || (c.test.op !== '<>' && c.test.op !== '>') || c.test.right.length !== 1) continue;
    const lit = literalOf(p, c.test.right[0], s.index);
    const name = subjectOf(c.test);
    if (name && !OWN_SIGN.test(name) && !option(p, name, s.index) && lit !== null && (lit.trim() === '' || numberOf(lit) === 0)) return name;
  }
  return null;
}

/**
 * A check that is made only when a field is filled.
 *
 * Proof: the condition asks for the field and compares it in the same breath, or a second condition inside it refuses,
 * warns or gives a reason; there is no branch for the empty field.
 */
export function checkOnlyWhenFilled(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || s.kind !== 'If') continue;
    const c = condition(s);
    const name = c.k === 'or' ? null : askedFor(p, s);
    const at = name ? branchOf(p, s) : null;
    if (!name || !at || at.block.branches.length > 1) continue;
    const inner = body(p, at.branch);
    const compared = conjuncts(c).some((x) => x.k === 'test' && subjectOf(x.test) === name && ['<', '>', '<=', '>=', '<>'].includes(x.test.op) && !(x.test.right.length === 1 && ['', '0'].includes((literalOf(p, x.test.right[0], s.index) ?? '-').trim())));
    const check = inner.find((x) => checks(p, x) && x.kind !== 'Perform' && (compared ? headOf(p, x) === s : headOf(p, x) !== s));
    // The branch works something out: a step, not a check.
    const works = !check || (check.kind === 'Assignment' && inner.some((x) => x.kind === 'Assignment' && x !== check && headOf(p, x) === headOf(p, check) && x.units[2]?.kind === 'name'));
    const finding = check ?? (compared ? inner.find((x) => x.kind === 'Assignment' && x.units[0].up.includes('-') || x.kind === 'Assignment' && /parameter/i.test(declarationOf(p, x.units[0].up, x.index)?.kind ?? '')) : undefined);
    // A reason that was found is no field somebody left empty.
    const said = word(p, name);
    if (!finding || !said || told.has(name) || /reason|text|message|total|number of|count|difference|sum/i.test(said)) continue;
    if (!compared && !inner.some((x) => ['If', 'Select', 'ReadTable'].includes(x.kind))) continue;
    told.add(name);
    out.push(point('check-skipped-when-missing', 2, s, [finding],
      `Without ${some(said)}, ${works ? 'this step is left out' : 'the check is skipped'}`,
      works ? 'The program does this step only where the value is given. Where it is empty or zero, it goes on without a note.' : `The program looks at the ${said} only where it is given. Where it is empty or zero, the record passes without a note.`,
      `Should a record without this value pass, or be shown to somebody?`));
  }
  return out.slice(0, 2);
}

/**
 * Only the first problem of a record is named.
 *
 * Proof: one routine holds at least two findings that write a reason and leave at once, so the conditions behind the
 * first one that applies are never asked.
 */
export function firstProblemOnly(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const b of p.tree.blocks) {
    if (!['form', 'method', 'function'].includes(b.kind)) continue;
    const ways: Array<{ head: Line; leave: Line }> = [];
    for (const s of p.lines.slice(b.first, b.last + 1)) {
      if (s.dead || !['Exit', 'Return', 'Continue'].includes(s.kind)) continue;
      const head = headOf(p, s);
      const at = head ? branchOf(p, head) : null;
      // An `EXIT` in a pass ends the pass.
      if (s.kind === 'Exit' && innerLoop(p, s)) continue;
      // A way of the business, or an option of the run, is no finding.
      if (head && (head.kind === 'When' || (head.kind !== 'Else' && tests(condition(head)).some((c) => { const n = subjectOf(c); return n !== null && option(p, n, head.index); })))) continue;
      if (!head || !at || ways.some((w) => w.head === head)) continue;
      const lines = body(p, at.branch);
      if (lines.some((x) => /^[EA]$/.test(messageType(x) ?? '')) || !lines.some((x) => notes(x) && x.kind !== 'Message')) continue;
      ways.push({ head, leave: s });
    }
    if (ways.length < 2 || !runsAgain(p, ways[0].head) && b.kind !== 'function') continue;
    return [point('first-problem-only', 1, ways[0].head, ways.slice(1, 4).map((w) => w.head),
      'The result names only the first finding for a record',
      `After the first finding the program stops checking the record. ${capital(inWords(ways.length))} findings end the check this way, so a second one comes up only when the first is settled and the program runs again.`,
      'Would it help to see all findings for a record at once?')];
  }
  // `CHECK no_problem_yet` between two checks says the same.
  const gates = p.lines.filter((s) => {
    if (s.dead || s.kind !== 'Check') return false;
    const c = condition(s);
    const name = c.k === 'test' ? subjectOf(c.test) : null;
    return name !== null && c.k === 'test' && c.test.op === '=' && /STOP|ERR|FEHL|GRUND|REASON|SPERR/.test(name) && (literalOf(p, c.test.right[0], s.index) ?? '-').trim() === '' && p.lines[s.index - 1]?.kind === 'Perform' && p.lines[s.index + 1]?.kind === 'Perform';
  });
  if (!gates.length || !runsAgain(p, gates[0])) return [];
  return [point('first-problem-only', 1, gates[0], gates.slice(1, 3),
    'The result names only the first finding for a record', 'As soon as one check finds something, the checks behind it are left out for this record. A second finding comes up only when the first is settled.',
    'Would it help to see all findings for a record at once?')];
}

