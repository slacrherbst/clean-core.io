import { assertRateLimit } from '@/lib/rate-limit';
import { devLimitsLifted } from '@/lib/dev-limits';
import { platformAccountShare, platformShareMessage, PLATFORM_SHARE_WINDOW_MS } from '@/lib/platform-model-budget';

/**
 * Count one platform-key call against the account's own share of the day's budget (`platformAccountShare`), or throw
 * the limiter's `QuotaError`. `isAdmin` comes from the verified token's claim. Server-only.
 */
export async function takePlatformShare(uid: string, isAdmin: boolean): Promise<void> {
  if (isAdmin || devLimitsLifted()) return;
  await assertRateLimit(`platform-model-day:${uid}`, platformAccountShare(), PLATFORM_SHARE_WINDOW_MS, platformShareMessage);
}
