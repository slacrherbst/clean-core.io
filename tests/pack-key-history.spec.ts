import { createHash, generateKeyPairSync, sign } from 'crypto';
import { expect, test } from '@playwright/test';
import { POST } from '../app/api/export/verify/route';
import { getRetiredAuditSigningKeys } from '../lib/audit-signing-key';
import { signManifestHash } from '../lib/pack-signature';

/** `/api/export/verify` checks a pack under every key this instance still vouches for. */
const CURRENT = 'c'.repeat(40);
const EARLIER = 'e'.repeat(40);
const canonicalManifest = `a-findings.md:${'0'.repeat(64)};`;
const manifestHash = createHash('sha256').update(canonicalManifest).digest('hex');

const NAMES = ['AUDIT_SIGNING_KEY', 'AUDIT_SIGNING_KEY_RETIRED', 'AUDIT_SIGNING_PUBLIC_KEYS_RETIRED'] as const;
async function verify(env: Partial<Record<(typeof NAMES)[number], string>>, signatures: Record<string, string>) {
  const before = NAMES.map((name) => process.env[name]);
  for (const name of NAMES) {
    if (env[name] === undefined) delete process.env[name];
    else process.env[name] = env[name];
  }
  try {
    const res = await POST(new Request('http://localhost/api/export/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ canonicalManifest, ...signatures }),
    }) as never);
    return { status: res.status, ...(await res.json()) };
  } finally {
    NAMES.forEach((name, i) => {
      if (before[i] === undefined) delete process.env[name];
      else process.env[name] = before[i];
    });
  }
}

test('an HMAC made before a rotation verifies while its key is listed', async () => {
  const signature = signManifestHash(manifestHash, EARLIER);
  expect(await verify({ AUDIT_SIGNING_KEY: CURRENT, AUDIT_SIGNING_KEY_RETIRED: EARLIER }, { signature })).toMatchObject({ status: 200, valid: true });
  expect(await verify({ AUDIT_SIGNING_KEY: CURRENT }, { signature })).toMatchObject({ status: 200, valid: false });
  expect(await verify({ AUDIT_SIGNING_KEY: CURRENT, AUDIT_SIGNING_KEY_RETIRED: EARLIER }, { signature: signManifestHash(manifestHash, CURRENT) })).toMatchObject({ valid: true });
});

test('the length floor holds for a listed key', () => {
  const before = process.env.AUDIT_SIGNING_KEY_RETIRED;
  process.env.AUDIT_SIGNING_KEY_RETIRED = `short; ${EARLIER} ;`;
  try {
    expect(getRetiredAuditSigningKeys()).toEqual([EARLIER]);
  } finally {
    if (before === undefined) delete process.env.AUDIT_SIGNING_KEY_RETIRED;
    else process.env.AUDIT_SIGNING_KEY_RETIRED = before;
  }
});

test('an Ed25519 signature verifies under a retired key that is still published', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const raw = (publicKey.export({ format: 'der', type: 'spki' }) as Buffer).subarray(-32);
  const signatureEd25519 = sign(null, Buffer.from(manifestHash, 'utf8'), privateKey).toString('base64');
  const env = { AUDIT_SIGNING_KEY: CURRENT, AUDIT_SIGNING_PUBLIC_KEYS_RETIRED: raw.toString('base64') };
  expect(await verify(env, { signatureEd25519 })).toMatchObject({ status: 200, valid: true, keyId: createHash('sha256').update(raw).digest('hex').slice(0, 16) });
  const other = sign(null, Buffer.from('another manifest', 'utf8'), privateKey).toString('base64');
  expect(await verify(env, { signatureEd25519: other })).toMatchObject({ status: 200, valid: false });
});
