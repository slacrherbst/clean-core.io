import { test, expect, type Page } from './helpers/test';
import fs from 'fs';
import path from 'path';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import firebaseConfig from '../firebase-config.json';
import { TERMS_VERSION } from '../lib/constants';
import { adminGetDoc, adminSetCustomClaim, adminSetDoc } from './helpers/admin-seed';
import { signInViaLanding } from './helpers/sign-in';
import { assembleOwnCode, readSourceBytes, type OwnCodeFile } from '../lib/own-code-import';

/**
 * "New project" with your own code, on the page — mockup 2.8 s11 and s14.
 *
 * What only a browser can show: choosing own code writes nothing; the files
 * are checked one by one and named; the counts stand before the run; the trust
 * card is collapsed on every size; the project is written once, on "Start
 * analysis", with the joined source; and Analyze then asks the one question
 * the run still needs.
 */

const firebaseApp = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig);
const clientAuth = getAuth(firebaseApp);
try {
  connectAuthEmulator(clientAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
} catch {
  /* already connected */
}

const ROOT = path.resolve(__dirname, '..');
const PASSWORD = 'OwnCode123!';
const ADMIN = `own-code-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@cleancore-test.io`;
const MAIN = fs.readFileSync(path.join(ROOT, 'public/starter-examples/Z_MM_PO_APPROVAL.abap'), 'utf8');
const NOTIFY = ['FORM notify_approver USING iv_banfn TYPE banfn.', "  WRITE: / 'Notify', iv_banfn.", 'ENDFORM.', ''].join('\n');

function buffer(name: string, text: string, mimeType = 'text/plain') {
  return { name, mimeType, buffer: Buffer.from(text, 'utf8') };
}

/** Firestore writes the page sends — the Write channel of the client SDK. */
function watchWrites(page: Page): string[] {
  const writes: string[] = [];
  page.on('request', (req) => {
    if (/google\.firestore\.v1\.Firestore\/Write/.test(req.url())) writes.push(req.url());
  });
  return writes;
}

test.describe('own code: choose, check, start', () => {
  test.beforeAll(async () => {
    test.setTimeout(180 * 1000);
    const cred = await createUserWithEmailAndPassword(clientAuth, ADMIN, PASSWORD);
    await adminSetCustomClaim(cred.user.uid, { admin: true });
    await adminSetDoc('users', cred.user.uid, {
      firstName: 'Own', lastName: 'Code', email: ADMIN,
      tier: 'pilot', status: 'approved', isAdmin: true, activatedAt: new Date(),
      termsVersionAccepted: TERMS_VERSION, mfaEnabled: false,
      transformationsUsed: 1, transformationsLimit: 5, createdAt: new Date(),
    });
  });

  test('the demo example comes first, the introduction is one fold, the path says Add a program', async ({ page }) => {
    test.setTimeout(240 * 1000);
    await page.setViewportSize({ width: 1440, height: 1200 });
    await signInViaLanding(page, ADMIN, PASSWORD);
    await page.goto('/admin/new-project', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-cc-new-project]')).toBeVisible({ timeout: 60000 });

    // One recommended start, the demo object, on the first row (owner feedback 01.10.2026).
    await page.click('[data-start-choice="example"]');
    const examples = page.locator('[data-new-project-examples] [data-example-kind="example"]');
    await expect(examples.first()).toHaveAttribute('data-example-card', 'Z_MM_PO_APPROVAL');
    await expect(examples.first()).toContainText('Recommended');
    await expect(examples.filter({ hasText: 'Recommended' })).toHaveCount(1);

    // The introduction is a fold, open the first time.
    await expect(page.locator('[data-new-project-intro]')).toHaveAttribute('data-new-project-intro', 'open');
    await expect(page.locator('[data-clean-core-diagram]')).toBeVisible();
    await expect(page.locator('[data-shell-path] [aria-current="page"]').last()).toHaveText('Add a program');
    // The one-line footer of a project step, not the marketing footer.
    await expect(page.locator('footer')).toContainText('Privacy Policy');
    await expect(page.locator('footer')).not.toContainText(/knowledge base/i);
  });

  test('adding own code writes nothing, on either address', async ({ page }) => {
    test.setTimeout(240 * 1000);
    await page.setViewportSize({ width: 1440, height: 1200 });
    await signInViaLanding(page, ADMIN, PASSWORD);
    await page.goto('/admin/new-project', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-cc-new-project]')).toBeVisible({ timeout: 60000 });

    const writes = watchWrites(page);
    // The file is the first way in; the upload address shows the same page.
    const file = page.locator('[data-start-choice="file"]');
    await expect(file).toHaveAttribute('aria-checked', 'true');
    // Left for an example and chosen again: the upload stands in place and takes a file.
    await page.click('[data-start-choice="example"]');
    await expect(page.locator('[data-new-project-examples]')).toBeVisible();
    await expect(page.locator('[data-own-code-input]')).toHaveCount(0);
    await file.click();
    await expect(file).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('[data-new-project-examples]')).toHaveCount(0);
    await page.locator('[data-own-code-input]').setInputFiles([buffer('Z_MM_PO_APPROVAL.abap', MAIN)]);
    await expect(page.locator('[data-own-code-file="Z_MM_PO_APPROVAL.abap"]')).toBeVisible();
    await page.goto('/admin/new-project/upload', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-cc-own-code]')).toBeVisible({ timeout: 60000 });
    await page.locator('[data-own-code-input]').setInputFiles([buffer('Z_MM_PO_APPROVAL.abap', MAIN)]);
    await expect(page.locator('[data-own-code-file]')).toHaveCount(1);
    expect(writes, 'a project was written before "Start analysis"').toEqual([]);
  });

  test('every file is checked and named; the counts stand before the run', async ({ page }) => {
    test.setTimeout(240 * 1000);
    await page.setViewportSize({ width: 1440, height: 1200 });
    await signInViaLanding(page, ADMIN, PASSWORD);
    await page.goto('/admin/new-project/upload', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-cc-own-code]')).toBeVisible({ timeout: 60000 });

    // Collapsed by default (owner decision 30.09.2026), here as on Analyze.
    await expect(page.locator('[data-trust-fold]')).not.toHaveAttribute('open', /.*/);
    await expect(page.locator('[data-trust-fold] [data-trust-claim]').first()).toBeHidden();
    await expect(page.locator('[data-trust-pledge]')).toContainText('Terms §5');

    await page.locator('[data-own-code-input]').setInputFiles([
      buffer('Z_MM_PO_APPROVAL.abap', MAIN),
      buffer('Z_MM_PO_NOTIFY.abap', NOTIFY),
      buffer('approval-process.pdf', '%PDF-1.4', 'application/pdf'),
    ]);
    await expect(page.locator('[data-own-code-file]')).toHaveCount(3);
    await expect(page.locator('[data-own-code-file="approval-process.pdf"]')).toHaveAttribute('data-state', 'error');
    await expect(page.locator('[data-own-code-file="Z_MM_PO_APPROVAL.abap"]')).toHaveAttribute('data-state', 'warning');
    await expect(page.locator('[data-own-code-file="Z_MM_PO_APPROVAL.abap"] [data-own-code-issue="missing-includes"]')).toContainText('Z_MM_PO_LOG');
    await expect(page.locator('[data-own-code-attention]')).toContainText('approval-process.pdf');
    await expect(page.locator('[data-own-code-start]')).toBeDisabled();

    await page.click('[data-own-code-remove="approval-process.pdf"]');
    await expect(page.locator('[data-own-code-file]')).toHaveCount(2);
    await expect(page.locator('[data-own-code-attention]')).toHaveCount(0);

    // The counts are the engine's, over the joined text.
    const files: OwnCodeFile[] = [
      ['Z_MM_PO_APPROVAL.abap', MAIN],
      ['Z_MM_PO_NOTIFY.abap', NOTIFY],
    ].map(([name, text], i) => {
      const { source, issues } = readSourceBytes(name, new TextEncoder().encode(text));
      return { id: `x${i}`, name, bytes: text.length, zip: false, sources: source ? [source] : [], issues };
    });
    const expected = assembleOwnCode(files);
    await expect(page.locator('[data-own-code-figure="lines"]')).toContainText(expected.counts!.lines.toLocaleString('en'));
    await expect(page.locator('[data-own-code-figure="routines"]')).toContainText(String(expected.counts!.routines));
    await expect(page.locator('[data-own-code-missing]')).toContainText('Z_MM_PO_LOG');
    await expect(page.locator('[data-own-code-missing]')).not.toContainText('Z_MM_PO_NOTIFY');
    await expect(page.locator('[data-own-code-name]')).toHaveValue('Z_MM_PO_APPROVAL');

    // How it is paid is a statement, not a choice the reader does not have
    // (owner decision 01.10.2026): the account's own words from lib/run-cost.ts.
    const paid = page.locator('[data-own-code-paid]');
    await expect(paid).toHaveAttribute('data-own-code-paid', 'free');
    await expect(paid.locator('input')).toHaveCount(0);
    await expect(paid.locator('[data-own-code-paid-statement]')).toHaveText('Free. This run uses one of your 5 analyses; 3 left after it.');
    // The other way, an own key, stands in the fold right under the table (3.9.3).
    await expect(page.locator('[data-own-code-settings]')).toHaveAttribute('href', '/settings#own-key');
    await expect(page.locator('[data-own-code-same-source]')).toContainText('The same code again is free');
  });

  test('"Start analysis" writes one project with the joined source, and the workspace signs it', async ({ page }) => {
    test.setTimeout(300 * 1000);
    await page.setViewportSize({ width: 1440, height: 1200 });
    await signInViaLanding(page, ADMIN, PASSWORD);
    await page.goto('/admin/new-project/upload', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-cc-own-code]')).toBeVisible({ timeout: 60000 });

    await page.locator('[data-own-code-input]').setInputFiles([
      buffer('Z_MM_PO_APPROVAL.abap', MAIN),
      buffer('Z_MM_PO_NOTIFY.abap', NOTIFY),
    ]);
    await page.fill('[data-own-code-name]', 'Emergency purchase approval');
    // The example carries no personal-data shapes; if it ever does, the box is ticked like a reader would.
    const ack = page.locator('[data-personal-data-hints] input[type="checkbox"]');
    if (await ack.count()) await ack.check();
    await expect(page.locator('[data-own-code-start]')).toBeEnabled({ timeout: 30000 });
    const writes = watchWrites(page);
    await page.click('[data-own-code-start]');

    // The project's entry first, with the first look — Analyze in the Business
    // view since AB-2 (ADR-109), never the score page (owner 02.10.2026) — and
    // it signs the engine's reading at once (ADR-072).
    await page.waitForURL(/\/project\/[^/?]+\/analyze\?first=1/, { timeout: 90000 });
    expect(page.url()).not.toContain('view=it');
    const projectId = new URL(page.url()).pathname.split('/')[2];
    await expect(page.locator('[data-around-the-map]')).toBeVisible({ timeout: 60000 });
    await expect(page.locator('[data-workspace-process="ready"] [data-process-map]')).toBeVisible({ timeout: 120000 });

    // The control for the test above: the watcher does see the one write.
    expect(writes.length, 'the write watcher saw nothing — the "writes nothing" check would be vacuous').toBeGreaterThan(0);
    const stored = await adminGetDoc('projects', projectId);
    expect(stored?.name).toBe('Emergency purchase approval');
    expect(stored?.legacyCode).toContain('*>>> Clean-Core.io: include Z_MM_PO_NOTIFY · Z_MM_PO_NOTIFY.abap');
    expect(stored?.legacyCode).toContain('INCLUDE z_mm_po_log.');
    expect(stored?.fromExample).toBeUndefined();
    // Signed by the start, over the file the reader uploaded.
    expect(typeof stored?.activeRunId, 'the start signed no run').toBe('string');
    expect(stored?.auditMetadata?.inputFingerprint?.fileName).toBe('Z_MM_PO_APPROVAL.abap');
  });

  test('on a phone the page fits and the trust card is still one click away', async ({ page }) => {
    test.setTimeout(240 * 1000);
    await page.setViewportSize({ width: 390, height: 844 });
    await signInViaLanding(page, ADMIN, PASSWORD);
    await page.goto('/admin/new-project/upload', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-cc-own-code]')).toBeVisible({ timeout: 60000 });
    await page.locator('[data-own-code-input]').setInputFiles([buffer('Z_MM_PO_APPROVAL.abap', MAIN)]);
    await expect(page.locator('[data-own-code-file]')).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, 'the page scrolls sideways at 390 px').toBeLessThanOrEqual(0);
    await expect(page.locator('[data-trust-fold]')).not.toHaveAttribute('open', /.*/);
    await page.click('[data-trust-fold] > summary');
    await expect(page.locator('[data-trust-fold] [data-trust-claim]').first()).toBeVisible();
  });
});

test.describe('own code: after the run, the workspace', () => {
  const EMAIL = `own-code-ws-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@cleancore-test.io`;

  test.beforeAll(async () => {
    test.setTimeout(180 * 1000);
    const cred = await createUserWithEmailAndPassword(clientAuth, EMAIL, PASSWORD);
    await adminSetCustomClaim(cred.user.uid, { admin: true });
    await adminSetDoc('users', cred.user.uid, {
      firstName: 'Own', lastName: 'Workspace', email: EMAIL,
      tier: 'pilot', status: 'approved', isAdmin: true, activatedAt: new Date(),
      termsVersionAccepted: TERMS_VERSION, mfaEnabled: false,
      transformationsUsed: 0, transformationsLimit: 5, createdAt: new Date(),
      // No model on any machine: the run is the deterministic one, signed.
      modelStages: { analyze: false, naming: false, statements: false },
    });
  });

  test('the start signs the run in the workspace, without a visit to Analyze', async ({ page }) => {
    test.setTimeout(360 * 1000);
    await page.setViewportSize({ width: 1440, height: 1200 });
    await signInViaLanding(page, EMAIL, PASSWORD);
    await page.goto('/admin/new-project/upload', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-cc-own-code]')).toBeVisible({ timeout: 60000 });
    await page.locator('[data-own-code-input]').setInputFiles([
      buffer('Z_MM_PO_APPROVAL.abap', MAIN),
      buffer('Z_MM_PO_NOTIFY.abap', NOTIFY),
    ]);
    const ack = page.locator('[data-personal-data-hints] input[type="checkbox"]');
    if (await ack.count()) await ack.check();
    await expect(page.locator('[data-own-code-start]')).toBeEnabled({ timeout: 30000 });
    // Said before the click, in the consent texts `startRun.*` (legal review
    // 06.11.2026): that the run is free, and that no model is called.
    const notice = page.locator('[data-own-code-cost]');
    await expect(notice).toHaveText('Calls no AI model. Your code does not leave the platform. Free. This run uses one of your 5 analyses; 4 left after it.');
    const gemini: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/gemini')) gemini.push(req.url());
    });
    await page.click('[data-own-code-start]');

    await page.waitForURL(/\/project\/[^/?]+\/analyze\?first=1/, { timeout: 90000 });
    expect(page.url()).not.toContain('view=it');
    const projectId = new URL(page.url()).pathname.split('/')[2];
    await expect(page.locator('[data-analyze-business="ready"]')).toBeVisible({ timeout: 60000 });
    await expect(page.locator('[data-workspace-process="ready"] [data-process-map]')).toBeVisible({ timeout: 120000 });
    const stored = await adminGetDoc('projects', projectId);
    expect(typeof stored?.activeRunId, 'the workspace drew a map before a run was signed').toBe('string');
    expect(gemini, 'the start called the model').toEqual([]);
  });
});
