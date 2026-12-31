import fs from 'fs';
import path from 'path';
import { test, expect, type Page } from './helpers/test';
import { openUi, sideways } from './helpers/ui393-harness';
import { buildDemoWorkspace } from '../lib/demo-workspace';
import { demoDecideFacts } from '../lib/demo-decide';
import { standardAnswerOf } from '../lib/standard-library';
import { STANDARD_NONE_SENTENCE } from '../lib/abap/standard-answer';
import { decideCostLine } from '../lib/decide';
import { initialCostAssumptions } from '../lib/cost-options';
import { proposeEffort, proposeMaintenanceBaseline } from '../lib/cost-assumptions';

/**
 * Decide (3.9.3, mock-up `decide.html`) rendered without a server: the demo's page as it ships, and the shared view in
 * the states only a project has: chosen, out of date, read by an invited person, refused, a sentence asked for.
 */
const SHOTS = path.resolve(__dirname, '..', 'test-results', 'decide-page');
const WIDTHS = [390, 768, 1024, 1440] as const;
const data = buildDemoWorkspace();
const facts = demoDecideFacts(data);
const { demo, source } = data;
const cost = decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals: { effort: proposeEffort(demo.economics.loc), baseline: proposeMaintenanceBaseline(demo.economics.loc, demo.economics.scoreBefore) } });

const DEMO = `import { createRoot } from 'react-dom/client';
import DemoDecide from './components/decide/DemoDecide';
createRoot(document.getElementById('page')!).render(<DemoDecide {...(window as any).__DATA__} />);`;
const PROJECT = `import React from 'react';
import { createRoot } from 'react-dom/client';
import StageFrame from './components/StageFrame';
import DecideView from './components/decide/DecideView';
const d = (window as any).__DATA__;
const w = window as any;
w.__CALLS__ = [];
function App() {
  const [at, look] = React.useState(d.at);
  const [reason, setReason] = React.useState('');
  const picked = d.picked ? { ...d.picked, onUndo: d.picked.undo ? () => w.__CALLS__.push('undo') : undefined } : null;
  return <StageFrame stage="redesign"><DecideView {...d} at={at} onLook={look} picked={picked}
    pick={{ onChoose: d.owner ? () => w.__CALLS__.push('choose:' + at) : undefined, disabled: d.reason && !reason, note: d.note, reason: d.reason ? { ...d.reason, value: reason, onChange: setReason } : undefined }}
    route={{ options: ['rap', 'cap'], onPick: d.owner ? () => {} : undefined, note: 'The analysis names this place, from what the program uses.', changeHref: d.owner ? '/project/p/design' : undefined }}
    questions={{ title: 'Open questions about its rules', note: '2 of 5 answered', children: <p>Questions</p> }} /></StageFrame>;
}
createRoot(document.getElementById('page')!).render(<App />);`;

const openDemo = (page: Page, width: number) =>
  openUi(page, { name: 'decide-demo', entry: DEMO, pathname: '/demo/redesign', width, props: { title: demo.title, programName: demo.title, rail: demo.rail, source, loc: demo.economics.loc, score: demo.economics.scoreBefore, edition: 'SAP Cloud ERP Private', facts } });
const base = {
  programName: 'Emergency purchase approval',
  facts: { ...facts, cost, chosen: null },
  at: 'rebuild',
  owner: true,
  refusal: null,
  picked: null as unknown,
  checkHref: '/project/p/analyze?view=it#standard',
  kept: { account: 'The signed-in account and the moment of the click', rests: 'The signed analysis of 30 Dec 2026.', reason: null, history: [] as unknown[] },
  economicsHref: '/project/p/tco',
  designHref: '/project/p/design',
  edition: 'SAP Cloud ERP Private',
};
const openProject = (page: Page, over: object, width = 1440) => openUi(page, { name: 'decide-view', entry: PROJECT, pathname: '/project/p/redesign', width, props: { ...base, ...over } });

test.describe('Decide, rendered', () => {
  test.beforeAll(() => fs.mkdirSync(SHOTS, { recursive: true }));

  for (const width of WIDTHS)
    test(`the demo at ${width}: nothing wider than the screen, the four ways and one green button for the choice`, async ({ page }) => {
      await openDemo(page, width);
      await expect(page.locator('h1')).toHaveText('What should happen to this program?');
      await expect(page.locator('[data-u3-way]')).toHaveCount(4);
      await expect(page.locator('[data-u3-way][aria-pressed="true"]')).toHaveCount(1);
      await expect(page.locator('[data-decide-record]')).toHaveCount(1);
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: path.join(SHOTS, `demo-${width}.png`), fullPage: true });
    });

  test('looking at a way changes the reasons, what comes next and the column, and records nothing', async ({ page }) => {
    await openProject(page, {});
    await page.locator('[data-u3-way="keep"]').click();
    await expect(page.locator('[data-u3-way-shown="keep"] h3')).toHaveText('Keep');
    await expect(page.locator('[data-decide-stations="keep"]')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'If you keep it, this comes next' })).toBeVisible();
    await page.getByRole('table', { name: 'The four ways side by side' }).getByRole('button', { name: 'Retire' }).click();
    await expect(page.locator('[data-u3-way-shown="retire"]')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __CALLS__: string[] }).__CALLS__)).toEqual([]);
    await page.locator('[data-decide-record]').click();
    expect(await page.evaluate(() => (window as unknown as { __CALLS__: string[] }).__CALLS__)).toEqual(['choose:retire']);
  });

  test('an answer moves the hint at once and is not kept', async ({ page }) => {
    await openProject(page, {});
    await expect(page.locator('[data-decide]')).toHaveAttribute('data-decide-points', 'rebuild');
    await page.locator('[data-decide-answer="standard"]').getByRole('button', { name: 'Yes' }).click();
    await expect(page.locator('[data-decide]')).toHaveAttribute('data-decide-points', 'standard');
    await expect(page.locator('[data-decide-answers]')).toHaveText('With your answers, the reasons point to: Move to SAP standard.');
    await page.locator('[data-decide-answer="used"]').getByRole('button', { name: 'No', exact: true }).click();
    await expect(page.locator('[data-decide]')).toHaveAttribute('data-decide-points', 'retire');
    // The way looked at stays: an answer never chooses for the reader.
    await expect(page.locator('[data-u3-way-shown="rebuild"]')).toBeVisible();
  });

  test('chosen: who and when, take it back, change to another, the way to Design', async ({ page }) => {
    await openProject(page, { facts: { ...base.facts, chosen: 'rebuild' }, picked: { text: 'Recorded by a@b.example on 30 Dec 2026.', outdated: null, undo: true } });
    await expect(page.locator('[data-decide-picked="rebuild"]')).toContainText('Your choice: Rebuild');
    await expect(page.locator('[data-decide-next="design"]')).toHaveText('Continue to Design');
    await page.screenshot({ path: path.join(SHOTS, 'chosen-1440.png'), fullPage: true });
    await page.locator('[data-decide-withdraw]').click();
    await page.locator('[data-u3-way="keep"]').click();
    await expect(page.locator('[data-decide-record]')).toHaveText('Change to Keep');
    expect(await page.evaluate(() => (window as unknown as { __CALLS__: string[] }).__CALLS__)).toEqual(['undo']);
  });

  test('a sentence is asked for where the record needs one, and the button waits for it', async ({ page }) => {
    await openProject(page, { at: 'keep', note: 'Write one sentence first. It is kept with your choice.', reason: { label: 'Why this way?', help: 'The evidence points to Rebuild, so the record needs one sentence from you.' } });
    await expect(page.locator('[data-decide-record]')).toBeDisabled();
    await page.getByLabel('Why this way?').fill('The approval moves to the new tool.');
    await expect(page.locator('[data-decide-record]')).toBeEnabled();
    await page.screenshot({ path: path.join(SHOTS, 'reason-1440.png'), fullPage: true });
  });

  test('an invited reader reads everything and has no button that records', async ({ page }) => {
    await openProject(page, { owner: false, note: 'Only the owner of this project chooses. You can read everything on this page.', facts: { ...base.facts, chosen: 'keep' }, at: 'keep', picked: { text: 'Recorded by a@b.example on 30 Dec 2026.', outdated: 'Out of date: the evidence or the costs changed since then.' } });
    await expect(page.locator('[data-decide-picked="keep"][data-decide-outdated]')).toContainText('Out of date');
    await expect(page.locator('[data-decide-withdraw]')).toHaveCount(0);
    await page.locator('[data-u3-way="retire"]').click();
    await expect(page.locator('[data-decide-record]')).toHaveCount(0);
    await expect(page.locator('[data-decide-pick]')).toContainText('Only the owner');
  });

  test('Move to SAP standard names the functions our library finds, with their lines and what to check', async ({ page }) => {
    const answer = standardAnswerOf(source, '3.9.2');
    expect(answer.matches.length).toBeGreaterThan(0);
    await openProject(page, { at: 'standard', facts: { ...base.facts, findings: { ...facts.findings, standard: answer } } });
    const fold = page.locator('[data-decide-standard]');
    await fold.locator('summary').click();
    await expect(fold.locator('[data-decide-known] > li')).toHaveCount(answer.matches.length);
    await expect(fold).toContainText(answer.matches[0].name);
    await expect(fold).toContainText('Nothing here says that SAP standard covers the work.');
    await expect(fold.locator('[data-standard-note-check]')).toBeVisible();
    // On a run read before that, and where nothing matches, the page says so.
    await openProject(page, { at: 'standard', facts: { ...base.facts, findings: { ...facts.findings, standard: undefined } } });
    await expect(page.locator('[data-decide-known="0"]')).toContainText('made before we compared programs with SAP functions');
    const nothing = standardAnswerOf('REPORT zt.\nWRITE 1.', '3.9.2');
    expect(nothing.matches).toEqual([]);
    await openProject(page, { at: 'standard', facts: { ...base.facts, findings: { ...facts.findings, standard: nothing } } });
    await page.locator('[data-decide-standard] summary').click();
    await expect(page.locator('[data-decide-known="0"]')).toBeVisible();
    await expect(page.locator('[data-decide-known="0"]')).toContainText(STANDARD_NONE_SENTENCE);
    await openProject(page, { at: 'standard', facts: { ...base.facts, findings: { ...facts.findings, standard: answer } } });
    await page.locator('[data-decide-standard] summary').click();
    await page.screenshot({ path: path.join(SHOTS, 'standard-1440.png'), fullPage: true });
  });

  test('a program without findings, rules, costs or a route still says what it knows', async ({ page }) => {
    const none = { ...base.facts, findings: null, touch: null, indicated: null, route: null, missing: { count: 0, lines: [] }, dynamic: { count: 0, lines: [] }, cost: { ...cost, basis: 'none', cost: { keep: null, rebuild: null, standard: null, retire: null }, range: { keep: null, rebuild: null, standard: null, retire: null }, rebuildDays: null, period: null } };
    await openProject(page, { facts: none }, 390);
    await expect(page.locator('[data-decide-lead]')).toContainText('points to no single way');
    await expect(page.locator('[data-u3-way] small').first()).toHaveText('Not priced yet');
    await expect(page.locator('body')).not.toContainText(/undefined|null|NaN|\b0 rules/);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
});
