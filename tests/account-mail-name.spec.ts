import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** The names the account mails repeat (`inviterNameForMail`, SEC-02), and whom they go to. Server-free. */
const register = readFileSync('app/api/account/register/route.ts', 'utf8');
const tenant = readFileSync('app/api/request-tenant-access/route.ts', 'utf8');

test('the welcome mail and the contract confirmation repeat a name the way the invitation mail does', () => {
  expect(register).toContain('const name = escapeHtml(inviterNameForMail(rawName) || rawEmail);');
  expect(register).toMatch(/firstName: inviterNameForMail\(/);
  // What is stored is what was typed: the sign-up itself is unchanged.
  expect(register).toContain('name: rawName,');
});

test('past the daily number of one network only the welcome mail is left out, never the account', () => {
  expect(register).toContain('if (await welcomeMailDue(getClientIp(request))) await sendMail(');
  expect(register.indexOf('await activateAccount(uid)')).toBeLessThan(register.indexOf('welcomeMailDue(getClientIp'));
  expect(Number(/WELCOME_MAILS_PER_NETWORK_AND_DAY = (\d+)/.exec(register)![1])).toBe(50);
});

test('the applicant is mailed at a confirmed address only, with the name read the same way', () => {
  expect(tenant).toContain('if (adminNotified && decodedToken.email_verified === true) {');
  expect(tenant).toContain('buildTenantPendingEmail({ name: escapeHtml(inviterNameForMail(rawName) || rawEmail), recipient: email })');
});
