import fs from 'fs';
import path from 'path';
import type { Page } from '@playwright/test';
import { openFold } from './helpers/folds';
import { test, expect } from './helpers/test';
import { seedStageProject, signInThroughForm, type SeededProject } from './helpers/seed-project';
import { adminMergeDoc } from './helpers/admin-seed';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { routeExtensibility } from '../lib/abap/extensibility-router';
import { catalogSnapshotRefFor } from '../lib/abap/catalog-snapshots';
import { APP_VERSION } from '../lib/version';
import { READ_SIDE_BY_SIDE, riskReading } from '../lib/run-readings';

/**
 * Analyze, IT view (3.9.1): effort, risk and coverage stand apart — the score box, and the first two of the four
 * facets — for a program with serious findings, one without, and one the engine could not read in full.
 * `ERC_SHOTS` names a folder for screenshots at four widths; `ERC_TAG` goes into their names.
 */

/** Serious findings in all three classes, one of them in a FORM nothing calls. */
const RISKY = [
  'REPORT zpay_release.',
  'TABLES lfa1.',
  'DATA: lt_open TYPE STANDARD TABLE OF bsik,',
  '      lt_vendor TYPE STANDARD TABLE OF lfa1,',
  '      lt_src TYPE STANDARD TABLE OF string,',
  '      lv_prog TYPE string.',
  '',
  'START-OF-SELECTION.',
  "  SELECT * FROM bsik INTO TABLE lt_open WHERE bukrs = '1000'.",
  '  SELECT * FROM lfa1 INTO TABLE lt_vendor FOR ALL ENTRIES IN lt_open WHERE lifnr = lt_open-lifnr.',
  '  PERFORM block_vendor.',
  '  PERFORM post_native.',
  '  GENERATE SUBROUTINE POOL lt_src NAME lv_prog.',
  "  CALL FUNCTION 'Z_NOTIFY_BANK' DESTINATION 'BANK_LINK'.",
  '  COMMIT WORK.',
  '',
  'FORM block_vendor.',
  "  UPDATE lfa1 SET sperr = 'X' WHERE lifnr = lfa1-lifnr.",
  'ENDFORM.',
  '',
  'FORM post_native.',
  '  EXEC SQL.',
  '    DELETE FROM ZPAY_LOG',
  '  ENDEXEC.',
  'ENDFORM.',
  '',
  'FORM old_unblock.',
  "  UPDATE lfb1 SET sperr = ' ' WHERE lifnr = lfa1-lifnr.",
  "  UPDATE lfa1 SET sperr = ' ' WHERE lifnr = lfa1-lifnr.",
  'ENDFORM.',
].join('\n');

/** Nothing Critical or High, and every statement assessed. */
const CALM = [
  'REPORT zmat_list.',
  'DATA lt_mat TYPE STANDARD TABLE OF zmat_note.',
  'START-OF-SELECTION.',
  "  AUTHORITY-CHECK OBJECT 'M_MATE_WRK' ID 'WERKS' FIELD '1000'.",
  '  IF sy-subrc <> 0.',
  '    RETURN.',
  '  ENDIF.',
  '  SELECT * FROM zmat_note INTO TABLE @lt_mat ORDER BY PRIMARY KEY.',
  '  LOOP AT lt_mat ASSIGNING FIELD-SYMBOL(<m>).',
  '    WRITE / <m>-matnr.',
  '  ENDLOOP.',
].join('\n');

/** Statements the engine cannot assess, an include and a superclass that are not in the upload. */
const PARTIAL = [
  'REPORT zship_split.',
  'INCLUDE zship_split_top.',
  'INCLUDE zship_split_f01.',
  'DATA: lv_fm TYPE string, lv_tab TYPE string, lo TYPE REF TO object, lv_m TYPE string.',
  'CLASS lcl_split DEFINITION INHERITING FROM zcl_ship_base.',
  '  PUBLIC SECTION.',
  '    METHODS run.',
  'ENDCLASS.',
  'CLASS lcl_split IMPLEMENTATION.',
  '  METHOD run.',
  '    CALL FUNCTION lv_fm.',
  '    CALL METHOD lo->(lv_m).',
  '  ENDMETHOD.',
  'ENDCLASS.',
  'START-OF-SELECTION.',
  '  SELECT * FROM (lv_tab) INTO TABLE @DATA(lt_any).',
  "  CALL FUNCTION 'Z_SHIP_WEIGHT_CHECK'.",
  '  NEW lcl_split( )->run( ).',
].join('\n');

const FILE = 'ZPROG.abap';
const SNAPSHOT = catalogSnapshotRefFor('private', '').registryKey;
const signed = (source: string, engine: string) => {
  const evidence = buildAbapEvidence(source, FILE, 'private', SNAPSHOT, engine);
  return { evidence, score: routeExtensibility(evidence, 'private', engine).cleanCoreScore };
};

const SHOTS = process.env.ERC_SHOTS || '';
const TAG = process.env.ERC_TAG || 'after';
const WIDTHS = [390, 768, 1024, 1440];

async function shoot(page: Page, name: string) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 1900 });
    await page.addStyleTag({ content: "nextjs-portal, [class*=\"z-cc-float\"] { display: none !important }" });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.locator('[data-analysis-answer]').first().screenshot({ path: path.join(SHOTS, `${TAG}-${name}-${width}.png`) });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

test.describe('the IT view tells effort, risk and coverage apart', () => {
  test.describe.configure({ mode: 'serial' });
  let acct: SeededProject;

  test.beforeAll(async () => {
    test.setTimeout(120_000);
    acct = await seedStageProject({ prefix: 'erc', acceptTerms: true });
  });

  const seed = async (source: string, engine: string = APP_VERSION) => {
    const { score } = signed(source, engine);
    const common = { legacyCode: source, cleanCoreScore: score, analyzerVersion: engine, s4Deployment: 'private', extensibilityRoute: 'In-App (RAP / ABAP Cloud)' };
    await adminMergeDoc('projects', acct.projectId, { ...common, auditMetadata: { inputFingerprint: { fileName: FILE } } });
    await adminMergeDoc(`projects/${acct.projectId}/runs`, acct.runId, common);
  };
  const reading = (page: Page, key: string) => page.locator(`[data-score-reading="${key}"]`);
  const open = async (page: Page) => {
    await page.goto(`/project/${acct.projectId}/analyze?view=it`, { waitUntil: 'domcontentloaded' });
    const answer = page.locator('[data-analysis-answer]');
    // The opening card says the four in words; their details stand under the score (3.9.3, ADR-153).
    await openFold(page, '[data-score-reading="levels"]', 90_000);
    await expect(reading(page, 'levels')).toContainText("from SAP's catalog", { timeout: 90_000 });
    return answer;
  };

  const noOverflow = async (page: Page) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 1000 });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `the page is wider than ${width} px`).toBeLessThanOrEqual(0);
      const cut = await page
        .locator('[data-analysis-answer] [data-facet]')
        .evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.getAttribute('data-facet')));
      expect(cut, `a facet is cut off at ${width} px`).toEqual([]);
    }
  };

  test('serious findings: counted in code a run reaches, by class, in words and as the name of the bar', async ({ page }) => {
    test.setTimeout(240_000);
    await seed(RISKY);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signInThroughForm(page, acct);
    const answer = await open(page);
    await expect(answer.locator('[data-facet="effort"]')).toContainText('How much has to change. A grade, not a percentage.');
    await expect(page.locator('[data-analyze-score-detail]')).toContainText('Clean Core Score of the signed run');

    // Four facts, effort first and its two neighbours after it.
    expect(await answer.locator('[data-facet]').evaluateAll((els) => els.map((el) => el.getAttribute('data-facet')))).toEqual(['effort', 'risk', 'coverage', 'route']);
    const expected = riskReading(signed(RISKY, APP_VERSION).evidence.findings, APP_VERSION);
    expect(expected.classes).toHaveLength(3);
    expect(expected.unreached).toBe(1);
    await expect(answer.locator('[data-facet="risk"]')).toContainText(`${expected.critical} critical, ${expected.high} high`);
    await expect(answer.locator('[data-facet="risk"]')).not.toContainText(/points|of 100|%/);
    const risk = reading(page, 'risk');
    await expect(risk).toContainText(`${expected.serious}`);
    await expect(risk).toContainText(`${expected.critical} Critical, ${expected.high} High`);
    await expect(risk).toContainText('1 in code no run reaches is not counted.');
    for (const c of expected.classes) await expect(risk).toContainText(`${c.count} ${c.label}`);
    // The facet carries no points and no grade.
    await expect(risk).not.toContainText(/points|of 100|%/);
    await expect(page.locator('[data-analyze-moves]')).toContainText(READ_SIDE_BY_SIDE);
    await noOverflow(page);
    await shoot(page, 'risky');

    // The findings list says the same kinds, one fold away. The Management view names the same figure.
    await page.goto(`/project/${acct.projectId}/analyze?view=management`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-u3-opening]')).toContainText(new RegExp(`${expected.serious} serious weak spots?`), { timeout: 90_000 });
  });

  test('none: a calm zero that says what was checked, never "safe"', async ({ page }) => {
    test.setTimeout(240_000);
    await seed(CALM);
    await signInThroughForm(page, acct);
    const answer = await open(page);
    await expect(answer.locator('[data-facet="risk"]')).toContainText('nothing critical or high found');
    await expect(answer.locator('[data-facet="risk"]')).not.toContainText(/safe|no risk/i);
    await expect(answer.locator('[data-facet="coverage"]')).toContainText('everything was read');
    const risk = reading(page, 'risk');
    await expect(risk).toContainText('None in what the engine checks.');
    await expect(risk).not.toContainText(/safe|no risk/i);
    await expect(reading(page, 'coverage')).toContainText('Every construct read was within the engine’s checks.');
    await noOverflow(page);
    await shoot(page, 'calm');
  });

  test('not read in full: places of the statements read, their points, and every missing part by name', async ({ page }) => {
    test.setTimeout(240_000);
    await seed(PARTIAL);
    await signInThroughForm(page, acct);
    const answer = await open(page);
    await expect(answer.locator('[data-facet="coverage"]')).toContainText('6 places could not be read');
    await expect(answer.locator('[data-facet="coverage"]')).toContainText('3 parts of the program were never uploaded.');
    const coverage = reading(page, 'coverage');
    await expect(coverage).toContainText('places not assessed');
    await expect(coverage).toContainText('4 kinds, 20 points off the score.');
    await expect(coverage).toContainText('Not in the upload: ZSHIP_SPLIT_TOP, ZSHIP_SPLIT_F01 and 1 more.');
    await expect(coverage).not.toContainText('%');
    await expect(coverage).toContainText(/\d+ statements were read\./);
    await noOverflow(page);
    await shoot(page, 'partial');
    // Each missing part has its own card under "What could not be read".
    await expect(page.locator('#not-determined')).toContainText('ZSHIP_SPLIT_TOP');
  });

  test('a run of an older engine says what it did not record', async ({ page }) => {
    test.setTimeout(240_000);
    await seed(RISKY, 'v3.0.10');
    await signInThroughForm(page, acct);
    const answer = await open(page);
    await expect(answer.locator('[data-facet="risk"]')).toBeVisible();
    await expect(reading(page, 'risk')).toContainText('Which routines a run reaches was not recorded.');
  });
});

test('the demo draws the same two readings', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/demo/analyze?view=it', { waitUntil: 'domcontentloaded' });
  const answer = page.locator('[data-analysis-answer]');
  await expect(answer).toBeVisible({ timeout: 90_000 });
  expect(await answer.locator('[data-analysis-facet]').evaluateAll((els) => els.map((el) => el.getAttribute('data-analysis-facet')))).toEqual(['Risk', 'Coverage', 'Clean core levels', 'Recommended route']);
  await expect(answer.locator('[data-analysis-facet="Coverage"]').getByRole('img')).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 1000 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `the demo is wider than ${width} px`).toBeLessThanOrEqual(0);
  }
  await shoot(page, 'demo');
});
