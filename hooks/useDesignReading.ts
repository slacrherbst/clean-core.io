'use client';

import { useEffect, useState } from 'react';
import type { ArchitectureContract } from '@/lib/architecture-contract';
import type { DesignReading } from '@/lib/design-reading';
import type { ItFindingRow } from '@/lib/it-findings';

/** The Design reading of a project's source, made in this browser. The engine part is loaded only here. */
export function useDesignReading(input: { source: string | null; engineVersion: string | null; findings: readonly ItFindingRow[] | null; contract: ArchitectureContract | null }): { reading: DesignReading | null; state: 'reading' | 'ready' | { reason: string } } {
  const { source, engineVersion, findings, contract } = input;
  const [reading, setReading] = useState<DesignReading | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!source?.trim() || !findings) return;
    let gone = false;
    void import('@/lib/design-reading')
      .then((m) => m.readDesign({ source, engineVersion, findings, contract }))
      .then(
        (r) => {
          if (gone) return;
          setReading(r);
          setFailed(false);
        },
        () => {
          if (!gone) setFailed(true);
        },
      );
    return () => {
      gone = true;
    };
  }, [source, engineVersion, findings, contract]);
  if (!source?.trim()) return { reading: null, state: { reason: 'This project holds no program code, so there is nothing to design from.' } };
  if (failed) return { reading: null, state: { reason: 'The program code could not be read here.' } };
  return { reading, state: reading ? 'ready' : 'reading' };
}
