/**
 * What the IT view of Analyze shows (release 3.9.3, DESIGN.md §2.13; mockup "Analyze, three views").
 *
 * Built from what the run already holds: the signed score with its deductions, the engine's findings, the objects of
 * the findings route. Pure, the same for a project and the demo; nothing is a model's and nothing is stored.
 */
import type { EvidenceFinding } from '@/lib/abap/evidence-model';
import type { CloudReadinessGrade } from '@/lib/abap/abcd-classification';
import { businessTableTerm, wordingEngine } from '@/lib/abap/plain-language';
import { routineNamer } from '@/lib/routine-names';
import { countSourceLines } from '@/lib/source-lines';
import { SCORE_BANDS, scoreBand, type ScoreBreakdown } from '@/lib/clean-core-score';
import { scoreRuleFor } from '@/lib/score-rule';
import { scoreHeroModel, type Edition, type HeroFinding, type HeroGap, type ScoreHeroModel } from '@/lib/score-hero';
import { calmRecommendation, calmTitle, findingRows, lookHereFirst } from '@/lib/findings-view';
import type { ItObjectRow, ItObjects } from '@/lib/it-objects';
import type { CoverageReading, RiskReading } from '@/lib/run-readings';

export interface ItPoint {
  key: string;
  title: string;
  text: string;
  points: number;
  lines: number[];
}
export interface ItRoutine {
  key: string;
  title: string;
  name: string | null;
  from: number;
  to: number;
}
export interface ItNote {
  key: string;
  line: number;
  severity: EvidenceFinding['severity'];
  title: string;
  text: string;
  next: string;
}
export interface ItSolve {
  key: string;
  kind: string;
  severity: EvidenceFinding['severity'];
  title: string;
  text: string;
  lines: number[];
  code: string;
  after: string;
}
export interface ItObjectLine {
  key: string;
  what: string;
  name: string;
  how: string;
  lines: number[];
  successor: string | null;
}
export interface ItObjectGroup {
  key: 'D' | 'C' | 'B' | 'A' | 'none' | 'own';
  title: string;
  note: string;
  rows: ItObjectLine[];
}
export interface ItUnread {
  key: string;
  title: string;
  text: string;
  lines: number[];
  next: string;
}

export interface ItViewData {
  verdict: string;
  lead: string;
  /** The signed score; null when the run computed none, or its deductions do not add up to it (then no calculation). */
  score: { value: number; base: number; points: ItPoint[] } | null;
  signedScore: number | null;
  routines: ItRoutine[];
  notes: ItNote[];
  solve: ItSolve[];
  /** `null` while the objects are read or where they could not be. */
  objects: ItObjectGroup[] | null;
  unread: ItUnread[];
}

/** What a kind of finding means and what takes its place, in words a developer new to clean core follows. */
const WORDS: Partial<Record<string, { title: string; text: string; next: string; solved: string }>> = {
  'standard-table-write': {
    title: 'Changes SAP’s own table directly',
    text: 'No check of SAP runs, no change document is written, and two people at once can overwrite each other.',
    next: 'Use a released SAP interface that makes the same change.',
    solved: 'Replace the direct change of SAP’s table with a released interface',
  },
  modification: { title: 'Changes SAP’s own code', text: 'Every upgrade has to compare and repeat this change.', next: 'Move it into an extension point SAP released, or give the change back.', solved: 'Take the change of SAP’s code back' },
  'standard-table-read': { title: 'Reads SAP’s table directly', text: 'SAP can change this table without notice.', next: 'Read through a released CDS view or API.', solved: 'Read SAP’s data through released views' },
  'custom-table-write': { title: 'Writes to your own table', text: 'It works, but the new solution has to own this data and its checks.', next: 'Write through a business object of your own (RAP).', solved: 'Write your own tables through a business object' },
  'table-access': { title: 'Reads your own table', text: 'Nothing is wrong with it. The table has to come along or be replaced.', next: 'Decide whether this list is still kept by hand.', solved: 'Settle what happens to your own tables' },
  bdc: { title: 'Types into an SAP screen', text: 'It breaks when the screen changes, and errors are hard to notice.', next: 'Call the released interface behind the screen.', solved: 'Replace typing into SAP screens' },
  'batch-input': { title: 'Changes data through an SAP screen', text: 'The screen writes the table; the program only fills the fields.', next: 'Call the released interface behind the screen.', solved: 'Replace changes through SAP screens' },
  'classic-statement': { title: 'A screen or message statement ABAP Cloud does not have', text: 'It only works in the classic SAP screen.', next: 'It becomes part of a Fiori app, or a message the app returns.', solved: 'Replace classic screens and messages with a Fiori app' },
  dynpro: { title: 'A classic SAP screen', text: 'ABAP Cloud has no classic screens.', next: 'A Fiori app takes its place.', solved: 'Replace classic screens with a Fiori app' },
  'classic-alv': { title: 'A classic list', text: 'ABAP Cloud has no classic lists.', next: 'A Fiori list takes its place.', solved: 'Replace classic lists with a Fiori list' },
  'gui-download': { title: 'Moves a file through the SAP GUI', text: 'It needs the desktop program of the user.', next: 'Upload or download in the Fiori app.', solved: 'Move files in the app instead of the SAP GUI' },
  'dataset-io': { title: 'Reads or writes a file on the server', text: 'ABAP Cloud cannot reach the server’s files.', next: 'Hand the file to an integration service.', solved: 'Hand server files to an integration service' },
  'unreleased-api': { title: 'Calls an SAP function that is not released', text: 'SAP can change or remove it without notice.', next: 'Call the released successor, or build the few lines yourself.', solved: 'Replace calls of unreleased SAP functions' },
  'unreleased-class': { title: 'Uses an SAP class that is not released', text: 'SAP can change or remove it without notice.', next: 'Use the released successor.', solved: 'Replace unreleased SAP classes' },
  'classic-api': { title: 'Calls a classic SAP function', text: 'It is stable, but not allowed in ABAP Cloud.', next: 'Use the released API, or wrap the call until there is one.', solved: 'Replace or wrap classic SAP functions' },
  'deprecated-api': { title: 'Uses something SAP is phasing out', text: 'SAP named a successor.', next: 'Move to the successor.', solved: 'Move to SAP’s successors' },
  'commit-work': { title: 'Decides itself when data is saved', text: 'What was saved before stays, even when a later step fails.', next: 'Let the business object save everything at the end.', solved: 'Leave saving to the framework' },
  'update-task': { title: 'Saves in the background', text: 'An error there is seen later, or never.', next: 'Let the business object save everything at the end.', solved: 'Leave saving to the framework' },
  'authority-check': { title: 'Checks who may do this', text: 'Good, and it has to come along.', next: 'Keep the check in the access rules of the new solution.', solved: 'Carry the authorization checks over' },
  'native-sql': { title: 'Talks to the database directly', text: 'It passes SAP’s own checks and depends on one database.', next: 'Write it as ABAP SQL or a CDS view.', solved: 'Replace direct database access' },
  'rfc-call': { title: 'Calls another system', text: 'The answer decides whether the program can go on.', next: 'Use an API or an event through the integration layer.', solved: 'Replace remote calls with APIs or events' },
  submit: { title: 'Starts another program', text: 'What happens there is not visible here.', next: 'Call the logic itself, or run a job.', solved: 'Replace starts of other programs' },
  'system-time': { title: 'Lets the server’s date or time decide', text: 'The same case can give another result tomorrow or in another time zone.', next: 'Take the date from the case or the user’s time zone.', solved: 'Take dates from the case, not from the server' },
  'hardcoded-value': { title: 'A fixed value in the code', text: 'Changing it needs a developer.', next: 'Keep it in configuration.', solved: 'Move fixed values into configuration' },
  'legacy-mail': { title: 'Sends mail the old way', text: 'The function is not released.', next: 'Use the released mail API.', solved: 'Send mail through the released API' },
  'runtime-risk': { title: 'Something that can go wrong while it runs', text: '', next: '', solved: 'Remove the risks while it runs' },
  enhancement: { title: 'Hangs on an SAP extension point', text: 'Whether SAP keeps this point has to be checked.', next: 'Move to a released extension point.', solved: 'Move to released extension points' },
};

const words = (kind: string) => WORDS[kind] ?? null;
const cut = (text: string, max = 200) => {
  const t = calmRecommendation(text).trim();
  if (t.length <= max) return t;
  const stop = t.lastIndexOf('. ', max);
  return stop > 40 ? t.slice(0, stop + 1) : `${t.slice(0, t.lastIndexOf(' ', max))} …`;
};

function noteOf(f: EvidenceFinding, i: number): ItNote {
  const w = words(f.kind);
  // A risk at run time is a different thing each time: the engine's own title says which.
  const own = !w || f.kind === 'runtime-risk';
  const object = f.objectName && !own ? ` (${f.objectName})` : '';
  return {
    key: `${f.id}-${i}`,
    line: f.lineStart,
    severity: f.severity,
    title: own ? calmTitle(f.title) : `${w!.title}${object}`,
    text: own ? cut(f.technicalDetail) : w!.text,
    next: f.sapReplacement?.objectName ? `Successor: ${f.sapReplacement.objectName}.` : own ? cut(f.recommendation) : w!.next,
  };
}

const ROUTINE = /^\s*(FORM|FUNCTION|MODULE|METHOD)\s+([\w/~=>]+)/i;
const ROUTINE_END = /^\s*(ENDFORM|ENDFUNCTION|ENDMODULE|ENDMETHOD)\b/i;

/** The program in pieces a reader can take in one at a time: every routine, and the code between them. Covers every line. */
export function routinesOf(source: string, engineVersion: string | null): ItRoutine[] {
  const nameOf = routineNamer(source, engineVersion);
  const lines = source.split(/\r\n|\r|\n/);
  const out: ItRoutine[] = [];
  let from = 1;
  let open: { name: string; from: number } | null = null;
  const loose = (to: number) => {
    if (to < from) return;
    const text = lines.slice(from - 1, to).some((l) => l.trim() && !/^\s*["*]/.test(l));
    if (!out.length) out.push({ key: `L${from}`, title: 'Start of the program', name: null, from, to });
    else if (text) out.push({ key: `L${from}`, title: 'Between the routines', name: null, from, to });
    else out[out.length - 1] = { ...out[out.length - 1], to };
  };
  lines.forEach((l, i) => {
    const n = i + 1;
    if (!open) {
      const m = ROUTINE.exec(l);
      // MODULE … OUTPUT. defines one; `MODULE x.` inside a screen's flow logic is not ABAP source, and never stands alone.
      if (m && !/^\s*\*/.test(l)) {
        loose(n - 1);
        open = { name: m[2], from: n };
      }
    } else if (ROUTINE_END.test(l)) {
      const o: { name: string; from: number } = open;
      out.push({ key: `${o.name}@${o.from}`, title: nameOf(o.name), name: o.name.toUpperCase(), from: o.from, to: n });
      from = n + 1;
      open = null;
    }
  });
  if (open) {
    const o: { name: string; from: number } = open;
    out.push({ key: `${o.name}@${o.from}`, title: nameOf(o.name), name: o.name.toUpperCase(), from: o.from, to: lines.length });
  } else loose(lines.length);
  return out;
}

const GROUPS: ReadonlyArray<{ key: ItObjectGroup['key']; title: string; note: string }> = [
  { key: 'D', title: 'Change this first', note: 'Not allowed for a clean core, whatever the route.' },
  { key: 'C', title: 'Internal to SAP', note: 'Works today, without any promise from SAP.' },
  { key: 'B', title: 'Classic and stable', note: 'Fine on the SAP system, not in ABAP Cloud.' },
  { key: 'A', title: 'Released by SAP', note: 'Can stay as it is.' },
  { key: 'none', title: 'Not graded', note: 'SAP’s published list has no answer for these.' },
  { key: 'own', title: 'Your own', note: 'Tables and programs of your company. They come along or are replaced.' },
];

const HOW: Record<ItObjectRow['use'], string> = { defined: 'defined here', call: 'called', read: 'read', write: 'changed', use: 'used' };

function objectWords(r: ItObjectRow, engineVersion: string | null): string {
  const what = r.kind === 'table' || r.use === 'read' || r.use === 'write' ? businessTableTerm(r.object, { engineVersion: wordingEngine(engineVersion) })?.singular : null;
  const plain = what ?? { bapi: 'SAP function (BAPI)', 'function-module': 'Function module', transaction: 'Transaction', program: 'Program', table: r.owner === 'own' ? 'Table of your own' : 'SAP table', object: 'Class or object' }[r.kind] ?? 'Object';
  const text = plain.charAt(0).toUpperCase() + plain.slice(1);
  return `${text}, ${HOW[r.use]}${r.batchInput ? ' through a screen' : ''}`;
}

const levelKey = (level: CloudReadinessGrade | null, owner: ItObjectRow['owner']): ItObjectGroup['key'] => (owner === 'own' ? 'own' : level === 'A' || level === 'B' || level === 'C' || level === 'D' ? level : 'none');

function pointsOf(model: ScoreHeroModel): ItPoint[] {
  const out: ItPoint[] = model.deductions
    .filter((d) => d.points > 0)
    .map((d) => ({
      key: d.kind,
      title: words(d.kind)?.solved ?? d.label,
      text: `${d.label}: ${d.count} ${d.count === 1 ? 'place' : 'places'}${d.objects.length ? `, ${d.objects.slice(0, 3).join(', ')}${d.objects.length > 3 ? ` and ${d.objects.length - 3} more` : ''}` : ''}`,
      points: d.points,
      lines: d.lines.slice(0, 3),
    }));
  if (model.notAssessed && model.notAssessed.points > 0) {
    out.push({
      key: 'not-assessed',
      title: 'Clear up what could not be read',
      text: `${model.notAssessed.places} ${model.notAssessed.places === 1 ? 'place' : 'places'}. The points may come back once somebody has looked at them`,
      points: model.notAssessed.points,
      lines: model.notAssessed.gaps.slice(0, 3).map((g) => g.firstLine).filter((l) => l > 0),
    });
  }
  return out;
}

/** A CDS interface view (`I_…`) gives data and takes none: it never stands in for a change of a table. A transactional one (`I_SALESORDERTP`, `I_PURCHASEORDERTP_2`) takes changes. */
export const readsOnly = (name: string | null | undefined): boolean => /^I_/i.test(name ?? '') && !/TP(?:_\d+)?$/i.test(name ?? '');

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

const inBestBand = (score: number) => scoreBand(score).from === Math.max(...SCORE_BANDS.map((b) => b.from));

function verdictOf(score: number | null, model: ScoreHeroModel | null): string {
  if (score === null) return 'This run has no score. The findings are below.';
  const top = model?.deductions.find((d) => d.points > 0);
  if (!top) return model?.notAssessed?.points ? 'What could not be read weighs most.' : inBestBand(score) ? 'Little stands in the way of a clean core.' : `${scoreBand(score).label}.`;
  if (inBestBand(score)) return `${scoreBand(score).label}. Little is left to change.`;
  if (top.kind === 'standard-table-write') return `${top.count === 1 ? 'One line changes' : `${top.count} lines change`} SAP’s own data. That weighs most.`;
  if (top.kind === 'modification') return 'It changes SAP’s own code. That weighs most.';
  const said = words(top.kind)?.title;
  if (!said) return `${top.label} weigh most.`;
  // A title is either what the program does ("Types into …") or what stands in it ("A classic list").
  return /^(A|An|Something)\b/.test(said) ? `${said}: that weighs most.` : `It ${said.charAt(0).toLowerCase()}${said.slice(1)}. That weighs most.`;
}

export function buildItView(input: {
  source: string;
  engineVersion: string | null;
  score: number | null;
  breakdown: ScoreBreakdown | null;
  findings: readonly EvidenceFinding[];
  heroFindings?: readonly HeroFinding[];
  gaps: readonly HeroGap[];
  missingParts: readonly string[];
  edition: Edition | null;
  objects: ItObjects | null | undefined;
}): ItViewData {
  const { source, engineVersion, score, breakdown, findings, gaps } = input;
  const lines = source ? source.split(/\r\n|\r|\n/) : [];
  const model = breakdown ? scoreHeroModel(breakdown, input.heroFindings ?? findings, gaps, scoreRuleFor(input.edition ?? 'private', engineVersion)) : null;
  const addsUp = model !== null && score !== null && breakdown!.score === score;
  const points = addsUp ? pointsOf(model) : [];
  const notes = findings.filter((f) => f.lineStart > 0).map(noteOf).sort((a, b) => a.line - b.line);
  const picks = lookHereFirst(findingRows(findings), 4);
  const solve: ItSolve[] = picks.map(({ row }) => {
    const f = row.finding;
    const n = noteOf(f, 0);
    return {
      key: f.id,
      kind: f.kind,
      severity: f.severity,
      title: n.title,
      text: n.text || cut(f.cleanCoreImpact),
      lines: row.lines.slice(0, 3),
      code: (lines[f.lineStart - 1] ?? f.snippet.split('\n')[0] ?? '').trim(),
      after: f.kind === 'standard-table-write' && readsOnly(f.sapReplacement?.objectName) ? `A released interface that makes this change. ${f.sapReplacement!.objectName} only reads.` : f.sapReplacement?.objectName ? `${f.sapReplacement.objectName}, ${f.sapReplacement.objectType === 'Unknown' ? 'named by SAP' : f.sapReplacement.objectType}` : (words(f.kind)?.next || cut(f.recommendation, 140)),
    };
  });

  let objects: ItObjectGroup[] | null = null;
  if (input.objects) {
    const rows = input.objects.rows.filter((r) => r.side === 'dependency');
    objects = GROUPS.map((g) => ({
      ...g,
      rows: rows
        .filter((r) => levelKey(r.level, r.owner) === g.key)
        .map((r) => ({ key: r.key, what: objectWords(r, engineVersion), name: r.object, how: HOW[r.use], lines: r.lines.slice(0, 2), successor: r.use === 'write' && readsOnly(r.successor) ? null : r.successor })),
    })).filter((g) => g.rows.length > 0);
  }

  const unread: ItUnread[] = [
    ...input.missingParts.map((name) => {
      const at = lines.findIndex((l) => !/^\s*\*/.test(l) && l.toUpperCase().includes(name.toUpperCase()));
      return { key: `part:${name}`, title: `A missing part: ${name}`, text: 'The program uses it, but it was not uploaded. Nobody has looked at it.', lines: at >= 0 ? [at + 1] : [], next: `Upload ${name} with the program.` };
    }),
    // The include gap says the same as the missing parts above it.
    ...gaps.filter((g) => !(input.missingParts.length && /^include\b/i.test(g.label))).map((g) => ({ key: `gap:${g.label}`, title: g.label, text: `${plural(g.count, 'place')} the checks do not cover. What happens there is not judged.`, lines: g.firstLine > 0 ? [g.firstLine] : [], next: 'Read these lines yourself, or ask who wrote them.' })),
  ];

  const sap = (objects ?? []).filter((g) => g.key !== 'own').flatMap((g) => g.rows);
  // One object read and changed stands in two rows and is one object; it has a successor when every use of it has one.
  const names = [...new Set(sap.map((r) => r.name.toUpperCase()))];
  const named = names.filter((n) => sap.every((r) => r.name.toUpperCase() !== n || r.successor)).length;
  const lead = [
    source ? `${plural(countSourceLines(source), 'line')} of ABAP.` : '',
    score !== null ? `${scoreBand(score).label}.` : '',
    names.length ? `It uses ${plural(names.length, 'SAP object')}; ${named === 0 ? `no full successor is known for ${names.length === 1 ? 'it' : 'any of them'}` : names.length === 1 ? 'a successor is known' : `for ${named} of them a successor is known`}.` : '',
    input.missingParts.length ? `${input.missingParts.length === 1 ? 'One part' : `${input.missingParts.length} parts`} of the program ${input.missingParts.length === 1 ? 'was' : 'were'} never uploaded.` : '',
  ].filter(Boolean).join(' ');

  return {
    verdict: verdictOf(score, model),
    lead,
    score: addsUp ? { value: score, base: 100 - points.reduce((n, p) => n + p.points, 0), points } : null,
    signedScore: score,
    routines: source.trim() ? routinesOf(source, engineVersion) : [],
    notes,
    solve,
    objects,
    unread,
  };
}

/* -------------------------------------------------------------- at a glance */

export interface ItGlance {
  key: 'effort' | 'risk' | 'coverage' | 'route';
  title: string;
  text: string;
}

/** The four facts beside the opening. A figure that could not be read is said to be missing, never shown as zero. */
export function itGlance(input: { score: number | null; risk: RiskReading | null; coverage: CoverageReading | null; route: string | null; chosen: boolean }): ItGlance[] {
  const { score, risk, coverage, route } = input;
  const heavy = risk ? [risk.critical ? `${risk.critical} critical` : '', risk.high ? `${risk.high} high` : ''].filter(Boolean).join(', ') : '';
  const missing = coverage?.missing.length ?? 0;
  return [
    score === null
      ? { key: 'effort', title: 'Effort: no score yet', text: 'This run computed none. Run the analysis again to get one.' }
      : { key: 'effort', title: `Effort: ${score} of 100, ${scoreBand(score).label.toLowerCase()}`, text: 'How much has to change. A grade, not a percentage.' },
    risk
      ? { key: 'risk', title: `Risk: ${heavy || 'nothing critical or high found'}`, text: risk.serious ? 'What can go wrong while it runs as it is.' : `${plural(risk.total, 'finding')} in all. Only what the checks cover.` }
      : { key: 'risk', title: 'Risk: not read', text: 'The findings could not be read.' },
    coverage
      ? {
          key: 'coverage',
          title: coverage.places ? `Coverage: ${plural(coverage.places, 'place')} could not be read` : missing ? `Coverage: ${plural(missing, 'part')} missing` : 'Coverage: everything was read',
          text: missing ? `${plural(missing, 'part')} of the program ${missing === 1 ? 'was' : 'were'} never uploaded.` : coverage.places ? 'Nobody has judged these lines.' : 'Every statement was within the checks.',
        }
      : { key: 'coverage', title: 'Coverage: not read', text: 'What the checks could not judge is not known here.' },
    route
      ? { key: 'route', title: `Route: ${route}`, text: input.chosen ? 'Stored by an earlier version. The rules recommended the other one.' : 'Recommended by fixed rules. Decided on the Decide page.' }
      : { key: 'route', title: 'Route: not determined', text: 'The code does not say enough to recommend one.' },
  ];
}
