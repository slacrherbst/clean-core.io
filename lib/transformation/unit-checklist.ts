/**
 * Nothing the original does is left out silently (RAP, scaffold version 27).
 *
 * A generation on 3.8.0 dropped the statements of the routines folded into the main path (an asynchronous call, an IDoc,
 * a customer exit, a commit) without a word: the prompt asked for them in one sentence, and no check looked. Now every
 * unit has a checklist the engine reads from the source:
 *
 *   - what has a method in the access layer: the body calls the method, or says at the place why it does not, in a
 *     comment line `" @cc-omitted L120 <reason>` or `" @cc-decision L120 <question>`. A body that does neither is
 *     refused (`checklistRefusals`), goes to repair, and stays a stub if it still does neither;
 *   - what has none, because the framework or the app does it (the end of the transaction, the session's state, screens,
 *     list output): the engine says so itself, above the body, in the same two forms. TRACE.md lists both.
 *
 * List output is read here too: `WRITE` in a loop over a global table, and an ALV display, are result rows
 * (`listedTables`), not text lines.
 *
 * Pure: the engine's facts in, no network, no model.
 */

import { readStatements, type AbapStatement } from '../abap/statement-reader';
import { engineReads392Apply } from '../abap/engine-reads-392-gate';
import type { AccessPoint } from './access-layer';
import { EMPTY_DRIVER, type EffectNote, type EffectView, type KeptValue } from './external-effects';
import { simpleTypeName, structureComponents, tableLineOf, typeDefinition, type RapContract } from './rap-contract';
import { queryAfter, queryCall } from './query-methods';
import { RAP_DECISION_TAG, RAP_OMITTED_TAG } from './rap-decisions';
import type { EngineFacts } from './unit-plan';
import type { ChecklistItem, Unit, UnitPlan } from './types';

/** A global table the original lists: its rows are rows of the run's result. */
export interface ListedTable {
  table: string;
  /** The components the list shows, lower case. */
  components: string[];
  line: number;
}

interface ListOutput {
  notes: EffectNote[];
  /** List output of values only the routine knows: the body has to say what becomes of them. */
  local: Array<{ line: number; what: string }>;
  listed: ListedTable[];
}

const MAX_ALV_COLUMNS = 30;
const blank = (t: string) => t.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\|/g, "''");

/** The structure components of a global table's row; null where the program does not declare them. */
function rowOf(name: string, contract: RapContract): string[] | null {
  let phrase = contract.globals.find((g) => g.name === name)?.phrase ?? null;
  for (let i = 0; phrase && i < 6; i++) {
    const line: string | null = tableLineOf(phrase);
    if (line) return structureComponents(contract, line)?.map((c) => c.name.toLowerCase()) ?? null;
    const named: string | null = simpleTypeName(phrase);
    phrase = named ? typeDefinition(contract, named) : null;
  }
  return null;
}

/** Whether the WRITE names a field of the row the loop reads. */
function printsRow(loop: string, write: string): boolean {
  const head = /^LOOP\s+AT\s+@?([\w/<>]+)(?:\[\])?(?:\s+(?:INTO|ASSIGNING)\s+(?:(?:DATA|FINAL|FIELD-SYMBOL|@DATA)\(\s*)?(<?[\w/]+>?))?/i.exec(loop);
  const row = (head?.[2] ?? head?.[1])?.toLowerCase();
  return !!row && [...blank(write).matchAll(/(<?[a-z_][\w/]*>?)-[a-z_]/gi)].some((m) => m[1].toLowerCase() === row);
}

/** What the original shows as a list, by place: the rows of a global table, values of the run, or its own locals. */
export function readListOutput(facts: Pick<EngineFacts, 'statements' | 'blocks' | 'engineVersion'>, view: Pick<EffectView, 'live'>, contract: RapContract, records: boolean): ListOutput {
  const out: ListOutput = { notes: [], local: [], listed: [] };
  const { statements, blocks } = facts;
  const globals = new Set([...contract.globals, ...contract.classAttributes, ...contract.selection].map((g) => g.name));
  const kept = (table: string) => (records ? `its rows are kept as records of the run (run_effect LISTED ${table.toUpperCase()})` : `its rows are ${table.toUpperCase()} in the run's result`);
  const list = (table: string, components: string[], line: number) => {
    const hit = out.listed.find((l) => l.table === table);
    if (hit) hit.components = [...new Set([...hit.components, ...components])];
    else out.listed.push({ table, components, line });
  };
  const said = new Set<string>();
  const note = (key: string, n: EffectNote) => {
    if (!said.has(key)) out.notes.push(n);
    said.add(key);
  };
  // From 3.9.2 a heading or a total of a group (`AT NEW`, `AT END OF`) leaves no row out where the loop prints every row.
  const groups = engineReads392Apply(facts.engineVersion ?? null);
  const everyRow = new Set<number>();
  for (const s of groups ? view.live : []) {
    const inside = blocks.enclosing[s.index] ?? [];
    const last = inside[inside.length - 1];
    if (s.keyword !== 'WRITE' || !last) continue;
    const open = statements[last.openIndex]?.text ?? '';
    const earlier = statements.slice(last.openIndex + 1, s.index);
    if (/^LOOP\s+AT\b/i.test(open) && !/\b(?:WHERE|FROM|TO)\b/i.test(blank(open)) && !earlier.some((x) => /^(?:CHECK|CONTINUE|EXIT)$/i.test(x.keyword)) && printsRow(open, s.text)) everyRow.add(last.openIndex);
  }
  for (const s of view.live) {
    const text = blank(s.text);
    const container = blocks.containers.filter((c) => s.lineStart >= c.lineStart && s.lineStart <= c.lineEnd).sort((a, b) => b.lineStart - a.lineStart)[0] ?? null;
    if (container?.kind === 'event' && /^AT\s+(?:LINE-SELECTION|USER-COMMAND|PF)/i.test(container.name)) {
      note(`event:${container.lineStart}`, { kind: 'decision', what: container.name.toUpperCase(), line: container.lineStart, why: 'what the original does when somebody clicks in the list. It belongs to the app - decide what a click on a row opens.' });
      continue;
    }
    const alv = /\b(?:t_outtab|it_outtab|t_table)\s*=\s*([\w/]+)/i.exec(text)?.[1]?.toLowerCase();
    if (alv && (/^CALL\s+(?:FUNCTION|METHOD)\b/i.test(s.text) || /(?:->|=>)/.test(text))) {
      const row = rowOf(alv, contract);
      if (row) {
        list(alv, row.slice(0, MAX_ALV_COLUMNS), s.lineStart);
        out.notes.push({ kind: 'omitted', what: `ALV LIST OF ${alv.toUpperCase()}`, line: s.lineStart, why: `the app shows the list; ${kept(alv)}.` });
      } else out.local.push({ line: s.lineStart, what: `the ALV list of ${alv.toUpperCase()}` });
      continue;
    }
    if (/^CALL\s+FUNCTION\s+'REUSE_ALV_/i.test(s.text)) {
      note(`layout:${container?.lineStart ?? 0}`, { kind: 'omitted', what: 'ALV LAYOUT', line: s.lineStart, why: 'columns, layout and events of the list belong to the app.' });
      continue;
    }
    if (s.keyword !== 'WRITE' || /\sTO\s+<?[a-z_]/i.test(text)) continue;
    // The loop it stands in, and whether every row of that loop reaches it.
    const enclosing = (blocks.enclosing[s.index] ?? []).map((b) => ({ b, open: statements[b.openIndex] }));
    const at = enclosing.map((e) => /^LOOP\s+AT\b/i.test(e.open?.text ?? '')).lastIndexOf(true);
    const loop = at >= 0 ? enclosing[at] : null;
    const head = loop ? /^LOOP\s+AT\s+@?([\w/<>]+)(?:\[\])?(?:\s+(?:INTO|ASSIGNING|REFERENCE\s+INTO)\s+(?:(?:DATA|FINAL|FIELD-SYMBOL|@DATA)\(\s*)?(<?[\w/]+>?))?/i.exec(loop.open.text) : null;
    const table = head?.[1].toLowerCase() ?? null;
    const row = head ? (head[2] ?? head[1]).toLowerCase() : null;
    const inner = loop ? statements.slice(loop.b.openIndex + 1, s.index) : [];
    const filtered = !!loop && (at < enclosing.length - 1 || /\b(?:WHERE|FROM|TO)\b/i.test(loop.open.text) || inner.some((x) => /^(?:CHECK|CONTINUE|EXIT)$/i.test(x.keyword)));
    const scope = container && (container.kind === 'form' || container.kind === 'method') ? contract.scopeOf(container.name, container.lineStart).locals : null;
    if (loop && at < enclosing.length - 1 && everyRow.has(loop.b.openIndex) && enclosing.slice(at + 1).every((e) => /^AT\s+(?:NEW|END\s+OF|FIRST|LAST)\b/i.test(e.open?.text ?? ''))) {
      note(`group:${loop.b.openIndex}`, { kind: 'omitted', what: 'GROUPS OF THE LIST', line: s.lineStart, why: 'headings and totals of a group belong to the app.' });
      continue;
    }
    const names = [...text.replace(/^WRITE\b/i, ' ').matchAll(/(<?[a-z_][\w/]*>?)(?:-([a-z_]\w*))?/gi)].map((m) => ({ base: m[1].toLowerCase(), component: m[2]?.toLowerCase() ?? null }));
    const ofRow = table && globals.has(table) ? names.filter((n) => n.base === row && n.component) : [];
    const locals = names.filter((n) => scope?.has(n.base) && !(ofRow.length > 0 && n.base === row));
    const values = names.filter((n) => globals.has(n.base) && !scope?.has(n.base) && !ofRow.includes(n));
    if (ofRow.length > 0 && rowOf(table!, contract)) {
      if (filtered) note(`some:${loop!.b.openIndex}`, { kind: 'decision', what: `WRITE OF ${table!.toUpperCase()}`, line: s.lineStart, why: `the original lists only some rows of ${table!.toUpperCase()} (the condition stands in the loop at L${loop!.open.lineStart}). All of them are in the run's result - decide which filter the app shows them with.` });
      else {
        list(table!, ofRow.map((n) => n.component!), s.lineStart);
        note(`rows:${loop!.b.openIndex}`, { kind: 'omitted', what: `WRITE OF ${table!.toUpperCase()}`, line: s.lineStart, why: `the app shows the list; ${kept(table!)}.` });
      }
    } else if (locals.length > 0) {
      if (!said.has(`local:${s.lineStart}`)) out.local.push({ line: s.lineStart, what: `WRITE of ${[...new Set(locals.map((n) => n.base.toUpperCase()))].slice(0, 4).join(', ')}` });
      said.add(`local:${s.lineStart}`);
    }
    const place = `${container?.lineStart ?? 0}:${loop?.b.openIndex ?? ''}`;
    if (values.length > 0) {
      const all = [...new Set(values.map((n) => n.base.toUpperCase()))];
      note(`values:${place}:${all.join()}`, { kind: 'omitted', what: `WRITE OF ${all.slice(0, 4).join(', ')}`, line: s.lineStart, why: "the app shows the list; the values are in the run's result under the same names." });
    } else if (ofRow.length === 0 && locals.length === 0) {
      note(`text:${container?.lineStart ?? 0}`, { kind: 'omitted', what: 'WRITE OF TEXT', line: s.lineStart, why: 'headings and lines of the list belong to the app.' });
    }
  }
  return out;
}

const short = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 3).trimEnd()}...` : text);

export interface UnitChecklist {
  /** What the body has to call or to mark. */
  items: ChecklistItem[];
  /** What the frame says itself, as comment lines without indentation. */
  frame: string[];
  /** Rows a list leaves in a global work area for a later step (engine 3.9.5): what the body keeps, as comment lines. */
  keep?: string[];
}

/** The checklist of one unit: every effect in its lines, by the routine it stands in. */
export function checklistOf(
  u: Unit,
  plan: Pick<UnitPlan, 'rules'>,
  facts: Pick<EngineFacts, 'lines' | 'blocks'>,
  access: readonly AccessPoint[],
  view: Pick<EffectView, 'live' | 'notes'>,
  list: ListOutput,
  kept: readonly KeptValue[] = [],
): UnitChecklist {
  // The lines of a rule the owner dropped are not carried over: their slice is masked.
  const dropped = plan.rules.filter((r) => r.decision === 'drop').flatMap((r) => r.ranges);
  const here = (line: number) => u.abap.some((a) => line >= a.lineStart && line <= a.lineEnd) && !dropped.some((r) => line >= r.lineStart && line <= r.lineEnd);
  const folded = new Set(u.folded);
  const routineAt = (line: number) => {
    const c = facts.blocks.containers.find((x) => (x.kind === 'form' || x.kind === 'method') && line >= x.lineStart && line <= x.lineEnd);
    return c && folded.has(c.name) ? c.name : null;
  };
  const textAt = (line: number) => short((view.live.find((s) => s.lineStart === line)?.text ?? facts.lines[line - 1] ?? '').replace(/\s+/g, ' ').replace(/"/g, "'").trim(), 60);
  // The condition of the statement, as the values its method takes (scaffold version 28).
  const callAt = (p: AccessPoint, line: number): Pick<ChecklistItem, 'call' | 'driver'> => {
    const site = p.query ? p.sites?.find((s) => s.line === line) : undefined;
    if (!site) return {};
    const q = site.query ?? p.query!;
    const asked = q.driver && !view.notes.some((n) => n.line === line && n.what.startsWith(EMPTY_DRIVER));
    return { call: `${queryCall(p, site)}${queryAfter(q)}`, ...(q.driver && !asked ? { driver: q.driver } : {}) };
  };
  const items: ChecklistItem[] = [
    ...access.flatMap((p) => p.lines.filter(here).map((line) => ({ line, what: textAt(line), routine: routineAt(line), by: 'method' as const, method: p.method, object: p.object, ...(WHOLE.has(p.kind) ? { whole: true as const } : {}), ...callAt(p, line) }))),
    ...view.live.filter((s) => /^CALL\s+TRANSFORMATION\s+id\b/i.test(s.text) && here(s.lineStart)).map((s) => ({ line: s.lineStart, what: textAt(s.lineStart), routine: routineAt(s.lineStart), by: 'transformation' as const, method: null, object: 'ID' })),
    ...list.local.filter((l) => here(l.line)).map((l) => ({ line: l.line, what: l.what, routine: routineAt(l.line), by: 'message' as const, method: null, object: 'WRITE' })),
    // What the run leaves in the session and takes back itself (scaffold version 28): kept in an attribute, both ways.
    ...kept.filter((k) => here(k.line)).map((k) => ({ line: k.line, what: short(k.what, 60), routine: routineAt(k.line), by: 'memory' as const, method: null, object: k.attribute, call: k.stored ? `${k.attribute} = ${k.operand}.` : `${k.operand} = ${k.attribute}. The value is there, so sy-subrc is 0` })),
  ].sort((a, b) => a.line - b.line);
  const frame = [...view.notes, ...list.notes]
    .filter((n) => here(n.line))
    .sort((a, b) => a.line - b.line)
    .map((n) => `" ${n.kind === 'decision' ? RAP_DECISION_TAG : RAP_OMITTED_TAG} ${n.what} (L${n.line}): ${n.why}`);
  return { items, frame };
}

/** What a fill request says of the checklist. */
export function checklistLines(u: Unit, list: UnitChecklist): string[] {
  const out: string[] = [];
  if (list.items.length > 0) {
    out.push('" CHECKLIST: every effect of the original in this unit. The body does each one at its place, or says there why not, on a comment line of its own: " @cc-omitted L120 <reason> or " @cc-decision L120 <question>. A listed effect with neither fails the unit. A read or a change takes the values of its condition: hand in those shown, under the names your body has them. What ABAP Cloud does not let a body do itself has a method - never leave the unit unfilled for one of these:');
    const keyOf = (i: ChecklistItem) => `${i.by}:${i.method ?? i.line}:${i.call ?? ''}`;
    const groups = new Map<string, ChecklistItem[]>();
    for (const i of list.items) groups.set(keyOf(i), [...(groups.get(keyOf(i)) ?? []), i]);
    for (const g of groups.values()) {
      const how = g[0].call ?? (g[0].by === 'method' ? `mo_access->${g[0].method}( ... )${g[0].method!.startsWith('post_') ? '; hand it the values, build no batch input rows' : ''}` : g[0].by === 'transformation' ? 'CALL TRANSFORMATION id ..., as the original' : 'a line in mt_messages');
      const where = (i: ChecklistItem) => `L${i.line}${i.routine ? ` in ${i.routine}` : ''}`;
      out.push(`"   ${where(g[0])} ${g[0].what} -> ${how}${g.length > 1 ? ` (also ${g.slice(1).map(where).join(', ')})` : ''}`);
    }
  }
  if (u.folded.length > 0) out.push(`" Folded into this unit - write the lines of each in place, where it is performed: ${u.folded.join(', ')}.`);
  // A line the body has something to do at is not one it writes nothing for (scaffold version 28).
  const todo = new Set(list.items.filter((i) => i.by === 'memory').map((i) => i.line));
  const said = list.frame.filter((l) => !todo.has(Number(/ \(L(\d+)\):/.exec(l)?.[1])) && !l.includes(` ${EMPTY_DRIVER} `));
  for (const l of list.frame) if (l.includes(` ${EMPTY_DRIVER} `)) out.push(`" ${l.replace(/^" @cc-\w+ /, '')} Do not add that check yourself.`);
  if (said.length > 0) out.push(`" The frame already says what becomes of these, write nothing for them: ${said.map((l) => l.replace(/^" @cc-\w+ (.*? \(L\d+\)):[\s\S]*$/, '$1')).join('; ')}.`);
  out.push(...(list.keep ?? []));
  return out;
}

const MERGED = 'the original does this at';
const MERGED_LINE = new RegExp(`^\\s*"\\s*${RAP_DECISION_TAG}\\s+L\\d+[^\\n]* ${MERGED} [^\\n]*$`);

/**
 * A call that stands for several effects. One loop or one local method may well do what the original does at four
 * places, so the body is not refused; but nobody sees that it does, so it is said at its place as an open decision.
 * Reads with the same values are one read. Applied to its own result it gives the same body.
 */
export function stateMergedEffects(body: string, items: readonly ChecklistItem[]): string {
  const own = body.split('\n').filter((l) => !MERGED_LINE.test(l)).join('\n');
  const code = readStatements(own).map((s) => blank(s.text)).join('\n');
  const marks = own.split('\n').flatMap((l) => MARK.exec(l)?.[1] ?? []);
  const groups = new Map<string, ChecklistItem[]>();
  for (const i of items) if (i.by === 'transformation' || (i.by === 'method' && i.method && !i.whole)) groups.set(i.method ?? '', [...(groups.get(i.method ?? '') ?? []), i]);
  const said: string[] = [];
  for (const [method, all] of groups) {
    const places = method.startsWith('read_') ? all.filter((i, k) => !i.call || all.findIndex((x) => x.call === i.call) === k) : all;
    const open = places.filter((i) => !marks.some((m) => new RegExp(`\\bL${i.line}\\b`, 'i').test(m)));
    const calls = (code.match(method ? new RegExp(`\\bmo_access->${method}\\s*\\(`, 'gi') : /^CALL\s+TRANSFORMATION\s+id\b/gim) ?? []).length;
    if (calls === 0 || calls >= open.length) continue;
    const lines = open.map((i) => `L${i.line}`);
    said.push(`" ${RAP_DECISION_TAG} ${lines[0]} ${method || 'CALL TRANSFORMATION id'}: ${MERGED} ${open.length} places (${lines.slice(0, 8).join(', ')}${lines.length > 8 ? ' and more' : ''}), this method calls it ${calls === 1 ? 'once' : `${calls} times`} - check that every place is covered.`);
  }
  return said.length > 0 ? `${said.join('\n')}\n${own}` : own;
}

/** Access methods that take a whole sequence at once: OPEN DATASET, TRANSFER and CLOSE; JOB_OPEN, SUBMIT and JOB_CLOSE; a mail or a request built up in steps. */
const WHOLE: ReadonlySet<string> = new Set<AccessPoint['kind']>(['file', 'job', 'service']);

const MARK = new RegExp(`^\\s*"\\s*(?:${RAP_DECISION_TAG}|${RAP_OMITTED_TAG})\\s+(.+)$`, 'i');

/** The listed effects a body neither does nor marks with a reason; empty when it accounts for all of them. */
export function unaccounted(body: string, items: readonly ChecklistItem[], statements: readonly AbapStatement[]): ChecklistItem[] {
  const code = statements.map((s) => blank(s.text)).join('\n');
  const marks = body.split('\n').flatMap((l) => MARK.exec(l)?.[1] ?? []);
  const marked = (i: ChecklistItem) =>
    marks.some((m) => {
      const names = [i.method, i.object].filter((n): n is string => !!n && n.length > 2);
      const names0 = m.toLowerCase();
      if (!new RegExp(`\\bL${i.line}\\b`, 'i').test(m) && !names.some((n) => names0.includes(n.toLowerCase()))) return false;
      // A reason, not only the place: three words besides the lines and the name.
      const rest = names.reduce((t, n) => t.split(n.toLowerCase()).join(' '), names0).replace(/\bl\d+\b/g, ' ');
      return (rest.match(/[a-z]{2,}/g) ?? []).length >= 3;
    });
  const done = (i: ChecklistItem) =>
    i.by === 'dispatch' ? i.object.split(' ').every((m) => new RegExp(`(?<![\\w>])(?:me->)?${m}\\s*\\(`, 'i').test(code)) :
    i.by === 'memory' ? new RegExp(i.call!.startsWith(`${i.object} =`) ? `(?:^|\\n)${i.object}\\s*=(?!=)` : `(?:=|\\bIN|\\bOF|\\()\\s*${i.object}(?![\\w])`, 'i').test(code) :
    i.by === 'method' ? new RegExp(`\\bmo_access->${i.method}\\s*\\(`, 'i').test(code) : i.by === 'transformation' ? /^CALL\s+TRANSFORMATION\s+id\b/im.test(code) : /\bTO\s+mt_messages\b|\bmt_messages\s*=/i.test(code);
  return items.filter((i) => !done(i) && !marked(i));
}
