import type { SymbolEntry } from '../../../engine4/symbols';
import { evaluate, type Known } from './conditions';
import { baseOf, isName, keyOf } from './names';
import type { Program, Walk } from './program';

/** What each formal parameter of a FORM or a method is given at every call the source holds: formal key → the units passed. */
export function passedTo(p: Program): Map<string, Array<{ unit: string; at: number }>> {
  const have = passed.get(p);
  if (have) return have;
  const out = new Map<string, Array<{ unit: string; at: number }>>();
  const blocks = new Map(p.graph.routines.map((r) => [r.key, r]));
  for (const e of p.graph.edges) {
    const r = e.to ? blocks.get(e.to) : undefined;
    if (!r || (r.kind !== 'form' && r.kind !== 'method')) continue;
    const scope = p.graph.symbols.byScope.get(`routine:${r.kind} ${r.name}#${r.block}`);
    if (!scope) continue;
    const u = p.units[e.statement];
    const put = (f: SymbolEntry, unit: string | undefined) => (out.get(`${f.scope}|${f.name}`) ?? out.set(`${f.scope}|${f.name}`, []).get(`${f.scope}|${f.name}`)!).push({ unit: unit ?? '?', at: e.statement });
    const formals = [...scope.values()].filter((x) => x.kind === 'formParameter' || x.kind === 'methodParameter');
    if (r.kind === 'form') {
      const given: Record<string, string[]> = { TABLES: [], USING: [], CHANGING: [] };
      let section = '';
      for (let i = 2; i < u.length; i++) { if (given[u[i]]) section = u[i]; else if (section && u[i] !== '[' && u[i] !== ']') given[section].push(u[i]); }
      // `PERFORM` passes by position over USING and CHANGING together.
      const values = [...given.USING, ...given.CHANGING];
      const order = [...formals.filter((f) => f.section === 'USING'), ...formals.filter((f) => f.section === 'CHANGING')].sort((a, b) => (a.section === b.section ? (a.position ?? 0) - (b.position ?? 0) : a.section === 'USING' ? -1 : 1));
      order.forEach((f, i) => put(f, values[i]));
      formals.filter((f) => f.section === 'TABLES').sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).forEach((f, i) => put(f, given.TABLES[i]));
      continue;
    }
    const importing = formals.filter((f) => f.section === 'IMPORTING');
    for (const f of formals) {
      const i = u.findIndex((x, k) => x === f.name && u[k + 1] === '=');
      if (i >= 0) put(f, u[i + 3] === undefined || !['(', '+', '-', '*', '&&', '[', '&'].includes(u[i + 3]) ? u[i + 2] : '?');
      else if (importing.length === 1 && f === importing[0] && !u.includes('EXPORTING')) {
        const open = u.lastIndexOf('(');
        put(f, open > 0 && u[open + 2] === ')' ? u[open + 1] : '?');
      } else if (f.optional || f.default !== undefined) put(f, f.default?.toUpperCase() ?? '');
      else if (f.section === 'IMPORTING') put(f, '?');
    }
  }
  passed.set(p, out);
  return out;
}
const passed = new WeakMap<Program, Map<string, Array<{ unit: string; at: number }>>>();

export interface Assumed { known: Known; walk: Walk; values: ReadonlyMap<string, string> }

/**
 * The run of the program when some options have a fixed value: which statements it still can come to. A variable that
 * only takes over an option has the option's value; a variable every filling statement of which this run does not come
 * to keeps its start value, a table stays empty. Worked until nothing changes.
 */
export function assume(p: Program, options: ReadonlyMap<string, string>): Assumed {
  const values = new Map(options);
  let start = new Map<string, string>();
  const empty = new Set<string>();
  const make = (): Known => {
    const v = new Map(values);
    const s = start;
    const e = new Set(empty);
    return {
      value: (key, component) => (component === null ? v.get(key) ?? s.get(key) ?? constantOf(p, key) : s.get(key) === '' ? '' : null),
      empty: (key) => e.has(key),
    };
  };
  // Names that only hand the option on.
  const formals = passedTo(p);
  for (let round = 0; round < 4; round++) {
    const known = make();
    const before = values.size;
    const of = (unit: string, at: number): string | null => (isName(unit) && baseOf(unit) === unit.replace(/^ME->/, '') ? values.get(keyOf(p.graph.symbols, unit, at)) ?? null : null);
    for (const [key, given] of formals) {
      if (values.has(key) || !given.length) continue;
      const v = given.map((g) => of(g.unit, g.at));
      if (v.every((x) => x !== null && x === v[0])) values.set(key, v[0]!);
    }
    for (const [key, uses] of p.uses) {
      if (values.has(key)) continue;
      const sets = uses.filter((x) => x.mode !== 'read' && x.mode !== 'test');
      if (sets.length !== 1 || sets[0].mode !== 'write') continue;
      const at = sets[0].statement;
      const u = p.units[at];
      if (p.list[at].kind !== 'Assignment' || u[1] !== '=' || baseOf(u[0]) !== u[0].replace(/^ME->/, '')) continue;
      if (u.length === 3) { const v = of(u[2], at); if (v !== null) values.set(key, v); }
      else if (u[2] === 'XSDBOOL' && u.some((x) => of(x, at) !== null)) { const t = evaluate(p, u.slice(4, -1), at, known); if (t !== null) values.set(key, t ? 'X' : ''); }
    }
    if (values.size === before) break;
  }
  let known = make();
  let walk = p.walk(entries(p), { known, up: false });
  for (let round = 0; round < 5; round++) {
    const next = new Map<string, string>();
    empty.clear();
    for (const [key, uses] of p.uses) {
      if (values.has(key)) continue;
      const entry = declared(p, key);
      if (!entry || !['data', 'statics', 'attribute', 'inline'].includes(entry.kind)) continue;
      if (entry.scope === 'global' && !p.standalone) continue;
      if (entry.kind === 'attribute' && entry.visibility === 'public' && !entry.type.table) continue;
      if (uses.some((x) => ['write', 'fill', 'open'].includes(x.mode) && walk.seen.has(x.statement))) continue;
      if (!uses.some((x) => ['write', 'fill', 'open'].includes(x.mode))) continue;
      const raw = entry.value;
      const v = raw === undefined ? '' : /^['`].*['`]$/.test(raw) ? raw.slice(1, -1).trimEnd().toUpperCase() : /^\d+$/.test(raw) ? (Number(raw) === 0 ? '' : String(Number(raw))) : null;
      if (v !== null) next.set(key, v);
      if (v === '') empty.add(key);
    }
    if (next.size === start.size && round > 0) break;
    start = next;
    known = make();
    walk = p.walk(entries(p), { known, up: false });
  }
  return { known, walk, values };
}

const entries = (p: Program): readonly number[] => p.entryPoints;

export function declared(p: Program, key: string): SymbolEntry | null {
  const cut = key.lastIndexOf('|');
  return p.graph.symbols.byScope.get(key.slice(0, cut))?.get(key.slice(cut + 1)) ?? null;
}

function constantOf(p: Program, key: string): string | null {
  const e = declared(p, key);
  if (e?.kind !== 'constant' || !e.value) return null;
  if (/^['`].*['`]$/.test(e.value)) return e.value.slice(1, -1).trimEnd().toUpperCase();
  const w = e.value.toUpperCase();
  return w === 'ABAP_TRUE' ? 'X' : w === 'ABAP_FALSE' || w === 'SPACE' ? '' : /^\d+$/.test(w) ? (Number(w) === 0 ? '' : String(Number(w))) : null;
}
