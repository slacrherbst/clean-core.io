'use client';

import { useEffect, useState } from 'react';
import type { ArchitectureContract } from '@/lib/architecture-contract';
import type { DesignReading } from '@/lib/design-reading';
import type { ItFindingRow } from '@/lib/it-findings';

/** The Design reading of a project's source, made in this browser. The engine part is loaded only here. */
export function useDesignReading({ source, engineVersion, findings, contract }: { source: string | null; engineVersion: string | null; findings: readonly ItFindingRow[] | null; contract: ArchitectureContract | null }): { reading: DesignReading | null; state: 'reading' | 'ready' | { reason: string } } {
  // Kept with what it was read from: a result of another source or other findings is never handed out.
  const [read, setRead] = useState<{ from: readonly unknown[]; reading: DesignReading | null } | null>(null);
  useEffect(() => {
    if (!source?.trim() || !findings) return;
    let gone = false;
    void import('@/lib/design-reading')
      .then((m) => m.readDesign({ source, engineVersion, findings, contract }))
      .then(
        (r) => {
          if (!gone) setRead({ from: [source, engineVersion, findings, contract], reading: r });
        },
        () => {
          if (!gone) setRead({ from: [source, engineVersion, findings, contract], reading: null });
        },
      );
    return () => {
      gone = true;
    };
  }, [source, engineVersion, findings, contract]);
  if (!source?.trim()) return { reading: null, state: { reason: 'This project holds no program code, so there is nothing to design from.' } };
  const current = read && [source, engineVersion, findings, contract].every((v, i) => v === read.from[i]) ? read : null;
  if (current && !current.reading) return { reading: null, state: { reason: 'The program code could not be read here.' } };
  return { reading: current?.reading ?? null, state: current ? 'ready' : 'reading' };
}
