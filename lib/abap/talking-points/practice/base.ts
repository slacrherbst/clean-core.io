import { repeated } from '../effect/carried-over';
import { conditionOf, conjuncts, disjuncts, subjectOf, tests, type Condition, type Test } from '../effect/conditions';
import {
  around, body, declarationOf, isLoop, leaves, literalOf, messageType, numberOf, unitAround, type Block, type Branch, type Line, type Program, type Unit,
} from '../effect/program';
import { recordOf, testWords, value, word, wordOf } from '../effect/words';
import { nounOf, several, some } from '../nouns';
import type { TalkingPoint } from '../types';

/** What the detectors of this folder share: how a case is named, what counts as a note, and one way to write a point. */

export function point(kind: string, weight: 1 | 2 | 3, lead: Line, proof: readonly Line[], title: string, detail: string, question: string): TalkingPoint {
  return {
    kind, title, detail, question, weight, lineStart: lead.row, lineEnd: lead.endRow,
    proof: [...new Set([lead.row, ...proof.map((s) => s.row)])].sort((a, b) => a - b),
  };
}

/** "a", "a and b", "a, b and c". */
export const listed = (items: readonly string[], by = 'and'): string => {
  const x = [...new Set(items)];
  return x.length < 2 ? x[0] ?? '' : `${x.slice(0, -1).join(', ')} ${by} ${x[x.length - 1]}`;
};

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The condition of `IF`, `ELSEIF`, `CHECK`; `not` turns it round (what a `CHECK` leaves out). */
export function condition(s: Line, not = false): Condition {
  const u = s.units.slice(1);
  const sign = (up: string): Unit => ({ up, kind: 'other' });
  return conditionOf(not ? [{ up: 'NOT', kind: 'name' }, sign('('), ...u, sign(')')] : u);
}

/** Signs of the program itself, keys of the screen, counters of the system: no words of the business. */
export const OWN_SIGN = /^SY-|^SCREEN|(?:^|[-_])(?:\w*ERR\w*|FEHL\w*|SKIP\w*|FLAG|FLG|OK|OKCODE|OK_CODE|UCOMM|SUBRC|RC|TABIX|INDEX|IDX|FIRST|FOUND|DONE|STOP|EXIT|DUMMY|ANSWER|STR?LEN|LEN|LINES?|FILE|SATZ|ZEILE|REC|RECORD|RAW|BUF\w*|FELD|TAG|FCODE\w*|SCREEN|GUARD|CHANGED|LOADED|DEPTH|DEEP)$/;

/** The read a question for `sy-subrc` is about. */
export function readBefore(p: Program, at: number): Line | null {
  for (let i = at - 1; i >= Math.max(0, at - 4); i--) {
    const s = p.lines[i];
    if (['Select', 'SelectLoop', 'ReadTable'].includes(s.kind)) return s;
    if (!['EndSelect', 'Exit'].includes(s.kind)) return null;
  }
  return null;
}

/** The record a read looks for, in the words of the business. */
export function readWhat(p: Program, s: Line): string | null {
  const table = s.kind === 'ReadTable' ? p.words.sources?.get((s.units[2]?.up ?? '').toLowerCase()) : s.units[s.units.findIndex((x) => x.up === 'FROM') + 1]?.up;
  const said = table ? recordOf(p, table) : null;
  if (!said || /\b(?:table|data of|own records?)\b|\d$/i.test(said)) return null;
  // A table of the company holds entries for a thing, not the thing: no zone is missing, only its entry.
  return /^[ZY]/i.test(table as string) && !/entry$/.test(said) ? `${said} entry` : said;
}

/** One test as a case: "no supplier found", "payment method empty", "order type ZMIL". Null where a reader would stumble. */
export function caseOf(p: Program, t: Test, at: number): string | null {
  const s = subjectOf(t);
  if (s === 'SY-SUBRC') {
    const read = readBefore(p, at);
    const what = read ? readWhat(p, read) : null;
    const zero = t.right.length === 1 && numberOf(literalOf(p, t.right[0], at)) === 0;
    if (!what || !zero) return null;
    return t.op === '=' ? `${what} already there` : t.op === '<>' || t.op === '>' ? `no ${what} found` : null;
  }
  if (!s || OWN_SIGN.test(s) || option(p, s, at)) return null;
  const said = word(p, s, false);
  if (!said || /\b(?:flag|indicator|internal|help|temp)\b/i.test(said)) return null;
  const lit = t.right.length === 1 ? literalOf(p, t.right[0], at) : null;
  if (lit !== null && lit.trim() === '') return t.op === '=' ? `${said} empty` : t.op === '<>' ? `${said} filled` : null;
  if (lit === 'X') {
    // "released" is no thing but a state: "marked as released".
    const raw = wordOf(p, s) ?? said;
    return t.op === '=' ? `${nounOf(raw) ? said : `marked ${raw}`} set` : t.op === '<>' ? `${nounOf(raw) ? said : `marked ${raw}`} not set` : null;
  }
  if (lit !== null && numberOf(lit) === 0 && /^0*(?:\.0*)?$/.test(lit.trim())) return ({ '=': `${said} zero`, '<>': `${said} not zero`, '>': `${said} above zero`, '<': `${said} below zero`, '<=': `${said} zero or less`, '>=': null } as Record<string, string | null>)[t.op] ?? null;
  // A number in quotes that is asked for as it stands is a key, not an amount: sales organization 3000.
  const key = lit !== null && t.right[0].kind === 'text' && /^[1-9]\d{3,}$/.test(lit.trim()) && value(lit).includes(',') ? lit.trim() : null;
  if (t.op === '<>' && lit !== null) return `${said} other than ${key ?? value(lit)}`;
  return key && t.op === '=' ? `${said} ${key}` : testWords(p, t, at);
}

/** Does the case say the same word on both sides: "days up to the days"? */
const echo = (said: string): boolean => { const m = /^(.*?) (?:up to|below|above|from|other than|not)? ?the (.*?)(?: on)?$/.exec(said); return !!m && m[1].split(' ').some((x) => x.length > 2 && m[2].split(' ').includes(x)); };

/** A whole condition as a case, two tests at most. */
export function caseWords(p: Program, c: Condition, at: number): string | null {
  const parts = c.k === 'or' ? disjuncts(c) : conjuncts(c);
  if (parts.length > 2) return null;
  const said = parts.map((x) => (x.k === 'test' ? caseOf(p, x.test, at) : null));
  if (said.some((x) => x === null || echo(x))) return null;
  // "type other than A and type other than B" is one case: "type other than A or B".
  const both = said.map((x) => / other than /.test(x as string) ? (x as string).split(' other than ') : null);
  const text = c.k !== 'or' && both.length === 2 && both[0] && both[1] && both[0][0] === both[1][0] ? `${both[0][0]} other than ${both[0][1]} or ${both[1][1]}` : listed(said as string[], c.k === 'or' ? 'or' : 'and');
  return text.length > 90 ? null : text;
}

/** One case as the end of "a record …": "without a payment method", "with material type VERP", "for which no batch is found". */
function ending(said: string): string {
  const read = /^no (.+) found$/.exec(said);
  if (read) return `for which no ${read[1]} is found`;
  const there = /^(.+) already there$/.exec(said);
  if (there) return `for which ${some(there[1])} is already there`;
  const mark = /^(.+?)( not)? set$/.exec(said);
  if (mark?.[1].startsWith('marked ')) return `${mark[2] ? 'not ' : ''}marked as ${mark[1].slice(7)}`;
  if (mark) return `${mark[2] ? 'without' : 'with'} the mark “${mark[1]}”`;
  const empty = /^(.+) (empty|filled)$/.exec(said);
  if (empty) return `${empty[2] === 'empty' ? 'without' : 'with'} ${some(empty[1])}`;
  const above = said.replace(/ from (.+) on$/, ' of $1 or more').replace(/ of the (.+) or more$/, ' at or above the $1');
  const count = /^(.*(?:days|weeks|months|years|hours|minutes|points|pieces)) (above|below|up to|of) (\d[\d,.]*)( or more)?$/.exec(above);
  if (count && several(count[1])) return `with ${{ above: 'more than ', below: 'fewer than ', 'up to': 'up to ', of: '' }[count[2]]}${count[3]}${count[4] ?? ''} ${count[1]}`;
  const compared = /^(.+?) ((?:above|below|up to|at or above|other than|of|zero|not zero)\b.*)$/.exec(above);
  return compared ? `with ${some(compared[1])} ${compared[2].replace(/^zero\b/, 'of zero').replace(/^not zero$/, 'other than zero')}` : `with ${above}`;
}

/** A whole condition as the end of "records …", and null where `caseWords` has no words for it. */
export function whichOnes(p: Program, c: Condition, at: number): string | null {
  if (caseWords(p, c, at) === null) return null;
  const parts = c.k === 'or' ? disjuncts(c) : conjuncts(c);
  const said = parts.map((x) => (x.k === 'test' ? caseOf(p, x.test, at) as string : ''));
  return endings(said, c.k === 'or' ? 'or' : 'and');
}

/** Two cases of one field share its name: "with reason D1 or D2", "with a type other than A or B". */
export function endings(said: readonly string[], by: 'and' | 'or'): string {
  const [a, b] = said;
  if (said.length === 2) {
    // "profit center filled and profit center other than 9999": the second says both.
    for (const [x, y] of [[a, b], [b, a]]) if (by === 'and' && x.endsWith(' filled') && y.startsWith(`${x.slice(0, -7)} other than `)) return ending(y);
    const [x, y] = [a, b].map((s) => /^(.+? other than) (.+)$/.exec(s));
    if (x && y && x[1] === y[1] && by === 'and') return ending(`${x[1]} ${x[2]} or ${y[2]}`);
    const [v, w] = [a, b].map((s) => /^(.+) (\S+)$/.exec(s));
    if (v && w && v[1] === w[1] && by === 'or' && !/(?:above|below|than|up to|the|not)$/.test(v[1]) && !/^(?:empty|filled|set|zero|found)$/.test(v[2])) return ending(`${v[1]} ${v[2]} or ${w[2]}`);
  }
  const all = said.map(ending);
  return all.length === 2 && all.every((x) => x.startsWith('with ')) ? `${all[0]} ${by} ${all[1].slice(5)}` : all.join(` ${by} `);
}

/** An option the run is started with. */
export const option = (p: Program, name: string, at: number): boolean => declarationOf(p, name, at)?.kind === 'parameter';

/** Does a test ask only what the business knows, not a sign of the program? */
export const aboutBusiness = (c: Condition): boolean => tests(c).every((t) => { const s = subjectOf(t); return s !== null && (s === 'SY-SUBRC' || !OWN_SIGN.test(s)); });

/** The single tests a condition asks for together. */
export const conjunctsOf = (c: Condition): Test[] => conjuncts(c).flatMap((x) => (x.k === 'test' ? [x.test] : []));

export const runsAgain = (p: Program, s: Line): boolean => repeated(p, s.index) !== null;

export const QUIET = new Set(['Clear', 'Refresh', 'Free', 'EndIf', 'Uline', 'Skip', 'Format']);

/** The names of fields that hold a verdict or a reason. */
const VERDICT = /(?:^|[-_])(?:\w*GRUND|\w*REASON|ERR\w*|FEHL\w*|MSG\w*|MELD\w*|TEXT|TXT|HINT|HINWEIS|RESULT|ERGEBNIS|STATUS|STAT|SPERR\w*|LIFSK|FAKSK|FLAG|AMPEL|ACTION|AKTION|DECISION|RC|CODE)$/;

/** Is the field a verdict, a status or a reason of the program? */
export const isVerdict = (name: string): boolean => VERDICT.test(name) || /BLOCK/.test(name);

/** Does a condition ask whether a verdict or a reason is already there? The record was noted elsewhere then. */
export const verdictAsked = (p: Program, c: Condition, at: number): boolean => tests(c).some((t) => {
  const n = subjectOf(t);
  return n !== null && isVerdict(n) && t.right.length === 1 && (literalOf(p, t.right[0], at) ?? '').trim() === '';
});

/** A statement that notes something about the record: a message, a reason, a line in a list or a log. */
export function notes(s: Line): boolean {
  if (/^[EWAIS]$/.test(messageType(s) ?? '') || s.kind === 'MacroCall' || s.kind === 'Append' || s.kind === 'Write' || s.kind === 'Raise' || s.kind === 'RaiseException') return true;
  if (s.kind === 'Perform' || s.kind === 'MethodCall' || s.kind === 'CallMethod') return /FEHL|ERR|LOG|MSG|MESS|REJECT|PROT|REMEMBER|MERK|NOTE|WARN/.test(s.units.map((x) => (x.kind === 'text' ? '' : x.up)).join(' '));
  return s.kind === 'Assignment' && s.units.length === 3 && s.units[2].kind === 'text' && !!s.units[2].value?.trim() && VERDICT.test(s.units[0].up);
}

/** The branch of a block that a statement heads. */
export function branchOf(p: Program, head: Line): { block: Block; branch: Branch } | null {
  const block = around(p, head.index).find((b) => b.branches.some((x) => x.head === head.index)) ?? null;
  const branch = block?.branches.find((x) => x.head === head.index);
  return block && branch ? { block, branch } : null;
}

/** The head whose branch a statement stands in: its `IF`, `ELSEIF`, `ELSE` or `WHEN`. */
export function headOf(p: Program, s: Line): Line | null {
  const block = p.tree.blocks[p.tree.owner[s.index]];
  if (!block || !['if', 'case'].includes(block.kind)) return null;
  const branch = block.branches.find((b) => b.head !== null && s.index > b.head && s.index <= b.last);
  return branch?.head !== null && branch?.head !== undefined ? p.lines[branch.head] : null;
}

/** All live heads a statement stands under, innermost first. */
export function headsAround(p: Program, s: Line): Line[] {
  const out: Line[] = [];
  for (const b of around(p, s.index)) {
    if (b.kind !== 'if' && b.kind !== 'case') continue;
    const branch = b.branches.find((x) => x.head !== null && s.index > x.head && s.index <= x.last);
    if (branch?.head !== null && branch?.head !== undefined) out.push(p.lines[branch.head]);
  }
  return out;
}

/** The lines of a routine behind a statement. */
export const restOf = (p: Program, s: Line): Line[] => { const u = unitAround(p, s.index); return p.lines.slice(s.index + 1, u.last + 1).filter((x) => !x.dead); };

export const innerLoop = (p: Program, s: Line): Block | null => around(p, s.index).find(isLoop) ?? null;

export const literalIn = (p: Program, s: Line): string | null => (s.kind === 'Assignment' && s.units.length === 3 && s.units[1].up === '=' ? literalOf(p, s.units[2], s.index) : null);

/** The words of a message, a list line or an assignment the program itself carries. */
export const quoted = (s: Line): string | null => s.units.find((x) => x.kind === 'text' && /[A-Za-zÄÖÜäöü]{4,}.*\s/.test(x.value ?? '') && !/^\w+\(/.test(x.value ?? ''))?.value?.trim() ?? null;

export { around, body, isLoop, leaves, literalOf, messageType, numberOf, unitAround };
