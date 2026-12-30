'use client';

import { useEffect, useState } from 'react';
import type { CustomerTexts } from '@/lib/abap/customer-texts';
import type { DocumentationReading } from '@/lib/documentation-reading';
import type { ProcessDocument } from '@/lib/process-document';

/** The values, questions and gaps of the description, read from the source in this browser. The engine part is loaded only here. */
export function useDocumentationReading({ source, engineVersion, document, customerTexts }: { source: string | null; engineVersion: string | null; document: ProcessDocument | null; customerTexts: CustomerTexts | null }): DocumentationReading | null | 'failed' {
  // Kept with what it was read from: a result of another source or description is never handed out.
  const [read, setRead] = useState<{ from: readonly unknown[]; reading: DocumentationReading | 'failed' } | null>(null);
  useEffect(() => {
    if (!source?.trim() || !document) return;
    let gone = false;
    void import('@/lib/documentation-reading')
      .then((m) => m.readDocumentation({ source, engineVersion, document, customerTexts }))
      .then(
        (r) => {
          if (!gone) setRead({ from: [source, engineVersion, document, customerTexts], reading: r });
        },
        () => {
          if (!gone) setRead({ from: [source, engineVersion, document, customerTexts], reading: 'failed' });
        },
      );
    return () => {
      gone = true;
    };
  }, [source, engineVersion, document, customerTexts]);
  return read && [source, engineVersion, document, customerTexts].every((v, i) => v === read.from[i]) ? read.reading : null;
}
