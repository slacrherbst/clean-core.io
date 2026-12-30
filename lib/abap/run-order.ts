import type { Block, BlockTree } from '../engine4/blocks';
import { callGraph } from '../engine4/calls';
import type { Statement } from '../engine4/statements';
import { routineScopeKey, type SymbolTable } from '../engine4/symbols';

/**
 * Whether one statement of a source is known to run before another, also across routines — engine 3.9.1.
 *
 * Inside a routine the order of the text decides. Across routines the calls do: a statement of a FORM happens where the
 * FORM is performed. What the calls do not settle — a routine nothing here calls, two entry points — is not known, and
 * the answer is no. A branch either statement stands in is not looked at.
 */
const EVENTS = ['LOAD-OF-PROGRAM', 'INITIALIZATION', 'AT SELECTION-SCREEN', 'START-OF-SELECTION', 'GET', 'END-OF-SELECTION'];

export function runOrder(parsed: { statements: readonly Statement[]; tree: BlockTree }, table: SymbolTable): (first: number, then: number) => boolean {
  const { statements, tree } = parsed;
  let sites: Map<string, number[]> | null = null;
  const callsOf = (scope: string): readonly number[] => {
    if (!sites) {
      sites = new Map();
      const graph = callGraph(statements, tree, { chains: true });
      const scopeOf = new Map(graph.routines.map((r) => [r.key, routineScopeKey(tree.blocks[r.block])]));
      for (const e of graph.edges) {
        const to = e.to ? scopeOf.get(e.to) : undefined;
        if (to) sites.set(to, [...(sites.get(to) ?? []), e.statement]);
      }
    }
    return sites.get(scope) ?? [];
  };
  /** Every place of the source the statement runs at: itself, the calls of its routine, the calls of those. */
  const places = new Map<number, Set<number>>();
  const placesOf = (at: number): Set<number> => {
    const have = places.get(at);
    if (have) return have;
    const out = new Set([at]);
    for (const i of out) {
      const scope = table.routineScope[i];
      if (scope) for (const call of callsOf(scope)) out.add(call);
    }
    places.set(at, out);
    return out;
  };
  /** The events of a report in the order they run in; a dynpro module comes with the screens the program calls. */
  const phase = (at: number): number => {
    for (let b: Block | null = tree.blocks[tree.owner[at]] ?? null; b; b = b.parent) {
      if (b.kind === 'module') return EVENTS.length;
      if (b.kind !== 'event') continue;
      const k = EVENTS.findIndex((e) => b!.name?.startsWith(e));
      return k < 0 ? EVENTS.length : k;
    }
    return EVENTS.indexOf('START-OF-SELECTION');
  };
  const constructs = (at: number): boolean => /^routine:method (?:CLASS_)?CONSTRUCTOR#/.test(table.routineScope[at] ?? '');

  return (first, then) => {
    if (constructs(first) && !constructs(then) && table.classAt[first] === table.classAt[then]) return true;
    const later = [...placesOf(then)];
    return [...placesOf(first)].some((a) => later.some((b) => {
      const scope = table.routineScope[a];
      if (scope !== table.routineScope[b]) return false;
      const by = scope ? 0 : phase(a) - phase(b);
      return by < 0 || (by === 0 && a < b);
    }));
  };
}
