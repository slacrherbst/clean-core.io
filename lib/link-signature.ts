import { createHmac, hkdfSync, timingSafeEqual } from 'crypto';

/**
 * The signature under the links a mail carries: administrator approval,
 * unsubscribe and survey.
 *
 * All three start from `PILOT_APPROVAL_SECRET`, and each signs with a key derived
 * from it for that purpose alone (HKDF-SHA256, as `purposeKey` in
 * `lib/run-signature.ts` does for runs and packs).
 *
 * Links already mailed keep working: they were signed with the secret itself, and
 * `linkSignatureValid` still reads that form. Their payload names what they are
 * for, and every reader checks it. New links are never written in that form.
 *
 * A new secret has at least 32 characters (`.env.example`, SECURITY.md §12). The
 * floor below which nothing is signed or read stays where it was, so that no link
 * in somebody's mailbox stops working with an update of the app.
 */
export type LinkPurpose = 'approval' | 'unsubscribe' | 'survey';

const MIN_LINK_SECRET_LENGTH = 16;

function linkSecret(): string {
  const secret = process.env.PILOT_APPROVAL_SECRET;
  // Fail closed: no fallback secret, in any environment.
  if (!secret || secret.length < MIN_LINK_SECRET_LENGTH) {
    throw new Error(`PILOT_APPROVAL_SECRET is not configured (minimum ${MIN_LINK_SECRET_LENGTH} characters).`);
  }
  return secret;
}

const hmacHex = (key: string | Buffer, payload: string): string => createHmac('sha256', key).update(payload).digest('hex');

export function signLink(purpose: LinkPurpose, payload: string): string {
  const key = Buffer.from(hkdfSync('sha256', Buffer.from(linkSecret(), 'utf8'), Buffer.alloc(0), `clean-core.io/link/${purpose}/v1`, 32));
  return hmacHex(key, payload);
}

function sameHex(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  // Equal length first, or timingSafeEqual throws instead of answering.
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Both forms are computed and compared, so the answer does not say which one a link carries. */
export function linkSignatureValid(purpose: LinkPurpose, payload: string, signature: string): boolean {
  const derived = sameHex(signature, signLink(purpose, payload));
  const earlier = sameHex(signature, hmacHex(linkSecret(), payload));
  return derived || earlier;
}
