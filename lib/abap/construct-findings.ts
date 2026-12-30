import type { Block } from '../engine4/blocks';
import { effectSummary } from '../engine4/effects';
import { CANDIDATES_READ, references } from '../engine4/references';
import { programUnits, RISKS, riskSeverity, runtimeRisks } from '../engine4/runtime-risks';
import { matchRow, unitsOf } from '../engine4/statement-kinds';
import { SUBJECTS, verdictOf, type SubjectText } from '../engine4/statement-verdicts';
import type { Statement } from '../engine4/statements';
import { outboundUnitCalls, type OutboundCall } from './background-units';
import { isCustomerLockModule } from './abcd-classification';
import { closedNames, OPEN, type ClosedNames } from './closed-names';
import { engineReads392Apply } from './engine-reads-392-gate';
import { engineReads394Apply } from './engine-reads-394-gate';
import type { EvidenceFinding, EvidenceNote } from './evidence-model';
import { parsedSourceOf, readStatements } from './statement-reader';

/**
 * Engine 5 (release 3.9.0): every statement of a source, answered — no construct passes in silence.
 *
 * The answers stand in one table per question: `lib/engine4/statement-verdicts.ts` says what ABAP for Cloud
 * Development makes of a statement kind, `lib/engine4/runtime-risks.ts` what a statement risks where it stands. This
 * module applies them to a source and groups what they say; `evidence-model.ts` turns the groups into findings, and
 * only for a run of engine 3.9.0 or later (`engineReads390Apply`).
 *
 * **Grouping.** One finding per subject and routine, with every line in `lines`. Fewer (one per program) would hide
 * whether the code is reached: reachability is decided per routine, and a list in a dead FORM is no work. More (one
 * per statement) would put forty rows of `WRITE` before the one write to an SAP table. The title is the same in
 * every routine, so the findings list shows one row per subject. A transaction boundary is the exception: each one
 * is a decision of its own, as `COMMIT WORK` always was.
 *
 * **Macros.** The statements of a macro are answered where the macro is used, not where it is written: that is where
 * they run. A macro nobody uses says nothing.
 *
 * It reads `lib/engine4/` directly, like `sap-class-references.ts` does for its question (ADR-125, ADR-141; the
 * exception is named in `tests/engine4-layer-guard.spec.ts`).
 */

export interface ConstructGroup {
  /** The subject's key in its table; two groups of one subject say the same thing about two routines. */
  subject: string;
  text: SubjectText;
  severity: SubjectText['severity'];
  /** `no-lock`: the table; `transaction-navigation`: the transaction; a commit through a function module: the module. */
  object?: string;
  /** The statements as the reader knows them, with how often each stands here: `WRITE (12), ULINE`. */
  words: string;
  /** Every line, ascending. */
  lines: number[];
}

/** A statement whose first word is none the table knows: in practice a macro this source does not define. */
export interface OpenStatement {
  word: string;
  line: number;
  /** The line of a `DEFINE` of this name that stands after the use: ABAP knows a macro only from its definition on. */
  definedLater?: number;
}

export interface ConstructReading {
  groups: ConstructGroup[];
  open: OpenStatement[];
  /** Function modules the source defines itself, upper-cased: a call of one is read, not guessed. */
  ownModules: ReadonlySet<string>;
  /** Calls of a function module by a name the source settles: module, lines per routine. */
  moduleCalls: Array<{ name: string; lines: number[] }>;
  /** SAP's classes that describe a type at run time (RTTS), where the source uses them. */
  typeServices: { names: string[]; lines: number[] };
  /** Macros whose body calls something a placeholder names (`CALL FUNCTION &1`), upper-cased: what runs stays open. */
  openMacros: ReadonlySet<string>;
  /** From 3.9.4: calls registered in a background unit whose destination is another system. */
  outbound?: OutboundCall[];
}

/** What each way of steering the transaction does; the subject's own sentence is about all of them. */
const TRANSACTION_WORDS: ReadonlyMap<string, string> = new Map([
  ['ROLLBACK WORK', 'The statement takes back everything this session has changed and not yet committed, in every program it called.'],
  ['SET UPDATE TASK LOCAL', 'Update function modules then run in this session at COMMIT WORK, not in an update process: the program waits for them, and an error in one ends the program.'],
]);
/** Function modules that end the database transaction, and what each does. */
const COMMIT_MODULES: ReadonlyMap<string, string> = new Map([
  ['BAPI_TRANSACTION_COMMIT', 'The call commits everything the program has changed so far, like COMMIT WORK.'],
  ['BAPI_TRANSACTION_ROLLBACK', 'The call takes back everything not yet committed, like ROLLBACK WORK.'],
  ['DB_COMMIT', 'The call commits the database directly: changes registered for the update task are not part of it, and the locks stay.'],
  ['DB_ROLLBACK', 'The call rolls back the database directly, outside SAP\'s transaction handling.'],
]);

/** The runtime type services: `CL_ABAP_TYPEDESCR`, `CL_ABAP_STRUCTDESCR`, … */
const TYPE_SERVICE = /^CL_ABAP_\w*DESCR$/;
const ROUTINES = new Set(['form', 'method', 'function', 'module', 'event']);
const MACRO_DEPTH = 4;

/** The fixed words that make the statement what it is: `LEAVE TO TRANSACTION`, `EXPORT`, `SET PARAMETER`. */
function wordsOf(s: Statement, units: readonly string[]): string {
  if (s.kind === 'RollbackWork') return 'ROLLBACK WORK';
  if (s.kind === 'SetUpdateTask') return 'SET UPDATE TASK LOCAL';
  const row = matchRow(units);
  if (!row) return units[0] ?? '';
  return units.slice(0, row.pattern.length).filter((u, i) => typeof row.pattern[i] === 'string' && row.pattern[i] !== '*' && /^[A-Z]/.test(u)).join(' ');
}

/** The line a statement starts on: the head of a chain, so `WRITE: a, b` is one place. */
const lineOf = (s: Statement): number => s.tokens[0]?.row ?? s.start.row;

interface Hit { subject: string; text: SubjectText; severity: SubjectText['severity']; object?: string; word: string; statement: number; line: number }

/** The statements a macro call stands for, nested macros included. */
function macroBodies(list: readonly Statement[], blocks: readonly Block[]) {
  const bodies = new Map<string, Statement[]>();
  for (const b of blocks) {
    if (b.kind !== 'define' || !b.name || b.opener === null || bodies.has(b.name)) continue;
    bodies.set(b.name, list.slice(b.opener + 1, b.closer ?? b.last + 1).filter((x) => x.context === 'macro'));
  }
  const expand = (call: Statement, depth = 0): Statement[] => {
    const body = bodies.get(call.tokens[0]?.text.toUpperCase() ?? '');
    if (!body || depth >= MACRO_DEPTH) return [];
    return body.flatMap((x) => (x.kind === 'MacroCall' ? expand(x, depth + 1) : [x]));
  };
  return { bodies, expand };
}

/**
 * Reads the constructs of a source. `stateOf` tells two places of one routine apart that a run reaches differently
 * (code behind a constant gate), so a group is reached or not as a whole.
 */
export function readConstructs(code: string, stateOf: (line: number) => string = () => '', engineVersion: string | null = null): ConstructReading {
  const reads392 = engineReads392Apply(engineVersion);
  const reads394 = engineReads394Apply(engineVersion);
  const { statements: list, tree } = parsedSourceOf(code);
  const limit = { candidates: CANDIDATES_READ, cut: new Set<number>() };
  const refs = references(list, tree, limit);
  const effects = effectSummary(list, tree, { references: refs, limit });
  const { bodies, expand } = macroBodies(list, tree.blocks);
  const units = programUnits(list);
  const ownPrograms = new Set(list.filter((s) => s.kind === 'Report' || s.kind === 'Program').map((s) => unitsOf(s.tokens)[1] ?? ''));
  const hits: Hit[] = [];
  const open: OpenStatement[] = [];
  const defines = new Map(tree.blocks.flatMap((b) => (b.kind === 'define' && b.name && b.opener !== null ? [[b.name, lineOf(list[b.opener])] as const] : [])).reverse());
  let names: ClosedNames | null = null;

  const refAt = new Map(refs.references.filter((r) => r.kind === 'transaction' && r.use === 'leaveToTransaction').map((r) => [r.statement, r.name]));
  for (const s of list) {
    if (s.context !== 'abap') continue;
    if (s.kind === 'Unknown') {
      const word = s.tokens[0]?.text.toUpperCase() ?? '';
      const definedLater = defines.get(word);
      open.push({ word, line: lineOf(s), ...(definedLater === undefined ? {} : { definedLater }) });
      continue;
    }
    for (const x of s.kind === 'MacroCall' ? expand(s) : [s]) {
      const u = unitsOf(x.tokens);
      const { subject, word: named } = verdictOf(x.kind, u);
      const chosen = reads392 ? subjectOf392(x, u, (name) => (names ??= closedNames(code)).textsOf(name, lineOf(s))) : null;
      if (chosen) hits.push({ subject: chosen, text: CHOSEN[chosen], severity: CHOSEN[chosen].severity, word: wordsOf(x, u), statement: s.index, line: lineOf(s) });
      if (!subject || chosen === 'spool-print') continue;
      const target = subject === 'external-perform' ? programOf(u, ownPrograms, (name) => (names ??= closedNames(code)).textsOf(name, lineOf(s))) : null;
      if (target === 'this') continue;
      if (target === 'open') {
        hits.push({ subject: 'external-perform-open', text: OPEN_PROGRAM, severity: OPEN_PROGRAM.severity, word: named ?? wordsOf(x, u), statement: s.index, line: lineOf(s) });
        continue;
      }
      if (reads394 && subject === 'transactional-rfc' && u[u.indexOf('BACKGROUND') + 1] === 'UNIT') {
        hits.push({ subject: 'background-unit', text: BACKGROUND_UNIT, severity: BACKGROUND_UNIT.severity, word: named ?? wordsOf(x, u), statement: s.index, line: lineOf(s) });
        continue;
      }
      const text = SUBJECTS[subject];
      const object = subject === 'transaction-navigation' ? refAt.get(x.index) ?? undefined : undefined;
      const word = named ?? wordsOf(x, u);
      const why = subject === 'transaction-control' ? TRANSACTION_WORDS.get(word) : undefined;
      hits.push({ subject, text: why ? { ...text, why } : text, severity: text.severity, object, word, statement: s.index, line: lineOf(s) });
    }
  }
  for (const r of runtimeRisks({ list, tree, references: refs, effects })) {
    const s = list[r.statement];
    hits.push({ subject: r.subject, text: RISKS[r.subject], severity: riskSeverity(r), object: r.object, word: wordsOf(s, unitsOf(s.tokens)), statement: s.index, line: lineOf(s) });
  }
  const calls: Array<{ name: string; statement: number; line: number }> = [];
  for (const r of refs.references) {
    if (r.kind !== 'functionModule' || !r.name || list[r.statement].context !== 'abap') continue;
    const line = lineOf(list[r.statement]);
    calls.push({ name: r.name, statement: r.statement, line });
    const why = COMMIT_MODULES.get(r.name);
    if (why) hits.push({ subject: 'transaction-control', text: { ...SUBJECTS['transaction-control'], why }, severity: 'Medium', object: r.name, word: r.name, statement: r.statement, line });
  }

  /** The routine a statement stands in; the program's own level counts per program of the upload. */
  const placeOf = (i: number, line: number): string => {
    for (let b: Block | null = tree.blocks[tree.owner[i]] ?? null; b; b = b.parent) if (ROUTINES.has(b.kind)) return `${b.id}|${stateOf(line)}`;
    return `program ${units[i]}|${stateOf(line)}`;
  };
  const types = refs.references.filter((r) => r.kind === 'classOrInterface' && r.name && TYPE_SERVICE.test(r.name) && !r.defined);
  return {
    typeServices: { names: [...new Set(types.map((r) => r.name!))].sort(), lines: [...new Set(types.map((r) => lineOf(list[r.statement])))].sort((a, b) => a - b) },
    groups: groupHits(hits, placeOf),
    open,
    ownModules: new Set(tree.blocks.filter((b) => b.kind === 'function' && b.name).map((b) => b.name!)),
    moduleCalls: groupCalls(calls, placeOf),
    ...(reads394 ? { outbound: outboundUnitCalls(readStatements(code)) } : {}),
    openMacros: new Set([...bodies].filter(([, body]) => body.some(callsPlaceholder)).map(([name]) => name)),
  };
}

/** From 3.9.2: what the source names only while it runs, and a list that goes to the printer. */
type ChosenSubject = 'chosen-routine' | 'chosen-field' | 'chosen-table' | 'spool-print';

const CHOSEN: Readonly<Record<ChosenSubject, SubjectText>> = {
  'chosen-routine': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'Subroutine chosen at run time (PERFORM (name))',
    why: 'The name of the routine comes from a value, so neither this analysis nor a where-used list can say for certain which routine runs. ABAP for Cloud Development has no subroutines.',
    by: 'Give every variant its own class behind one interface, or choose between the known routines with CASE.',
  },
  'spool-print': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'List printed to the spool (NEW-PAGE PRINT ON)',
    why: 'The lines the program writes from here on become a print job. The paper layout stands in the WRITE statements, and ABAP for Cloud Development has no list to print.',
    by: 'Print through a form: an Adobe form filled by the program, started by output management.',
  },
  'chosen-field': {
    verdict: 'risk', say: 'risk', severity: 'Low', title: 'Field chosen at run time (ASSIGN (name))',
    why: 'The name of the field is put together while the program runs. The syntax check cannot see it, and when the name is wrong no field is assigned, so the lines after it work with an old value or end in a runtime error.',
    by: 'Address the field directly, or keep the values in a table with a key. Where the name has to stay open, check SY-SUBRC right after the statement.',
  },
  'chosen-table': {
    verdict: 'risk', say: 'risk', severity: 'High', title: 'Database table to change is chosen at run time',
    why: 'The table comes from a value, so this source does not say which table is changed, and whoever controls the value controls what is written.',
    by: 'Name the table in the statement. Where several tables are possible, check the name against a fixed list first.',
  },
};

/** `PERFORM (f)`, `ASSIGN (f) TO`, `MODIFY (t) FROM`: null where the statement names its target or the source closes the table. `NEW-PAGE PRINT ON` prints. */
function subjectOf392(s: Statement, u: readonly string[], textsOf: (name: string) => readonly string[]): ChosenSubject | null {
  if (s.kind === 'NewPage') return u.includes('PRINT') && u.includes('ON') ? 'spool-print' : null;
  if (s.kind === 'Perform') return u[1] === '(' ? 'chosen-routine' : null;
  if (s.kind === 'Assign') return u[1] === '(' && u[3] === ')' && /^[A-Z_<]/.test(u[2] ?? '') && u[4] === 'TO' ? 'chosen-field' : null;
  if (!/^(?:Insert|Update|Modify|Delete)$/.test(s.kind)) return null;
  const at = u[1] === '(' ? 1 : /^(?:INTO|FROM)$/.test(u[1] ?? '') && u[2] === '(' ? 2 : 0;
  const name = u[at + 1] ?? '';
  if (!at || u[at + 2] !== ')' || !/^[A-Z_<]/.test(name)) return null;
  const texts = textsOf(name);
  return texts.length === 0 || texts.some((t) => t.includes(OPEN)) ? 'chosen-table' : null;
}

/** From 3.9.4: bgRFC is not the transactional RFC it replaced; its errors stand elsewhere and it is not obsolete. */
const BACKGROUND_UNIT: SubjectText = {
  ...SUBJECTS['transactional-rfc'],
  title: 'Background RFC (IN BACKGROUND UNIT)',
  why: 'The call is only registered here. It runs after a COMMIT WORK, in its own session, and an error stands in the monitor SBGRFCMON, not in this program. ABAP for Cloud Development does not have the statement.',
};

const OPEN_PROGRAM: SubjectText = {
  ...SUBJECTS['external-perform'],
  title: 'Subroutine of a program named at run time (PERFORM … IN PROGRAM)',
  why: 'The program is named at run time, and this source does not show which one it is: the routine stands in another program, whose routines carry no contract, or in this one. ABAP for Cloud Development has no subroutines.',
};

/**
 * Where the routine of `PERFORM f IN PROGRAM p` stands: `this` source (its own name, SY-REPID, a variable that holds
 * nothing else), `another` program, or `open` — SY-CPROG is the program that called, and a variable may hold any name.
 */
function programOf(u: readonly string[], ownPrograms: ReadonlySet<string>, textsOf: (name: string) => readonly string[]): 'this' | 'another' | 'open' {
  const at = u.indexOf('PROGRAM');
  const dynamic = at > 0 && u[at + 1] === '(';
  const name = (at > 0 ? (dynamic ? u[at + 2] : u[at + 1]) : u[3]) ?? '';
  if (name === 'SY-REPID') return 'this';
  if (name === 'SY-CPROG') return 'open';
  const literal = /^['`](.*)['`]$/.exec(name)?.[1];
  const held = literal !== undefined ? [literal] : dynamic ? textsOf(name) : [name];
  const own = held.map((t) => (t.includes(OPEN) ? null : ownPrograms.has(t.trim().toUpperCase())));
  return own.length === 0 || own.includes(null) || (own.includes(true) && own.includes(false)) ? 'open' : own[0] ? 'this' : 'another';
}

/** `CALL FUNCTION &1`, `PERFORM &1`, `SUBMIT &1`: the macro's caller decides what runs. */
function callsPlaceholder(s: Statement): boolean {
  if (!['Perform', 'CallFunction', 'CallMethod', 'Submit', 'CallTransaction', 'Unknown'].includes(s.kind)) return false;
  return s.kind === 'Unknown' || s.tokens.slice(0, 5).some((t) => t.text.startsWith('&'));
}

function groupHits(hits: readonly Hit[], placeOf: (i: number, line: number) => string): ConstructGroup[] {
  const groups = new Map<string, Hit[]>();
  for (const h of hits) {
    // A transaction boundary and a jump to a transaction are one each; a note is one per program.
    const place = h.text.say === 'transaction' || h.text.say === 'navigation' ? `statement ${h.statement}` : h.text.say === 'note' ? '' : placeOf(h.statement, h.line);
    const key = `${h.subject}|${h.object ?? ''}|${place}`;
    groups.set(key, [...(groups.get(key) ?? []), h]);
  }
  return [...groups.values()].map((g) => {
    const counts = new Map<string, number>();
    // `WRITE: a, b, c.` is one statement of the reader's, three of the parser's: counted once per line.
    for (const word of new Set(g.map((h) => h.word))) counts.set(word, new Set(g.filter((h) => h.word === word).map((h) => h.line)).size);
    return {
      subject: g[0].subject,
      text: g[0].text,
      severity: g[0].severity,
      ...(g[0].object ? { object: g[0].object } : {}),
      words: [...counts].map(([word, n]) => (n > 1 ? `${word} (${n})` : word)).join(', '),
      lines: [...new Set(g.map((h) => h.line))].sort((a, b) => a - b),
    };
  }).sort((a, b) => a.lines[0] - b.lines[0]);
}

function groupCalls(calls: ReadonlyArray<{ name: string; statement: number; line: number }>, placeOf: (i: number, line: number) => string) {
  const groups = new Map<string, { name: string; lines: number[] }>();
  for (const c of calls) {
    const key = `${c.name}|${placeOf(c.statement, c.line)}`;
    const g = groups.get(key) ?? groups.set(key, { name: c.name, lines: [] }).get(key)!;
    if (!g.lines.includes(c.line)) g.lines.push(c.line);
  }
  return [...groups.values()];
}

/* ------------------------------------------------------------------ *
 * From groups to findings and notes
 * ------------------------------------------------------------------ */

type RawFinding = Omit<EvidenceFinding, 'id' | 'source'> & { source?: EvidenceFinding['source'] };

export interface ConstructContext {
  /** The statement on a line, as the findings quote it. */
  snippetAt: (line: number) => string;
  /** Does SAP's release file list this class or interface as released for ABAP Cloud? */
  released: (name: string) => boolean;
  /** An SAP function module neither of SAP's files lists. */
  unlistedModule: (name: string) => boolean;
  /** Does a finding made before name this object on this line? */
  named: (line: number, name: string) => boolean;
  /** From 3.9.2: a lock request on a lock object of the customer's own is a finding. */
  customerLocks?: boolean;
}

const RISK_IMPACT = 'Not a clean core level question: a risk at run time, in any edition. It changes neither the score nor the route.';
const KIND_OF_SAY = { statement: 'classic-statement', screen: 'dynpro', risk: 'runtime-risk', transaction: 'commit-work', navigation: 'dynpro' } as const;
const KEY_USER_SUBJECTS = new Set(['list', 'selection-screen']);
const INTEGRATION_SUBJECTS = new Set(['transactional-rfc', 'background-unit', 'idoc-direct', 'dynamic-destination']);

const linesText = (lines: readonly number[]) => (lines.length === 1 ? `line ${lines[0]}` : `lines ${lines.join(', ')}`);

/** The way forward, with the classes SAP's release file really lists as released. */
function adviceOf(text: SubjectText, released: ConstructContext['released']): string {
  const names = (text.released ?? []).filter(released);
  return names.length ? `${text.by} Released for ABAP Cloud: ${names.join(', ')}.` : text.by;
}

function titleOf(g: ConstructGroup): string {
  if (g.text.say === 'transaction') {
    return g.words === 'SET UPDATE TASK LOCAL' ? 'Update task switched to this session (SET UPDATE TASK LOCAL)' : `Explicit Transaction Boundary (${g.words})`;
  }
  if (g.text.say === 'navigation') return `${g.text.title} ${g.object ?? 'chosen at run time'}`;
  return g.object ? `${g.text.title} (${g.object})` : g.text.title;
}

/** The findings of a reading, in line order; what goes into notes stands in `constructNotes`. */
export function constructFindings(reading: ConstructReading, context: ConstructContext): RawFinding[] {
  const out: RawFinding[] = [];
  for (const g of reading.groups) {
    if (g.text.say === 'note') continue;
    const objectType = g.text.say === 'navigation' ? 'Transaction Code' : g.text.say === 'transaction' || g.subject === 'idoc-direct' ? 'Function Module' : 'Table';
    out.push({
      kind: KIND_OF_SAY[g.text.say],
      title: titleOf(g),
      severity: g.severity,
      confidence: g.text.say === 'risk' ? 'Medium' : 'High',
      // The object of a lock risk stays in the title: the finding is about the program, not a use of the table to grade.
      ...(g.object && g.subject !== 'no-lock' ? { objectName: g.object, objectType } : {}),
      lineStart: g.lines[0],
      ...(g.lines.length > 1 ? { lines: g.lines } : {}),
      snippet: context.snippetAt(g.lines[0]),
      technicalDetail: `${g.words} on ${linesText(g.lines)}. ${g.text.why}`,
      cleanCoreImpact: g.text.say === 'risk'
        ? RISK_IMPACT
        : g.text.verdict === 'blocks'
          ? 'Classic ABAP may keep the statement on-premise and in SAP Cloud ERP Private. On the ABAP Cloud route it has no counterpart: what it does is designed anew.'
          : 'Classic ABAP may keep the statement on-premise and in SAP Cloud ERP Private. On the ABAP Cloud route it is replaced.',
      recommendation: adviceOf(g.text, context.released),
      targetOptions: g.text.say === 'risk' ? [] : [
        'Developer Extensibility / RAP',
        ...(KEY_USER_SUBJECTS.has(g.subject) ? ['Key User Extensibility' as const] : []),
        ...(INTEGRATION_SUBJECTS.has(g.subject) ? ['Integration Suite' as const] : []),
      ],
    });
  }
  for (const c of reading.outbound ?? []) {
    out.push({
      kind: 'rfc-call',
      title: `Remote Function Call (RFC) to FM ${c.module ?? 'chosen at run time'}`,
      severity: 'High',
      confidence: 'High',
      ...(c.module ? { objectName: c.module, objectType: 'Function Module' as const } : {}),
      lineStart: c.lineStart,
      snippet: context.snippetAt(c.lineStart),
      technicalDetail: `CALL FUNCTION … IN BACKGROUND UNIT with an outbound destination${c.destination ? ` (${c.destination})` : ''}: the function runs in another system.`,
      cleanCoreImpact: 'The other system has to offer the function module by RFC, and the two systems are tied together through its interface. ABAP for Cloud Development does not have the statement.',
      recommendation: 'Move the integration to a released API or an event, for example through SAP Integration Suite.',
      targetOptions: ['Integration Suite', 'Event Mesh', 'Side-by-Side CAP'],
    });
  }
  for (const c of reading.moduleCalls) {
    if (context.customerLocks && /^ENQUEUE_/.test(c.name) && isCustomerLockModule(c.name) && !reading.ownModules.has(c.name)) {
      out.push(customerLockFinding(c.name, c.lines, context));
      continue;
    }
    if (reading.ownModules.has(c.name) || !context.unlistedModule(c.name)) continue;
    const lines = c.lines.filter((l) => !context.named(l, c.name) && !out.some((f) => f.objectName === c.name && f.lineStart === l));
    if (lines.length) out.push(unlistedModuleFinding(c.name, lines, context));
  }
  return out.sort((a, b) => a.lineStart - b.lineStart);
}

/** The lock module of a lock object of the customer's own (`ENQUEUE_EZ…`), from 3.9.2: the lock stays, the call changes. */
function customerLockFinding(name: string, lines: number[], context: ConstructContext): RawFinding {
  const factory = context.released('CL_ABAP_LOCK_OBJECT_FACTORY') ? ' through the released class CL_ABAP_LOCK_OBJECT_FACTORY' : '';
  return {
    kind: 'classic-statement',
    title: `Lock request through function module ${name}`,
    severity: 'Low',
    confidence: 'High',
    objectName: name,
    objectType: 'Function Module',
    lineStart: lines[0],
    ...(lines.length > 1 ? { lines } : {}),
    snippet: context.snippetAt(lines[0]),
    technicalDetail: `The function module is generated from the lock object ${name.replace(/^ENQUEUE_/, '')}, an object of your own. The source calls it on ${linesText(lines)}.`,
    cleanCoreImpact: 'Classic ABAP may keep the call. ABAP Cloud code does not call the generated lock modules.',
    recommendation: `Keep the lock: it protects the data. In ABAP Cloud the same lock object is used${factory}, and a RAP business object locks through its behavior definition.`,
    targetOptions: ['Developer Extensibility / RAP'],
  };
}

/** An SAP module neither file lists: the reading the class gap of 3.4.0 gives a class of the same standing. */
function unlistedModuleFinding(name: string, lines: number[], context: ConstructContext): RawFinding {
  const lock = /^(?:EN|DE)QUEUE_/.test(name);
  const factory = context.released('CL_ABAP_LOCK_OBJECT_FACTORY') ? ' through the released class CL_ABAP_LOCK_OBJECT_FACTORY' : '';
  return {
    kind: 'unreleased-api',
    title: lock ? `Lock request through function module ${name}` : `Call of function module ${name}, which SAP does not list as released`,
    severity: lock ? 'Low' : 'Medium',
    confidence: 'Medium',
    objectName: name,
    objectType: 'Function Module',
    lineStart: lines[0],
    ...(lines.length > 1 ? { lines } : {}),
    snippet: context.snippetAt(lines[0]),
    technicalDetail: `${lock ? 'The function module is generated from a lock object.' : 'The name is in SAP\'s namespace.'} Neither of SAP's two published files (released objects, classic APIs) lists it. The source calls it on ${linesText(lines)}.`,
    cleanCoreImpact: 'ABAP Cloud code calls only function modules SAP releases for it, and the release file does not list this one. Classic ABAP can keep the call; SAP publishes no stability statement for it.',
    recommendation: lock
      ? `Keep the lock: it protects the data. In ABAP Cloud a lock object is used${factory}, and a RAP business object locks through its behavior definition.`
      : 'Look for a released API for the same purpose; where there is none, keep the call in classic ABAP behind a wrapper (SAP Cloud ERP Private only) and check it in ATC.',
    targetOptions: ['Developer Extensibility / RAP'],
  };
}

const NOTE_KIND: Readonly<Record<string, EvidenceNote['kind']>> = { procedural: 'program-structure', 'old-form': 'obsolete-statement', 'atc-check': 'atc-check' };

/** What is worth one line and no finding: the shape of the program, old statement forms, and what only ATC can say. */
export function constructNotes(reading: ConstructReading, context: Pick<ConstructContext, 'released'>): EvidenceNote[] {
  const notes: EvidenceNote[] = reading.groups
    .filter((g) => g.text.say === 'note')
    .map((g) => ({ kind: NOTE_KIND[g.subject], text: `${g.text.title}: ${g.words}. ${g.text.why}`, lines: g.lines }));
  const types = reading.typeServices;
  if (types.names.length && types.names.every(context.released)) {
    notes.push({
      kind: 'type-services',
      text: `Types are read at run time (RTTS) with ${types.names.join(', ')}. SAP releases ${types.names.length === 1 ? 'the class' : 'these classes'} for ABAP Cloud, so the code may stay; which types occur is decided by the data, not by this source.`,
      lines: types.lines,
    });
  }
  return notes;
}
