import { returnRateLimitSlot, takeRateLimitSlot } from '@/lib/rate-limit';
import { devLimitsLifted } from '@/lib/dev-limits';
import { platformAccountShare, platformShareMessage, PLATFORM_SHARE_WINDOW_MS } from '@/lib/platform-model-budget';

const shareKey = (uid: string) => `platform-model-day:${uid}`;

/**
 * Count one platform-key call against the account's own share of the day's budget (`platformAccountShare`), or throw
 * the limiter's `QuotaError`. `isAdmin` comes from the verified token's claim. Answers when it was counted, for
 * `returnPlatformShare`; `null` when nothing was. Server-only.
 */
export async function takePlatformShare(uid: string, isAdmin: boolean): Promise<number | null> {
  if (isAdmin || devLimitsLifted()) return null;
  return takeRateLimitSlot(shareKey(uid), platformAccountShare(), PLATFORM_SHARE_WINDOW_MS, platformShareMessage);
}

/** Give back the call `takePlatformShare` counted at `countedAt`: the provider was never asked. */
export async function returnPlatformShare(uid: string, countedAt: number): Promise<void> {
  await returnRateLimitSlot(shareKey(uid), countedAt);
}
