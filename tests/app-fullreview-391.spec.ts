import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { statementKind } from '../lib/abap/business-statement-kind';
import { downloadLabel } from '../lib/analysis-report-formats';
import type { HandoverFormat } from '../lib/analysis-handover-files';
import { readingExportsKey } from '../lib/bpmn/reading-key';
import { accountErrorText, accountLogRef, QuotaError } from '../lib/firebase-admin';
import { retireSecondFactor, type MfaRetireDeps } from '../lib/mfa-disable';
import { classifyMfaPaste } from '../lib/mfa-paste';
import type { ProcessNamingRecord } from '../lib/process-naming';
import { RateLimitUnavailableError, takeRateLimitSlot } from '../lib/rate-limit';

/** Release 3.9.1, from the full review of 3.9.0: the routes, hooks and helpers around the engine. */
const code = (rel: string) => readFileSync(rel, 'utf8').replace(/\r\n/g, '\n');

test.describe('the rate limiter', () => {
  const env = { emulator: process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR, pepper: process.env.RATE_LIMIT_PEPPER };
  test.beforeAll(() => {
    delete process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR;
    process.env.RATE_LIMIT_PEPPER = 'spec'.repeat(10);
  });
  test.afterAll(() => {
    for (const [name, value] of [['NEXT_PUBLIC_USE_FIREBASE_EMULATOR', env.emulator], ['RATE_LIMIT_PEPPER', env.pepper]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const database = (run: (fn: (tx: unknown) => Promise<number>) => Promise<number>) => async () => ({
    db: { collection: () => ({ doc: () => ({}) }), runTransaction: run }, FieldValue: { serverTimestamp: () => 0 },
  });
  const full = { exists: true, data: () => ({ timestamps: [Date.now(), Date.now()] }) };

  test('a counter that cannot be asked is no refusal of the limit, and says nothing of the database', async () => {
    const failed = await takeRateLimitSlot('k', 2, 60_000, undefined, database(async () => { throw new Error('14 UNAVAILABLE: projects/x'); })).then(() => null, (e: unknown) => e);
    expect(failed).toBeInstanceOf(RateLimitUnavailableError);
    expect((failed as RateLimitUnavailableError).status).toBe(503);
    expect((failed as Error).message).not.toContain('UNAVAILABLE');
  });

  test('a full window is still a 429', async () => {
    const refused = await takeRateLimitSlot('k', 2, 60_000, undefined, database((fn) => fn({ get: async () => full, set: () => undefined }))).then(() => null, (e: unknown) => e);
    expect(refused).toBeInstanceOf(QuotaError);
    expect((refused as QuotaError).status).toBe(429);
  });
});

test.describe('an account that is gone stays gone', () => {
  test('switching off the second factor writes no profile', async () => {
    const writes: unknown[] = [];
    const deps = {
      adminAuth: async () => ({ getUser: async () => ({ multiFactor: { enrolledFactors: [] } }) }),
      adminDb: async () => ({
        FieldValue: { delete: () => null, serverTimestamp: () => null },
        db: {
          collection: () => ({ doc: () => ({ delete: async () => ({}) }) }),
          runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
            fn({ get: async () => ({ exists: false, data: () => undefined }), set: (...args: unknown[]) => writes.push(args) }),
        },
      }),
    } as unknown as MfaRetireDeps;
    await expect(retireSecondFactor('gone', false, deps)).resolves.toEqual({ ok: true, removedFactor: false });
    expect(writes).toEqual([]);
  });

  test('the S/4 switch of the console updates a profile and never creates one', () => {
    const src = code('lib/firebase-admin.ts');
    for (const name of ['adminGrantS4', 'adminRevokeS4']) {
      const at = src.indexOf(`export async function ${name}(`);
      const body = src.slice(at, src.indexOf('\n}\n', at));
      expect(body, name).toContain('throw new QuotaError(PROFILE_GONE, 404)');
      expect(body, name).toContain("batch.update(db.collection('users').doc(targetUid)");
      expect(body, name).not.toContain("batch.set(db.collection('users')");
    }
  });
});

test('a server log names an account by its reference', () => {
  const uid = 'AbC123xyz';
  const text = accountErrorText(uid, new Error(`no document users/${uid} (${uid})`));
  expect(text).toBe(`Error: no document users/${accountLogRef(uid)} (${accountLogRef(uid)})`);
  expect(accountErrorText('', 'x')).toBe('x');
  for (const rel of ['app/api/account/delete/route.ts', 'app/api/account/register/route.ts', 'app/api/mfa/disable/route.ts', 'app/api/mfa/enrolled/route.ts']) {
    expect(code(rel), rel).not.toMatch(/console\.error\([^\n]*(?:API|Error|erasure|consent|lifted):', (?:error|err|consentErr)\)/);
  }
  expect(code('app/api/account/register/route.ts')).not.toContain('Account: ${uid}');
  expect(code('lib/firebase-admin.ts')).not.toMatch(/erasure[^\n]*for \$\{uid\}/);
  expect(code('hooks/useUserProfile.ts')).not.toMatch(/console\.\w+\([^\n]*user\.uid/);
});

test('the admin mail routes and the simulated order route bound the body before they parse it', () => {
  for (const rel of ['app/api/send-approval-email/route.ts', 'app/api/send-tenant-approval-email/route.ts', 'app/api/send-tenant-revoke-email/route.ts', 'app/api/v1/purchase-orders/mass-create/route.ts']) {
    expect(code(rel), rel).toContain('await readBoundedRequestJson(request, SMALL_REQUEST_BODY_LIMITS)');
    expect(code(rel), rel).not.toContain('request.json()');
  }
});

test('a project of somebody else and no project get one answer from the test runner', () => {
  const src = code('app/api/run-tests/route.ts');
  const gate = src.slice(src.indexOf('if (!snap.exists) {'), src.indexOf('withStoredArtefacts(db, snap.ref'));
  expect(gate.match(/\{ output: '', error: 'Project not found\.', exitCode: 1 \},\n\s+\{ status: 404 \}/g)).toHaveLength(2);
  expect(gate).not.toContain('403');
});

test('only an empty object asks for the as-is process', () => {
  const src = code('app/api/projects/[projectId]/process-revisions/route.ts');
  const at = src.indexOf('if (body.xml === undefined && Object.keys(body).length > 0) {');
  expect(at).toBeGreaterThan(-1);
  expect(at).toBeLessThan(src.indexOf('const baseline = await ensureBaseline('));
});

test('the readers overview asks for accepted invitations only', () => {
  expect(code('app/api/projects/[projectId]/readers/route.ts')).toMatch(/\.collection\('invitations'\)\n\s+\.where\('status', '==', 'accepted'\)\n\s+\.get\(\)/);
});

test('the Need row counts the signed source', () => {
  const src = code('hooks/useNeedProcessLine.ts');
  expect(src).toContain("useSourceReading(signed?.source ?? '', true, engineVersion)");
  expect(src).not.toContain('legacyCode');
});

test('a pasted code is six digits', () => {
  for (const other of ['+12345', '0x1234', '1e1234', '12.345', '-12345']) expect(classifyMfaPaste(other).kind, other).toBe('ignore');
  expect(classifyMfaPaste(' 012345 ')).toEqual({ kind: 'totp', code: '012345' });
});

test('the PDF alone is not called a download: it comes from the print dialog', () => {
  expect(downloadLabel(new Set<HandoverFormat>(['pdf']))).toBe('Print or save as PDF');
  expect(downloadLabel(new Set<HandoverFormat>(['docx']))).toBe('Download Word');
});

test('two namings that differ in whose key or when are two readings', () => {
  const naming = (byok: boolean, issuedAt: string) => ({ digest: 'd', namedAt: 't', origin: { textSha256: 'h', provider: 'p', modelId: 'm', byok, issuedAt } }) as unknown as ProcessNamingRecord;
  const key = (n: ProcessNamingRecord) => readingExportsKey('REPORT z.', { processName: 'P', sourceFileName: 'z.abap', naming: n });
  expect(new Set([key(naming(true, 'a')), key(naming(false, 'a')), key(naming(false, 'b'))]).size).toBe(3);
  expect(key(naming(true, 'a'))).toBe(key(naming(true, 'a')));
});

test('an assignment sentence keeps its kind', () => {
  expect(statementKind('The return value of the method GET is taken over.')).toBe('assignment');
});
