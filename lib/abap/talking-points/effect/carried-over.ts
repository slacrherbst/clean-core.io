import type { Block, BlockNode, Branch } from '../../../engine4/blocks';
import type { TalkingPoint } from '../types';
import { conditionOf, subjectOf, tests } from './conditions';
import {
  around, body, covers, declarationOf, isLoop, leaves, literalOf, programOf, reads, touches, writesOf, type Line, type Program,
} from './program';
import { fateOver } from './replaced';
import { article, conditionWords, lower, recordOf, recordsOf, value, word } from './words';

/**
 * A value of the record handled before that is used again for the next one.
 *
 * Proof: a field keeps its value until something assigns it, also over the passes of a loop. `SELECT SINGLE` and
 * `READ TABLE` leave their target as it was when they find nothing, and a branch that assigns nothing leaves the field
 * as it was. The point is made when a later statement of the same pass reads the field on such a path and nothing
 * resets it before — neither in the pass nor in a routine that calls this one.
 */
const nodesOf = (p: Program, index: number): { list: BlockNode[]; at: number; branch: Branch; block: Block } | null => {
  const block = p.tree.blocks[p.tree.owner[index]];
  for (const branch of block?.branches ?? []) {
    const at = branch.children.findIndex((n) => n.type === 'statement' && n.index === index);
    if (at >= 0) return { list: branch.children, at, branch, block };
  }
  return null;
};

const blockPlace = (block: Block): { list: BlockNode[]; at: number; branch: Branch; block: Block } | null => {
  const parent = block.parent;
  for (const branch of parent?.branches ?? []) {
    const at = branch.children.findIndex((n) => n.type === 'block' && n.block.id === block.id);
    if (at >= 0) return { list: branch.children, at, branch, block: parent as Block };
  }
  return null;
};

const FORMS = new Set(['form', 'method', 'function', 'module', 'event', 'program']);

/** The loop a statement runs in over and over: its own, or one around a call of its FORM. Null when it runs once. */
export function repeated(p: Program, index: number, depth = 0): { loop: Block; call: Line | null } | null {
  const blocks = around(p, index);
  const loop = blocks.find(isLoop);
  if (loop) return { loop, call: null };
  const form = blocks.find((b) => b.kind === 'form');
  if (!form || depth > 4) return null;
  for (const c of p.calls.get(form.name ?? '') ?? []) {
    const r = repeated(p, c.index, depth + 1);
    if (r) return { loop: r.loop, call: c };
  }
  return null;
}

/** Is `name` set anew on every path between the start of the pass and position `at` of `list`? */
function resetBefore(p: Program, place: ReturnType<typeof nodesOf>, name: string, depth = 0): boolean {
  for (let here = place; here; here = blockPlace(here.block)) {
    for (let i = 0; i < here.at; i++) {
      const n = here.list[i];
      const f = fateOver(p, [n], name);
      if (f.k === 'replaced' || (n.type === 'block' && everyArmSets(p, n.block, name))) return true;
      // What reads the field first may be the reset's own test; a routine that resets it counts as one.
      if (n.type === 'statement' && p.lines[n.index].kind === 'Perform' && resetInside(p, p.lines[n.index], name)) return true;
      if (n.type === 'statement' && writesOf(p.lines[n.index]).some((w) => w.sure && covers(w.name, name))) return true;
    }
    if (isLoop(here.block)) return false;
    if (FORMS.has(here.block.kind)) {
      if (depth > 4 || here.block.kind !== 'form') return here.block.kind !== 'form';
      const calls = p.calls.get(here.block.name ?? '') ?? [];
      return calls.some((c) => { const pl = nodesOf(p, c.index); return pl !== null && resetBefore(p, pl, name, depth + 1); });
    }
  }
  return true;
}

/** A decision with a last branch for all others, where each branch sets the field or leaves the pass. */
function everyArmSets(p: Program, b: Block, name: string): boolean {
  if (b.kind !== 'if' && b.kind !== 'case') return false;
  const arms = b.branches.filter((x) => x.head !== null && p.lines[x.head].kind !== 'Case');
  const complete = arms.some((x) => p.lines[x.head as number].kind === 'Else' || p.lines[x.head as number].units[1]?.up === 'OTHERS');
  return complete && arms.every((x) => x.children.some((n) => (n.type === 'statement'
    ? leaves(p.lines[n.index]) || writesOf(p.lines[n.index]).some((w) => w.sure && covers(w.name, name)) : everyArmSets(p, n.block, name))));
}

function resetInside(p: Program, call: Line, name: string): boolean {
  const form = p.forms.get(call.units[1]?.up ?? '');
  return !!form && p.lines.slice(form.first, form.last + 1).some((s) => !s.dead && writesOf(s).some((w) => w.sure && covers(w.name, name)));
}

/** The field lives longer than one pass: a global one, or a local one of the routine that holds the loop. */
function survives(p: Program, name: string, index: number, loop: Block): boolean {
  const d = declarationOf(p, name, index);
  if (!d || d.scope === 'global' || d.scope.startsWith('class:')) return true;
  if (/parameter/i.test(d.kind)) return false;
  return d.statement < loop.first && around(p, d.statement).some((b) => b.id === around(p, loop.first).find((x) => FORMS.has(x.kind))?.id);
}

export function recordsReadAgain(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || !['Select', 'ReadTable'].includes(s.kind)) continue;
    const w = writesOf(s);
    if (w.length !== 1 || w[0].sure || w[0].name.startsWith('<')) continue;
    const target = w[0].name;
    if (certain(p, s)) continue;
    const again = repeated(p, s.index);
    if (!again || told.has(target) || !survives(p, target, s.index, again.loop)) continue;
    const keys = s.units.slice(Math.max(s.units.findIndex((x) => x.up === 'WHERE' || x.up === 'KEY'), 0));
    // A key that never changes finds the same record, or none, in every pass.
    if (!keys.some((x) => x.kind === 'name' && (x.up.includes('-') && !x.up.startsWith('SY-') || p.lines.slice(again.loop.first, again.loop.last + 1).some((l) => writesOf(l).some((q) => touches(q.name, x.up)))))) continue;
    const use = firstUse(p, s, target, new Set(keys.map((x) => x.up.split(/[-~]/).pop() ?? '')));
    if (!use) continue;
    // A component of the work area the loop fills comes new with every pass.
    if (carriedByLoop(p, again.loop, target)) continue;
    const place = nodesOf(p, s.index);
    if (!place || resetBefore(p, place, target)) continue;
    told.add(target);
    const table = s.kind === 'Select' ? s.units[s.units.findIndex((x) => x.up === 'FROM') + 1]?.up : p.words.sources?.get((s.units[2]?.up ?? '').toLowerCase());
    const what = table ? recordOf(p, table) : null;
    out.push({
      kind: 'previous-record-used-again',
      title: what ? `If no ${what} is found, the one of the record before is used again` : 'If an entry is missing, the values of the record before are used again',
      detail: 'The program looks it up for every record but does not check whether it found anything. Without a hit the old values stay and go into the result.',
      question: `What should happen to a record without ${what ? article(what) : 'such an entry'}?`,
      lineStart: s.row, lineEnd: s.endRow, proof: [s.row, use.row].sort((a, b) => a - b), weight: 3,
    });
  }
  return out;
}

/** The numbers a document, an order or a routing is kept under: their header and items are written together. */
const DOCUMENT_KEY = /^(?:MANDT|BUKRS|BELNR|GJAHR|BUZEI|VBELN|POSNR|POSNV|VGBEL|VGPOS|EBELN|EBELP|BANFN|BNFPO|MBLNR|MJAHR|ZEILE|AUFNR|AUFPL|APLZL|OBJTY|OBJID|KNUMV|TKNUM|TPNUM|QMNUM|RSNUM|RSPOS|WARPL|EQUNR|VGART)$/;

/**
 * A read that cannot miss, or whose miss says nothing: by position in a table; the header, item or master record a
 * document names by its own numbers (the database keeps them with the document); a table the program filled for exactly
 * these records.
 */
function certain(p: Program, s: Line): boolean {
  if (s.kind === 'ReadTable') {
    if (s.units.some((x) => x.up === 'INDEX') || !s.units.some((x) => x.up === 'KEY')) return true;
    const table = s.units[2]?.up ?? '';
    const fill = p.lines.find((x) => !x.dead && ['Select', 'SelectLoop'].includes(x.kind) && writesOf(x).some((w) => w.name === table));
    const keys = s.units.filter((x, i) => x.kind === 'name' && s.units[i + 1]?.up === '=' && i > s.units.findIndex((y) => y.up === 'KEY')).map((x) => x.up);
    return !fill || certain(p, fill) || (sapTable(fill) && keys.length > 0 && keys.every((k) => DOCUMENT_KEY.test(k)));
  }
  if (!sapTable(s)) return false;
  const where = s.units.findIndex((x) => x.up === 'WHERE');
  if (where < 0 || !s.units.slice(where).some((x) => x.up === 'AND')) return true;
  const keys = s.units.filter((x, i) => i > where && x.kind === 'name' && /^(?:=|EQ)$/.test(s.units[i + 1]?.up ?? '')).map((x) => x.up.split('~').pop() ?? '');
  return keys.length > 1 && keys.every((k) => DOCUMENT_KEY.test(k));
}

const sapTable = (s: Line): boolean => !/^[ZY]|^\//.test(s.units[s.units.findIndex((x) => x.up === 'FROM') + 1]?.up ?? 'Z');

/** The first statement that uses the target although nobody asked whether anything was found; null when somebody did. */
function firstUse(p: Program, s: Line, target: string, keys: ReadonlySet<string>): Line | null {
  const unit = around(p, s.index).find((b) => FORMS.has(b.kind) || isLoop(b));
  const end = unit?.last ?? p.lines.length - 1;
  for (let i = s.index + 1; i <= end; i++) {
    const n = p.lines[i];
    if (n.dead) continue;
    if (n.units.some((x) => /^SY-(?:SUBRC|DBCNT|TFILL)$/.test(x.up))) return null;
    if (writesOf(n).some((w) => touches(w.name, target))) return null;
    if (!reads(n, target)) continue;
    // Comparing the record's own key, or asking whether it is filled, is the check.
    if (['If', 'ElseIf', 'Check', 'Case', 'When'].includes(n.kind) && tests(conditionOf(n.units.slice(1))).some((t) => {
      const f = subjectOf(t);
      return f !== null && touches(f, target) && (keys.has(f.split('-').pop() ?? '') || (t.right.length === 1 && ['', '0'].includes(literalOf(p, t.right[0], n.index) ?? '-')));
    })) return null;
    if (n.kind === 'Case') return null;
    return n;
  }
  return null;
}

export function valuesCarriedOver(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const b of p.tree.blocks) {
    if ((b.kind !== 'if' && b.kind !== 'case') || b.opener === null || p.lines[b.opener].dead) continue;
    const place = blockPlace(b);
    const again = place ? repeated(p, b.opener) : null;
    if (!place || !again) continue;
    const heads = b.branches.filter((x) => x.head !== null).map((x) => p.lines[x.head as number]);
    const arms = b.branches.filter((x) => x.head !== null && p.lines[x.head].kind !== 'Case');
    const complete = heads.some((h) => h.kind === 'Else' || (h.kind === 'When' && h.units[1]?.up === 'OTHERS'));
    const names = new Map<string, Line>();
    for (const a of arms) {
      for (const s of body(p, a)) {
        if (s.kind !== 'Assignment' && s.kind !== 'Move' && s.kind !== 'Compute') continue;
        const w = writesOf(s)[0];
        if (w?.sure && !names.has(w.name) && !reads(s, w.name)) names.set(w.name, s);
      }
    }
    for (const [name, set] of names) {
      if (told.has(name) || name.startsWith('<') || /^SY-/.test(name)) continue;
      const numeric = numberLike(p, name, set);
      if (!numeric) continue;
      const missing = arms.filter((a) => !body(p, a).some((s) => leaves(s)) && fateOver(p, a.children, name).k !== 'replaced');
      if (complete && !missing.length) continue;
      if (heads.some((h) => reads(h, name))) continue;
      // `SELECT SINGLE … INTO x. IF sy-subrc <> 0. x = 150.`: the decision completes the read before it.
      if (writesOf(p.lines[b.opener - 1]).some((w) => touches(w.name, name))) continue;
      if (!survives(p, name, b.opener, again.loop)) continue;
      // A component of the record itself comes new with every pass.
      if (carriedByLoop(p, again.loop, name)) continue;
      const subjects = heads.flatMap((h) => h.units.filter((x) => x.kind === 'name' && !/^(?:SY-|IF$|ELSE$|CASE$|(?:WHEN|ELSEIF|AND|OR|NOT|IS|INITIAL|BETWEEN|OTHERS|EQ|NE|LT|GT|LE|GE)$)/.test(x.up)).map((x) => x.up));
      // What the caller hands over stays the same for every record of a loop inside the routine.
      if (!again.call && subjects.length && subjects.every((x) => /parameter/i.test(declarationOf(p, x, set.index)?.kind ?? ''))) continue;
      const use = nextRead(p, place, name, subjects, set);
      if (!use) continue;
      if (resetBefore(p, place, name) || resetLater(p, again.loop, name, b)) continue;
      const said = word(p, name);
      const only = b.kind === 'case' || !heads[0] ? null : conditionWords(p, heads[0]);
      const which = emptyCase(p, b, missing);
      if (!said && !which && !only) continue;
      told.add(name);
      out.push({
        kind: 'value-carried-over',
        title: `The ${said ?? 'value'} of the record before can be used again`,
        detail: `${which ? `For ${which} the program sets no ${said ?? 'value'} of its own` : only && arms.length === 1 ? `The program sets the ${said ?? 'value'} only when ${only.replace(/^the /, '')}` : `The program does not set the ${said ?? 'value'} in every case`}. Otherwise the last one stays in force and counts for this record as well.`,
        question: `Which ${said ?? 'value'} should apply ${which ? `to ${which}` : 'in these cases'}?`,
        lineStart: heads[0].row, lineEnd: heads[0].endRow, proof: [...new Set([heads[0].row, ...missing.map((a) => p.lines[a.head as number].row), set.row, use.row])].sort((x, y) => x - y), weight: 3,
      });
    }
  }
  return out;
}

/** The value counts something: it is declared or set as a number. */
function numberLike(p: Program, name: string, set: Line): boolean {
  const right = set.units.slice(set.units.findIndex((x) => x.up === '=') + 1);
  if (right.length === 1) {
    const lit = literalOf(p, right[0], set.index);
    if (lit !== null) return /^-?\d+(?:\.\d+)?$/.test(lit.trim());
  }
  // `IF x > 0. y = x.`: the test counts.
  const head = around(p, set.index)[0]?.opener ?? null;
  if (right.length === 1 && head !== null && p.lines[head].kind === 'If' && tests(conditionOf(p.lines[head].units.slice(1))).some((t) => subjectOf(t) === right[0].up && t.op === '>' && t.right.length === 1 && t.right[0].kind === 'number')) return true;
  const type = declarationOf(p, name, set.index)?.type.name ?? '';
  return right.some((x) => x.kind === 'other' && /^[*/]$/.test(x.up)) || (!name.includes('-') && /^(?:P|I|F|DECFLOAT34|DECFLOAT16)$/.test(type));
}

function carriedByLoop(p: Program, loop: Block, name: string): boolean {
  if (loop.opener === null) return false;
  return writesOf(p.lines[loop.opener]).some((w) => covers(w.name, name));
}

/** The statement that uses the field after the decision, on a path the decision's own fields do not guard. */
function nextRead(p: Program, place: NonNullable<ReturnType<typeof blockPlace>>, name: string, subjects: readonly string[], set: Line): Line | null {
  for (let i = place.at + 1; i < place.list.length; i++) {
    const n = place.list[i];
    const lines = n.type === 'statement' ? [p.lines[n.index]] : p.lines.slice(n.block.first, n.block.last + 1);
    const head = n.type === 'block' && n.block.opener !== null ? p.lines[n.block.opener] : null;
    if (head && (subjects.some((x) => reads(head, x)) || head.units.some((x) => x.up === 'SY-SUBRC'))) return null;
    // Another field the same branch sets may be the switch the later step asks for.
    const flags = around(p, set.index)[0] ? p.lines.slice(around(p, set.index)[0].first, around(p, set.index)[0].last + 1).flatMap((s) => writesOf(s).map((w) => w.name)).filter((x) => x !== name) : [];
    if (head && flags.some((x) => reads(head, x))) return null;
    const use = lines.find((s) => !s.dead && reads(s, name) && s.kind !== 'Write');
    if (use) return use;
    if (fateOver(p, [n], name).k === 'replaced') return null;
  }
  return null;
}

/** Set again without condition later in the pass, or cleared anywhere in it: the program keeps the old value on purpose or resets it itself. */
function resetLater(p: Program, loop: Block, name: string, decision: Block): boolean {
  for (let i = loop.first; i <= loop.last; i++) {
    const s = p.lines[i];
    if (s.dead || (i >= decision.first && i <= decision.last)) continue;
    if (writesOf(s).some((w) => w.sure && covers(w.name, name)) && s.kind === 'Clear') return true;
    const own = around(p, i)[0];
    if (own?.id === loop.id && writesOf(s).some((w) => w.sure && covers(w.name, name))) return true;
  }
  return false;
}

/** The case that is listed and left empty: "document type PE". */
export function emptyCase(p: Program, b: Block, missing: readonly Branch[]): string | null {
  if (b.kind !== 'case' || missing.length !== 1 || missing[0].head === null || b.opener === null) return null;
  const head = p.lines[missing[0].head];
  const values = head.units.slice(1).filter((x) => x.up !== 'OR').map((x) => literalOf(p, x, head.index));
  const said = word(p, p.lines[b.opener].units[1]?.up ?? '');
  if (!said || !values.length || values.some((v) => !v?.trim())) return null;
  return `${lower(said)} ${values.map((v) => value(v as string)).join(' or ')}`;
}

/**
 * A selection "for all of these" that returns everything when there are none of them.
 *
 * Proof: `FOR ALL ENTRIES IN t` with an empty `t` drops the whole `WHERE` condition, also the parts that do not name
 * `t`. The point is silent as soon as the program asks anywhere whether `t` holds a record.
 */
export function everythingWhenEmpty(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.dead || (s.kind !== 'Select' && s.kind !== 'SelectLoop')) continue;
    const i = s.units.findIndex((x, k) => x.up === 'ENTRIES' && s.units[k + 1]?.up === 'IN');
    const driver = i > 0 ? s.units.slice(i + 2).find((x) => x.up !== '@')?.up : undefined;
    if (!driver || told.has(driver) || asked(p, driver, s)) continue;
    told.add(driver);
    const table = s.units[s.units.findIndex((x) => x.up === 'FROM') + 1]?.up ?? '';
    const what = recordsOf(p, table);
    const from = p.words.sources?.get(driver.toLowerCase());
    const of = from ? recordOf(p, from) : null;
    out.push({
      kind: 'everything-when-none',
      title: `If there is nothing to look for, the program reads all ${what ?? 'records'} instead of none`,
      detail: `It looks for the ${what ?? 'records'} that belong to ${of ? `each ${of} found before` : 'what it found before'}. When it found nothing, the database ignores all conditions and returns everything.`,
      question: 'Can it happen that nothing matches, and what should the result be then?',
      lineStart: s.row, lineEnd: s.endRow, proof: [s.row], weight: 2,
    });
  }
  return out;
}

function asked(p: Program, table: string, use: Line, depth = 0): boolean {
  for (const s of p.lines) {
    if (s.dead || s.index === use.index) continue;
    // A record put in on the way to the selection: the table cannot be empty.
    if (s.kind === 'Append' && s.index < use.index && s.units[s.units.length - 1].up === table && around(p, s.index).every((b) => around(p, use.index).some((x) => x.id === b.id))) return true;
    // A copy of another table is as empty as that one.
    if (depth < 3 && s.kind === 'Assignment' && s.units.length === 3 && s.units[0].up === table && s.units[2].kind === 'name' && asked(p, s.units[2].up, use, depth + 1)) return true;
    const named = s.units.some((x) => x.kind === 'name' && (x.up === table || (x.call && /^LINES$/.test(x.up) && s.units.some((y) => y.up === table))));
    if (named && ['If', 'ElseIf', 'Check', 'Assert', 'Describe', 'While'].includes(s.kind)) return true;
    // Read or loaded with a check of the result right behind it.
    if (s.kind !== 'ReadTable' && s.kind !== 'Loop' && writesOf(s).some((w) => w.name === table)) {
      const next = p.lines.slice(s.index + 1, s.index + 4);
      if (next.some((x) => ['If', 'Check'].includes(x.kind) && x.units.some((y) => /^SY-(?:SUBRC|DBCNT)$/.test(y.up)))) return true;
    }
  }
  return around(p, use.index).some((b) => b.kind === 'loop' && b.opener !== null && p.lines[b.opener].units.some((x) => x.up === table));
}

