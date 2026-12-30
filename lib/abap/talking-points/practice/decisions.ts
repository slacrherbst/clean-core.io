import { conjuncts, meet, spansOf, subjectOf, tests } from '../effect/conditions';
import { covers, declarationOf, programOf, reads, writesOf, type Line, type Program } from '../effect/program';
import { conditionWords, NEUTRAL, value, word } from '../effect/words';
import { programOf as flowOf } from '../outcome/program';
import { inWords, several } from '../nouns';
import type { TalkingPoint } from '../types';
import {
  aboutBusiness, around, body, branchOf, capital, condition, headsAround, headOf, innerLoop, isLoop, leaves, listed, literalIn, literalOf, messageType, notes, numberOf,
  option, OWN_SIGN, point, quoted, readWhat, unitAround, whichOnes,
} from './base';

type Options = { engineVersion: string | null };

/** Fields that carry text for a screen, a file or a posting, not a decision. */
const CARRIER = /(?:^|[-_])(?:FNAM|FVAL|LINE|TITLE|COL\w*|COLOR|FILE\w*|TDNAME|DYNPRO|PROGRAM|MSGV\d|MSGID|MSGNO|MSGNR|TYPE|NUMBER|SIGN|OPTION|ELEMENT|WINDOW|FORM|TAG|RECEIVER|REC_TYPE|ICON|KEY|UPDATE|BSCHL|KOART|MOVE_TYPE|ITEMNO_ACC|FELD\w*)$/;

/** Do the conditions around two statements exclude each other: one field asked for two values, or for two ranges? */
function exclusive(p: Program, a: Line, b: Line): boolean {
  const said = (s: Line) => headsAround(p, s).filter((h) => h.kind === 'If' || h.kind === 'ElseIf').flatMap((h) => conjuncts(condition(h)).flatMap((c) => (c.k === 'test' ? [{ t: c.test, at: h.index, n: subjectOf(c.test) }] : [])));
  const whens = (s: Line) => headsAround(p, s).filter((h) => h.kind === 'When').flatMap((h) => { const c = branchOf(p, h); const n = c?.block.opener != null ? p.lines[c.block.opener].units[1]?.up : undefined; return n ? [{ n, v: h.units.slice(1).filter((x) => x.up !== 'OR').map((x) => literalOf(p, x, h.index) ?? x.up) }] : []; });
  const equal = (s: Line) => [...said(s).filter((x) => x.t.op === '=' && x.n && x.t.right.length === 1).map((x) => ({ n: x.n as string, v: [literalOf(p, x.t.right[0], x.at) ?? '?'] })), ...whens(s)];
  for (const x of equal(a)) for (const y of equal(b)) if (x.n === y.n && !x.v.includes('?') && !y.v.includes('?') && !x.v.some((v) => y.v.includes(v))) return true;
  for (const x of said(a)) for (const y of said(b)) {
    if (!x.n || x.n !== y.n) continue;
    const l = literalOf(p, x.t.right[0], x.at)?.trim();
    const r = literalOf(p, y.t.right[0], y.at)?.trim();
    if (l !== undefined && l === r && ((x.t.op === '=' && y.t.op === '<>') || (x.t.op === '<>' && y.t.op === '='))) return true;
    const m = spansOf(p, x.t, x.at); const n = spansOf(p, y.t, y.at);
    if (m && n && !meet(m, n).length) return true;
  }
  return false;
}

/** `field CA 'AB'`: is one of the characters in the value? */
const anyOf = (p: Program, h: Line, name: string, v: string): boolean => h.units.every((x, i) => {
  const lit = x.up === name && h.units[i + 1]?.up === 'CA' ? literalOf(p, h.units[i + 2], h.index) : null;
  return lit === null || [...v].some((y) => lit.includes(y));
});

/** Can the later rule meet the value the first one left: its own conditions on the field allow it? */
function admits(p: Program, s: Line, name: string, v: string): boolean {
  return headsAround(p, s).filter((h) => h.kind === 'If' || h.kind === 'ElseIf').every((h) => anyOf(p, h, name, v) && conjuncts(condition(h)).every((c) => {
    if (c.k !== 'test' || subjectOf(c.test) !== name || c.test.right.length !== 1) return true;
    const lit = literalOf(p, c.test.right[0], h.index);
    if (lit === null) return true;
    const [l, r] = [numberOf(v), numberOf(lit)];
    if (l === null || r === null) return c.test.op === '=' ? v.trim() === lit.trim() : c.test.op === '<>' ? v.trim() !== lit.trim() : true;
    return ({ '=': l === r, '<>': l !== r, '<': l < r, '>': l > r, '<=': l <= r, '>=': l >= r } as Record<string, boolean>)[c.test.op] ?? true;
  }));
}

/**
 * What one rule decided is replaced by a later one.
 *
 * Proof: two conditions that do not exclude each other give the same field two different fixed values, and a run comes
 * from the first to the second in the same pass with the first value still in the field.
 */
export function laterRuleWins(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const flow = flowOf(source, options.engineVersion);
  if (!flow) return [];
  const by = new Map<string, Array<{ s: Line; v: string }>>();
  for (const s of p.lines) {
    if (s.dead) continue;
    const clear = s.kind === 'Clear' && s.units.length === 2;
    const v = clear ? '' : literalIn(p, s);
    const x = clear ? s.units[1] : s.units[0];
    if (v === null || !x || x.kind !== 'name' || x.part || OWN_SIGN.test(x.up) || CARRIER.test(x.up) || x.up.startsWith('<') && !x.up.includes('-')) continue;
    if (!headsAround(p, s).length) continue;
    by.set(x.up, [...(by.get(x.up) ?? []), { s, v }]);
  }
  const out: TalkingPoint[] = [];
  for (const [name, sets] of by) {
    const said = word(p, name);
    if (!said || sets.length < 2 || sets.length > 14) continue;
    const pair = (() => {
      for (const a of sets) for (const b of sets) {
        if (b.s.index <= a.s.index || a.v.trim() === b.v.trim() || !a.v.trim() || (a.v === 'X' && !b.v.trim())) continue;
        // Ways of the same decision, or the inner decision of the same one.
        if (headsAround(p, a.s).some((h) => { const at = branchOf(p, h); return at !== null && b.s.index <= at.block.last && !(b.s.index <= at.branch.last && b.s.index > (at.branch.head ?? 0)); })) continue;
        if (unitAround(p, a.s.index) !== unitAround(p, b.s.index) && (/parameter/i.test(declarationOf(p, name, a.s.index)?.kind ?? '') || declarationOf(p, name, a.s.index)?.scope !== declarationOf(p, name, b.s.index)?.scope)) continue;
        if (exclusive(p, a.s, b.s) || !admits(p, b.s, name, a.v)) continue;
        if (numberOf(a.v) === 0 && !b.v.trim()) continue;
        // The first way leaves, or hands its value on: nothing is replaced.
        const way = headOf(p, a.s); const first = way ? branchOf(p, way) : null;
        if (first && body(p, first.branch).some((x) => leaves(x) || (x.kind === 'Append' && x.units.some((y) => y.up === name.split('-')[0])))) continue;
        // Words for the reader follow the work from one routine to the next.
        if (/\s|[a-z]/.test(a.v.trim()) && unitAround(p, a.s.index) !== unitAround(p, b.s.index)) continue;
        const loops = new Set(flow.loops(a.s.index));
        const base = name.split('-')[0];
        const component = name.includes('-') ? name.slice(base.length + 1) : null;
        const key = flow.key(name, a.s.index);
        const seen = flow.walk(flow.after(a.s.index).filter((i) => i >= 0), {
          stop: (i) => loops.has(i) || (i !== b.s.index && writesOf(p.lines[i]).some((w) => w.sure && covers(w.name, name))),
          known: { value: (k, c) => (k === key && c === component ? a.v.trimEnd().toUpperCase() : null), empty: () => false },
        }).seen;
        if (seen.has(b.s.index)) return { a, b };
      }
      return null;
    })();
    if (!pair) continue;
    const { a, b } = pair;
    // The same rule often sets a sign and its text: one point is enough.
    const by = headOf(p, b.s)?.row;
    if (by !== undefined && out.some((x) => x.proof.includes(by))) continue;
    const num = numberOf(a.v) !== null;
    const text = !num && (/\s/.test(a.v.trim()) || a.v.trim().length > 6);
    const from = text ? `“${a.v.trim()}”` : value(a.v);
    const to = !b.v.trim() ? 'nothing' : text ? `“${b.v.trim()}”` : value(b.v);
    const why = headOf(p, b.s);
    const when = why && (why.kind === 'If' || why.kind === 'ElseIf') ? whichOnes(p, condition(why), why.index) : null;
    out.push(point('later-rule-wins', 2, b.s, [a.s, ...(why ? [why] : [])],
      `A later rule can change the ${said} once more`,
      `One rule sets the ${said} to ${from}. A later one ${b.v.trim() ? `makes ${several(said) ? 'them' : 'it'} ${to}` : `empties ${several(said) ? 'them' : 'it'}`}${when ? ` for cases ${when}` : ''}, even when the first rule had applied. Only the last result stays.`,
      `Which of the two should count when both apply?`));
  }
  return out.slice(0, 2);
}

/**
 * One record is enough to treat the whole group differently.
 *
 * Proof: a sign is set inside the pass over the records on a condition about one of them, nothing in the pass takes it
 * back but the start of a new group, and a decision behind the pass, or at the end of the group, reads it.
 */
export function oneDecidesForAll(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || !['X', '1', 'J', 'Y'].includes(literalIn(p, s) ?? '') || s.units[0].up.includes('-')) continue;
    const name = s.units[0].up;
    if (told.has(name) || OWN_SIGN.test(name)) continue;
    const loop = innerLoop(p, s);
    const head = headOf(p, s);
    if (!loop || !head || head.kind === 'Else' || head.kind === 'When' || loop.opener === null) continue;
    const c = condition(head, false);
    if (!aboutBusiness(c) || tests(c).some((t) => subjectOf(t) === 'SY-SUBRC')) continue;
    told.add(name);
    const inLoop = p.lines.slice(loop.first, loop.last + 1).filter((x) => !x.dead);
    if (inLoop.some((x) => x !== s && writesOf(x).some((w) => w.name === name) && !around(p, x.index).some((b) => b.kind === 'at') && literalIn(p, x) !== literalIn(p, s))) continue;
    const use = p.lines.find((x) => !x.dead && ['If', 'ElseIf', 'Check'].includes(x.kind) && reads(x, name)
      && (x.index > loop.last && unitAround(p, x.index) === unitAround(p, s.index) || (x.index > s.index && x.index <= loop.last && around(p, x.index).some((b) => b.kind === 'at')) || unitAround(p, x.index) !== unitAround(p, s.index)));
    const said = whichOnes(p, c, head.index);
    if (!use || !said) continue;
    return [point('one-decides-for-all', 2, head, [s, use],
      'One single record is enough to treat the whole group differently',
      `One record ${said} is enough: the program marks the whole group and decides for all of them together.`,
      'Should the other records of the group follow the rule for this one?')];
  }
  return [];
}

const TEXT_FIELD = /remark|text|description|name|note|comment|title/i;
const TECHNICAL = /^SY-|(?:^|[-_])(?:LINE|FILE|REC|RECORD|SATZ|ZEILE|RAW|BUF\w*|\w*DAT\w*|\w*DATE|ZEIT|UZEIT|TIME|STAMP|UNAME|OKCODE|UCOMM|WA|TAB|DATA|FNAM|PATH|MSG\w*|T_?FILE|DATUM|BEGDA|ENDDA|GUEBG|FKDAT)$/;

/**
 * A case is recognised by a word in a text or by a part of a number.
 *
 * Proof: a condition looks for a text inside a field (`CS`, `CP`), or compares some characters of a field.
 */
export function recognisedByText(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const texts: Array<{ s: Line; said: string }> = [];
  const parts: Array<{ s: Line; said: string }> = [];
  for (const s of p.lines) {
    if (s.dead || !['If', 'ElseIf', 'Check', 'Loop'].includes(s.kind)) continue;
    s.units.forEach((x, i) => {
      if (x.kind !== 'name' || TECHNICAL.test(x.up)) return;
      const op = s.units[i + 1]?.up ?? '';
      const right = s.units[i + 2];
      const lit = right ? literalOf(p, right, s.index)?.trim() : null;
      if (!lit) return;
      const said = word(p, x.up);
      const w = said === NEUTRAL || (said && /^(?:upper|lower|temp|help)\b/i.test(said)) ? 'text' : said;
      const shown = lit.replace(/^[*+]+|[*+]+$/g, '').replace(/[*+]+/g, ' … ');
      if (/^(?:CS|NS|CP|NP)$/.test(op) && /[A-Za-z0-9]{2,}/.test(lit)) {
        if (w) (TEXT_FIELD.test(w) || /^(?:CS|NS)$/.test(op) ? texts : parts).push({ s, said: `“${shown}” in the ${w}` });
      } else if (x.part && x.up.includes('-') && /^(?:=|EQ|<>|NE)$/.test(op) && w && !/date|time|line|record|unit|currency|month|year|day|key$/i.test(w) && /[1-9A-Za-z]/.test(lit) && lit.length <= 10) parts.push({ s, said: `“${lit}” in the ${w}` });
    });
  }
  const out: TalkingPoint[] = [];
  if (texts.length) {
    const top = texts.slice(0, 3);
    out.push(point('recognised-by-a-word', 2, top[0].s, top.map((x) => x.s),
      `A word in a text field decides: ${top[0].said}`,
      `The program looks for ${bySource(top.map((x) => x.said))}. Another spelling, another language or the same word in another sense gives another result.`,
      'Who writes this text, and is there a field that says the same without words?'));
  }
  if (parts.length) {
    const top = parts.slice(0, 3);
    out.push(point('recognised-by-number-part', 1, top[0].s, top.map((x) => x.s),
      `Some characters of a field decide: ${top[0].said}`,
      `The program looks for ${bySource(top.map((x) => x.said))} and treats these cases differently. A value that is built in another way falls outside the rule.`,
      'Is this way of building the value still kept everywhere?'));
  }
  return out;
}

/** "“6” in the account", "“7” in the account" → "“6” or “7” in the account". */
function bySource(said: readonly string[]): string {
  const by = new Map<string, string[]>();
  for (const x of said) { const at = x.lastIndexOf('” in the ') + 1; by.set(x.slice(at), [...(by.get(x.slice(at)) ?? []), x.slice(0, at)]); }
  return listed([...by].map(([where, words]) => `${listed(words, 'or')}${where}`));
}

/** `INSERT wa INTO TABLE itab`, `INSERT LINES OF … INTO itab`: without a word before INTO, or without INTO, it is a database row. */
const intoAList = (s: Line): boolean => s.units.findIndex((x) => x.kind !== 'text' && x.up === 'INTO') > 1;

/**
 * A finding that stops nothing.
 *
 * Proof: the branch of a check holds a message of type W, I or S, or a warning in the list of answers, and nothing else:
 * it neither leaves nor changes the record.
 */
export function onlyAWarning(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const found: Array<{ head: Line; s: Line; said: string | null; text: string | null }> = [];
  for (const s of p.lines) {
    if (s.dead) continue;
    const type = messageType(s);
    const like = s.kind === 'Message' && s.units.some((x, i) => x.up === 'LIKE' && s.units[i + 1]?.value === 'E');
    const listedW = s.kind === 'Assignment' && s.units.length === 3 && /-(?:TYPE|MSGTY)$/.test(s.units[0].up) && s.units[2].value === 'W';
    if (!(type === 'W' || (type === 'I') || (type === 'S' && like) || listedW)) continue;
    const head = headOf(p, s);
    if (!head || !['If', 'ElseIf'].includes(head.kind)) continue;
    const at = branchOf(p, head);
    if (!at) continue;
    // The other branch does the work: this one stops it.
    if (at.block.branches.some((b) => b.head !== null && p.lines[b.head].kind === 'Else' && body(p, b).some((x) => ['Perform', 'CallFunction', 'Update', 'Modify', 'Insert', 'LeaveToScreen'].includes(x.kind)))) continue;
    const lines = body(p, at.branch);
    const own = /-(?:TYPE|MSGTY|ID|MSGID|NUMBER|MSGNO|MESSAGE|MSGV\d|MESSAGE_V\d|MSGTX|TEXT|WARNUNG)$/;
    if (lines.some((x) => leaves(x) || (x.kind === 'Insert' && !intoAList(x)) || !['Message', 'Write', 'Append', 'Clear', 'Insert'].includes(x.kind) && !(x.kind === 'Assignment' && own.test(x.units[0].up)))) continue;
    const c = condition(head);
    // "It worked", "nothing found": no finding about a record.
    if (tests(c).some((t) => { const n = subjectOf(t); return n === 'SY-SUBRC' || (n !== null && /\[\]|^[GLI]?T_/.test(n)); })) continue;
    if (!tests(c).length) continue;
    const said = whichOnes(p, c, head.index)?.replace(/^/, 'cases ') ?? conditionWords(p, head)?.replace(/ not 0{8} and /, ' ').replace(/ and user command .*$/, '').replace(/^(.*)$/, 'the case “$1”') ?? null;
    const text = quoted(s) ?? lines.map(quoted).find((x) => x) ?? null;
    if (!said && !text) continue;
    found.push({ head, s, said, text });
  }
  if (!found.length) return [];
  const top = found.slice(0, 3);
  const what = top.map((x) => (x.text ? `“${x.text.replace(/[:!.]\s*$/, '')}”` : x.said as string));
  return [point('only-a-warning', 2, top[0].head, top.flatMap((x) => [x.head, x.s]),
    top.length > 1 ? 'Some findings are only shown and stop nothing' : 'One finding is only shown and stops nothing',
    `The program notes ${what.some((x) => / and | or /.test(x)) && what.length > 1 ? what.join(' and also ') : listed(what)} and goes on all the same.${found.length > top.length ? ` ${capital(inWords(found.length - top.length))} more ${found.length - top.length > 1 ? 'findings work' : 'finding works'} the same way.` : ''}`,
    'Is a note enough here, or should the case wait until somebody has decided?')];
}

/**
 * Only the first of several entries counts.
 *
 * Proof: the pass over the entries ends with an `EXIT` on every way, after it has used the entry; or a read takes one
 * row where the source itself says there can be more, without an order.
 */
export function firstEntryCounts(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const b of p.tree.blocks) {
    if (!isLoop(b) || b.opener === null || p.lines[b.opener].dead || !['loop', 'select'].includes(b.kind)) continue;
    const s = p.lines[b.opener];
    const children = b.branches[0]?.children ?? [];
    const exit = children.find((n) => n.type === 'statement' && p.lines[n.index].kind === 'Exit');
    const used = body(p, b.branches[0]).filter((x) => ['Assignment', 'If', 'Perform', 'Move', 'Case'].includes(x.kind));
    if (!exit || exit.type !== 'statement' || !used.length || /RET|MSG|MESS|ERR/.test(s.units[2]?.up ?? '') || (used[0].kind === 'Assignment' && literalIn(p, used[0]) !== null)) continue;
    const what = readWhat(p, s) ?? (s.kind === 'Loop' && p.words.sources ? readTable(p, s) : null);
    out.push(point('first-entry-counts', 2, s, [used[0], p.lines[exit.index]],
      `Only the first ${what ?? 'entry'} counts`, `The program starts to go through the entries and stops after the first one. All others have no influence on the result.`,
      'Are there cases with several entries, and is the first one the right one?'));
  }
  for (const s of p.lines) {
    if (s.dead || !['Select', 'SelectLoop'].includes(s.kind) || out.length > 1) continue;
    const u = s.units.map((x) => x.up);
    const row = u.findIndex((x, i) => x === 'UP' && u[i + 1] === 'TO' && u[i + 2] === '1');
    const st = p.statements[s.index];
    const said = p.tokens.some((t) => t.kind === 'comment' && t.row >= st.start.row && t.row <= st.end.row + 1 && /#EC WARNOK/i.test(t.text));
    if (!(row > 0 && !u.includes('ORDER')) && !(said && u.includes('SINGLE'))) continue;
    // A name is in several languages, a check for "is there one" needs no order.
    const targets = writesOf(s).map((w) => w.name);
    const end = innerLoop(p, s) ?? unitAround(p, s.index);
    const use = p.lines.slice(s.index + 1, end.last + 1).find((x) => !x.dead && targets.some((t) => reads(x, t) || x.units.some((y) => y.up.startsWith(`${t}-`))))
      ?? p.lines.find((x) => !x.dead && x.index !== s.index && unitAround(p, x.index) !== unitAround(p, s.index) && targets.some((t) => declarationOf(p, t, s.index)?.scope !== 'local' && reads(x, t)));
    const where = u.indexOf('WHERE');
    if (!use || where < 0) continue;
    const what = readWhat(p, s);
    if (!what) continue;
    out.push(point('first-entry-counts', 2, s, [use],
      `The program takes the first ${what} it finds`,
      'There can be more than one that fits. No order is asked for, so the database decides which one comes first, and that can change.',
      'Which one should count when there are several?'));
  }
  return out.slice(0, 2);
}

function readTable(p: Program, s: Line): string | null {
  const table = p.words.sources?.get((s.units[2]?.up ?? '').toLowerCase());
  return table ? readWhat(p, { ...s, kind: 'ReadTable' }) : null;
}

/**
 * After a fixed number the program stops, and the rest stays as it is.
 *
 * Proof: a counter the program raises itself is compared with a fixed number, and the branch leaves the pass.
 */
export function stopsAtANumber(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const points: TalkingPoint[] = [];
  for (const s of p.lines) {
    if (s.dead || !['If', 'ElseIf'].includes(s.kind)) continue;
    const c = condition(s);
    if (c.k !== 'test' || (c.test.op !== '>' && c.test.op !== '>=') || c.test.right.length !== 1) continue;
    const name = subjectOf(c.test);
    const right = c.test.right[0];
    const d = right.kind === 'name' ? declarationOf(p, right.up, s.index) : null;
    const n = numberOf(literalOf(p, right, s.index)) ?? (d?.kind === 'parameter' || d?.kind === 'data' && d.value ? numberOf((d.value ?? '').replace(/'/g, '')) : null);
    if (!name || n === null && d?.kind !== 'parameter' || n === 0) continue;
    const raised = p.lines.find((x) => !x.dead && ((x.kind === 'Add' && x.units[1]?.up === '1' && x.units[3]?.up === name) || (x.kind === 'Assignment' && x.units[0]?.up === name && x.units.length === 5 && x.units[2].up === name && x.units[3].up === '+' && x.units[4].up === '1')));
    const at = branchOf(p, s);
    const out = at ? body(p, at.branch).find((x) => ['Exit', 'Stop', 'Return', 'LeaveProgram'].includes(x.kind)) : undefined;
    if (!raised || !out) continue;
    const level = /DEPTH|LEVEL|TIEF|STUF|EBENE/.test(name);
    if (!level && !['loop', 'select'].includes(innerLoop(p, s)?.kind ?? '')) continue;
    const from = n === null ? 'the number on the selection screen' : value(String(n));
    if (/FEHL|ERR|BAD|NOK/.test(name)) continue;
    const quiet = !at || !body(p, at.branch).some((x) => notes(x));
    points.push(point('stops-at-a-number', 2, s, [out, raised],
      level ? `Below level ${from} the program looks no further` : n === null ? 'The program stops at the number given on the selection screen and leaves the rest as it is' : `After ${from} cases the program stops and leaves the rest as it is`,
      `${level ? 'It follows the chain step by step and gives up at this depth.' : 'The number is counted during the run.'} ${quiet ? 'Nothing at this place tells the reader that there is more.' : level ? 'What lies deeper is not looked at.' : 'The records behind it are not handled in this run.'}`,
      level ? 'Are there deeper chains, and who would notice?' : 'What happens with the rest, and is the number still right?'));
  }
  return points.slice(0, 2);
}

/**
 * Something happens on one exact day only.
 *
 * Proof: the number of days since a date is compared for equality and the branch acts, or a read asks for a date that
 * is worked out from the day of the run with "equal to".
 */
export function onOneExactDay(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const days = new Map<string, Line>();
  for (const s of p.lines) if (!s.dead && s.kind === 'Assignment' && s.units[1]?.up === '=' && s.units.length === 5 && s.units[3].up === '-' && s.units[2].up === 'SY-DATUM') days.set(s.units[0].up, s);
  const shifted = new Map<string, Line>();
  for (const s of p.lines) if (!s.dead && s.kind === 'Assignment' && s.units.length === 5 && s.units[2].up === 'SY-DATUM' && !s.units[2].part && ['+', '-'].includes(s.units[3].up)) shifted.set(s.units[0].up, s);
  const ask = 'What happens when the program does not run on that day?';
  for (const s of p.lines) {
    if (s.dead) continue;
    if (s.kind === 'If' || s.kind === 'ElseIf') {
      const c = condition(s);
      const t = c.k === 'test' ? c.test : null;
      const name = t ? subjectOf(t) : null;
      const given = name ? days.get(name) : undefined;
      if (!t || t.op !== '=' || !given || t.right.length !== 1 || numberOf(literalOf(p, t.right[0], s.index)) === 0) continue;
      const at = branchOf(p, s);
      const act = at ? body(p, at.branch).find((x) => ['Perform', 'CallFunction', 'Update', 'Insert', 'MethodCall', 'Append'].includes(x.kind)) : undefined;
      if (!act) continue;
      return [point('on-one-day-only', 2, s, [given, act], 'This step happens on one exact day only', 'The program counts the days and compares them with “equal to”, not with “at least”. A run that comes a day later passes the case by.', ask)];
    }
    if (['Select', 'SelectLoop'].includes(s.kind)) {
      const where = s.units.findIndex((x) => x.up === 'WHERE');
      const i = where < 0 ? -1 : s.units.findIndex((x, k) => k > where && /^(?:=|EQ)$/.test(x.up) && (shifted.has(s.units[k + 1]?.up ?? '')) && !option(p, s.units[k + 1].up, s.index));
      if (i < 0) continue;
      return [point('on-one-day-only', 2, s, [shifted.get(s.units[i + 1].up)!], 'Only the records of one exact day are taken', 'The program works out one date from the day it runs and reads the records of that date. When a run is left out, nobody comes back to the records of the missed day.', ask)];
    }
  }
  return [];
}

