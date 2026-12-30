import type { EvidenceFinding } from './abap/evidence-model';
import { engineReadsApply } from './abap/engine-reads-gate';

/**
 * Whether a run of the program reaches the lines of a finding, in the words of the decision record ("code no run
 * reaches"), for every list of findings that leaves the product (3.9.1).
 *
 * The signed findings carry it (`unreachable`, `uncalled`) and the score lets such code go free from engine 3.8.0, but
 * the lists named the finding as High or Critical without a word. Nothing is recomputed here: a run signed before the
 * engine read this (3.0.18) says "Not recorded".
 *
 * "Yes" means that nothing in the source keeps a run away from the line, not that a run was observed there.
 */

type Reach = Pick<EvidenceFinding, 'lineStart' | 'unreachable' | 'uncalled'> & { lines?: number[] };

export const REACH_HEADER = 'Reached by a run';
export const REACHED = 'Yes';
export const NOT_REACHED = 'No: code no run reaches';
export const REACH_NOT_RECORDED = 'Not recorded';

/** The lines of these findings that stand in code no run reaches: none, all of them, or these. */
function notReached(findings: readonly Reach[]): 'none' | 'all' | number[] {
  const off = findings.filter((f) => f.unreachable || f.uncalled);
  if (off.length === 0) return 'none';
  if (off.length === findings.length) return 'all';
  return [...new Set(off.flatMap((f) => f.lines ?? [f.lineStart]))].sort((a, b) => a - b);
}

/** The cell of the column "Reached by a run" for the findings one row stands for. */
export function reachedCell(findings: readonly Reach[], engineVersion: string | null | undefined): string {
  const off = notReached(findings);
  if (off === 'all') return NOT_REACHED;
  if (off !== 'none') return `In part: ${off.length === 1 ? 'line' : 'lines'} ${off.join(', ')} in code no run reaches`;
  return engineReadsApply(engineVersion) && findings.length > 0 ? REACHED : REACH_NOT_RECORDED;
}

/** The same as a remark behind a finding's name; empty where a run reaches every line. */
export function reachNote(findings: readonly Reach[]): string {
  const off = notReached(findings);
  if (off === 'none') return '';
  return off === 'all' ? 'code no run reaches' : `${off.length === 1 ? 'line' : 'lines'} ${off.join(', ')} in code no run reaches`;
}

/** The findings of the signed run a worklist item was grouped from (`findingsWorklist`): its kind and its lines. */
export function findingsOfWorklistItem(item: { targetAnchor?: string; title?: string; location?: string }, findings: readonly EvidenceFinding[]): EvidenceFinding[] {
  const lines = new Set((/:([\d, ]+)$/.exec(item.location ?? '')?.[1] ?? '').split(',').map((l) => Number(l.trim())));
  const title = (item.title ?? '').replace(/ \(\d+×\)$/, '');
  const same = findings.filter((f) => f.kind === item.targetAnchor && lines.has(f.lineStart));
  const named = same.find((f) => f.title === title);
  return named ? same.filter((f) => (f.objectName || f.title) === (named.objectName || named.title)) : same;
}

/** The findings on one table of the data coupling, for the way it is used. */
export function findingsOfTable(table: string, access: string, findings: readonly EvidenceFinding[]): EvidenceFinding[] {
  const kind = /write/i.test(access) ? /-write$/ : /read/i.test(access) ? /-read$|^table-access$/ : null;
  return kind ? findings.filter((f) => kind.test(f.kind) && f.objectName?.trim().toUpperCase() === table.trim().toUpperCase()) : [];
}

/** The findings a stored run or project carries: the list, or the report that holds it. */
export function findingsOfRecord(evidence: unknown): EvidenceFinding[] {
  const list = Array.isArray(evidence) ? evidence : (evidence as { findings?: unknown } | null | undefined)?.findings;
  return Array.isArray(list) ? list.filter((f): f is EvidenceFinding => !!f && typeof f === 'object' && typeof (f as EvidenceFinding).lineStart === 'number') : [];
}
