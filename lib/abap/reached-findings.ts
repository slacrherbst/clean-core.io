import { engineReads390Apply } from './engine-reads-390-gate';

/**
 * The findings a target is built for: from engine 3.9.0 (`ENGINE_READS_390_FROM`, ADR-151) without those in code no run
 * reaches (`EvidenceFinding.unreachable`, `uncalled`) — nothing is rebuilt for them, so no successor and no write is
 * counted for them. The analysis lists and marks them. A run of an older engine keeps every finding.
 *
 * Pure, no engine import: client components call it.
 */
export function reachedFindings<T extends { unreachable?: unknown; uncalled?: unknown }>(findings: readonly T[], engineVersion: string | null | undefined): T[] {
  return engineReads390Apply(engineVersion) ? findings.filter((f) => !f.unreachable && !f.uncalled) : [...findings];
}
