import { NextResponse } from 'next/server';
import { assertRateLimit } from '@/lib/rate-limit';
import { QuotaError } from '@/lib/firebase-admin';

/**
 * `assertRateLimit` as a response: null while the window has room, a 429 with the
 * limiter's own sentence when it has none. Any other failure is thrown on, so it
 * stays a failure and is never told to the caller as a limit.
 */
export async function rateLimitRefusal(key: string, maxRequests: number, windowMs: number): Promise<NextResponse | null> {
  try {
    await assertRateLimit(key, maxRequests, windowMs);
    return null;
  } catch (err: unknown) {
    if (err instanceof QuotaError && err.status === 429) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    throw err;
  }
}
