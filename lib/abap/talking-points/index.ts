import { engineReads391Apply } from '../engine-reads-391-gate';
import { engineReads392Apply } from '../engine-reads-392-gate';
import { EFFECT_DETECTORS } from './effect';
import { OUTCOME_DETECTORS } from './outcome';
import { programOf } from './effect/program';
import { inOrder } from './order';
import { PRACTICE_DETECTORS } from './practice';
import { withEvidence } from './practice/evidence';
import type { TalkingPoint } from './types';
import { polished } from './wording';

export type { TalkingPoint } from './types';

/** All proven points of a program, the heaviest first, then in reading order. One point per kind and first line. */
export function talkingPoints(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  if (!source.trim() || !engineReads391Apply(options.engineVersion)) return [];
  const seen = new Set<string>();
  const next = engineReads392Apply(options.engineVersion);
  const found = [...EFFECT_DETECTORS, ...OUTCOME_DETECTORS, ...(next ? PRACTICE_DETECTORS : [])]
    .flatMap((detect) => detect(source, options))
    .filter((p) => {
      const key = `${p.kind}@${p.lineStart}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (next) return polished(inOrder(withEvidence(found, source, options.engineVersion)), programOf(source, options.engineVersion).nouns ?? new Set());
  return found.sort((a, b) => b.weight - a.weight || a.lineStart - b.lineStart);
}
