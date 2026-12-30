import { test, expect, type Page } from './helpers/test';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import firebaseConfig from '../firebase-config.json';
import { TERMS_VERSION } from '../lib/constants';
import { adminSetDoc } from './helpers/admin-seed';
import { signInViaLanding } from './helpers/sign-in';
import { sha256Hex } from '../lib/artefact-digest';
import { WORKSPACE_MESSAGES } from '../lib/workspace-messages';

/** The key an earlier build of AB-14b wrote for the "Figures" switch; nothing writes it since 15.11.2026. */
const OLD_FIGURES_KEY = 'cc.workspace.figures';

/**
 * Home page v2, part 2 (AB-14b) — rendered, on a seeded account with 30 projects. Needs the emulators and a server;
 * run with `playwright.config.ts` on a production build (`NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` set for the build).
 * The pure and source half is `tests/home-rows.spec.ts`.
 *
 *   1. Every one of the 30 is reachable (QA `c559b61a9b31`: the list read the newest 25), and search finds the oldest.
 *   2. The rows reach the browser without source code.
 *   3. Five named columns, where each program stands, dates as "6 Nov 2026".
 *   4. Counts from three programs on, status and level filters from ten on, over all of them.
 *   5. "Need attention" only with a reason (code changed or not analyzed), said on the row; the opening card names two.
 *   6. A run from a row only through the confirmation dialog with its cost and model; Cancel starts nothing.
 *   7. The "Figures" switch, for this page view only: nothing stored, off again after a reload (owner, 15.11.2026).
 *   8. Sharing: the fold "Shared with me" holds a shared project.
 */

const STAMP = Date.now();
const OWNER_EMAIL = `home-list-${STAMP}@cleancore-test.io`;
const CALM_EMAIL = `home-calm-${STAMP}@cleancore-test.io`;
const OTHER_EMAIL = `home-other-${STAMP}@cleancore-test.io`;
const SIGN_IN = `spec-${process.pid}-${Math.random().toString(36).slice(2)}-Aa1!`;
const COUNT = 30;

const PROGRAM = (n: number) =>
  [`REPORT z_home_${n}.`, 'DATA: ls_order TYPE vbak.', 'SELECT SINGLE * FROM vbak INTO ls_order WHERE vbeln = p_vbeln.', "WRITE: / 'Order'."].join('\n');

let ownerUid = '';
let calmUid = '';
let otherUid = '';
const app = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig);

test.describe.configure({ mode: 'serial' });

async function createAccount(email: string): Promise<string> {
  const auth = getAuth(app);
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  } catch {
    /* already connected */
  }
  return (await createUserWithEmailAndPassword(auth, email, SIGN_IN)).user.uid;
}

/** A project with a signed run of its source on record — or, with `changed`, a source that moved since. */
function analysed(uid: string, n: number, changed = false) {
  const source = PROGRAM(n);
  return {
    name: `Home program ${String(n).padStart(2, '0')}`,
    status: 'analyzed',
    userId: uid,
    legacyCode: changed ? `${source}\n* changed` : source,
    activeRunId: `run-home-${STAMP}-${n}`,
    auditMetadata: { inputFingerprint: { sha256: sha256Hex(source), lineCount: 4, fileName: `Z_HOME_${n}.abap` } },
    createdAt: new Date(Date.UTC(2026, 9, 1 + n)),
    updatedAt: new Date(Date.UTC(2026, 9, 1 + n)),
  };
}

function staged(uid: string, n: number) {
  return {
    name: `Home program ${String(n).padStart(2, '0')}`,
    status: 'uploaded',
    userId: uid,
    legacyCode: PROGRAM(n),
    createdAt: new Date(Date.UTC(2026, 9, 1 + n)),
  };
}

async function open(page: Page, email: string) {
  // 3.3.0 (ADR-123): My workspace opens on tiles; this spec holds the home list of 3.2.0, which is its list mode,
  // remembered by the browser (`lib/workspace-prefs.ts`). The spec opens it there.
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('cc.workspace.mode', 'list');
    } catch {
      /* storage refused: the tiles stand */
    }
  });
  await page.setViewportSize({ width: 1440, height: 1400 });
  await signInViaLanding(page, email, SIGN_IN);
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-cc-workspace] [data-ws-list]', { timeout: 60000 });
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
}

test.beforeAll(async () => {
  test.setTimeout(240 * 1000);
  ownerUid = await createAccount(OWNER_EMAIL);
  calmUid = await createAccount(CALM_EMAIL);
  otherUid = await createAccount(OTHER_EMAIL);
  const profile = {
    lastName: 'Home', tier: 'pilot', status: 'approved', activatedAt: new Date(), transformationsUsed: 2,
    transformationsLimit: 5, termsVersionAccepted: TERMS_VERSION, mfaEnabled: false, createdAt: new Date(),
  };
  await adminSetDoc('users', ownerUid, { ...profile, firstName: 'Mara', email: OWNER_EMAIL, isAdmin: false });
  await adminSetDoc('users', calmUid, { ...profile, firstName: 'Calm', email: CALM_EMAIL, isAdmin: false });
  await adminSetDoc('users', otherUid, { ...profile, firstName: 'Other', email: OTHER_EMAIL, isAdmin: false });
  // 30 own projects: every third analysed, four of those with code changed since, the rest staged.
  for (let n = 1; n <= COUNT; n++) {
    const data = n % 3 === 0 ? analysed(ownerUid, n, n >= 18) : staged(ownerUid, n);
    await adminSetDoc('projects', `home-${STAMP}-${n}`, data);
  }
  // One project the other account shares with the owner to read.
  await adminSetDoc('projects', `home-shared-${STAMP}`, { ...analysed(otherUid, 99), name: 'Shared pick list', readers: [ownerUid] });
  // An account whose projects have no reason for attention.
  for (let n = 1; n <= 2; n++) await adminSetDoc('projects', `home-calm-${STAMP}-${n}`, analysed(calmUid, n));
});

test('every one of the 30 projects is reachable, and search finds the oldest', async ({ page }) => {
  test.setTimeout(180 * 1000);
  const answers: string[] = [];
  page.on('response', async (res) => {
    if (res.url().includes('/api/workspace-rows')) answers.push(await res.text().catch(() => ''));
  });
  await open(page, OWNER_EMAIL);
  await expect(page.locator('[data-kpi="all"] strong')).toHaveText(String(COUNT));
  // The first ten, said as such, and the rest one press away.
  const mine = page.locator('[data-ws-list] [data-workspace-card] [data-workspace-open]');
  await expect(mine).toHaveCount(10);
  await expect(page.locator('[data-workspace-showing]')).toContainText(String(COUNT));
  await page.locator('[data-workspace-show-all]').click();
  await expect(mine).toHaveCount(COUNT);
  // The rows carry no source code.
  expect(answers.length).toBeGreaterThan(0);
  for (const body of answers) {
    expect(body).not.toContain('REPORT z_home_');
    expect(body).not.toContain('legacyCode');
  }
  // The oldest project, beyond the newest 25, found by search.
  await page.locator('[data-ws-search]').fill('Home program 01');
  await expect(mine).toHaveCount(1);
  await expect(mine.first()).toHaveText('Home program 01');
});

test('five named columns, where each program stands, and dates as "6 Nov 2026"', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await open(page, OWNER_EMAIL);
  // Read as written; the row menu's column has a label for screen readers only.
  const heads = await page.locator('[data-ws-list] [role="columnheader"]:not(:has(> .sr-only))').allTextContents();
  expect(heads.map((h) => h.trim())).toEqual(['Program', 'Clean core', 'Decision', 'Where it stands', 'Last change']);
  await page.locator('[data-workspace-show-all]').click();
  const rows = page.locator('[data-ws-list] [data-workspace-card]');
  await expect(rows).toHaveCount(COUNT);
  for (const row of await rows.all()) await expect(row).toContainText(/Not analyzed yet|Code changed since the analysis|Analyzed, signed/);
  const dates = await page.locator('[data-ws-list] [data-workspace-card] [data-h="Last change"]').allInnerTexts();
  expect(dates).toHaveLength(COUNT);
  for (const date of dates) expect(date.trim()).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
  // Owner decision 22.11.2026: the row's next step is the card's own. An analysed project with nothing changed reads
  // "Re-design this program" here as on its card, never "Nothing open", and leads to the decision (3.5.6).
  const unchanged = page.locator(`[data-workspace-card="home-${STAMP}-15"]`);
  await expect(unchanged.locator('[data-tile-action]')).toHaveText('Re-design this program');
  await expect(unchanged.locator('[data-tile-action]')).toHaveAttribute('href', /\/redesign#decide$/);
  // Every row offers one next step.
  await expect(page.locator('[data-ws-list] [data-workspace-card] [data-tile-action]')).toHaveCount(COUNT);
  // The head is the same in both modes: the next analysis starts from "Analyze another Z program".
  await expect(page.locator('[data-ws-analyse-another]')).toBeVisible();
});

test('the counts and filters run over every project, and each row says why it needs attention', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await open(page, OWNER_EMAIL);
  // Twenty-five have a reason: the twenty staged projects, and the analysed 18, 21, 24, 27 and 30 whose code changed.
  await expect(page.locator('[data-kpi="attention"] strong')).toHaveText('25');
  await page.locator('[data-kpi="attention"]').click();
  await expect(page.locator('[data-kpi="attention"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-workspace-show-all]').click();
  const rows = page.locator('[data-ws-list] [data-workspace-card]');
  await expect(rows).toHaveCount(25);
  // Owner decision 22.11.2026: the reason is the card's own, code changed or not analyzed yet.
  for (const row of await rows.all()) await expect(row).toContainText(/Code changed since the analysis|Not analyzed yet/);
  await expect(page.locator(`[data-workspace-card="home-${STAMP}-30"]`)).toContainText('Code changed since the analysis');
  await expect(page.locator(`[data-workspace-card="home-${STAMP}-29"]`)).toContainText('Not analyzed yet');
  // The opening card names two of them with their reason, the newest first, and the way on.
  await expect(page.locator('[data-ws-also-go]')).toHaveCount(2);
  await expect(page.locator('[data-ws-also-go]').first()).toHaveText('Home program 30');
  await expect(page.locator('[data-ws-continue]')).toContainText('code changed, analyze again');
  await expect(page.locator('[data-ws-continue]')).toContainText('not analyzed yet');
  // The Status filter runs over every project too.
  await page.locator('[data-kpi="attention"]').click();
  await page.locator('[data-home-filter="status"]').selectOption('notrun');
  await page.locator('[data-workspace-show-all]').click();
  await expect(rows).toHaveCount(20);
});

test('a run from a row asks first, with cost and model; Cancel starts nothing', async ({ page }) => {
  test.setTimeout(180 * 1000);
  let runs = 0;
  await page.route('**/api/runs/create', (route) => {
    runs++;
    return route.abort();
  });
  await open(page, OWNER_EMAIL);
  await page.locator('[data-ws-list] [data-home-next-run]').first().click();
  const dialog = page.locator('[data-cc-message-box]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-cc-run-cost-quota]')).not.toBeEmpty();
  await expect(dialog.locator('[data-cc-run-cost-model]')).not.toBeEmpty();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(runs).toBe(0);
});

test('the "Figures" switch shows the figures for this page view and stores nothing', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await open(page, OWNER_EMAIL);
  await expect(page.locator('[data-workspace-card-facts]')).toHaveCount(0);
  await page.locator('[data-home-figures]').click();
  await expect(page.locator('[data-workspace-card-facts]').first()).toBeVisible();
  // Owner decision 15.11.2026: not remembered in the browser (privacy policy 1.3 does not name it).
  expect(await page.evaluate((k) => window.localStorage.getItem(k), OLD_FIGURES_KEY)).toBeNull();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-ws-list]', { timeout: 60000 });
  await expect(page.locator('[data-home-figures]')).toHaveAttribute('aria-checked', 'false');
});

test('Shared with me is a fold of its own under Sharing, read only', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await open(page, OWNER_EMAIL);
  const fold = page.locator('[data-workspace-shared-with-you]');
  await fold.locator('summary').first().click();
  const row = fold.locator(`[data-workspace-shared-row="home-shared-${STAMP}"]`);
  await expect(row).toBeVisible();
  await expect(row).toContainText('Shared pick list');
  await expect(fold).toContainText(WORKSPACE_MESSAGES['homeList.sharedNote']);
});

test('an account without a reason for attention hears of none, and finds the demo and the examples', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await open(page, CALM_EMAIL);
  await expect(page.locator('[data-ws-list] [data-workspace-card]')).toHaveCount(2);
  await expect(page.locator('[data-ws-also-go]')).toHaveCount(0);
  await expect(page.locator('[data-ws-tiles], [data-ws-list]')).not.toContainText(/Not analyzed yet|Code changed/);
  // Below three programs there are no counts and no search, below ten no status filter.
  await expect(page.locator('[data-kpi], [data-ws-search], [data-home-filter]')).toHaveCount(0);
  await expect(page.locator('[data-home-door="demo"]')).toHaveAttribute('href', '/demo/workspace');
  await expect(page.locator('[data-ws-analyse-another]')).toHaveAttribute('href', '/admin/new-project');
});
