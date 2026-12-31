import { test, expect } from './helpers/test';
import { adminGetDoc, adminSetDoc } from './helpers/admin-seed';
import { TERMS_VERSION } from '../lib/constants';

/** A waiting account becomes active only with the current Terms accepted: the route itself, not its source. */
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099'}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=test`;

test('a waiting account with an earlier acceptance stays waiting until the current Terms are accepted', async ({ request }) => {
  const email = `terms-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const made = await (await request.post(AUTH, { data: { email, password: 'Test-Password-394!', returnSecureToken: true } })).json();
  const uid = made.localId as string;
  await adminSetDoc('users', uid, { uid, email, firstName: 'Terms', lastName: 'Test', status: 'pending', role: 'user', termsVersionAccepted: '2020-01-01' });
  const register = (data: Record<string, unknown>) => request.post('/api/account/register', { headers: { Authorization: `Bearer ${made.idToken}` }, data });

  const refused = await register({ acceptedTerms: false, acceptedPrivacy: false });
  expect(refused.status()).toBe(400);
  expect((await adminGetDoc('users', uid))?.status).toBe('pending');

  const accepted = await register({ acceptedTerms: true, acceptedPrivacy: true });
  expect(accepted.status(), await accepted.text()).toBe(200);
  const profile = await adminGetDoc('users', uid);
  expect(profile?.status).toBe('approved');
  expect(profile?.termsVersionAccepted).toBe(TERMS_VERSION);
});
