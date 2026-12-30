import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import {
  GUIDE_AFTER_KEY,
  GUIDE_DONE_KEY,
  GUIDE_ON_KEY,
  OPENED_PREFIX,
  REDUCED_MOTION_AUTO_MS,
  REPLAY,
  closeGuideAfter,
  countersAt,
  endGuide,
  readingPace,
  seriousFindings,
  READ_HOLD,
  SIGN_HOLD,
  findingsBySeverity,
  findingsTotal,
  guideAfter,
  guideDone,
  guideFollowsOpening,
  guideOn,
  guideStop,
  isFreshStart,
  markOpened,
  nextGuideView,
  openedBefore,
  openingEntry,
  phaseAnnouncement,
  phaseAt,
  phaseHeadline,
  previousGuideView,
  signedAtWords,
  startGuide,
  type OpeningFacts,
  type OpeningStore,
} from '../lib/analyze-opening';
import { openingFactsFrom, openingModelOf, pathOf, ruleChipsOf, runFieldsOf } from '../lib/analyze-opening-facts';
import { buildReadingExports } from '../lib/bpmn/export';
import { VIEW_ASKS } from '../lib/family-frame';
import { openingScene } from '../lib/analyze-opening-scene';
import { readBusinessView } from '../lib/analyze-business-view';
import { processSummaryOf } from '../lib/process-summary';
import { readProcess, readRules, readTableAccess, tablesOf } from '../lib/first-look';
import { examplePath } from './helpers/starter-example-files';

/**
 * Analyze's start mode — the opening screen and the guide through the three views (mockup
 * `docs/roadmap/analyze-start-mode-mockup.html`; owner decisions 13.12.2026; ADR-146). Server-free: when it plays,
 * what the browser remembers, the replay's clock and counters, the facts read from a real starter example, the
 * guide's stops, and source guards on what the screen may say. The rendered half is
 * tests/analyze-start-mode-rendered.spec.ts.
 */

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function memoryStore(): OpeningStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}
const brokenStore: OpeningStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

test.describe('when the opening plays (owner decision 1)', () => {
  test('the first open of a project plays — from a tile (no parameters) and right after a start', () => {
    expect(openingEntry({ search: '', hash: '', opened: false })).toBe('play');
    expect(openingEntry({ search: '?first=1', hash: '', opened: false })).toBe('play');
    expect(isFreshStart('?first=1')).toBe(true);
    expect(isFreshStart('')).toBe(false);
  });

  test('a later open, a deep link or a working address never plays', () => {
    expect(openingEntry({ search: '', hash: '', opened: true })).toBe('none');
    expect(openingEntry({ search: '', hash: '#L42', opened: false })).toBe('none');
    expect(openingEntry({ search: '', hash: '#process-map', opened: false })).toBe('none');
    for (const search of ['?view=business', '?view=it', '?reason=no-run', '?add=usage', '?origin=decide', '?from=it-answers', '?layer=costs']) {
      expect(openingEntry({ search, hash: '', opened: false }), search).toBe('none');
    }
  });
});

test.describe('remembered in this browser only (owner decision 2, ADR-036)', () => {
  test('opened per project, the guide once per browser, under the mockup keys', () => {
    const local = memoryStore();
    expect(openedBefore(local, 'p1')).toBe(false);
    expect(markOpened(local, 'p1')).toBe(true);
    expect(local.data.get(`${OPENED_PREFIX}p1`)).toBe('1');
    expect(OPENED_PREFIX).toBe('cc.analyze.opened.');
    expect(GUIDE_DONE_KEY).toBe('cc.analyze.guide.done');
    expect(openedBefore(local, 'p1')).toBe(true);
    expect(openedBefore(local, 'p2')).toBe(false);
    // Only that it happened: no date, no account.
    expect([...local.data.values()]).toEqual(['1']);
  });

  test('the guide follows the opening on the first project only; it runs per tab and leaves one line', () => {
    const local = memoryStore();
    const session = memoryStore();
    expect(guideFollowsOpening(local)).toBe(true);
    startGuide(local, session, 'p1');
    expect(guideDone(local)).toBe(true);
    expect(guideFollowsOpening(local)).toBe(false);
    expect(session.data.get(GUIDE_ON_KEY)).toBe('p1');
    expect(guideOn(session, 'p1')).toBe(true);
    expect(guideOn(session, 'p2')).toBe(false);
    endGuide(session, 'p1');
    expect(guideOn(session, 'p1')).toBe(false);
    expect(guideAfter(session, 'p1')).toBe(true);
    expect(session.data.get(GUIDE_AFTER_KEY)).toBe('p1');
    closeGuideAfter(session);
    expect(guideAfter(session, 'p1')).toBe(false);
  });

  test('blocked storage reads as "not yet" and throws nowhere', () => {
    expect(openedBefore(brokenStore, 'p1')).toBe(false);
    expect(markOpened(brokenStore, 'p1')).toBe(false);
    expect(guideDone(brokenStore)).toBe(false);
    expect(() => startGuide(brokenStore, brokenStore, 'p1')).not.toThrow();
    expect(openedBefore(null, 'p1')).toBe(false);
  });
});

/* ------------------------------------------------------------------ the clock */

const FACTS: OpeningFacts = {
  program: 'Z_MM_PO_APPROVAL',
  lines: 552,
  tables: 20,
  elements: 25,
  decisions: 7,
  path: Array.from({ length: 14 }, (_, i) => ({ id: `e${i}`, shape: 'step' as const, label: `Step ${i}`, lineStart: 40 + i * 30, lineEnd: 40 + i * 30 })),
  rules: 12,
  ruleChips: [
    { label: 'lv_dev_pct > 5', line: 315 },
    { label: "werks = '1000'", line: 95 },
    { label: 'gv_amount <= 50000', line: 325 },
  ],
  findings: { Critical: 1, High: 3, Medium: 18, Low: 4, Info: 1 },
  signedAt: '13 Dec 2026, 09:41',
  fingerprint: 'ab'.repeat(32),
  places: [{ label: 'Plant 1000', line: 95 }],
};

test.describe('the replay: four phases, then a handover of under a second (owner, 30.12.2026)', () => {
  test('the phases run in order at the slower pace, and nothing is waited for at the end', () => {
    expect(phaseAt(0)).toBe('read');
    expect(phaseAt(REPLAY.process[0])).toBe('process');
    expect(phaseAt(REPLAY.rules[0])).toBe('rules');
    expect(phaseAt(REPLAY.sign[0])).toBe('sign');
    expect(phaseAt(REPLAY.ready)).toBe('ready');
    // Mockup start-screen.html: 10 s of picture at pace 1.35, the handover not slowed.
    expect(REPLAY.ready).toBe(13_500);
    expect(REPLAY.auto - REPLAY.ready).toBeLessThan(1000);
    expect(REDUCED_MOTION_AUTO_MS).toBe(3000);
  });

  test('the beam slows down while the engine still reads, never stops, and the holds stand inside their phases', () => {
    expect(readingPace(0)).toBe(1);
    let last = 1;
    for (let t = 0; t <= READ_HOLD; t += 50) {
      const p = readingPace(t);
      expect(p).toBeLessThanOrEqual(last);
      expect(p).toBeGreaterThan(0);
      last = p;
    }
    expect(phaseAt(READ_HOLD)).toBe('read');
    expect(phaseAt(SIGN_HOLD)).toBe('sign');
  });

  test('counters only rise, and never past the run’s figures', () => {
    let last = { lines: -1, elements: -1, rules: -1, findings: -1 };
    for (let t = 0; t <= REPLAY.end; t += 25) {
      const c = countersAt(FACTS, t);
      const now = { lines: c.lines ?? 0, elements: c.elements ?? 0, rules: c.rules ?? 0, findings: c.findings ?? 0 };
      for (const k of Object.keys(now) as Array<keyof typeof now>) expect(now[k], `${k} at ${t}`).toBeGreaterThanOrEqual(last[k]);
      expect(now.lines).toBeLessThanOrEqual(552);
      expect(now.elements).toBeLessThanOrEqual(25);
      expect(now.rules).toBeLessThanOrEqual(12);
      expect(now.findings).toBeLessThanOrEqual(4);
      last = now;
    }
    const end = countersAt(FACTS, REPLAY.end);
    expect(end).toMatchObject({ lines: 552, elements: 25, rules: 12, findings: 4, pathShown: 14, rulesShown: 3 });
  });

  test('the findings counter names what it counts: serious ones, critical and high', () => {
    expect(seriousFindings(FACTS.findings)).toBe(4);
    expect(seriousFindings(null)).toBe(0);
    expect(findingsTotal(FACTS.findings)).toBe(27);
    expect(read('components/analyze/AnalyzeOpening.tsx')).toContain("label: 'serious weak spots'");
  });

  test('before the run is signed the findings are no fact yet: no counter', () => {
    expect(countersAt(FACTS, REPLAY.end, false).findings).toBeNull();
    expect(countersAt({ ...FACTS, findings: null }, REPLAY.end).findings).toBeNull();
  });

  test('a fact the run lacks leaves its clause out — never a filled-in number', () => {
    const bare: OpeningFacts = { ...FACTS, lines: null, tables: null, elements: null, decisions: null, rules: null };
    expect(phaseHeadline(bare, 'read').sub).not.toMatch(/\d/);
    expect(phaseHeadline(bare, 'process').sub).not.toMatch(/\d/);
    expect(phaseHeadline(bare, 'rules').sub).not.toMatch(/\d/);
    expect(phaseAnnouncement(bare, 'read')).toBe('Reading the code.');
    expect(countersAt(bare, REPLAY.end)).toMatchObject({ lines: null, elements: null, rules: null });
    expect(phaseHeadline(FACTS, 'read').sub).toBe('All 552 lines, from the first to the last. The program is read, not run.');
    expect(phaseAnnouncement(FACTS, 'process')).toBe('Process rebuilt: 25 elements, 7 decision points.');
  });

  test('after a start the sign phase says the run is being signed, and "signed" only once it is', () => {
    expect(phaseAnnouncement(FACTS, 'sign', false)).toBe('Signing the run.');
    expect(phaseHeadline(FACTS, 'sign', false).title).toBe('Signing the run');
    expect(phaseAnnouncement(FACTS, 'sign', true)).toBe('Run signed.');
    expect(phaseHeadline(FACTS, 'sign', true).title).toBe('Signed and sealed');
    // A caller that omits the state never announces a signature (QA review of dc103d19e0d3).
    expect(phaseAnnouncement(FACTS, 'sign')).toBe('Signing the run.');
    expect(phaseHeadline(FACTS, 'sign').title).toBe('Signing the run');
    const opening = read('components/analyze/AnalyzeOpening.tsx');
    expect(opening).toMatch(/phaseHeadline\(facts, phase, isSigned\)/);
    expect(opening).toMatch(/phaseAnnouncement\(facts, phase, isSigned\)/);
  });

  test('the run’s fields: severity counts off the signed evidence report, the time as words', () => {
    expect(findingsBySeverity([{ severity: 'High' }, { severity: 'High' }, { severity: 'Critical' }, { severity: 'odd' }])).toEqual({ High: 2, Critical: 1 });
    expect(findingsBySeverity(undefined)).toBeNull();
    expect(signedAtWords('not a time')).toBeNull();
    expect(signedAtWords(undefined)).toBeNull();
    expect(signedAtWords('2026-12-13T09:41:00')).toBe('13 Dec 2026, 09:41');
    expect(runFieldsOf({ inputFingerprint: { lineCount: 552 }, evidenceReport: [], auditMetadata: { modelCard: { analysisTimestamp: 'x-y-z-1234' } } })).toEqual({
      lineCount: 552,
      evidenceReport: [],
      signedAt: 'x-y-z-1234',
      fingerprint: null,
    });
    expect(runFieldsOf({ inputFingerprint: { sha256: 'A'.repeat(64) } }).fingerprint).toBe('a'.repeat(64));
    expect(runFieldsOf({ inputFingerprint: { sha256: 'short' } }).fingerprint).toBeNull();
  });
});

/* ------------------------------------------------------------------ the facts of a real run's source */

test.describe('the facts, read from a shipped example the way the map reads it', () => {
  test('Z_MM_PO_APPROVAL: the map’s own count, elements and rules on real lines, the engine’s names only', () => {
    const source = fs.readFileSync(examplePath('Z_MM_PO_APPROVAL.abap'), 'utf8').replace(/\r\n/g, '\n');
    const fileName = 'Z_MM_PO_APPROVAL.abap';
    const exports = buildReadingExports(source, { processName: 'Z_MM_PO_APPROVAL', sourceFileName: fileName, exporterVersion: null });
    const model = openingModelOf(source, exports, fileName, null);
    const ruleSet = readRules(source, readProcess(source), null);
    const said = readBusinessView({ source, engineVersion: null }).rules.flatMap((r) => (r.lines ? [{ title: r.title, line: r.lines[0] }] : []));
    const scene = openingScene(source, model, said.map((r) => r.line))!;
    const facts = openingFactsFrom({
      said,
      scene,
      fileName,
      lineCount: 552,
      model,
      ruleSet,
      tables: tablesOf(readTableAccess(source)).size,
    });
    const summary = processSummaryOf(source, fileName, 'Z_MM_PO_APPROVAL', null);
    expect(summary).not.toBeNull();
    // The map's count, not a second one (lib/process-summary.ts).
    expect(facts.elements).toBe(summary!.shapes);
    expect(facts.decisions).toBe(summary!.decisions);
    expect(facts.rules).toBe(ruleSet.rules.length);
    expect(facts.path.length).toBeGreaterThan(3);
    const lines = source.split('\n');
    for (const el of facts.path) {
      expect(el.lineStart).toBeGreaterThanOrEqual(1);
      expect(el.lineEnd).toBeLessThanOrEqual(lines.length);
      // The engine's names: the reconstructed plain name or the technical token — what the map would show
      // without any model naming.
      const drawn = model.elements.find((e) => e.id === el.id)!;
      expect([drawn.plainName, drawn.technicalName]).toContain(el.label);
      expect(drawn.businessName ?? null).toBeNull();
    }
    for (const chip of facts.ruleChips) {
      expect(chip.line).toBeGreaterThanOrEqual(1);
      expect(chip.line).toBeLessThanOrEqual(lines.length);
    }
    // The picture: every step on the map, each line of the program at most on one of them, the rules where they stand.
    expect(scene.mapped).toBe(true);
    expect(scene.own).toHaveLength(lines.length);
    for (const el of facts.path) expect(scene.nodes[scene.own[el.lineStart - 1]], el.label).toBeDefined();
    const code = lines.map((l, i) => [l, i] as const).filter(([l]) => l.trim() && !/^\s*["*]/.test(l));
    expect(code.filter(([, i]) => scene.own[i] < 0).length / code.length, 'code no step reaches').toBeLessThan(0.05);
    expect(scene.rules.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(said.length);
    expect(facts.places.length).toBeLessThanOrEqual(4);
    for (const p of [...facts.places, ...facts.ruleChips]) expect(said.map((r) => r.title)).toContain(p.label);
    expect(new Set(facts.ruleChips.map((r) => scene.own[r.line - 1])).size, 'each on another step').toBe(facts.ruleChips.length);
    // Before the run is signed there are no findings and no time on the screen.
    expect(facts.findings).toBeNull();
    expect(facts.signedAt).toBeNull();
    expect(pathOf(null)).toEqual([]);
    expect(ruleChipsOf(null)).toEqual([]);
  });

  test('without a model the process is left out, not guessed', () => {
    const facts = openingFactsFrom({ fileName: 'z.abap', lineCount: 1, model: null, ruleSet: null, tables: null });
    expect(openingScene('REPORT z.', null, [])).toBeNull();
    expect(facts).toMatchObject({ program: 'z', elements: null, decisions: null, rules: null, path: [], ruleChips: [] });
  });
});

/* ------------------------------------------------------------------ the guide */

test.describe('the guide: three stops, markers on the page’s own elements', () => {
  test('one stop per view, in order; the last goes back to Business', () => {
    expect(nextGuideView('business')).toBe('it');
    expect(nextGuideView('it')).toBe('management');
    expect(nextGuideView('management')).toBeNull();
    expect(previousGuideView('business')).toBeNull();
    expect(previousGuideView('management')).toBe('it');
    expect(guideStop('management').next).toBe('Finish, back to Business');
  });

  test('each stop marks three real hooks of its view', () => {
    const files: Record<string, string> = {
      business: read('components/analyze/AnalyzeBusiness.tsx') + read('components/analyze/view/BusinessView.tsx'),
      it: read('components/analyze/view/ItView.tsx') + read('lib/analyze-it.ts'),
      management: read('components/analyze/view/ManagementView.tsx') + read('lib/analyze-management.ts'),
    };
    for (const view of ['business', 'it', 'management'] as const) {
      const stop = guideStop(view);
      expect(stop.points).toHaveLength(3);
      for (const p of stop.points) {
        const hook = p.target.replace(/^\[|\]$/g, '').replace(/^#/, '');
        expect(files[view], `${view}: ${p.target}`).toContain(hook);
      }
    }
  });

  test('a figure in a stop is this program’s or absent — never a number of the mockup', () => {
    for (const view of ['business', 'it', 'management'] as const) {
      const text = JSON.stringify(guideStop(view));
      expect(text, view).not.toMatch(/\d/);
    }
    expect(guideStop('it', { score: 40, findings: 27 }).points[0].text).toBe('40 of 100 today; tick a point and see the score move');
    expect(guideStop('it', { score: 40, findings: 27 }).points[1].text).toContain('27 findings');
    expect(guideStop('business', { elements: 25 }).points[1].text).toContain('25 elements');
  });

  test('the view switch says what each view answers, guide or not (owner, 30.12.2026; it was only while the guide ran)', () => {
    expect(Object.keys(VIEW_ASKS.analyze)).toEqual(['business', 'it', 'management']);
    const sw = read('components/StageViewSwitch.tsx');
    expect(sw).toMatch(/asks=\{tool === 'design' \? VIEW_ASKS\.design : VIEW_ASKS\.analyze\}/);
    expect(read('components/ui393/ViewSwitch.tsx')).toMatch(/<small>\{asks\[v\]\}<\/small>/);
  });
});

/* ------------------------------------------------------------------ source guards */

test.describe('what the opening screen may say (source guards)', () => {
  const opening = read('components/analyze/AnalyzeOpening.tsx');
  const facts = read('lib/analyze-opening-facts.ts');
  const logic = read('lib/analyze-opening.ts');

  test('no model on this screen: no model call, no model names, no narrative', () => {
    for (const [rel, text] of [
      ['AnalyzeOpening.tsx', opening],
      ['analyze-opening-facts.ts', facts],
      ['analyze-opening-scene.ts', read('lib/analyze-opening-scene.ts')],
      ['OpeningPicture.tsx', read('components/analyze/OpeningPicture.tsx') + read('components/analyze/opening-painter.ts')],
      ['analyze-opening.ts', logic],
    ] as const) {
      expect(text, rel).not.toMatch(/gemini|callModel|fetchProcessNaming|\.analysis\b|businessName/);
    }
    // The engine's names only: no naming record is applied.
    expect(facts).toMatch(/applyNaming\(namingContextOf\(source, \{ engineVersion \}\), null\)/);
  });

  test('nothing is written but the two browser keys: no Firestore, no account field', () => {
    for (const text of [opening, facts, logic, read('hooks/useAnalyzeGuide.ts'), read('components/analyze/AnalyzeGuide.tsx')]) {
      expect(text).not.toMatch(/firebase\/firestore|updateDoc|setDoc|runProjectCommand|fetch\(/);
    }
  });

  test('no Skip and no Esc (ADR-149); one progress rail; one live line; reduced motion stands still', () => {
    expect(opening).not.toMatch(/data-analyze-opening-skip|'Escape'|finish\('skip'\)/);
    expect(opening).toMatch(/data-analyze-opening-progress=""/);
    expect(opening).toMatch(/data-analyze-opening-detail=""/);
    // The rail moves by transform only (DESIGN.md §5.4), never by width.
    expect(opening).not.toMatch(/width: `\$\{/);
    expect(opening.match(/aria-live=/g)).toHaveLength(1);
    expect(opening).toMatch(/prefers-reduced-motion: reduce/);
    // In the page's flow, not a layer over it: the view behind is inert and takes no room (covering nothing).
    expect(opening).not.toMatch(/fixed inset-0|aria-modal/);
    const page = read('app/(app)/project/[projectId]/analyze/page.tsx');
    expect(page).toMatch(/className=\{covered \? 'h-0 overflow-hidden' : 'contents'\}\s*inert=\{covered\}/);
  });

  test('reduced motion: the three-second close waits for the facts, so the ready frame stands first', () => {
    // At reduced motion a signed run puts the clock at the end once its facts are read, never before.
    expect(opening).toMatch(/const at = reduced \? \(holdAt \?\? REPLAY\.end\) : t;/);
    // …and, since 14.12.2026, for the page behind to be complete (`steady`), so nothing loads after it opens.
    expect(opening).toMatch(/if \(!reduced \|\| !isReady \|\| !ready \|\| !steady\) return undefined;\s*const timer = window\.setTimeout\(\(\) => finish\('auto'\), REDUCED_MOTION_AUTO_MS\);[^]*?\}, \[reduced, isReady, ready, steady\]\);/);
  });

  test('the page decides once, from the address and the browser, and marks the project opened when it plays', () => {
    const page = read('app/(app)/project/[projectId]/analyze/page.tsx');
    expect(page).toMatch(/openingEntry\(\{ search: s, hash, opened: openedBefore\(localStore\(\), projectId\) \}\)/);
    expect(page).toMatch(/markOpened\(localStore\(\), projectId\);\s*setOpening/);
    expect(page).toMatch(/if \(!guideFollowsOpening\(localStore\(\)\)\) return;\s*beginAnalyzeGuide\(projectId\);/);
  });

  test('Help carries the two ways back, on Analyze only', () => {
    const help = read('components/ShellHelpMenu.tsx');
    expect(help).toMatch(/Guide: the three views/);
    expect(help).toMatch(/Play the opening again/);
    expect(help).toMatch(/\/\^\\\/project\\\/\[\^\/\]\+\\\/analyze\\\/\?\$\//);
  });

  test('on a phone the two ways back stand at the foot of the Business view, after its content', () => {
    const business = read('components/analyze/AnalyzeBusiness.tsx');
    expect(business).toMatch(/<BusinessView[^]*\/>\s*<SourceDialog [^>]*\/>\s*(\{\/\*[^]*?\*\/\}\s*)?<AnalyzeGuidePhoneEntry \/>\s*<\/StageFrame>/);
    expect(business.match(/<AnalyzeGuidePhoneEntry \/>/g)).toHaveLength(1);
  });

  test('the staging is recorded: ADR-146 and DESIGN.md §1.7 and §5.4 name the third one', () => {
    const decisions = read('docs/design/decisions.md');
    expect(decisions).toMatch(/\| ADR-146 \|/);
    const design = read('DESIGN.md');
    expect(design).toMatch(/Three stagings are allowed/);
    expect(design).toMatch(/ADR-146/);
  });
});
