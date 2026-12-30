import type { TalkingPoint } from '../types';
import type { Program } from './program';

/** A point on a statement, with the lines of every statement it rests on. */
export function point(p: Program, kind: string, weight: 1 | 2 | 3, lead: number, proof: readonly number[], title: string, detail: string, question: string): TalkingPoint {
  return {
    kind, title, detail, question, weight,
    lineStart: p.row(lead), lineEnd: p.list[lead].end.row,
    proof: [...new Set([p.row(lead), ...proof.map((i) => p.row(i))])].sort((a, b) => a - b),
  };
}
