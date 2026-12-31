/**
 * The Transformation screen as data (3.9.3): the parts of the new code from left to right, one routine at a time with
 * its old and its new lines, what the new code does differently on purpose, and what is still open. Everything is read
 * from the stored package, its trace and the findings of the run; nothing is estimated and nothing is run here.
 *
 * Without a package (nothing written yet, or the demo) the same parts and routines stand as a plan: the old side is
 * real, the new side is empty and says so.
 *
 * Pure: no React, no Firestore, no catalog.
 */
import type { EvidenceFinding } from './abap/evidence-model';
import type { Trace } from './transformation/types';
import {
  functionLines,
  functionsByObject,
  packageGroupKey,
  type AuthoredLine,
  type GeneratedFile,
  type OpenItem,
  type PackageFunction,
  type ProjectTrack,
  type TraceRow,
} from './transformation-view';
import { routineNamer, type RoutineNamer } from './routine-names';

/** Without a source beside them, a routine's own words: "Check price". */
const OWN_WORDS = routineNamer('', null);

export interface Range {
  lineStart: number;
  lineEnd: number;
}

export type PartKey = 'page' | 'service' | 'object' | 'rules' | 'connector' | 'sap' | 'tests';

export interface ScreenPart {
  key: PartKey;
  title: string;
  sub: string;
  /** Named, but not part of what was written. */
  none: boolean;
  does: string;
  from: Range[];
  open: string;
  /** The object's name in the package, where there is one. */
  name: string | null;
}

export interface ScreenRoutine {
  key: string;
  title: string;
  /** `draft`: written; `empty`: named, but no body; `none`: nothing is written yet; `unknown`: the package keeps no trace. */
  state: 'draft' | 'empty' | 'none' | 'unknown';
  /** Why a body is empty, as the record says it. */
  why: string | null;
  ranges: Range[];
  fn: PackageFunction | null;
  different: string;
}

export interface Difference {
  key: 'direct' | 'commit' | 'screen';
  title: string;
  text: string;
  lines: Range[];
  now: string;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const base = (path: string) => path.slice(path.lastIndexOf('/') + 1).toLowerCase();
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/** The screen's texts carry no long dashes. */
const plain = (s: string) => s.replace(/\s+[—–]\s+/g, ': ');
const at = (n: number): Range => ({ lineStart: n, lineEnd: n });

/** Which part of the new code a file belongs to; `null` for the package's own documents and settings. */
export function partOfFile(path: string, track: ProjectTrack): PartKey | null {
  const f = base(path);
  if (track === 'in-app') {
    if (/\.testclasses\./.test(f)) return 'tests';
    if (/\.srv[db]\./.test(f)) return 'service';
    if (/\.(bdef|ddls|dcls|tabl|dtel|doma)\./.test(f) || /^zbp_/.test(f)) return 'object';
    if (/_access\.(clas|intf)\./.test(f)) return 'connector';
    return /\.(clas|intf|prog|fugr)\./.test(f) ? 'rules' : null;
  }
  const p = path.toLowerCase();
  if (/(^|\/)test\/|\.(spec|test)\./.test(p)) return 'tests';
  if (/(^|\/)srv\/external\//.test(p) || /(^|\/)access\.(ts|js)$/.test(p)) return 'connector';
  if (/(^|\/)db\//.test(p)) return 'object';
  if (/\.cds$/.test(p) || /(^|\/)(service|server|app)\.(ts|js)$/.test(p)) return 'service';
  return /\.(ts|js|mjs)$/.test(p) ? 'rules' : null;
}

/** Places in the connector where a developer still has to link SAP: the engine's own mark (in-app) or its refusal (CAP). */
export function connectionsToLink(files: readonly GeneratedFile[], track: ProjectTrack): number {
  const mark = track === 'in-app' ? /@cc-open ACCESS\b/g : /throw new AccessRefused\(["']/g;
  return files.filter((f) => partOfFile(f.path, track) === 'connector').reduce((n, f) => n + ((f.content ?? '').match(mark)?.length ?? 0), 0);
}

const preparedTests = (files: readonly GeneratedFile[]) => files.reduce((n, f) => n + ((f.content ?? '').match(/^\s*(?:METHODS\s+)?\w+\s+FOR\s+TESTING\b/gim)?.length ?? 0) + (/\.(spec|test)\.(ts|js|mjs)$/.test(f.path) ? ((f.content ?? '').match(/^\s*(?:test|it)\(/gm)?.length ?? 0) : 0), 0);

const isEmpty = (f: PackageFunction) => f.filledBy === 'not-filled' || f.filledBy === 'empty';

/**
 * The routines of the old program that a language model writes anew, in the program's order, each once: a guard that
 * was written for a routine in a file of its own (CAP, `srv/lib/`) belongs to that routine and stands in the package.
 */
export function writtenRoutines(trace: Trace | null): PackageFunction[] {
  const first = (f: PackageFunction) => Number(/L(\d+)/.exec(f.abap)?.[1] ?? 0);
  const all = [...functionsByObject(trace).values()].flat().filter((f) => f.owner === 'fill');
  const main = new Map<string, PackageFunction>();
  for (const f of all) {
    const key = f.unitId ?? `${f.file}#${f.name}`;
    const have = main.get(key);
    if (!have || (/\/lib\//.test(have.file) && !/\/lib\//.test(f.file))) main.set(key, f);
  }
  return [...main.values()].sort((a, b) => first(a) - first(b));
}

const rangesOf = (fn: PackageFunction, trace: Trace | null): Range[] => (trace?.functions.find((t) => t.name === fn.name && t.file === fn.file)?.abap ?? []).map(({ lineStart, lineEnd }) => ({ lineStart, lineEnd }));

export interface PartsInput {
  track: ProjectTrack;
  /** The stored package; null or empty: nothing is written, the parts are the plan. */
  files: readonly GeneratedFile[] | null;
  trace: Trace | null;
  findings: readonly EvidenceFinding[];
  /** The routines of the old program (`readProgram().bands`). */
  routines: ReadonlyArray<{ name: string } & Range>;
}

/** The new code from left to right: what each part does, which old lines it comes from, what is open in it. */
export function screenParts({ track, files, trace, findings, routines }: PartsInput): ScreenPart[] {
  const written = files !== null && files.length > 0;
  const abap = track === 'in-app';
  const own = (key: PartKey) => (files ?? []).filter((f) => partOfFile(f.path, track) === key);
  const nameOf = (key: PartKey, prefer?: RegExp) => {
    const list = own(key);
    const f = (prefer && list.find((x) => prefer.test(base(x.path)))) ?? list[0];
    if (!f) return null;
    return abap ? base(f.path).split('.')[0].toUpperCase() : packageGroupKey(f.path);
  };
  const lines = (test: (f: EvidenceFinding) => boolean, max = 6): Range[] => [...new Set(findings.filter(test).map((f) => f.lineStart))].sort((a, b) => a - b).slice(0, max).map(at);
  const fns = writtenRoutines(trace);
  const empty = fns.filter(isEmpty);
  const links = connectionsToLink(files ?? [], track);
  const tests = preparedTests(own('tests'));
  const files_ = (key: PartKey) => (own(key).length > 0 ? count(own(key).length, 'file') : 'None in this package');
  const plan = 'Planned, not written';
  const touches = lines((f) => /^(standard-table-(read|write)|table-access|custom-table-write|classic-api|unreleased-(api|class)|rfc-call|bdc)$/.test(f.kind));
  const screen = lines((f) => /^(classic-statement|dynpro|classic-alv|gui-download)$/.test(f.kind));

  return [
    { key: 'page', title: 'The page', sub: 'Not written', none: true, does: 'What people see and click. SAP’s tools build a first one from the service.', from: screen, open: 'It is not part of the draft. Without a page nobody can use the new version by hand.', name: null },
    { key: 'service', title: 'The service', sub: written ? 'Opens the door' : plan, none: !own('service').length, does: 'Lets a page or another system start the work and read the result.', from: [], open: written ? 'Who may use it has to be set in your system.' : 'It follows when the draft is written.', name: nameOf('service', /srvd/) },
    {
      key: 'object',
      title: abap ? 'The business object' : 'The data',
      sub: written ? (abap ? 'Runs, checks, saves' : files_('object')) : plan,
      none: !own('object').length,
      does: abap ? 'Takes a request, runs the rules on it, and saves once at the end.' : 'Holds the runs and their results in the service’s own database.',
      from: lines((f) => f.kind === 'commit-work' || f.kind === 'custom-table-write'),
      open: findings.some((f) => f.kind === 'custom-table-write' || f.kind === 'table-access') ? 'Your own tables have no new home yet. Design asks for it.' : 'Nothing that the code shows.',
      name: nameOf('object', /\.bdef\./),
    },
    {
      key: 'rules',
      title: 'The rules',
      sub: fns.length > 0 ? `${fns.length - empty.length} of ${fns.length} routines` : written ? files_('rules') : plan,
      none: !own('rules').length,
      does: fns.length > 0 ? `Holds the ${count(fns.length, 'routine')} of the old program with their conditions and limits, in the same order.` : 'Holds the routines of the old program with their conditions and limits, in the same order.',
      from: (fns.length > 0 ? fns.flatMap((f) => rangesOf(f, trace)) : routines.map(({ lineStart, lineEnd }) => ({ lineStart, lineEnd }))).slice(0, 4),
      open: empty.length > 0 ? `${count(empty.length, 'routine is', 'routines are')} empty: ${empty.slice(0, 3).map((f) => f.title || f.name).join(', ')}${empty.length > 3 ? ` and ${empty.length - 3} more` : ''}.` : written ? 'A draft. Somebody has to read it and test it.' : 'A language model writes it, inside a fixed frame.',
      name: nameOf('rules', /_logic\./),
    },
    {
      key: 'connector',
      title: 'The connector',
      sub: written ? (links > 0 ? `${links} to link` : 'The only way into SAP') : plan,
      none: !own('connector').length,
      does: 'The one place that reads from SAP or changes something there. The rules ask it, never SAP itself.',
      from: touches,
      open: links > 0 ? `${count(links, 'connection is', 'connections are')} prepared and not linked. Until then each one stops with a message.` : written ? 'Nothing marked by the draft itself.' : 'Your developers link it to SAP.',
      name: nameOf('connector', /_access\.clas/),
    },
    { key: 'sap', title: 'SAP standard', sub: 'Not part of the draft', none: true, does: 'SAP’s own objects do the work: they check, change and save the data.', from: [], open: 'Which released interface is used is named finding by finding below.', name: null },
    { key: 'tests', title: 'The tests', sub: tests > 0 ? `${count(tests, 'prepared check')}, run beside the chain in a test system` : written && own('tests').length > 0 ? files_('tests') : 'Written with the draft and in Testing', none: !own('tests').length, does: 'Small checks of the rules, with the values and limits of the old program.', from: [], open: abap ? 'None has run. Only an SAP system can run them.' : 'Testing runs them against stand-ins for SAP.', name: nameOf('tests') },
  ];
}

/** What takes the place of the old way, in a few words. */
function targetWords(r: TraceRow): string {
  if (r.target.kind === 'successor') return `SAP names ${r.target.label}`;
  if (r.target.kind === 'route') return 'done the new way';
  if (r.target.kind === 'custom') return r.target.label === 'Your own program' ? 'whether it is still started is not decided' : 'its new home is not decided';
  return r.target.kind === 'no-successor' ? 'SAP names nothing that replaces it' : 'a person has to decide';
}

/** One routine at a time: the old lines, and the draft where there is one. */
export function screenRoutines({ files, trace, rows, routines, totalLines, nameOf = OWN_WORDS }: { /** The product's plain names, the same as on Analyze and Design (`routineNamer`). */ nameOf?: RoutineNamer; files: readonly GeneratedFile[] | null; trace: Trace | null; rows: readonly TraceRow[]; routines: ReadonlyArray<{ name: string } & Range>; totalLines: number }): ScreenRoutine[] {
  const different = (ranges: readonly Range[], state: ScreenRoutine['state']) => {
    const hit = rows.filter((r) => r.lines.some((l) => ranges.some((x) => l >= x.lineStart && l <= x.lineEnd)));
    if (hit.length === 0 && state === 'unknown') return 'This draft does not name the old lines it was written from, so the two cannot be compared here.';
    if (hit.length === 0 && state === 'empty') return 'The draft of this routine is empty, so there is nothing to compare yet.';
    if (hit.length === 0) return state === 'none' ? 'Nothing here has to change its way of working.' : 'Nothing here had to change its way of working. The draft should do the same.';
    const first = hit.slice(0, 2).map((r) => plain(`${r.title.replace(/^CRITICAL:\s*/, '')}: ${targetWords(r)}`));
    return `${first.join('. ')}.${hit.length > 2 ? ` And ${hit.length - 2} more, below.` : ''}`;
  };
  const fns = writtenRoutines(trace);
  if (fns.length > 0)
    return fns.map((fn, i) => {
      const ranges = rangesOf(fn, trace);
      const state = isEmpty(fn) ? 'empty' : 'draft';
      return { key: `${fn.file}#${fn.name}#${i}`, title: fn.title || nameOf(fn.name), state, why: fn.note ? plain(fn.note) : null, ranges, fn, different: different(ranges, state) };
    });
  const state = files && files.length > 0 ? 'unknown' : 'none';
  const list = routines.length > 0 ? routines : totalLines > 0 ? [{ name: 'The whole program', lineStart: 1, lineEnd: totalLines }] : [];
  return list.map((r, i) => {
    const ranges = [{ lineStart: r.lineStart, lineEnd: r.lineEnd }];
    return { key: `${r.name}#${i}`, title: nameOf(r.name), state, why: null, ranges, fn: null, different: different(ranges, state) };
  });
}

/** The draft's lines of one routine, with who wrote each. */
export function draftLines(files: readonly GeneratedFile[] | null, r: ScreenRoutine, wholeModel: boolean): AuthoredLine[] {
  const file = r.fn && files?.find((f) => f.path === r.fn!.file);
  return file ? functionLines(file.content ?? '', { name: r.fn!.name, unitId: r.fn!.unitId }, wholeModel) ?? [] : [];
}

/** What the new code does differently on purpose: only what the frame of the package enforces, only where the old program does it. */
export function screenDifferences(findings: readonly EvidenceFinding[], track: ProjectTrack): Difference[] {
  const all = (...kinds: string[]) => [...new Set(findings.filter((f) => kinds.includes(f.kind)).map((f) => f.lineStart))].sort((a, b) => a - b).map(at);
  const lines = (...kinds: string[]) => all(...kinds).slice(0, 3);
  const out: Difference[] = [];
  const direct = lines('standard-table-write');
  if (direct.length) out.push({ key: 'direct', title: 'It never changes SAP’s data directly', text: 'The old program writes into SAP’s own tables, past every check.', lines: direct, now: 'the rules ask the connector, and SAP makes the change.' });
  const commit = lines('commit-work');
  if (commit.length) out.push({ key: 'commit', title: 'It saves once', text: commit.length > 1 ? `The old program saves in ${all('commit-work').length} places on the way. If a later step fails, the earlier ones stay.` : 'The old program saves by itself, in the middle of the work.', lines: commit, now: track === 'in-app' ? 'the business object saves, once, at the end.' : 'the service saves at the end of the request.' });
  const screen = lines('bdc', 'batch-input');
  if (screen.length) out.push({ key: 'screen', title: 'It does not type into SAP screens', text: 'The old program fills in an SAP screen by itself, like a person at the keyboard.', lines: screen, now: 'the screen is not filled in any more. What replaces it is a decision.' });
  return out;
}

export interface ScreenOpen {
  key: string;
  title: string;
  text: string;
  lines: Range[];
  who: string;
  where: string;
  item: OpenItem | null;
}

const WHO: Readonly<Record<string, string>> = { custom: 'An SAP architect', 'no-successor': 'An SAP architect', 'ui-output': 'Your SAP developers', 'route-other': 'An SAP architect', unassessed: 'Whoever has the source code', rules: 'The department' };

/** What is still open, in the order it matters: first what keeps the draft from running, then what needs a decision. */
export function screenOpen({ files, trace, items, track, nameOf = OWN_WORDS }: { nameOf?: RoutineNamer; files: readonly GeneratedFile[] | null; trace: Trace | null; items: readonly OpenItem[]; track: ProjectTrack }): ScreenOpen[] {
  const out: ScreenOpen[] = [];
  const links = connectionsToLink(files ?? [], track);
  if (links > 0) out.push({ key: 'connections', title: links === 1 ? 'One connection to SAP is not linked' : `${links} connections to SAP are not linked`, text: 'The connector names each one with the old statement and what to use. Until it is linked, the draft stops there with a message.', lines: [], who: 'Your SAP developers', where: 'in the connector, one by one', item: null });
  const empty = writtenRoutines(trace).filter(isEmpty);
  if (empty.length > 0)
    out.push({
      key: 'empty',
      title: empty.length === 1 ? 'One routine is empty' : `${empty.length} routines are empty`,
      text: `${empty.slice(0, 4).map((f) => f.title || nameOf(f.name)).join(', ')}${empty.length > 4 ? ` and ${empty.length - 4} more` : ''}. The language model gave no text the checks would keep.`,
      lines: empty.slice(0, 4).flatMap((f) => rangesOf(f, trace).slice(0, 1)),
      who: 'Your SAP developers',
      where: 'write it by hand, or write the draft again',
      item: null,
    });
  for (const i of items) out.push({ key: i.key, title: plain(i.title), text: plain(i.detail), lines: i.lines.map(at), who: WHO[i.key] ?? 'Your SAP developers', where: i.place.replace(' · ', ': '), item: i });
  return out;
}
