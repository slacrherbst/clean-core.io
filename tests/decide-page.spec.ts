import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  codeOfChoice,
  decideCostLine,
  followedIndicationReason,
  reasonRequired,
  rebuildRoutes,
} from '../lib/decide';
import { initialCostAssumptions } from '../lib/cost-options';
import { proposeEffort, proposeMaintenanceBaseline } from '../lib/cost-assumptions';
import { typicalPatch } from '../lib/typical-assumptions';
import type { StandardTouch } from '../lib/standard-touch';
import { ANALYZE_BUSINESS_MESSAGES } from '../lib/messages/analyze-business';
import { CAPABILITIES } from '../lib/clean-core-capabilities';

/**
 * ADR-145, steps S3, S5 and S6, server-free: the pure half of the Decide page (`lib/decide.ts`) and the guards on its
 * source. The rendered walk is `redesign-decision-ends.spec.ts`; the command is `decide-command.spec.ts`.
 */
const ROOT = path.resolve(__dirname, '..');
const code = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const proposals = (loc: number | null) => ({ effort: proposeEffort(loc), baseline: loc === null ? null : proposeMaintenanceBaseline(loc, 58) });

test.describe('the cost line: a simulation, never a stored figure it did not read', () => {
  test('without stored figures: typical assumptions, computed and marked, for all four options', () => {
    const line = decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals: proposals(1200) });
    expect(line.basis).toBe('typical');
    expect(line.typical).toBe(true);
    // A range, or "about" one amount where an option's effort has no spread (Keep's upkeep).
    for (const o of ['keep', 'rebuild', 'standard', 'retire'] as const) expect(line.cost[o], o).toMatch(/^(about )?EUR [\d,]+(–[\d,]+)?$/);
    expect(line.period).toBe('5 years');
    // The same amounts as numbers, and the effort of a Rebuild in half days, rounded outward (3.9.3).
    for (const o of ['keep', 'rebuild', 'standard', 'retire'] as const) expect(line.range[o]![0], o).toBeLessThanOrEqual(line.range[o]![1]);
    expect(line.rebuildDays).toMatch(/^\d+(\.5)? to \d+(\.5)? days$/);
    expect(line.chips.map((c) => c.label)).toEqual(['Developer day', 'Key-user day', 'Period', 'Releases']);
  });

  test('stored figures that price all four win, and say whether they are typical', () => {
    const seed = initialCostAssumptions();
    const stored = { ...seed, ...typicalPatch(seed, proposals(800)) };
    const line = decideCostLine({ stored, seed, proposals: proposals(1200) });
    expect(line.basis).toBe('stored');
    expect(line.typical).toBe(true);
    // Own figures: the stored ones, unchanged, not completed with typical values.
    const own = { ...stored, typical: undefined, options: stored.options.map((o) => ({ ...o, typical: undefined })) };
    const mine = decideCostLine({ stored: own, seed, proposals: proposals(1200) });
    expect(mine).toMatchObject({ basis: 'stored', typical: false });
    expect(mine.cost).toEqual(line.cost);
  });

  test('stored figures that do not price all four are not mixed into a line labelled typical (QA review of 374ee7134c8e)', () => {
    const seed = initialCostAssumptions();
    const typicalOnly = decideCostLine({ stored: null, seed, proposals: proposals(1200) });
    // Own shared figures only, no option priced: not all four, so the line is the typical one, untouched by them.
    const partial = { ...seed, currency: 'USD', devDayRate: 5000, testDayRate: 4000, horizonYears: 2, releaseCadence: { perYear: 6, confirmed: true } };
    const line = decideCostLine({ stored: partial, seed, proposals: proposals(1200) });
    expect(line.basis).toBe('typical');
    expect(line).toEqual(typicalOnly);
  });

  test('no source to size from: nothing is priced, and nothing is invented', () => {
    const line = decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals: proposals(null) });
    expect(line).toMatchObject({ basis: 'none', chips: [], period: null, rebuildDays: null });
    expect(Object.values(line.range).every((v) => v === null)).toBe(true);
    expect(Object.values(line.cost).every((v) => v === null)).toBe(true);
  });
});

test.describe('the reason: asked only when the choice departs from the indication', () => {
  test('the four cases', () => {
    expect(reasonRequired({ option: 'retire', route: null, indicated: 'rebuild', engineRoute: 'rap' })).toBe(true);
    expect(reasonRequired({ option: 'retire', route: null, indicated: 'retire', engineRoute: 'rap' })).toBe(false);
    expect(reasonRequired({ option: 'standard', route: null, indicated: null, engineRoute: 'rap' })).toBe(true);
    expect(reasonRequired({ option: 'rebuild', route: 'rap', indicated: 'rebuild', engineRoute: 'rap' })).toBe(false);
    expect(reasonRequired({ option: 'rebuild', route: 'cap', indicated: 'rebuild', engineRoute: 'rap' })).toBe(true);
    expect(reasonRequired({ option: 'rebuild', route: 'rap', indicated: null, engineRoute: null })).toBe(false);
  });

  test('following an indication records the analysis\' own sentence', () => {
    const reason = followedIndicationReason('retire', 'Zero executions of Z_X from 2026-01-01 to 2026-10-01 (273 days).');
    expect(reason).toBe('Follows the analysis, which indicates Retire: Zero executions of Z_X from 2026-01-01 to 2026-10-01 (273 days).');
  });

  test('the code a choice records, and the routes a Rebuild may take', () => {
    expect(codeOfChoice('keep', null)).toBe('keep');
    expect(codeOfChoice('rebuild', 'cap')).toBe('cap');
    expect(codeOfChoice('rebuild', 'retire')).toBeNull();
    expect(rebuildRoutes('rap')).toEqual(['rap', 'cap']);
    expect(rebuildRoutes('keyuser')).toEqual(['keyuser', 'rap', 'cap']);
  });
});

test.describe('the page: one click records one choice, and only the choice', () => {
  const page = code('components/redesign/RedesignPage.tsx');
  const view = code('components/decide/DecideView.tsx');

  test('looking at a way records nothing; the green button waits for everything the record needs', () => {
    expect(page).toContain('const [look, setLook] = useState<DecisionOption | null>(null);');
    // Only the button writes; a way looked at sets the view.
    expect(page).toContain('onChoose: canDecide ? () => void write(at) : undefined,');
    expect(page.match(/void write\(/g)?.length).toBe(2);
    expect(page).toContain('disabled: waits !== null,');
    // What it waits for, each said beside the button: the record read, a route, the questions (QA review of
    // 374ee7134c8e), no blocking limit, and the written reason where the server asks for one.
    const waits = page.slice(page.indexOf('const waits = '), page.indexOf('const earlier = '));
    for (const need of ['!read', 'rebuildRoute === null', "answers.state !== 'ready'", 'blocked', 'needsReason && reason.trim().length === 0']) expect(waits, need).toContain(need);
    // The cost line's own Economics revision travels in the basis.
    expect(page).toContain('costRevision: project._economics?.revision ?? null,');
    expect(view).toContain('disabled={p.pick.disabled}');
    // The production bug of 3.5.3: a confirm button whose click only set the address it already had.
    expect(page).not.toContain('window.location.assign');
  });

  test('a choice on record is never overwritten: it is taken back first and the new one is bound to what stands then', () => {
    const write = page.slice(page.indexOf('const write = async'), page.indexOf('const way = record'));
    const back = write.indexOf("command: 'withdraw-decision'");
    const again = write.indexOf('readProgramDecision(projectId)');
    const decide = write.indexOf("command: 'decide'");
    expect(back).toBeGreaterThan(-1);
    expect(again).toBeGreaterThan(back);
    expect(decide).toBeGreaterThan(again);
    // Taken back and then refused: the page says which half happened.
    expect(write).toContain('Your earlier choice was taken back. The new one was not recorded.');
    expect(write.indexOf('stand.checkBeforeWrite()')).toBeLessThan(back);
  });

  test('the evidence is a hint, not a decision, and the answers of the page never leave it', () => {
    expect(view).toContain('The evidence points here');
    expect(code('lib/decide-view.ts')).toContain('A hint, not a decision.');
    expect(view).toContain("React.useState<Answers>({ standard: '?', used: '?', called: '?' })");
    expect(view).not.toMatch(/localStorage|sessionStorage|fetch\(|firebase/i);
  });

  test('it writes only through the commands route, and calls no model', () => {
    for (const src of [page, view]) expect(src).not.toMatch(/setDoc|updateDoc|addDoc|callGemini|\/api\/gemini|fetch\(/);
    expect(page).toContain("command: 'decide'");
    expect(page).toContain("command: 'withdraw-decision'");
    // The result opens the table's tool by a plain link (release 3.5.6: the one next step); only the approved button
    // starts a generation, and Transformation's own button names the provider.
    expect(page).toContain('href={`${base}/${way.path}`}');
    expect(page).toContain("requestStartOnArrival(projectId, 'transformation');");
    expect(page).not.toMatch(/transformation\?generate/);
  });

  test('the demo shows the same view and records nothing: its button asks for an account', () => {
    const demo = code('components/decide/DemoDecide.tsx');
    expect(demo).toContain('<DecideView');
    expect(demo).not.toMatch(/runProjectCommand|fetch\(/);
    expect(view).toMatch(/<UiButton variant="primary" account onClick=\{p\.pick\.onChoose\}/);
  });
});

// QA review of 335438bcd04f: the words around Decide promise only what the decision does.
test('the words around Decide: no second confirmation in Design, questions and a draft only for a rebuild, costs priced or simulated', () => {
  // Design, Management after a recorded Keep, Retire or Move to standard asks for no confirmation the flow removed.
  const management = fs.readFileSync(path.join(__dirname, '..', 'components', 'design', 'DesignManagement.tsx'), 'utf8');
  expect(management).not.toMatch(/Ready to (?:confirm|sign)|Confirm target/);
  expect(management).toContain('This page records nothing.');
  // Analyze's ending: the business questions and Design's draft belong to a rebuild; the other options build nothing.
  const happens = ANALYZE_BUSINESS_MESSAGES['abiz.redesignHappens'];
  expect(happens).toContain('For a rebuild it asks the program’s business questions');
  expect(happens).toContain('keep, move to standard or retire builds nothing');
  // The capability summary does not claim Economics priced the options when the page shows a simulation.
  const decide = CAPABILITIES.find((c) => c.stage === 'Re-design')!;
  expect(decide.output).not.toContain('the options Economics has priced');
  expect(decide.output).toContain('otherwise as a simulation on typical assumptions');
});

test('a Rebuild with no route from the reader or the analysis is not recorded as RAP: the route is asked for first', () => {
  const page = code('components/redesign/RedesignPage.tsx').replace(/\r\n/g, '\n');
  // No silent default route.
  expect(page).not.toMatch(/engineRoute \?\? 'rap'/);
  expect(page).toContain('const rebuildRoute = route ?? engineRoute;');
  // The missing route holds the button, says why, and the place to choose it stands open.
  expect(page).toContain("at === 'rebuild' && rebuildRoute === null");
  expect(page).toContain('First choose above where it is built. The analysis names no way.');
  expect(code('components/decide/DecideView.tsx')).toContain('open={facts.route === null || undefined}');
  // codeOfChoice refuses a Rebuild without a route, so even a stray call records nothing.
  expect(codeOfChoice('rebuild', null)).toBeNull();
});
