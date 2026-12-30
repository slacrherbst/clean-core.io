import { typeOf, type SymbolTable } from './program';
import type { TypeUse } from './program';
import type { TalkingPoint } from '../types';
import { around, body, programOf, unitAround, type Program } from './program';
import { runOrder } from '../../run-order';
import { word } from './words';

/**
 * A group of a list that is broken into pieces because the list is not sorted by it.
 *
 * Proof: `AT NEW f` and `AT END OF f` of a `LOOP` start and end a group whenever `f`, or any field that stands before it
 * in the structure, changes from one row to the next. They do not look for the rest of the group further down. Records
 * of one `f` stand together only when the last `SORT` starts with `f` and nothing but fields of the group.
 */
export function groupsInPieces(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  for (const s of p.lines) {
    if (s.kind !== 'AtGroup' || s.dead) continue;
    const u = s.units.map((x) => x.up);
    const field = u[1] === 'NEW' ? u[2] : u[1] === 'END' && u[2] === 'OF' ? u[3] : undefined;
    const loop = around(p, s.index).find((b) => b.kind === 'loop');
    if (!field || !loop || loop.opener === null) continue;
    const table = p.lines[loop.opener].units.find((x, i) => i > 0 && x.kind === 'name' && x.up !== 'AT')?.up ?? '';
    const key = `${loop.id}|${field}`;
    if (told.has(key)) continue;
    const sort = lastSort(p, table, loop.first);
    if (!sort) continue;
    const by = sort.fields;
    if (!by.length || by.includes('(')) continue;
    const order = fieldsOf(p.table, table, s.index);
    const group = order?.includes(field) ? order.slice(0, order.indexOf(field) + 1) : null;
    const at = by.indexOf(field);
    const before = at < 0 ? by : by.slice(0, at);
    const foreign = before.filter((f) => !group?.includes(f));
    if (at === 0 || (at > 0 && (!group || !foreign.length))) continue;
    told.add(key);
    const said = word(p, `${table}-${field}`);
    const first = word(p, `${table}-${foreign[0] ?? by[0]}`);
    const inBlock = p.tree.blocks.find((b) => b.opener === s.index);
    if (!said && !(first && inBlock && u[1] === 'END')) continue;
    const sums = inBlock ? body(p, inBlock.branches[0]).some((x) => x.kind === 'Sum' || x.kind === 'Write') : false;
    out.push({
      kind: 'group-in-pieces',
      title: !said ? 'The subtotals of the list come in pieces' : `One ${said} can appear several times${sums && u[1] === 'END' ? ', each time with only a part of the total' : ' as a separate group'}`,
      detail: `The list is put in order by ${first ? `the ${first}` : 'another field'} first, so the entries of one ${said ?? 'group'} do not stand together. ${sums ? 'A subtotal is printed' : 'A new group starts'} every time the ${said ?? 'group'} changes.`,
      question: `Do you expect one ${sums ? 'total' : 'group'} per ${said ?? 'group'}?`,
      lineStart: s.row, lineEnd: s.endRow, proof: [sort.row, s.row].sort((a, b) => a - b), weight: 3,
    });
  }
  return out;
}

function lastSort(p: Program, table: string, before: number): { row: number; fields: string[] } | null {
  const sorts = p.lines.filter((s) => s.kind === 'Sort' && !s.dead && s.units[1]?.up === table);
  const unit = unitAround(p, before);
  const near = sorts.filter((s) => s.index < before && unitAround(p, s.index).id === unit.id).pop();
  const s = near ?? (sorts.length === 1 && runOrder(p, p.table)(sorts[0].index, before) ? sorts[0] : undefined);
  if (!s || (near && around(p, near.index).some((b) => ['if', 'case'].includes(b.kind)))) return null;
  const by = s.units.findIndex((x) => x.up === 'BY');
  if (by < 0) return null;
  return { row: s.row, fields: s.units.slice(by + 1).filter((x) => !/^(?:ASCENDING|DESCENDING|AS|TEXT|STABLE)$/.test(x.up)).map((x) => x.up) };
}

/** The components of a table's row in their order, where the source declares it. */
function fieldsOf(t: SymbolTable, name: string, at: number): string[] | null {
  let type: TypeUse | null = typeOf(t, name, at);
  for (let i = 0; type?.name && i < 6; i++) {
    if (type.name.startsWith('#')) return [...(t.components.get(type.name.slice(1))?.keys() ?? [])];
    const scopes = [t.routineScope[at], t.classAt[at] ? `class:${t.classAt[at]}` : null, 'global'].filter((x): x is string => !!x);
    const key = scopes.map((sc) => `${sc}|type|${type!.name}`).find((k) => t.components.has(k));
    if (key) return [...(t.components.get(key)?.keys() ?? [])];
    const alias: TypeUse | undefined = scopes.map((sc) => t.types.get(sc)?.get(type!.name as string)?.type).find((x) => x);
    const next: TypeUse | null = alias && alias.name !== type.name ? alias : typeOf(t, type.name, at);
    if (!next || next.name === type.name) return null;
    type = next;
  }
  return null;
}
