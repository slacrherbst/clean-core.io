import { test, expect } from './helpers/test';
import fs from 'fs';
import path from 'path';
import { build, type Plugin } from 'esbuild';
import type { Page } from '@playwright/test';

/**
 * The hooks that read for a project, a run or an account: a new run or another account is read again, and a token or
 * an answer that fails ends the loading state. Server-free: the hooks are bundled with esbuild and run in a blank
 * page; `@/lib/firebase` and the Firestore client are stand-ins the test drives, `fetch` is the test's own.
 */
const root = path.resolve(__dirname, '..');

const FIREBASE = `
  const w = window as any;
  export const getAuth = () => w.__auth;
  export const getAuthIfStarted = () => w.__auth;
  const db = {};
  export const getDb = () => db;
  export const handleFirestoreError = () => undefined;
  export const OperationType = {};`;
const FIRESTORE = `
  const w = window as any;
  export const doc = (_db: unknown, _c: string, id: string) => ({ id });
  export const getDoc = () => new Promise(() => undefined);
  export const onSnapshot = (ref: { id: string }, next: (s: unknown) => void) => { (w.__listeners ??= {})[ref.id] = next; return () => { delete w.__listeners[ref.id]; }; };
  export const setDoc = async () => undefined;
  export const serverTimestamp = () => null;`;
const WORDING = `
  const w = window as any;
  export const fetchPlainWording = async () => null;
  export const requestPlainWording = async () => { w.__asked = (w.__asked ?? 0) + 1; if (w.__refuse) throw new Error('refused'); return null; };`;

const stubs: Plugin = {
  name: 'hook-stubs',
  setup(b) {
    const map: Array<[RegExp, string]> = [
      [/^@\/lib\/firebase$/, FIREBASE],
      [/^firebase\/firestore$/, FIRESTORE],
      [/^firebase\/auth$/, 'export {};'],
      [/^@\/lib\/plain-wording-client$/, WORDING],
      [/^\.\/useAuthWanted$/, 'export const useAuthWanted = () => true;'],
    ];
    map.forEach(([filter, contents], i) => {
      b.onResolve({ filter }, () => ({ path: `stub-${i}`, namespace: 'stub' }));
      b.onLoad({ filter: new RegExp(`^stub-${i}$`), namespace: 'stub' }, () => ({ loader: 'ts', contents }));
    });
  },
};

let script = '';
test.beforeAll(async () => {
  const dir = path.join(root, 'tmp', 'hooks-refresh-390', String(process.pid));
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'entry.tsx');
  fs.writeFileSync(
    entry,
    `import React from 'react';
import { createRoot } from 'react-dom/client';
import { useItFindings } from '@/hooks/useItFindings';
import { useJourneyNext } from '@/hooks/useJourneyNext';
import { useAbcdCatalogLookup } from '@/hooks/useAbcdCatalogLookup';
import { usePlainWording } from '@/hooks/usePlainWording';
import { useWorkspaceRowFacts } from '@/hooks/useWorkspaceRowFacts';
import { useUserProfile } from '@/hooks/useUserProfile';
const w = window as any;
const range = (n: number) => Array.from({ length: n }, (_, i) => ({ object: 'OBJ' + i, objectName: 'OBJ' + i, name: 'OBJ' + i, type: 'TABL', kind: 'read' }));
const HOOKS: Record<string, (p: any) => unknown> = {
  findings: (p) => useItFindings('p1', true, p.runId),
  journey: (p) => useJourneyNext({ projectId: 'p1', demo: false, loaded: true, runId: p.runId, here: 'analyze', steps: p.steps }),
  lookup: (p) => { const objects = React.useMemo(() => range(p.n), [p.n]); const r = useAbcdCatalogLookup(objects as any, null); return { status: r.status, grades: Object.keys(r.grades ?? {}).length }; },
  wording: () => { const r = usePlainWording(w.__wordingInput); w.__askNow = r.askNow; return { state: r.state, offered: !!r.askNow }; },
  rows: (p) => { const wanted = React.useMemo(() => new Map([['p1', p.key]]), [p.key]); return useWorkspaceRowFacts(wanted)['p1']; },
  profile: () => { const r = useUserProfile(); return { name: (r.profile as any)?.firstName ?? null, loading: r.loading }; },
};
function Probe({ hook, props }: any) { w.__out = HOOKS[hook](props); (w.__seen ??= []).push(w.__out); return null; }
const root = createRoot(document.getElementById('root')!);
w.__render = (hook: string, props: any) => root.render(React.createElement(Probe, { hook, props }));
`,
  );
  const out = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    jsx: 'automatic',
    tsconfig: path.join(root, 'tsconfig.json'),
    define: { 'process.env.NODE_ENV': '"production"' },
    banner: { js: 'var process = { env: {} };' },
    plugins: [stubs],
    logLevel: 'silent',
  });
  script = out.outputFiles[0].text;
});

type W = Record<string, unknown> & { __render: (hook: string, props: unknown) => void };
const render = (page: Page, hook: string, props: unknown = {}) => page.evaluate(([h, p]) => (window as unknown as W).__render(h as string, p), [hook, props] as const);
const out = (page: Page) => page.evaluate(() => (window as unknown as W).__out);

/** A signed-in browser whose requests are answered by `answers`, a body per path fragment. */
async function open(page: Page, opts: { tokenFails?: boolean } = {}) {
  await page.setContent('<!doctype html><div id="root"></div>');
  await page.evaluate((o) => {
    const w = window as unknown as Record<string, unknown>;
    w.__calls = [];
    w.__auth = {
      currentUser: { uid: 'u1', getIdToken: () => (o.tokenFails ? Promise.reject(new Error('token refresh failed')) : Promise.resolve('t')) },
      onAuthStateChanged: (fn: unknown) => { w.__authFn = fn; return () => undefined; },
    };
    w.fetch = async (url: string, init?: { body?: string }) => {
      const body = init?.body ? JSON.parse(init.body) : null;
      (w.__calls as unknown[]).push({ url, objects: body?.objects?.length });
      const n = (w.__calls as unknown[]).length;
      if (w.__failFrom && n >= (w.__failFrom as number)) return { ok: false, status: 500, json: async () => ({}) };
      const grades = Object.fromEntries((body?.objects ?? []).map((x: unknown) => [JSON.stringify(x), {}]));
      return { ok: true, status: 200, json: async () => ({ n, grades, noPath: {} }) };
    };
  }, opts);
  await page.addScriptTag({ content: script });
}
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __calls: Array<{ url: string; objects?: number }> }).__calls);

test('the findings are read again for a new run of the same project, and the last run\'s are not shown meanwhile', async ({ page }) => {
  await open(page);
  await render(page, 'findings', { runId: 'r1' });
  await expect.poll(() => out(page)).toMatchObject({ n: 1 });
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__seen = []; });
  await render(page, 'findings', { runId: 'r2' });
  await expect.poll(() => out(page)).toMatchObject({ n: 2 });
  expect(await page.evaluate(() => ((window as unknown as { __seen: unknown[] }).__seen)[0])).toBeUndefined();
});

test('the next step reads the decision again for a new run', async ({ page }) => {
  await open(page);
  const steps = [{ key: 'analyze', state: 'done', done: true }];
  await render(page, 'journey', { runId: 'r1', steps });
  await expect.poll(async () => (await calls(page)).length).toBe(1);
  await render(page, 'journey', { runId: 'r2', steps });
  await expect.poll(async () => (await calls(page)).length).toBe(2);
  expect((await calls(page)).every((c) => c.url.includes('decision'))).toBe(true);
});

test('the level lookup asks for every object, 500 at a time, and one refused part refuses the whole', async ({ page }) => {
  await open(page);
  await render(page, 'lookup', { n: 1201 });
  await expect.poll(() => out(page)).toEqual({ status: 'ready', grades: 1201 });
  expect((await calls(page)).map((c) => c.objects)).toEqual([500, 500, 201]);
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__failFrom = 6; });
  await render(page, 'lookup', { n: 1202 });
  await expect.poll(() => out(page)).toEqual({ status: 'error', grades: 0 });
});

test('a token that cannot be refreshed ends the level lookup as an error', async ({ page }) => {
  await open(page, { tokenFails: true });
  await render(page, 'lookup', { n: 3 });
  await expect.poll(() => out(page), { timeout: 10_000 }).toEqual({ status: 'error', grades: 0 });
});

test('a token that cannot be refreshed leaves the row facts said as not read, and the row is asked again later', async ({ page }) => {
  await open(page, { tokenFails: true });
  await render(page, 'rows', { key: 'a' });
  await expect.poll(() => out(page)).toMatchObject({ levels: { state: 'absent', reason: 'not read' } });
  // The project is asked again when the list next changes, and the token is there by then.
  await page.evaluate(() => { (window as unknown as { __auth: { currentUser: { getIdToken: unknown } } }).__auth.currentUser.getIdToken = async () => 't'; });
  expect(await calls(page)).toHaveLength(0);
  await render(page, 'rows', { key: 'b' });
  await expect.poll(async () => (await calls(page)).length).toBe(2);
});

test('a refused rewording ends the asking state and offers the click again', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__refuse = true;
    w.__wordingInput = {
      projectId: 'p1', scope: 'firstlook', source: 'REPORT z.', sentences: [{ text: 'It reads the orders of a day.', anchor: { start: 1, end: 1 } }],
      owner: true, active: true, modelEnabled: true, autoAllowed: false,
    };
  });
  await render(page, 'wording');
  await expect.poll(() => out(page)).toEqual({ state: 'engine', offered: true });
  await page.evaluate(() => (window as unknown as { __askNow: () => void }).__askNow());
  await expect.poll(() => page.evaluate(() => (window as unknown as { __asked: number }).__asked)).toBe(1);
  await expect.poll(() => out(page)).toEqual({ state: 'engine', offered: true });
});

test('a switch of account shows nothing of the account before', async ({ page }) => {
  await open(page);
  await render(page, 'profile');
  const signIn = (uid: string) => page.evaluate((id) => {
    const w = window as unknown as { __auth: { currentUser: unknown }; __authFn: (u: unknown) => void };
    const user = { uid: id, providerData: [], getIdToken: async () => 't' };
    w.__auth.currentUser = user;
    w.__authFn(user);
  }, uid);
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as Record<string, unknown>).__authFn)).toBe('function');
  await signIn('u1');
  await page.evaluate(() => (window as unknown as { __listeners: Record<string, (s: unknown) => void> }).__listeners.u1({ exists: () => true, data: () => ({ firstName: 'First' }) }));
  await expect.poll(() => out(page)).toEqual({ name: 'First', loading: false });
  await signIn('u2');
  await expect.poll(() => out(page)).toEqual({ name: null, loading: true });
});
