import { createHmac } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { expect, test } from '@playwright/test';
import { createApprovalToken, verifyApprovalToken } from '../lib/approval-token';
import { linkSignatureValid, signLink } from '../lib/link-signature';
import { handleMessage, RPC } from '../lib/mcp/protocol';
import { scrubSecrets } from '../lib/s4-proxy';
import { surveyAccountExists } from '../lib/survey/store';
import { createSurveyToken, verifySurveyToken } from '../lib/survey/token';
import { createUnsubscribeToken, verifyUnsubscribeToken } from '../lib/unsubscribe-token';
import { isUrlSafe } from '../lib/url-validation';

/** Gates the routes hold before they do any work, and the values the mailed links are signed with (3.9.0). */
const code = (rel: string) => readFileSync(rel, 'utf8').replace(/\r\n/g, '\n');

test.describe('the links a mail carries', () => {
  const SECRET = 'a-secret-for-this-spec-0123456789abcdef';
  let before: string | undefined;
  test.beforeAll(() => { before = process.env.PILOT_APPROVAL_SECRET; process.env.PILOT_APPROVAL_SECRET = SECRET; });
  test.afterAll(() => {
    if (before === undefined) delete process.env.PILOT_APPROVAL_SECRET;
    else process.env.PILOT_APPROVAL_SECRET = before;
  });

  /** The same link as an earlier version of the app mailed it. */
  const asMailedBefore = (token: string) => {
    const payload = Buffer.from(token.split('.')[0], 'base64url').toString('utf8');
    return `${token.split('.')[0]}.${createHmac('sha256', SECRET).update(payload).digest('hex')}`;
  };

  test('each kind signs with a key of its own', () => {
    const signatures = (['approval', 'unsubscribe', 'survey'] as const).map((purpose) => signLink(purpose, 'x'));
    expect(new Set([...signatures, createHmac('sha256', SECRET).update('x').digest('hex')]).size).toBe(4);
    expect(linkSignatureValid('survey', 'x', signLink('approval', 'x'))).toBe(false);
    expect(linkSignatureValid('survey', 'x', 'short')).toBe(false);
  });

  test('a new link and a link already mailed both open', () => {
    const later = Date.now() + 60_000;
    const survey = createSurveyToken('c1', 'u1', later);
    const unsubscribe = createUnsubscribeToken('ada@example.co.uk');
    const approval = createApprovalToken('u1', 'tenant', 'approve');
    for (const token of [survey, asMailedBefore(survey)]) expect(verifySurveyToken(token)).toMatchObject({ campaign: 'c1', uid: 'u1' });
    for (const token of [unsubscribe, asMailedBefore(unsubscribe)]) expect(verifyUnsubscribeToken(token)).toBe('ada@example.co.uk');
    for (const token of [approval, asMailedBefore(approval)]) {
      expect(verifyApprovalToken(token, { uid: 'u1', requestType: 'tenant', action: 'approve' })).toEqual({ nonce: null });
    }
    expect(asMailedBefore(survey)).not.toBe(survey);
  });
});

test('an address in a transition range is refused, a public one is not', async () => {
  const before = process.env.S4_HOST_ALLOWLIST;
  delete process.env.S4_HOST_ALLOWLIST;
  try {
    for (const host of ['2002:808:808::1', '2001:0:1::1', '64:ff9b:1::808:808', '::8.8.8.8']) {
      expect((await isUrlSafe(`https://[${host}]/`)).safe, host).toBe(false);
    }
    for (const host of ['2606:4700::1111', '2001:4860:4860::8888', '64:ff9b::808:808']) {
      expect((await isUrlSafe(`https://[${host}]/`)).safe, host).toBe(true);
    }
  } finally {
    if (before !== undefined) process.env.S4_HOST_ALLOWLIST = before;
  }
});

test('a credential is replaced in every form an answer writes it in', () => {
  const secret = 'p&ss "w/rd+ü\'1';
  const written = [
    secret, JSON.stringify(secret), encodeURIComponent(secret), encodeURIComponent(secret).toLowerCase(),
    encodeURIComponent(secret).replace(/%20/g, '+'), Buffer.from(secret).toString('base64'), Buffer.from(secret).toString('base64url'),
    'p&amp;ss "w/rd+ü\'1', 'p&amp;ss &quot;w/rd+ü&#39;1',
  ];
  for (const form of written) expect(scrubSecrets(`<${form}>`, [secret]), form).toMatch(/^<"?\[redacted\]"?>$/);
});

test('a survey answer needs the account it was asked of', async () => {
  const db = (profile: Record<string, unknown> | null) => ({
    collection: () => ({ doc: () => ({ get: async () => ({ exists: profile !== null, data: () => profile ?? undefined }) }) }),
  });
  expect(await surveyAccountExists(db({ status: 'approved' }), 'u')).toBe(true);
  expect(await surveyAccountExists(db({ status: 'deleted' }), 'u')).toBe(false);
  expect(await surveyAccountExists(db(null), 'u')).toBe(false);
  for (const rel of ['app/api/survey/vote/route.ts', 'app/survey/[token]/page.tsx']) {
    const src = code(rel);
    const check = src.indexOf('await surveyAccountExists(db');
    expect(check, rel).toBeGreaterThan(-1);
    for (const write of ['ref.set(', 'await recordAnswer(', 'await claimLinkFetch(']) {
      if (src.includes(write)) expect(check, `${rel}: ${write}`).toBeLessThan(src.indexOf(write));
    }
  }
});

test('the routes that had no window of their own ask for one before they read or write', () => {
  for (const [rel, keys] of [
    ['app/api/projects/[projectId]/route.ts', ['project-read', 'project-delete']],
    ['app/api/transformation/lease/route.ts', ['transformation-lease-close', 'transformation-lease-read']],
    ['app/api/s4-credentials/route.ts', ['s4-credentials-save']],
    ['app/api/survey/vote/route.ts', ['survey-vote']],
  ] as const) {
    const src = code(rel);
    expect(src, rel).toContain('await rateLimitRefusal(');
    for (const key of keys) expect(src, `${rel}: ${key}`).toContain(key);
  }
  expect(code('app/api/abcd-classify/route.ts')).toContain('await refuseInactiveAccount(auth.uid)');
});

test('only a tool of the list is a tool', async () => {
  for (const name of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    const { response } = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } });
    expect((response as unknown as { error: { code: number } }).error.code, name).toBe(RPC.INVALID_PARAMS);
  }
});

test('the dashboard writes nothing to the console of the browser, and the route nobody called is gone', () => {
  expect(code('app/(app)/dashboard/LegacyDashboard.tsx')).not.toMatch(/console\.log\(/);
  expect(existsSync('app/api/fetch-s4-metadata/route.ts')).toBe(false);
});
