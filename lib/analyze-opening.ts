/**
 * Analyze's start mode — the opening screen and the guide through the three views (mockup
 * `docs/roadmap/analyze-start-mode-mockup.html`, owner decisions of 13.12.2026; ADR-146).
 *
 * **When.** The opening screen plays on the first open of a project in this browser — from a My workspace tile, or
 * right after a start (`?first=1`) — and never on a deep link (a fragment such as `#L42`, `?view=`, or a working
 * address of the page), never on a later open. Help can play it again. The guide follows the opening screen on the
 * first project opened in this browser; Help brings it back.
 *
 * **What.** Four phases, one per engine stage — read the code, rebuild the process, find the rules, sign the run —
 * then "ready". Opening an analysed project replays the stored run at a fixed pace of about thirteen seconds; after a
 * start the last phase ends when the run is signed. Every figure is a fact of the run (`openingFigures`); a fact
 * the run does not carry is left out, never filled in.
 *
 * **Where it is remembered.** In this browser only (ADR-036): `cc.analyze.opened.<projectId>` holds that the opening
 * was shown for a project, `cc.analyze.guide.done` that the guide was given once. No account field, no usage log —
 * a second device shows it once more. The guide's place while it runs is the tab's (`sessionStorage`).
 *
 * Pure: every read and write takes the store, so the spec runs it against a map and the page against the browser's
 * storage, and every access is wrapped — a private window or blocked site data reads as "not yet" and writes
 * nothing, which at worst shows the opening once more.
 */

export const OPENED_PREFIX = 'cc.analyze.opened.';
export const GUIDE_DONE_KEY = 'cc.analyze.guide.done';
/** The tab's guide: the project it runs for (`sessionStorage`). */
export const GUIDE_ON_KEY = 'cc.analyze.guide.on';
/** The tab's line after the guide ("You have seen the three views"): the project it stands for (`sessionStorage`). */
export const GUIDE_AFTER_KEY = 'cc.analyze.guide.after';

/** Fired in this tab when the guide starts, moves on or ends, so every reader updates without a reload. */
export const ANALYZE_GUIDE_EVENT = 'cc-analyze-guide';
/** Help's two entries: start the guide again, play the opening again. */
export const ANALYZE_GUIDE_ASK_EVENT = 'cc-analyze-guide-ask';
export const ANALYZE_OPENING_ASK_EVENT = 'cc-analyze-opening-ask';

/** The part of `Storage` this module uses. */
export interface OpeningStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function get(store: OpeningStore | null, key: string): string | null {
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function set(store: OpeningStore | null, key: string, value: string | null): boolean {
  if (!store) return false;
  try {
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function openedKey(projectId: string): string {
  return `${OPENED_PREFIX}${projectId}`;
}

/** The opening was shown for this project in this browser. Any non-empty value counts. */
export function openedBefore(store: OpeningStore | null, projectId: string): boolean {
  if (!projectId) return true;
  const v = get(store, openedKey(projectId));
  return v !== null && v !== '';
}

/** Recorded when the opening is first shown, so a reload does not play it again. Holds that it happened, no date. */
export function markOpened(store: OpeningStore | null, projectId: string): boolean {
  if (!projectId) return false;
  return set(store, openedKey(projectId), '1');
}

export function guideDone(store: OpeningStore | null): boolean {
  const v = get(store, GUIDE_DONE_KEY);
  return v !== null && v !== '';
}

export function markGuideDone(store: OpeningStore | null): boolean {
  return set(store, GUIDE_DONE_KEY, '1');
}

/* ------------------------------------------------------------------ when */

/**
 * Parameters that make an address a deep link or a working address of Analyze: the opening never plays over them.
 * `first` is the start's own mark, and the one parameter that asks for it.
 */
const DEEP_LINK_PARAMS = ['view', 'reason', 'add', 'origin', 'from', 'layer'] as const;

export type OpeningEntry = 'play' | 'none';

/**
 * Whether the opening plays on this visit. `search` and `hash` are the address's; `opened` what the browser
 * remembers for the project.
 */
export function openingEntry(input: { search: string; hash: string; opened: boolean }): OpeningEntry {
  if (input.opened) return 'none';
  const hash = input.hash.replace(/^#/, '');
  if (hash) return 'none';
  const params = new URLSearchParams(input.search);
  if (DEEP_LINK_PARAMS.some((p) => params.has(p))) return 'none';
  return 'play';
}

/** After a start (`?first=1`) the last phase waits for the signature instead of replaying it. */
export function isFreshStart(search: string): boolean {
  return new URLSearchParams(search).get('first') === '1';
}

/* ------------------------------------------------------------------ the guide */

/** The guide follows the opening only on the first project opened in this browser. */
export function guideFollowsOpening(store: OpeningStore | null): boolean {
  return !guideDone(store);
}

/** The tab's guide: running for this project. */
export function guideOn(session: OpeningStore | null, projectId: string): boolean {
  return !!projectId && get(session, GUIDE_ON_KEY) === projectId;
}

export function guideAfter(session: OpeningStore | null, projectId: string): boolean {
  return !!projectId && get(session, GUIDE_AFTER_KEY) === projectId;
}

/** Starts the guide for a project: it is given now, so it counts as done in this browser. */
export function startGuide(store: OpeningStore | null, session: OpeningStore | null, projectId: string): void {
  if (!projectId) return;
  markGuideDone(store);
  set(session, GUIDE_AFTER_KEY, null);
  set(session, GUIDE_ON_KEY, projectId);
}

/** Ends the guide — "End the guide" or its last stop — and leaves the one line that says where it lives now. */
export function endGuide(session: OpeningStore | null, projectId: string): void {
  if (!projectId) return;
  set(session, GUIDE_ON_KEY, null);
  set(session, GUIDE_AFTER_KEY, projectId);
}

/** "Close" on that line. */
export function closeGuideAfter(session: OpeningStore | null): void {
  set(session, GUIDE_AFTER_KEY, null);
}

export const GUIDE_VIEWS = ['business', 'it', 'management'] as const;
export type GuideView = (typeof GUIDE_VIEWS)[number];

/** The stop after this one, or null on the last stop (Management), whose button goes back to Business. */
export function nextGuideView(view: GuideView): GuideView | null {
  const i = GUIDE_VIEWS.indexOf(view);
  return i >= 0 && i < GUIDE_VIEWS.length - 1 ? GUIDE_VIEWS[i + 1] : null;
}

export function previousGuideView(view: GuideView): GuideView | null {
  const i = GUIDE_VIEWS.indexOf(view);
  return i > 0 ? GUIDE_VIEWS[i - 1] : null;
}

/* ------------------------------------------------------------------ the phases */

export const OPENING_PHASES = ['read', 'process', 'rules', 'sign'] as const;
export type OpeningPhase = (typeof OPENING_PHASES)[number] | 'ready';

/** The phases' labels in the strip. */
export const PHASE_LABELS: Readonly<Record<(typeof OPENING_PHASES)[number], string>> = {
  read: 'Read the code',
  process: 'Rebuild the process',
  rules: 'Find the rules',
  sign: 'Sign the run',
};

/**
 * The pace of the replay: the beats of the picture, played a third slower than drawn (owner, 30.12.2026: at pace 1 it
 * was a little too fast to read). The handover at the end is not slowed.
 */
export const PACE = 1.35;
/** The beats of the picture, in drawn milliseconds (mockup `start-screen.html`). */
export const BEATS = Object.freeze({
  read: [0, 3200] as const,
  process: [3200, 6100] as const,
  rules: [6100, 8500] as const,
  sign: [8500, 10000] as const,
});
const paced = (span: readonly [number, number]) => [Math.round(span[0] * PACE), Math.round(span[1] * PACE)] as const;

/**
 * The replay's clock, in milliseconds. The page loads behind it from second 0 (owner, 30.12.2026: "at the end one must
 * not have to wait long"), so the replay covers that time and what is left is one handover of under a second. If the
 * page is not complete by then, the last step says so and what is still missing.
 */
export const REPLAY = Object.freeze({
  read: paced(BEATS.read),
  process: paced(BEATS.process),
  rules: paced(BEATS.rules),
  sign: paced(BEATS.sign),
  ready: paced(BEATS.sign)[1],
  end: paced(BEATS.sign)[1],
  auto: paced(BEATS.sign)[1] + 900,
});
/** Where the reading waits when the map is not laid out yet: the last lines, just before the lines move. */
export const READ_HOLD = REPLAY.read[1] - 60;
/** How fast the beam reads while the engine is still reading: full speed first, then slower and slower, never still. */
export function readingPace(t: number): number {
  const share = t / REPLAY.read[1];
  return share < 0.2 ? 1 : Math.max(0.06, 0.55 * (1 - share));
}
/** Where the sign phase holds after a start until the run is signed. */
export const SIGN_HOLD = REPLAY.sign[0] + 400;

/** Under reduced motion the ready frame stands still and opens after three seconds. */
export const REDUCED_MOTION_AUTO_MS = 3000;

/**
 * Analyze opens complete (owner, 14.12.2026: "the analysis page should open only once the full BPMN process view
 * with the full narrative is loaded, so the reader has not waited for nothing" — and "it should not look like the
 * intro is holding, it should say why it is loading at that point"). After the replay the opening stays until the
 * page behind it is complete, and names each piece of work still running — the narrative, the signature, the map,
 * the business names, the plain wording — with its state. Skip and "Open the analysis" still open at once.
 *
 * What the Business view reports: `null` for a piece that does not apply to this visit (no model, an invited
 * reader, a stored answer), so it is not listed at all.
 */
export interface PageReadiness {
  /** The start's narrative (model): written before the run is signed. */
  narrative: 'working' | 'done' | null;
  /** The start's one signed run. */
  sign: 'working' | 'done' | null;
  /** The BPMN process map, laid out off the page's thread. */
  map: 'working' | 'done';
  /** The business names on the map (model, at most `NAMING_CEILING_MS`). */
  names: 'working' | 'done' | null;
  /** The plain wording of "What this program does" (model). */
  wording: 'working' | 'done' | null;
}

export type PageWorkKey = keyof PageReadiness;

export interface PageWorkItem {
  key: PageWorkKey;
  label: string;
  /** What it is for, in one short clause. */
  why: string;
  /** Written by a model — shown with the AI chip. */
  ai: boolean;
  state: 'working' | 'done';
}

const PAGE_WORK: ReadonlyArray<Omit<PageWorkItem, 'state'>> = [
  { key: 'narrative', label: 'Writing the narrative', why: 'what the program does, in words', ai: true },
  { key: 'sign', label: 'Signing the run', why: 'so every figure can be checked later', ai: false },
  { key: 'map', label: 'Drawing the BPMN process map', why: 'every step anchored to its code lines', ai: false },
  { key: 'names', label: 'Naming the steps in business words', why: 'so the map reads without ABAP', ai: true },
  { key: 'wording', label: 'Wording the summary in plain language', why: 'the first lines you read', ai: true },
];

/** The work the page behind still does or has done, in the order it happens; a piece that does not apply is left out. */
export function pageWorkItems(readiness: PageReadiness | null): PageWorkItem[] {
  if (!readiness) return [];
  return PAGE_WORK.flatMap((w) => {
    const state = readiness[w.key];
    return state === null ? [] : [{ ...w, state }];
  });
}

/**
 * The page behind is complete: nothing is still working. Without a report there is nothing to wait for — IT and
 * Management report none, and neither does a Business page with no map to draw — so `null` reads as complete.
 */
export function pageComplete(readiness: PageReadiness | null): boolean {
  return pageWorkItems(readiness).every((w) => w.state === 'done');
}

/**
 * How long the page must read complete before the opening hands over — the gap between one piece of work ending and
 * the next one starting (the names are asked a render after the map is drawn) must not open the page early.
 */
export const PAGE_STEADY_MS = 800;
/**
 * The longest the opening stays for the page: the narrative's ceiling (90 s), the names' (45 s) and room for the
 * signature and the map. Past it Analyze opens as it stands and says itself what is still coming.
 */
export const PAGE_WAIT_MS = 150_000;

/** The one live line while the opening waits for the page: the piece of work running now. */
export function pageWaitAnnouncement(items: readonly PageWorkItem[]): string {
  const now = items.find((w) => w.state === 'working');
  return now ? `${now.label}, ${now.why}.` : 'Opening the analysis.';
}

export function phaseAt(t: number): OpeningPhase {
  if (t < REPLAY.process[0]) return 'read';
  if (t < REPLAY.rules[0]) return 'process';
  if (t < REPLAY.sign[0]) return 'rules';
  if (t < REPLAY.ready) return 'sign';
  return 'ready';
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Ease-out: a counter that rises fast and settles, never past its value. */
export const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

/** How far a phase is, 0–1, at time `t`. */
export function phaseProgress(phase: (typeof OPENING_PHASES)[number], t: number): number {
  const span = phase === 'sign' ? [REPLAY.sign[0], REPLAY.ready] : REPLAY[phase];
  return clamp01((t - span[0]) / (span[1] - span[0]));
}

/* ------------------------------------------------------------------ the facts */

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Info';
export const SEVERITIES: readonly Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Info'];

/** One element of the run's own process model, as the opening draws it. */
export interface OpeningElement {
  id: string;
  /** `event`, `decision` or `step` — the shape. */
  shape: 'event' | 'end' | 'decision' | 'step';
  /** The reconstructed plain name, or the technical token — never a model's name. */
  label: string;
  lineStart: number;
  lineEnd: number;
}

export interface OpeningRule {
  /** The rule's first condition as the code writes it. */
  label: string;
  line: number;
}

/**
 * The facts of the signed run the opening may say. Every field is optional in effect: `null` (or an empty list)
 * means the run does not carry it, and the element that would say it is left out.
 */
export interface OpeningFacts {
  program: string;
  /** The run's line count (`inputFingerprint.lineCount`). */
  lines: number | null;
  /** SAP tables the program reads or writes. */
  tables: number | null;
  /** The map's own count: shapes, and decision points among them. */
  elements: number | null;
  decisions: number | null;
  /** The first elements of the main path, in the map's order, each with its line. */
  path: OpeningElement[];
  rules: number | null;
  /** The first rules, each with its line (at most three). */
  ruleChips: OpeningRule[];
  /** The run's findings by severity; null until the run is signed. */
  findings: Partial<Record<Severity, number>> | null;
  /** "13 Dec 2026, 09:41" — when the run was signed; null when the run does not say. */
  signedAt: string | null;
  /** The digest of the source the run signed; null until it is signed, or when the run does not carry it. */
  fingerprint: string | null;
  /** Places the reading stops at for a moment: a line of the code and what it decides, in line order. */
  places: OpeningRule[];
}

export function findingsTotal(findings: Partial<Record<Severity, number>> | null): number {
  if (!findings) return 0;
  return SEVERITIES.reduce((n, s) => n + (findings[s] ?? 0), 0);
}

/** The findings the counter names "serious": critical and high. */
export function seriousFindings(findings: Partial<Record<Severity, number>> | null): number {
  return (findings?.Critical ?? 0) + (findings?.High ?? 0);
}

/** How much of the source the beam has passed at time `t`, 0 to 1: a steady reading, not an easing one. */
export function readShare(t: number): number {
  return clamp01((t / PACE - 150) / (BEATS.read[1] - 450));
}

/** The counters at time `t` — they only rise with what the engine has placed, and never past the run's figure. */
export interface OpeningCounters {
  lines: number | null;
  elements: number | null;
  rules: number | null;
  /** Serious findings: critical and high. */
  findings: number | null;
  /** Elements of the path drawn so far. */
  pathShown: number;
  /** Rule chips lit so far. */
  rulesShown: number;
  /** The code line the reading stands on. */
  line: number | null;
}

/**
 * The opening at time `t` of the replay. `signed`: the run is signed — after a start the sign phase holds until it
 * is, and the findings (a fact of the run) count only then.
 */
export function countersAt(facts: OpeningFacts, t: number, signed = true): OpeningCounters {
  const phase = phaseAt(t);
  const at = (p: OpeningPhase) => OPENING_PHASES.indexOf(p as (typeof OPENING_PHASES)[number]);
  const idx = phase === 'ready' ? OPENING_PHASES.length : at(phase);
  const lineCount = facts.lines;
  const linesRead = lineCount === null ? null : idx > 0 ? lineCount : Math.min(lineCount, Math.round(lineCount * readShare(t)));
  const pathShown =
    idx < 1 ? 0 : idx > 1 ? facts.path.length : Math.min(facts.path.length, Math.floor(phaseProgress('process', t) * facts.path.length) + 1);
  const elements =
    facts.elements === null ? null : idx < 1 ? 0 : idx > 1 ? facts.elements : Math.round((facts.elements * pathShown) / Math.max(1, facts.path.length));
  const rulesShown = idx < 2 ? 0 : idx > 2 ? facts.ruleChips.length : Math.min(facts.ruleChips.length, Math.floor(phaseProgress('rules', t) * 3) + 1);
  const rules = facts.rules === null ? null : idx < 2 ? 0 : idx > 2 ? facts.rules : Math.round(facts.rules * ease(phaseProgress('rules', t) * 1.1));
  const total = seriousFindings(facts.findings);
  const findings = facts.findings === null || !signed ? null : idx < 3 ? 0 : idx > 3 ? total : Math.round(total * ease(phaseProgress('sign', t) * 1.4));
  let line: number | null = null;
  if (idx === 0 && linesRead) {
    line = linesRead;
  } else if (idx === 1 && pathShown > 0) {
    line = facts.path[pathShown - 1]?.lineStart ?? null;
  } else if (idx === 2 && rulesShown > 0) {
    line = facts.ruleChips[rulesShown - 1]?.line ?? null;
  }
  return {
    lines: linesRead,
    elements,
    rules,
    findings,
    pathShown,
    rulesShown,
    line,
  };
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/**
 * The headline and the line under it, per phase — every number from the facts, a clause left out where one is missing.
 * `signed`: the run is signed; after a start the sign phase says it is being signed until it is. Omitted, not signed —
 * a caller that does not pass the state never announces a signature that is not there.
 */
export function phaseHeadline(facts: OpeningFacts, phase: OpeningPhase, signed = false): { title: string; sub: string } {
  switch (phase) {
    case 'read':
      return {
        title: 'Reading every line',
        sub: `${facts.lines !== null && facts.lines > 1 ? `All ${plural(facts.lines, 'line', 'lines')}, from the first to the last` : 'From the first line to the last'}. The program is read, not run.`,
      };
    case 'process':
      return { title: facts.path.length ? 'The lines find their place' : 'What the lines do', sub: facts.path.length ? 'The lines you just saw become the steps of the process.' : 'This program has no steps to draw as a process.' };
    case 'rules':
      return { title: 'The rules inside the code', sub: facts.rules === 0 ? 'No fixed rule was found in this code.' : 'What the program decides, and the line that says so.' };
    case 'sign':
      return signed
        ? { title: 'Signed and sealed', sub: facts.fingerprint ? 'A fingerprint of exactly this code. Change one line and it no longer fits.' : 'The result is signed. Nobody can change it unnoticed.' }
        : { title: 'Signing the run', sub: 'The run gets a fingerprint of exactly this code. Change one line and it no longer fits.' };
    default:
      return { title: 'Your analysis is ready', sub: 'Step by step, and every step leads back to its lines.' };
  }
}

/** The one live line per phase (§2.8): the phase and its result, nothing in between; "signed" only once it is. */
export function phaseAnnouncement(facts: OpeningFacts, phase: OpeningPhase, signed = false): string {
  switch (phase) {
    case 'read':
      return facts.lines !== null ? `Reading the code: ${plural(facts.lines, 'line', 'lines')}.` : 'Reading the code.';
    case 'process':
      return facts.elements !== null
        ? `Process rebuilt: ${plural(facts.elements, 'element', 'elements')}${facts.decisions !== null ? `, ${plural(facts.decisions, 'decision point', 'decision points')}` : ''}.`
        : 'Process rebuilt.';
    case 'rules':
      return facts.rules !== null ? `Rules in the code: ${facts.rules}.` : 'Rules in the code read.';
    case 'sign':
      return signed ? 'Run signed.' : 'Signing the run.';
    default:
      return 'Analysis ready. Three views: Business, IT, Management.';
  }
}

/* ------------------------------------------------------------------ the run */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "13 Dec 2026, 09:41" in the reader's time zone, or null for anything that is not a time. */
export function signedAtWords(value: unknown): string | null {
  if (typeof value !== 'string' || value.length < 10) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}`;
}

/** The run's findings by severity, read off the signed `evidenceReport`; null when the run carries none. */
export function findingsBySeverity(report: unknown): Partial<Record<Severity, number>> | null {
  if (!Array.isArray(report)) return null;
  const out: Partial<Record<Severity, number>> = {};
  for (const f of report) {
    const s = (f as { severity?: unknown } | null)?.severity;
    if (typeof s === 'string' && (SEVERITIES as readonly string[]).includes(s)) out[s as Severity] = (out[s as Severity] ?? 0) + 1;
  }
  return out;
}

/* ------------------------------------------------------------------ the guide's stops */

/** One numbered point of a stop: what it is, what it says, and the real element of the page it marks. */
export interface GuidePoint {
  /** A CSS selector of the element the marker goes on — the page's own data hooks and ids. */
  target: string;
  title: string;
  text: string;
}

export interface GuideStop {
  view: GuideView;
  who: string;
  title: string;
  body: string;
  points: [GuidePoint, GuidePoint, GuidePoint];
  next: string;
}

/** This program's own figures for the stops; a figure that is not known leaves its clause out. */
export interface GuideFacts {
  /** Shapes on the map. */
  elements?: number | null;
  /** The signed run's Clean Core Score. */
  score?: number | null;
  /** The signed run's findings. */
  findings?: number | null;
}

/**
 * The three stops (mockup states 4–6). Each says who the view is for, the question it answers and where this
 * program's answer stands on the page — with numbered markers on those elements, inside the page, covering nothing.
 */
export function guideStop(view: GuideView, facts: GuideFacts = {}): GuideStop {
  const n = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
  if (view === 'it') {
    return {
      view,
      who: 'For developers and architects',
      title: 'How is it built, and what is in the way?',
      body: 'The score, the code and the findings in one place. Every finding names its line.',
      points: [
        { target: '[data-analyze-moves]', title: 'What would bring it closer', text: n(facts.score) ? `${facts.score} of 100 today; tick a point and see the score move` : 'tick a point and see the score move' },
        { target: '#read-the-code', title: 'Read the code', text: n(facts.findings) ? `routine by routine, with its ${facts.findings.toLocaleString('en-US')} findings beside it` : 'routine by routine, findings beside it' },
        { target: '#not-determined', title: 'What could not be read', text: 'so you know what nobody looked at' },
      ],
      next: 'Next: Management',
    };
  }
  if (view === 'management') {
    return {
      view,
      who: 'For those who decide',
      title: 'What should we decide?',
      body: 'Four ways, what they cost and which answers are missing. No code.',
      points: [
        { target: '#mgmt-standard', title: 'Could SAP standard do this?', text: 'the first question' },
        { target: '#mgmt-options', title: 'What the four ways cost', text: 'with your own figures' },
        { target: '#mgmt-needs', title: 'What we need from you', text: 'the answers only people have' },
      ],
      next: 'Finish, back to Business',
    };
  }
  return {
    view: 'business',
    who: 'For the department',
    title: 'What does this program do for us?',
    body: 'No SAP words needed. Read the first lines, then follow one request through the map.',
    points: [
      { target: '[data-analyze-summary]', title: 'What it does, and who is involved', text: 'in a few sentences' },
      {
        target: '[data-analyze-map]',
        title: 'The process',
        text: n(facts.elements) ? `${facts.elements.toLocaleString('en-US')} elements, and every step opens the lines it comes from` : 'every step opens the lines it comes from',
      },
      { target: '#worth-talking-about', title: 'Things worth talking about', text: 'what the code does that nobody may have asked for' },
    ],
    next: 'Next: IT',
  };
}
