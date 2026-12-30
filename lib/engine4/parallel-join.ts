/**
 * Where tasks started in parallel come together again: the routine a task names for its end, and whether a wait holds
 * for every task of the group.
 *
 * Pure: imports only `./`.
 */
import type { Block } from './blocks';
import type { CallGraph } from './calls';
import { unitsOf } from './statement-kinds';
import type { Statement } from './statements';

/** The statements of the routine a task names for its end; none when this source does not hold it. */
export function callbackBody(s: Statement, graph: CallGraph, blockById: ReadonlyMap<number, Block>, list: readonly Statement[]): readonly Statement[] {
  const u = unitsOf(s.tokens);
  const k = u.findIndex((w) => w === 'PERFORMING' || w === 'CALLING');
  if (k < 0) return [];
  const name = (u[k + 1] ?? '').replace(/^'|'$/g, '').replace(/^ME->/, '');
  const r = graph.routines.find((x) => (x.kind === 'form' || x.kind === 'method') && x.name === name);
  const b = r ? blockById.get(r.block) : undefined;
  return b ? list.slice(b.first, b.last + 1) : [];
}

/**
 * From 3.9.1: does this `WAIT UNTIL` hold until every task of the group has come back? Each task's callback has to
 * write a field the condition reads, component by component, and one that shows this very task: a counter or a list
 * (`gv_done = gv_done + 1`, `APPEND … TO gt_done`) counts for all of them, a plain value (`gv_a = 'X'`) for one task;
 * `gv_done = gv_done` changes nothing.
 * A condition with `OR` is met by one of its sides.
 */
export function waitsForEach(wait: readonly string[], callbacks: readonly (readonly Statement[])[]): boolean {
  const asked = new Set(wait.slice(wait.indexOf('UNTIL') + 1));
  if (asked.has('OR')) return false;
  const flags: string[][] = [];
  for (const body of callbacks) {
    const plain = new Set<string>();
    let counts = false;
    for (const s of body) {
      const u = unitsOf(s.tokens);
      const to = u[0] === 'ADD' || u[0] === 'APPEND' || u[0] === 'INSERT' ? u[u.lastIndexOf(u[0] === 'INSERT' ? 'TABLE' : 'TO') + 1]
        : u[0] === 'SUBTRACT' ? u[u.lastIndexOf('FROM') + 1] : null;
      // Adding or taking away zero changes nothing.
      if (to && asked.has(to)) { if (!(/^(?:ADD|SUBTRACT)$/.test(u[0]) && u[1] === '0')) counts = true; }
      else if (asked.has(u[0]) && /^[-+]=$/.test(u[1] ?? '')) counts ||= u[2] !== '0';
      else if (asked.has(u[0]) && u[1] === '=') { if (u.indexOf(u[0], 2) > 0) counts ||= u.slice(2).some((w, k, right) => /^(?:[-+]|&&|BASE)$/.test(w) && !(/^[-+]$/.test(w) && (right[k + 1] === '0' || (w === '+' && right[k - 1] === '0' && k === 1)))); else plain.add(u[0]); }
      else if (s.kind === 'Receive') for (let k = 1; k < u.length - 1; k++) if (u[k] === '=' && asked.has(u[k + 1])) plain.add(u[k + 1]);
    }
    if (counts) continue;
    flags.push([...plain]);
  }
  // One field of its own for each task that sets a plain value.
  const taken = new Map<string, number>();
  const place = (k: number, tried: Set<string>): boolean => flags[k].some((f) => {
    if (tried.has(f)) return false;
    tried.add(f);
    const holder = taken.get(f);
    if (holder !== undefined && !place(holder, tried)) return false;
    taken.set(f, k);
    return true;
  });
  return flags.every((_, k) => place(k, new Set()));
}
