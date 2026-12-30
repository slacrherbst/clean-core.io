import { useEffect, useState } from 'react';
import { businessViewOffThread } from '@/lib/bpmn/reading-exports-client';
import type { BusinessReading } from '@/lib/analyze-business-view';
import type { CustomerTexts } from '@/lib/abap/customer-texts';

/**
 * The reading of the source the Business view shows, for a page that needs its facts and rules but not its wording
 * (Analyze, Management). Off the page's thread, once per source and engine; the worker keeps the answer, so a reader who
 * comes from the Business view waits for nothing.
 */
export function useBusinessReading(source: string, engineVersion: string | null, customerTexts: CustomerTexts | null): { state: 'reading' | 'ready' | 'failed'; reading: BusinessReading | null } {
  const key = `${engineVersion ?? ''}\u0000${source}`;
  const [read, setRead] = useState<{ key: string; texts: CustomerTexts | null; reading: BusinessReading | null } | null>(null);
  useEffect(() => {
    if (!source.trim()) return;
    let cancelled = false;
    businessViewOffThread(source, engineVersion, customerTexts, null).then(
      (reading) => {
        if (!cancelled) setRead({ key, texts: customerTexts, reading });
      },
      () => {
        if (!cancelled) setRead({ key, texts: customerTexts, reading: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, source, engineVersion, customerTexts]);
  if (!source.trim()) return { state: 'failed', reading: null };
  const now = read && read.key === key && read.texts === customerTexts ? read : null;
  return { state: now ? (now.reading ? 'ready' : 'failed') : 'reading', reading: now?.reading ?? null };
}
