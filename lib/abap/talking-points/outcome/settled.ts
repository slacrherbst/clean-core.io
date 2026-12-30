import type { Known } from './conditions';
import { isName, keyOf } from './names';
import type { Program } from './program';

/** The fixed value an assignment or a `CLEAR` gives a whole variable, or null. */
export function fixedValue(p: Program, i: number): { key: string; value: string } | null {
  const u = p.units[i];
  if (p.list[i].kind === 'Clear' && u.length === 2 && isName(u[1]) && !/-/.test(u[1])) return { key: keyOf(p.graph.symbols, u[1], i), value: '' };
  if (p.list[i].kind !== 'Assignment' || u.length !== 3 || u[1] !== '=' || !isName(u[0]) || /-(?!>)/.test(u[0])) return null;
  const x = u[2];
  const value = x === 'ABAP_TRUE' ? 'X' : x === 'ABAP_FALSE' || x === 'SPACE' ? '' : /^['`].*['`]$/.test(x) ? x.slice(1, -1).trimEnd().toUpperCase() : /^\d+$/.test(x) ? (Number(x) ? String(Number(x)) : '') : null;
  return value === null ? null : { key: keyOf(p.graph.symbols, u[0], i), value };
}

/** Two statements of one block with no other branch of it between them: whoever comes to one comes to the other. */
export function sameBranch(p: Program, a: number, b: number): boolean {
  if (p.tree.owner[a] !== p.tree.owner[b]) return false;
  for (let k = Math.min(a, b) + 1; k <= Math.max(a, b); k++) if (['ElseIf', 'Else', 'When', 'Catch'].includes(p.list[k].kind) && p.tree.owner[k] === p.tree.owner[a]) return false;
  return true;
}

/**
 * What a run that comes to a statement holds for certain behind it: the signs the same branch sets
 * (`gv_on_hold = 'X'` next to the change). Only for a variable nothing sets anew on the way on.
 */
export function settled(p: Program, i: number): Known {
  const { first, last } = p.range(p.routineOf(i));
  const values = new Map<string, string>();
  let ahead: ReadonlySet<number> | null = null;
  for (let k = first; k <= last; k++) {
    const set = fixedValue(p, k);
    if (!set || !sameBranch(p, k, i)) continue;
    ahead ??= p.walk([i]).seen;
    const others = (p.uses.get(set.key) ?? []).some((x) => x.statement !== k && !['read', 'test'].includes(x.mode) && ahead!.has(x.statement));
    if (!others) values.set(set.key, set.value);
  }
  return { value: (key, component) => (component === null ? values.get(key) ?? null : null), empty: () => false };
}

/** The statements that open the decisions around a statement, inside its routine, innermost first. */
export function askedBy(p: Program, i: number): number[] {
  const out: number[] = [];
  for (let b = p.tree.blocks[p.tree.owner[i]]; b && ['if', 'case'].includes(b.kind) || b && b.parent && ['loop', 'do', 'while', 'select', 'try'].includes(b.kind); b = b.parent!) {
    if (b.kind !== 'if' && b.kind !== 'case') continue;
    // The own branch first, then the questions it is the "else" of.
    out.push(...b.branches.map((x) => x.head).filter((h): h is number => h !== null && h < i).reverse());
    if (b.kind === 'case' && b.opener !== null && !out.includes(b.opener)) out.push(b.opener);
  }
  return out;
}
