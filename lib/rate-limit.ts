import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { getAdminDb, QuotaError } from '@/lib/firebase-admin';
import { errMessage, logger } from '@/lib/logger';

// F-10: pepper used to pseudonymise the composite key into an opaque doc ID so the
// rate_limits collection holds no durable PII (was `gemini:<uid>:<ip>` in cleartext).
//
// It had a third branch — the string literal `'rate-limit-dev-pepper'` — and a
// literal in the source is not a pepper: anyone reading this public repository
// could recompute every document ID and turn the collection back into
// `gemini:<uid>:<ip>`, which is the one thing F-10 was for. It is gone. A
// deployment that sets neither variable now fails loudly on the first limited
// request instead of pseudonymising with a public value, which is the same
// no-fallback rule `lib/audit-signing-key.ts` already follows.
//
// It had a second branch too, `AUDIT_SIGNING_KEY`, because that is what
// production actually used: `RATE_LIMIT_PEPPER` existed in no env_vars line of
// `.github/workflows/deploy.yml`, and removing the branch before the dedicated
// secret existed would have taken rate limiting off production. Sonny created
// the repository secret on 23.09.2026 and the same commit passes it to Cloud
// Run, so the branch went with it. One secret for two purposes was hygiene
// rather than a hole — but the audit signing key signs what an outsider is
// invited to verify, and a second reader of it is a second way for it to end up
// somewhere it should not be.
//
// Resolved per call, not at module load: throwing while the module is imported
// would take down every route that merely imports it, including the ones that
// never reach a limited path.
function rateLimitPepper(): string {
  const pepper = process.env.RATE_LIMIT_PEPPER;
  if (!pepper) {
    throw new Error(
      'RATE_LIMIT_PEPPER is not set — the rate limiter refuses to pseudonymise with a known value.',
    );
  }
  return pepper;
}

function rateLimitDocId(key: string): string {
  return crypto.createHmac('sha256', rateLimitPepper()).update(key).digest('hex');
}

/**
 * The counter could not be asked. Not a refusal of the limit: it carries 503 and a fixed sentence, so a route that
 * answers a thrown error by its `status` says neither "too many requests" nor what the database said.
 */
export class RateLimitUnavailableError extends Error {
  readonly status = 503;
  constructor(cause: unknown) {
    super('This request could not be processed right now. Please try again in a moment.', { cause });
    this.name = 'RateLimitUnavailableError';
  }
}

/**
 * Server-side rate limiter backed by Firestore rate_limits collection.
 * Each key gets a sliding window of `maxRequests` within `windowMs`.
 *
 * @param key   Composite key, e.g. `gemini:<uid>:<ip>`
 * @param maxRequests  Maximum allowed requests in the window
 * @param windowMs     Window size in milliseconds
 * @param refusal      Optional wording of the 429, given the seconds until the
 *                     oldest request leaves the window. Without it the refusal
 *                     is the generic "Rate limit exceeded" sentence.
 */
export async function assertRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  refusal?: (retryAfterSeconds: number) => string,
): Promise<void> {
  await takeRateLimitSlot(key, maxRequests, windowMs, refusal);
}

/**
 * `assertRateLimit` for a caller that may give the request back: answers the time it was counted at, for
 * `returnRateLimitSlot`, and `null` when nothing was counted (emulator).
 */
export async function takeRateLimitSlot(
  key: string,
  maxRequests: number,
  windowMs: number,
  refusal?: (retryAfterSeconds: number) => string,
  open: () => Promise<{ db: any; FieldValue: any }> = getAdminDb,
): Promise<number | null> {
  // Skip rate limiting in emulator/test mode
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === 'true') return null;
  try {
    return await countRequest(key, maxRequests, windowMs, refusal, open);
  } catch (err: unknown) {
    if (err instanceof QuotaError) throw err;
    logger.error('rate limit could not be checked', { error: errMessage(err) });
    throw new RateLimitUnavailableError(err);
  }
}

async function countRequest(
  key: string,
  maxRequests: number,
  windowMs: number,
  refusal: ((retryAfterSeconds: number) => string) | undefined,
  open: () => Promise<{ db: any; FieldValue: any }>,
): Promise<number> {
  const { db, FieldValue } = await open();
  const ref = db.collection('rate_limits').doc(rateLimitDocId(key));

  return db.runTransaction(async (tx: any): Promise<number> => {
    const snap = await tx.get(ref);
    const now = Date.now();
    // F-10: expiresAt drives a Firestore TTL policy on `rate_limits` so windows
    // self-delete instead of accumulating forever (see docs/DATA-RETENTION.md).
    // That policy did not exist until 18.09.2026, and this comment was the only
    // evidence anybody had for it — `npm run retention:verify` is now the check
    // that the setting is really there and ACTIVE.
    const expiresAt = new Date(now + windowMs);

    if (!snap.exists) {
      tx.set(ref, { timestamps: [now], updatedAt: FieldValue.serverTimestamp(), expiresAt });
      return now;
    }

    const decision = admitToWindow(snap.data()!.timestamps, now, maxRequests, windowMs);
    if (!decision.admitted) {
      const { retryAfterSeconds } = decision;
      throw new QuotaError(
        refusal
          ? refusal(retryAfterSeconds)
          : `Rate limit exceeded. Please try again in ${retryAfterSeconds} seconds.`,
        429,
      );
    }

    tx.set(ref, { timestamps: decision.timestamps, updatedAt: FieldValue.serverTimestamp(), expiresAt });
    return now;
  });
}

/**
 * Give back one request `takeRateLimitSlot` counted at `countedAt`, when what it was counted for never happened. Takes
 * exactly one entry of that time out of the window, in a transaction, so requests counted beside it stay counted; an
 * entry that is gone already takes nothing else with it.
 */
export async function returnRateLimitSlot(
  key: string,
  countedAt: number,
  open: () => Promise<{ db: any }> = getAdminDb,
): Promise<void> {
  const { db } = await open();
  const ref = db.collection('rate_limits').doc(rateLimitDocId(key));
  await db.runTransaction(async (tx: any) => {
    const snap = await tx.get(ref);
    const stored: unknown = snap.exists ? snap.data()?.timestamps : null;
    const at = Array.isArray(stored) ? stored.indexOf(countedAt) : -1;
    if (at < 0) return;
    tx.update(ref, { timestamps: (stored as unknown[]).filter((_, i) => i !== at) });
  });
}

export type WindowDecision =
  | { readonly admitted: true; readonly timestamps: number[] }
  | { readonly admitted: false; readonly retryAfterSeconds: number };

/**
 * The counting rule of `assertRateLimit`, without the store: drop what has left
 * the window, refuse once `maxRequests` remain inside it, otherwise admit and
 * record `now`. Pure, so the rule can be checked without Firestore.
 */
export function admitToWindow(
  stored: unknown,
  now: number,
  maxRequests: number,
  windowMs: number,
): WindowDecision {
  const windowStart = now - windowMs;
  const timestamps: number[] = (Array.isArray(stored) ? stored : []).filter(
    (t: unknown): t is number => typeof t === 'number' && t > windowStart,
  );
  if (timestamps.length >= maxRequests) {
    return { admitted: false, retryAfterSeconds: Math.ceil((timestamps[0] + windowMs - now) / 1000) };
  }
  timestamps.push(now);
  return { admitted: true, timestamps };
}

/**
 * The client address a rate-limit key is built from.
 *
 * `X-Forwarded-For` is a list the request grows as it travels: every hop
 * appends the peer it saw, and the beginning is whatever the client sent. This
 * took the first entry — the one the caller writes — so one new header value
 * per request was a new window each time, and every per-IP limit, including
 * the unauthenticated ones, was a formality. On Cloud Run the Google front end
 * appends the connecting address as the last entry, and the service sits
 * behind it directly (domain mapping, no load balancer that would add an entry
 * of its own), so the last entry is the only one the client did not choose.
 * `x-real-ip` is not set there; it stays for a local proxy that sets it.
 */
export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const hops = forwarded.split(',').map((hop) => hop.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  return request.headers.get('x-real-ip')?.trim() || '0.0.0.0';
}
