/**
 * The last row a list leaves behind (engine 3.9.5).
 *
 * `LOOP AT gt_item INTO gs_item. WRITE / gs_item-ebeln. ENDLOOP.` only prints, and the app shows the table: nobody ports
 * the loop. But the original goes on with the last row in `gs_item`, and a later step that reads it there would work on an
 * empty one. `display-units.ts` keeps that row for a routine that is a unit of its own; where the list stands inside a
 * unit with other work - most often a small FORM folded into its caller - the frame says it, and a body that does not set
 * the work area is not complete.
 *
 * Named only where a statement is found that reads the work area with nothing filling it in between: backwards from the
 * reading statement, into the routines called before it, and out to where its own routine is called.
 *
 * Pure: statements in, rows out.
 */

import type { AbapStatement } from '../abap/statement-reader';
import type { BlockStructure } from '../abap/block-structure';

export interface LastRow {
  /** The line of the LOOP. */
  line: number;
  table: string;
  /** The global work area, as the source writes it. */
  row: string;
  /** What the head of the loop leaves out, as it stands there (`WHERE …`, `FROM … TO …`), or empty. */
  only: string;
  /** The first line that reads the row afterwards. */
  readAt: number;
}

const LIST_ONLY = /^(?:WRITE|ULINE|SKIP|NEW-LINE|NEW-PAGE|FORMAT|RESERVE|POSITION|HIDE|IF|ELSEIF|ELSE|ENDIF|CASE|WHEN|ENDCASE|AT|ENDAT|SUM)$/i;
const DECLARES = /^(?:DATA|TYPES|CONSTANTS|STATICS|FIELD-SYMBOLS|TABLES|FORM|ENDFORM|METHOD|ENDMETHOD)$/i;
const blank = (t: string) => t.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`/g, "''");
/** How far the way back is followed through calls. */
const DEPTH = 6;

export function lastRowsOfLists(input: {
  statements: readonly AbapStatement[];
  blocks: BlockStructure;
  isGlobal(name: string): boolean;
  isLocal(name: string, line: number): boolean;
}): LastRow[] {
  const { statements, blocks } = input;
  const containers = blocks.containers.filter((c) => c.kind === 'form' || c.kind === 'method');
  const homeOf = (s: AbapStatement) => containers.find((c) => s.lineStart >= c.lineStart && s.lineEnd <= c.lineEnd) ?? null;
  const homes = statements.map(homeOf);
  const bodies = new Map<unknown, number[]>();
  homes.forEach((h, i) => bodies.set(h, [...(bodies.get(h) ?? []), i]));
  const calledIn = statements.map((s) => {
    const name = /^PERFORM\s+([\w/]+)(?!\s*\()/i.exec(s.text)?.[1]?.toLowerCase();
    return name ? containers.find((c) => c.kind === 'form' && c.name.toLowerCase() === name) ?? null : null;
  });

  const out: LastRow[] = [];
  statements.forEach((s, at) => {
    const head = /^LOOP\s+AT\s+([\w/]+)(?:\[\])?\s+INTO\s+([\w/]+)(\s+(?:WHERE|FROM|TO)\s[\s\S]+)?$/i.exec(blank(s.text).trim());
    if (!head || !input.isGlobal(head[2].toLowerCase()) || input.isLocal(head[2].toLowerCase(), s.lineStart)) return;
    const inside = statements.filter((x) => (blocks.enclosing[x.index] ?? []).some((b) => b.openIndex === s.index) && x.index !== s.index && !/^ENDLOOP$/i.test(x.keyword));
    if (!inside.some((x) => /^WRITE$/i.test(x.keyword)) || !inside.every((x) => LIST_ONLY.test(x.keyword) && !/\sTO\s+<?[a-z_]/i.test(blank(x.text)))) return;
    const name = head[2].replace(/[/]/g, '\\/');
    const whole = `${name}(?![\\w/-])`;
    const fills = new RegExp(`\\b(?:INTO|TO|CORRESPONDING\\s+FIELDS\\s+OF|CHANGING|IMPORTING|USING)\\s+(?:CORRESPONDING\\s+FIELDS\\s+OF\\s+)?${whole}|=\\s*${whole}\\s*$|^(?:CLEAR|FREE|REFRESH)\\b[\\s\\S]*(?<![\\w/])${whole}|^${whole}\\s*=`, 'i');
    const names = new RegExp(`(?<![\\w/>-])${name}(?![\\w/])`, 'i');
    /** What reaches the point before `index`: this loop, another writer, or nothing on the way. */
    const before = (index: number, depth: number, seen: ReadonlySet<unknown>): 'list' | 'other' | null => {
      const home = homes[index];
      const own = bodies.get(home)!;
      for (let k = own.indexOf(index) - 1; k >= 0; k--) {
        const found = writer(own[k], depth);
        if (found) return found;
      }
      if (!home || depth >= DEPTH || seen.has(home)) return null;
      const from = calledIn.flatMap((c, i) => (c === home ? [before(i, depth + 1, new Set([...seen, home]))] : []));
      return from.includes('list') ? 'list' : from.find((f) => f) ?? null;
    };
    const writer = (index: number, depth: number): 'list' | 'other' | null => {
      if (index === at) return 'list';
      const x = statements[index];
      if (DECLARES.test(x.keyword)) return null;
      if (fills.test(blank(x.text).trim())) return 'other';
      const called = calledIn[index];
      if (!called || depth >= DEPTH) return null;
      const own = bodies.get(called) ?? [];
      for (let k = own.length - 1; k >= 0; k--) {
        const found = writer(own[k], depth + 1);
        if (found) return found;
      }
      return null;
    };
    const read = statements.find((x, i) => {
      if (i === at || inside.includes(x) || /^READ\s+(?:LINE|CURRENT)\b/i.test(x.text) || DECLARES.test(x.keyword) || /^(?:CLEAR|FREE|REFRESH)$/i.test(x.keyword)) return false;
      const text = blank(x.text).trim();
      const target = /^[^\s=(]+\s*=(?!=)\s*/.exec(text);
      return !fills.test(text) && names.test(target ? text.slice(target[0].length) : text) && before(i, 0, new Set()) === 'list';
    });
    if (read) out.push({ line: s.lineStart, table: head[1], row: head[2], only: head[3] ? s.text.trim().slice(-head[3].length).trim().replace(/\s+/g, ' ') : '', readAt: read.lineStart });
  });
  return out;
}

/** What the frame says about it. A table without an index, or a loop over a part of it, keeps the loop. */
export const lastRowNote = (r: LastRow, indexed: boolean): string =>
  `" L${r.line}: the list needs no loop here, but it leaves its last row in ${r.row.toUpperCase()}, and L${r.readAt} reads it there. ${r.only || !indexed ? `Keep the loop with an empty body: LOOP AT ${r.table} INTO ${r.row}${r.only ? ` ${r.only}` : ''}. ENDLOOP.` : `Keep the row: IF ${r.table} IS NOT INITIAL. ${r.row} = ${r.table}[ lines( ${r.table} ) ]. ENDIF.`}`;
