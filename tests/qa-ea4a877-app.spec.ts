import { test, expect } from './helpers/test';
import fs from 'node:fs';
import path from 'node:path';
import { build, type Plugin } from 'esbuild';
import type { Page } from '@playwright/test';
import { readAccountInvitations, type AccountInvitationStore } from '../lib/account-invitations';
import { projectAuthorship } from '../lib/audit-pack-build';
import { sha256Hex } from '../lib/artefact-digest';
import { deliveryFactsOf, ruleFactsFromSource, ruleTestInputOf, scoreFactsOf, testFactsOf } from '../lib/delivery-facts';
import { finishDeliveryPackage } from '../lib/delivery-package';
import { readDesignAgainstPackage } from '../lib/design-package-gap';
import { deriveEngineCasesOf } from '../lib/engine-case-provenance';
import { engineVersionOfProject } from '../lib/run-engine-version';
import type { HandoverProject } from '../lib/handover';
import { workflowSteps } from '../lib/workflow-steps';
import { returnRateLimitSlot } from '../lib/rate-limit';
import { claimLinkFetch } from '../lib/survey/link-fetch';
import { recordAnswer, writeWhileAccountExists } from '../lib/survey/store';
import { isTestRunReceipt, reasonsWithoutVerdict, testRunSubject, TEST_RUN_RECEIPT_VERSION, type TestRunReceipt } from '../lib/test-receipt';

/**
 * What the QA review of release 3.9.0 (ea4a877) confirmed in the routes, the delivery package and the hooks. Server-free.
 */
const root = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');

/** Documents by path, with the parts of the Admin SDK the modules use; `log` holds the order of reads and writes. */
function store(docs: Record<string, Record<string, unknown>>) {
  const log: string[] = [];
  const ref = (p: string) => ({ path: p });
  const tx = {
    get: async (r: unknown) => {
      const p = (r as { path: string }).path;
      log.push(`get ${p}`);
      return { exists: p in docs, data: () => docs[p] };
    },
    set: (r: unknown, data: Record<string, unknown>) => { const p = (r as { path: string }).path; log.push(`set ${p}`); docs[p] = { ...docs[p], ...data }; },
    update: (r: unknown, data: Record<string, unknown>) => { const p = (r as { path: string }).path; log.push(`update ${p}`); docs[p] = { ...docs[p], ...data }; },
  };
  return {
    docs,
    log,
    collection: (name: string) => ({ doc: (id: string) => ref(`${name}/${id}`) }),
    runTransaction: async <T>(fn: (t: typeof tx) => Promise<T>): Promise<T> => fn(tx),
  };
}

test('cddcd2a741f0: the retired keys of the packs reach the deploy step as one value, whatever separates them', () => {
  const deploy = read('.github/workflows/deploy.yml');
  expect(deploy).toContain('            AUDIT_SIGNING_KEY_RETIRED=${{ steps.kv-escape.outputs.retired_hmac_keys }}\n');
  expect(deploy).toContain(`retired_hmac="$(printf '%s' "$RETIRED_HMAC_KEYS" | tr -d '\\r' | tr '\\n' ',' | sed 's/,/\\\\,/g')"`);
  expect(deploy).toContain('echo "::add-mask::$retired_hmac"');
  // Every secret that may hold a list goes through the escape step.
  expect(deploy).not.toMatch(/^\s+\w*RETIRED=\$\{\{ secrets\./m);
});

test.describe('32c0867ed66f: a call the provider was never asked costs the account nothing', () => {
  test('one counted request is taken out of the window, the ones beside it stay', async () => {
    const before = process.env.RATE_LIMIT_PEPPER;
    process.env.RATE_LIMIT_PEPPER = 'spec';
    try {
      const s = store({});
      let id = '';
      const db = { ...s, collection: (name: string) => ({ doc: (d: string) => { id = `${name}/${d}`; return { path: id }; } }) };
      const open = async () => ({ db });
      await returnRateLimitSlot('k', 5, open);
      expect(s.docs, 'nothing is created for a window that is gone').toEqual({});
      s.docs[id] = { timestamps: [3, 5, 5, 9], expiresAt: 'e' };
      await returnRateLimitSlot('k', 5, open);
      expect(s.docs[id]).toEqual({ timestamps: [3, 5, 9], expiresAt: 'e' });
      await returnRateLimitSlot('k', 4, open);
      expect(s.docs[id].timestamps).toEqual([3, 5, 9]);
    } finally {
      if (before === undefined) delete process.env.RATE_LIMIT_PEPPER;
      else process.env.RATE_LIMIT_PEPPER = before;
    }
  });

  test('the route gives the share back wherever the budget or the lease refuses the call', () => {
    const route = read('app/api/gemini/route.ts');
    const first = route.slice(route.indexOf('let platformDay: string | null = null;'), route.indexOf('if (lease) {', route.indexOf('let platformDay: string | null = null;')));
    expect(first).toMatch(/catch \(budgetErr: unknown\) \{[\s\S]*?await giveShareBack\(shareAt\);\s+return NextResponse/);
    expect(first).toMatch(/if \(!platformDay\) \{\s+await giveShareBack\(shareAt\);\s+return NextResponse/);
    expect(route).toMatch(/const giveBack = async \(\) => \{\s+if \(!platformDay\) return;\s+await giveShareBack\(shareAt\);/);
    const further = route.slice(route.indexOf('const fallbackCounted = async'), route.indexOf('const attemptCounter ='));
    expect(further).toMatch(/\.ok\) return true;[\s\S]*await giveShareBack\(countedAt\);\s+return false;/);
  });
});

test.describe('22beaf445df0: the account-wide invitation list is bounded, and says when it is not whole', () => {
  const invitation = (projectId: string) => ({ projectId, email: `${projectId}@example.org`, status: 'pending', invitedAt: '', expiresAt: '2999-01-01T00:00:00Z' });
  function owner(count: number) {
    const ids = Array.from({ length: count }, (_, i) => `p${i}`);
    let read = 0;
    const query = (from: number, limit: number): any => ({
      limit: (n: number) => query(from, n),
      startAfter: (d: { id: string }) => query(ids.indexOf(d.id) + 1, limit),
      get: async () => ({ docs: ids.slice(from, from + limit).map((id) => ({ id, data: () => ({ name: id }) })) }),
    });
    const db = {
      collection: () => ({
        where: () => query(0, Infinity),
        doc: (id: string) => ({ collection: () => ({ get: async () => { read += 1; return { docs: [{ id: `i-${id}`, data: () => invitation(id) }] }; } }) }),
      }),
    } as unknown as AccountInvitationStore;
    return { db, reads: () => read };
  }

  test('every project is read up to the bound; past it the answer says it is not complete', async () => {
    for (const [count, open, complete] of [[0, 0, true], [3, 3, true], [4, 4, true], [6, 6, true], [7, 6, false]] as const) {
      const o = owner(count);
      const answer = await readAccountInvitations(o.db, 'u', { perPage: 2, pages: 3 });
      expect([answer.open.length, answer.complete], `${count} projects`).toEqual([open, complete]);
      expect(o.reads()).toBe(open);
    }
  });

  test('the route answers with it, and the list shows it even when it is empty', () => {
    expect(read('app/api/invitations/route.ts')).toContain('NextResponse.json(await readAccountInvitations(db, decodedToken.uid))');
    const list = read('components/workspace/OpenInvitations.tsx');
    expect(list).toContain('if (entries.length === 0 && !emptyText && complete) return null;');
    expect(list).toMatch(/\{complete \? null : \([\s\S]{0,160}wt\('invites\.partial'\)/);
  });
});

test('5ee8ebb899cd: a mail route answers "recorded" only from the delivery record', () => {
  for (const name of ['send-approval-email', 'send-tenant-approval-email', 'send-tenant-revoke-email']) {
    const src = read(`app/api/${name}/route.ts`);
    expect(src, name).toContain('let recorded = false;');
    expect(src.match(/recorded = (?!false)/g), name).toHaveLength(1);
    expect(src, name).toContain('recorded = await recordEmailSent(');
  }
});

test.describe('daffc0a417c8: a survey answer is written in one transaction with the account it belongs to', () => {
  const answer = { campaign: 'c', uid: 'u', questionId: 'q', value: 'a', stamp: 1 };

  test('the profile is read in the transaction of the write; without it nothing is written', async () => {
    const live = store({ 'users/u': { status: 'approved' } });
    const ref = live.collection('survey_responses').doc('c__u');
    expect(await writeWhileAccountExists(live, 'u', ref, (target) => recordAnswer(target, answer))).toBe(true);
    expect(live.log).toEqual(['get users/u', 'set survey_responses/c__u']);
    for (const docs of [{}, { 'users/u': { status: 'deleted' } }] as Array<Record<string, Record<string, unknown>>>) {
      const gone = store(docs);
      expect(await writeWhileAccountExists(gone, 'u', ref, (target) => recordAnswer(target, answer))).toBe(false);
      expect(gone.log).toEqual(['get users/u']);
    }
  });

  test('the opened link is not stamped for an account that is gone', async () => {
    const gone = store({});
    const ref = gone.collection('survey_responses').doc('c__u');
    expect(await claimLinkFetch(gone, ref, { campaign: 'c', uid: 'u', stamp: 1 }, gone.collection('users').doc('u'))).toEqual({ claimed: false, previous: undefined });
    expect(gone.docs).toEqual({});
  });

  test('the route writes no other way, and the erasure sweeps the answers again after the profile', () => {
    const route = read('app/api/survey/vote/route.ts');
    expect(route).not.toContain('ref.set(');
    expect(route.match(/const written = await writeWhileAccountExists\(/g)).toHaveLength(2);
    expect(route.match(/if \(!written\) return gone\(\);/g)).toHaveLength(2);
    const erasure = read('lib/firebase-admin.ts');
    const profile = erasure.indexOf("batch.delete(db.collection('users').doc(uid));");
    expect(profile).toBeGreaterThan(-1);
    expect(erasure.indexOf("deleteCollectionByUid('survey_responses', 'uid')", profile)).toBeGreaterThan(profile);
  });
});

test('465e6aefe351: a documentation text nobody recorded an author of is not given to a language model', () => {
  const row = (documentation: string) => projectAuthorship({ documentation }).find((r) => r.part === 'Process documentation')?.writtenBy;
  for (const text of ['Our own handbook text.', '{"title":"Notes"}', '[]']) expect(row(text), text).toMatch(/^Not recorded: /);
  // The blueprint of the versions before 3.0.5 was a model's answer.
  expect(row(JSON.stringify({ l1_domain: { name: 'Finance' }, l3_flow: [] }))).toBe('Language model: provider and model not recorded');
});

test.describe('48369b621d24: why a case has no verdict is read from the receipt', () => {
  const SOURCE = ['REPORT zq.', 'PARAMETERS p_amount TYPE p LENGTH 8 DECIMALS 2.', 'START-OF-SELECTION.', '  IF p_amount > 100.', '    MESSAGE e001(zq).', '    RETURN.', '  ENDIF.', '  WRITE p_amount.'].join('\n');
  const base = {
    activeRunId: 'run-1', legacyCode: SOURCE, generatedCode: '[]', testSuite: { code: 'x' }, inputFingerprint: { sha256: sha256Hex(SOURCE) },
    analyzerVersion: 'v3.9.0', auditMetadata: { inputFingerprint: { sha256: sha256Hex(SOURCE) }, modelCard: { engineVersion: 'v3.9.0' } },
  };
  type P = Parameters<typeof testFactsOf>[0];
  const cases = deriveEngineCasesOf(SOURCE, engineVersionOfProject(base as unknown as Parameters<typeof engineVersionOfProject>[0]))!.cases as unknown as Array<Record<string, unknown>>;
  const id = String(cases[0].id);
  const projectWith = (withoutVerdict?: TestRunReceipt['withoutVerdict']) => {
    const project = { ...base, testCases: cases.map((c) => ({ ...c, status: 'Skipped', message: 'approved by the auditor' })) };
    const receipt: TestRunReceipt = {
      v: TEST_RUN_RECEIPT_VERSION, ...testRunSubject(project), environment: 'mock', scope: { selected: null, cases: cases.length }, stubs: [],
      executedAt: '2026-12-30T00:00:00.000Z', executedBy: 'u', exitCode: 0, verdicts: cases.map((c) => ({ id: String(c.id), status: 'Skipped' as const })),
      ...(withoutVerdict ? { withoutVerdict } : {}),
    };
    expect(isTestRunReceipt(receipt)).toBe(true);
    return { ...project, testRunReceipt: receipt } as unknown as P;
  };

  test('the stored message of a case is never printed as what the run said', () => {
    const recorded = projectWith([{ id, reason: 'the generated test skipped it' }]);
    const said = testFactsOf(recorded, []).detail.join('\n');
    expect(said).toContain(`${id} has no verdict from the run: the generated test skipped it.`);
    expect(said).not.toContain('auditor');
    expect(ruleTestInputOf(recorded).notRun).toEqual({ [id]: 'the generated test skipped it' });
    // A receipt written before carries none: said so.
    const older = testFactsOf(projectWith(), []).detail.join('\n');
    expect(older).toContain(`${id} has no verdict from the run: no reason is recorded with the run.`);
    expect(older).not.toContain('auditor');
  });

  test('the run writes one line per case without a verdict onto its receipt', () => {
    expect(reasonsWithoutVerdict([
      { id: 'A', status: 'Passed', message: 'ok' }, { id: 'B', status: 'Skipped', message: ' not\n applicable ' }, { id: 'B', status: 'Skipped', message: 'second' },
      { id: 'C', status: 'Not run', message: '' }, { id: 'D', status: 'Failed', message: 'no' }, { id: 'E', status: 'Not run', message: 'x'.repeat(400) },
    ])).toEqual([{ id: 'B', reason: 'not applicable' }, { id: 'E', reason: 'x'.repeat(300) }]);
    const route = read('app/api/run-tests/route.ts');
    expect(route).toContain('const withoutVerdict = reasonsWithoutVerdict(executedCases);');
    expect(route).toContain('...(withoutVerdict.length > 0 ? { withoutVerdict } : {}),');
    expect(isTestRunReceipt({ ...(projectWith() as unknown as { testRunReceipt: object }).testRunReceipt, withoutVerdict: [{ id: 1 }] })).toBe(false);
  });
});

test('6e9171ff7164: the Program row names the object type with or without a line count', () => {
  const project = { id: 'p', name: 'P', userId: 'u', legacyCode: 'REPORT z.' } as unknown as HandoverProject;
  const facts = deliveryFactsOf(project, {
    phases: workflowSteps(project), rules: ruleFactsFromSource('REPORT z.'), score: scoreFactsOf(project, null),
    generatedAt: '2026-12-30T00:00:00.000Z', appVersion: 'v3.9.0', documentationFromEngine: true, referenceSection: '',
  });
  const programRow = (source: object) =>
    finishDeliveryPackage({ entries: [], facts: { ...facts, source: { ...facts.source, ...source } }, layout: 'package' })
      .files.find((x) => x.path === 'STATUS.md')!.content.split('\n').find((l) => l.startsWith('| Program |'));
  expect(programRow({ fileName: 'z.abap', lines: null, objectType: 'Report' })).toBe('| Program | `z.abap` (Report) |');
  expect(programRow({ fileName: 'z.abap', lines: 1200, objectType: 'Report' })).toBe('| Program | `z.abap` (1,200 lines, Report) |');
  expect(programRow({ fileName: 'z.abap', lines: 3, objectType: null })).toBe('| Program | `z.abap` (3 lines) |');
  expect(programRow({ fileName: 'z.abap', lines: null, objectType: null })).toBe('| Program | `z.abap` |');
});

test('551d534ec1ce: a posting promised through a released API needs a statement that posts through one', () => {
  const design = (purpose: string) => JSON.stringify({
    architectureOverview: { approachDescription: 'A RAP business object.', nodeFramework: 'SAP RAP (RESTful Application Programming)', runtimePlatform: 'SAP S/4HANA Core (Developer Extensibility)' },
    nodeAppBlueprint: { projectStructure: [], apiEndpoints: [] }, cloudServices: [{ name: 'Posting', purpose }],
  });
  const files = (body: string) => [
    { path: 'src/zbp_x.clas.abap', content: `CLASS lsc DEFINITION INHERITING FROM cl_abap_behavior_saver.\nENDCLASS.\nCLASS lsc IMPLEMENTATION.\n  METHOD save_modified.\n    mo_access->write( ).\n  ENDMETHOD.\nENDCLASS.\n` },
    { path: 'src/zcl_x_access.clas.abap', content: `CLASS zcl_x_access IMPLEMENTATION.\n  METHOD write.\n${body}\n  ENDMETHOD.\nENDCLASS.\n` },
  ];
  const saving = (purpose: string, body: string) => readDesignAgainstPackage(design(purpose), files(body), 'REPORT z.')!.gaps.filter((g) => g.key === 'saving');
  const PROMISE = 'The notice is updated through a released API.';
  const TABLE = '    " MODIFY ENTITIES OF I_MaintNotificationTP\n    UPDATE znotice SET status = 1.';
  expect(saving(PROMISE, TABLE)).toEqual([{ key: 'saving', design: `"${PROMISE}"`, delivered: expect.stringContaining('no MODIFY ENTITIES on an SAP business object') }]);
  expect(saving('The order is created with I_SalesOrderTP.', TABLE)).toHaveLength(1);
  for (const wired of ['    MODIFY ENTITIES OF i_maintnotificationtp ENTITY x UPDATE FROM y.', "    CALL FUNCTION 'BAPI_ALM_NOTIF_SAVE'."]) expect(saving(PROMISE, wired), wired).toEqual([]);
  // A read, an own table and a denial promise no posting through an API.
  for (const other of ['Changes are recorded after the notice is read with a released API.', 'The record is saved in the table of the package.', 'Nothing is updated without a released API.']) expect(saving(other, TABLE), other).toEqual([]);
});

/* ------------------------------------------------------------------ hooks */

const FIREBASE = `
  const w = window as any;
  export const getAuth = () => w.__auth;
  export const getAuthIfStarted = () => w.__auth;
  const db = {};
  export const getDb = () => db;
  export const handleFirestoreError = () => undefined;
  export const OperationType = {};`;
const STUBS: Array<[RegExp, string]> = [
  [/^@\/lib\/firebase$/, FIREBASE],
  [/^firebase\/firestore$/, `
    export const doc = (_db: unknown, _c: string, id: string) => ({ id });
    export const collection = doc; export const query = doc; export const where = doc; export const orderBy = doc; export const limit = doc;
    export const getDoc = () => new Promise(() => undefined);
    export const getDocs = getDoc;
    export const onSnapshot = () => () => undefined;
    export const setDoc = async () => undefined; export const updateDoc = setDoc; export const deleteDoc = setDoc; export const addDoc = setDoc;
    export const deleteField = () => null; export const serverTimestamp = () => null;
    export const writeBatch = () => ({}); export const runTransaction = setDoc; export const getDocFromServer = getDoc;
    export class Timestamp {} export const Bytes = {}; export const increment = () => null; export const arrayUnion = () => null;`],
  [/^firebase\/auth$/, 'export const onAuthStateChanged = () => () => undefined;'],
  [/^@\/lib\/project-loader$/, 'export const loadProjectAndHydrate = async (id: string) => (window as any).__projects[id];'],
  [/^\.\/useAuthWanted$/, 'export const useAuthWanted = () => true;'],
];
const stubs: Plugin = {
  name: 'hook-stubs',
  setup(b) {
    STUBS.forEach(([filter, contents], i) => {
      b.onResolve({ filter }, () => ({ path: `stub-${i}`, namespace: 'stub' }));
      b.onLoad({ filter: new RegExp(`^stub-${i}$`), namespace: 'stub' }, () => ({ loader: 'ts', contents }));
    });
  },
};

test.describe('hooks, rendered', () => {
  let script = '';
  test.beforeAll(async () => {
    const dir = path.join(root, 'tmp', 'qa-ea4a877-app', String(process.pid));
    fs.mkdirSync(dir, { recursive: true });
    const entry = path.join(dir, 'entry.tsx');
    fs.writeFileSync(entry, `import React from 'react';
import { createRoot } from 'react-dom/client';
import { useProgramDecision } from '@/hooks/useProgramDecision';
import { useAnalysisHandover } from '@/hooks/useAnalysisHandover';
import { useJourneyNext } from '@/hooks/useJourneyNext';
const w = window as any;
const STEPS = [{ key: 'analyze', state: 'done', done: true }] as any;
function Decision({ projectId, runId }: any) {
  const project = React.useMemo(() => ({ id: projectId, name: 'P', activeRunId: runId, legacyCode: 'REPORT z.' }), [projectId, runId]);
  const r = useProgramDecision(project as any, projectId);
  w.__out = { decision: r.decision.state, run: r.decision.state === 'ready' ? r.decision.value.runId : null, findings: r.findings.state, n: r.findings.state === 'ready' ? (r.findings.value as any).n : null };
  return null;
}
function Header({ runId }: any) { useJourneyNext({ projectId: 'p1', demo: false, loaded: true, runId, here: 'analyze', steps: STEPS } as any); return null; }
function Handover({ projectId }: any) { const r = useAnalysisHandover(projectId); w.__pending = r.pending; return null; }
const root = createRoot(document.getElementById('root')!);
w.__decision = (props: any) => root.render(<Decision {...props} />);
w.__handover = (runId: string) => root.render(<><Header runId={runId} /><Handover projectId="p1" /></>);
`);
    const out = await build({
      entryPoints: [entry], bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic', tsconfig: path.join(root, 'tsconfig.json'),
      define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'var process = { env: {} };' }, plugins: [stubs], logLevel: 'silent',
    });
    script = out.outputFiles[0].text;
  });

  /** A signed-in page whose requests wait until the test answers them, one by one (`__answer`). */
  async function open(page: Page) {
    await page.setContent('<!doctype html><div id="root"></div>');
    await page.evaluate(() => {
      const w = window as any;
      w.__calls = [];
      w.__projects = { p1: { id: 'p1', name: 'P', activeRunId: 'r1', legacyCode: 'REPORT z.' } };
      w.__auth = { currentUser: { uid: 'u1', getIdToken: async () => 't' }, onAuthStateChanged: () => () => undefined };
      w.fetch = (url: string) => new Promise((resolve) => w.__calls.push({ url, resolve }));
      w.__answer = (i: number, body: unknown) => w.__calls[i].resolve({ ok: true, status: 200, json: async () => body });
    });
    await page.addScriptTag({ content: script });
  }
  const urls = (page: Page, part: string) => page.evaluate((p) => (window as any).__calls.map((c: { url: string }, i: number) => [i, c.url]).filter((c: [number, string]) => c[1].endsWith(p)), part) as Promise<Array<[number, string]>>;
  const out = (page: Page) => page.evaluate(() => (window as any).__out);
  const answer = (page: Page, i: number, body: unknown) => page.evaluate(([n, b]) => (window as any).__answer(n, b), [i, body] as const);

  test('7e1d249d55aa: a read that ends after the run or the project changed is never shown', async ({ page }) => {
    await open(page);
    const show = (projectId: string, runId: string) => page.evaluate((p) => (window as any).__decision(p), { projectId, runId });
    const decision = (runId: string) => ({ draft: { status: 'draft', bindings: [], conditions: [], timeline: [] }, runId });
    await show('p1', 'r1');
    await expect.poll(async () => [(await urls(page, '/decision')).length, (await urls(page, '/findings')).length]).toEqual([1, 1]);
    await answer(page, (await urls(page, '/decision'))[0][0], decision('r1'));
    await answer(page, (await urls(page, '/findings'))[0][0], { rows: [], n: 1 });
    await expect.poll(() => out(page)).toMatchObject({ decision: 'ready', run: 'r1', findings: 'ready', n: 1 });

    // A new run of the project: what was read for the run before is gone at once, and both are asked again.
    await show('p1', 'r2');
    await expect.poll(async () => [(await urls(page, '/decision')).length, (await urls(page, '/findings')).length]).toEqual([2, 2]);
    expect(await out(page)).toMatchObject({ decision: 'loading', findings: 'loading' });

    // Another project while those are under way; they end late and change nothing.
    await show('p2', 'r9');
    await expect.poll(async () => [(await urls(page, '/decision')).length, (await urls(page, '/findings')).length]).toEqual([3, 3]);
    await answer(page, (await urls(page, '/decision'))[1][0], decision('r2'));
    await answer(page, (await urls(page, '/findings'))[1][0], { rows: [], n: 2 });
    await page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
    expect(await out(page)).toMatchObject({ decision: 'loading', findings: 'loading' });
    await answer(page, (await urls(page, '/decision'))[2][0], decision('r9'));
    await answer(page, (await urls(page, '/findings'))[2][0], { rows: [], n: 9 });
    await expect.poll(() => out(page)).toMatchObject({ decision: 'ready', run: 'r9', findings: 'ready', n: 9 });
  });

  test('2c4032806b52: the handover page joins the header\'s read of the same run', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).__handover('r1'));
    await expect.poll(() => page.evaluate(() => (window as any).__pending)).toContain('where the decision stands');
    await expect.poll(async () => (await urls(page, '/decision')).length).toBeGreaterThan(0);
    await page.evaluate(() => new Promise((r) => setTimeout(r, 100)));
    expect(await urls(page, '/decision')).toHaveLength(1);
    await answer(page, (await urls(page, '/decision'))[0][0], {});
    await expect.poll(() => page.evaluate(() => (window as any).__pending)).not.toContain('where the decision stands');
    expect(read('hooks/useAnalysisHandover.ts')).not.toMatch(/ownDecisionRead\(decisionRead, projectId, uid \?\? null\)/);
  });
});
