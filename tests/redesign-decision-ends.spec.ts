import { test, expect } from './helpers/test';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import { adminGetDoc, adminSetDoc } from './helpers/admin-seed';
import firebaseConfig from '../firebase-config.json';
import { signInViaLanding } from './helpers/sign-in';
import { TERMS_VERSION } from '../lib/constants';

/**
 * ADR-145 (decide in one go), rendered: the Decide page (`/project/[id]/redesign`, was Re-design). Nothing is
 * pre-selected and the one button cannot be clicked to no effect; one choice, one reason where it departs from the
 * indication, one dialog that lists what is recorded, one `decide` command; then the result, which ends for an option
 * that builds nothing. The step model is covered server-free in `redesign-way-on.spec.ts`, the command in
 * `decide-command.spec.ts`.
 *
 * Needs the emulators and a server (`npx playwright test` as in CI).
 */
const firebaseApp = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig);
const clientAuth = getAuth(firebaseApp);
try {
  connectAuthEmulator(clientAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
} catch {
  /* already connected */
}

const PASSWORD = 'DecisionEnds123!';
const unique = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const SOURCE = `REPORT z_decision_ends.
DATA: lt_ekpo TYPE TABLE OF ekpo.
SELECT * FROM ekpo INTO TABLE lt_ekpo.
UPDATE ekpo SET loekz = 'L' WHERE ebeln = '1'.
CALL FUNCTION 'BAPI_PO_CREATE1'.
`;

test.describe('Decide rendered: one choice, one dialog, and a Retire that ends the walk', () => {
  // One owner and one project for both tests, in order: the second reads what the first left.
  test.describe.configure({ mode: 'serial' });
  const OWNER = `${unique('decision-ends')}@cleancore-test.io`;
  const ID = unique('decision-ends');

  test.beforeAll(async () => {
    test.setTimeout(180 * 1000);
    const cred = await createUserWithEmailAndPassword(clientAuth, OWNER, PASSWORD);
    await adminSetDoc('users', cred.user.uid, {
      firstName: 'Decision', lastName: 'Ends', email: OWNER,
      tier: 'pilot', status: 'approved', activatedAt: new Date(),
      termsVersionAccepted: TERMS_VERSION, mfaEnabled: false,
      transformationsUsed: 1, transformationsLimit: 5, createdAt: new Date(),
    });
    await adminSetDoc('projects', ID, {
      name: 'Decision ends', userId: cred.user.uid, createdAt: new Date(), status: 'analyzed',
      legacyCode: SOURCE, s4Deployment: 'private', activeRunId: 'run-1',
    });
    await adminSetDoc(`projects/${ID}/runs`, 'run-1', {
      runId: 'run-1', userId: cred.user.uid, createdAt: '2026-10-01T10:00:00.000Z', cleanCoreScore: 58,
      rulesetVersion: 'rules-v1.0', analyzerVersion: '2.9.0', sapApiCatalogVersion: 'cat-2026-08',
    });
  });

  test('nothing pre-selected, no button without effect; choose Retire with a reason, one click, and the walk ends', async ({ page }) => {
    test.setTimeout(240 * 1000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signInViaLanding(page, OWNER, PASSWORD);
    await page.goto(`/project/${ID}/redesign`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-decide-state="choosing"]')).toBeVisible({ timeout: 90000 });

    // Nothing is chosen: a way is looked at, and the record is empty until the green button.
    await expect(page.locator('[data-decide]')).toHaveAttribute('data-decide-choice', 'none');
    // The costs are a simulation, shown before any figure is entered.
    await expect(page.locator('[data-decide]')).toContainText('Costs are a simulation on typical figures');

    // Retire is not what the evidence points to here, so one sentence is required before the button records anything.
    const record = page.locator('[data-decide-record]');
    await page.locator('[data-u3-way="retire"]').click();
    await expect(page.locator('[data-u3-way="retire"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(record).toBeDisabled();
    await expect(page.locator('[data-decide-pick]')).toContainText('Write one sentence first.', { timeout: 60000 });
    await page.locator('[data-decide-reason] textarea').fill('Nobody has run it since the plant closed; we switch it off.');
    await expect(record).toBeEnabled({ timeout: 60000 });
    expect((await adminGetDoc('projects', ID))?.approvedByArchitect ?? false).toBe(false);

    // One click, no dialog; what was recorded stands where the button was, and what it rests on in the fold.
    await record.click();
    await expect(page.locator('[data-decide-state="decided"][data-decide-result-option="retire"]')).toBeVisible({ timeout: 90000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const picked = page.locator('[data-decide-picked="retire"]');
    await expect(picked).toContainText('Your choice: Retire');
    await expect(picked).toContainText(OWNER);
    await expect(page.locator('[data-decide-kept-reason]')).toContainText('Nobody has run it since the plant closed; we switch it off.');
    await expect(page.locator('[data-decide-record-fold]')).toContainText('The choice is a statement of your account.');
    // Nothing is built: the one way on is to read what it means, in Design.
    await expect(page.locator('[data-decide-closing="retire"]')).toContainText('Nothing is built there.');
    await expect(page.locator('[data-decide-next="design"]')).toBeVisible();
    expect((await adminGetDoc('projects', ID))?.targetArchitecture).toBe('retire');

    // A reload reads the same from the record: nothing here is held in the page.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-decide-state="decided"][data-decide-result-option="retire"]')).toBeVisible({ timeout: 90000 });

    // Taken back in one click: back to choosing, and nothing is chosen.
    await page.locator('[data-decide-withdraw]').click();
    await expect(page.locator('[data-decide-state="choosing"]')).toBeVisible({ timeout: 90000 });
    await expect(page.locator('[data-decide]')).toHaveAttribute('data-decide-choice', 'none');
    expect(((await adminGetDoc('projects', ID))?.decision as { status?: string }).status).toBe('withdrawn');
  });

  test('Rebuild: the route and the business questions come with the decision; a contract that blocks it is said before a click', async ({ page }) => {
    test.setTimeout(240 * 1000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signInViaLanding(page, OWNER, PASSWORD);
    await page.goto(`/project/${ID}/redesign`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-decide-state="choosing"]')).toBeVisible({ timeout: 90000 });
    await page.locator('[data-u3-way="rebuild"]').click();
    await expect(page.locator('[data-decide-route]')).toBeVisible();
    await expect(page.locator('[data-decide-questions]')).toBeVisible();
    // This source writes EKPO directly: its architecture contract carries a blocking limit, so a Rebuild on the
    // contract's route cannot be recorded. The page says so and the button stays closed: no click without effect, and
    // no click the server refuses.
    const record = page.locator('[data-decide-record]');
    await expect(page.locator('[data-decide-pick]')).toContainText('A limit of the architecture contract blocks a rebuild there', { timeout: 60000 });
    await expect(record).toBeDisabled();
    await expect(page.locator('[data-decide-state="choosing"]')).toBeVisible();
  });
});
