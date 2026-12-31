/**
 * Two slips in a written ABAP body that the engine puts right itself, because nothing about them needs a decision.
 *
 * **The row of a loop.** `LOOP AT gt_items … DELETE gt_items INDEX sy-tabix`: `sy-tabix` belongs to the whole program,
 * and a method called in between, a READ TABLE or an APPEND may leave another number in it. The change would then hit
 * another row. The number is kept right behind the LOOP, and the change uses it.
 *
 * **A value nobody reads.** The same variable assigned twice in a row, where the second assignment does not read the
 * first: the first line is dropped. Only where its right side can do nothing but give a value, and the second one is a
 * text with a letter in it. The declaration is not read: such a text is a sign that the variable holds text, where no
 * value fails on its way in.
 *
 * Pure and deterministic.
 */
import { readStatements, type AbapStatement } from '../abap/statement-reader';

const LOOP_AT = /^LOOP\s+AT\s+(?!GROUP\b|SCREEN\b)([\w/]+(?:->[\w/]+)?)\b(?!-)/i;
const BY_ROW = /^(?:DELETE|MODIFY)\s+(?!TABLE\b)([\w/]+(?:->[\w/]+)?)\s(?:.*\s)?INDEX\s+sy-tabix\b/i;
/** Sets `sy-tabix` itself, or hands the control to code that may. The engine's own conditions (`when_g0154( )`) do not. */
const MOVES = /^(?:READ\s+TABLE|LOOP\s+AT|APPEND|INSERT|COLLECT|DESCRIBE|CALL|PERFORM|SELECT)\b|(?<![\w/])(?!when_g\d+\()[a-z_][\w/]*\(\s/i;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The body with the row number of a loop kept where a change by `sy-tabix` could hit another row. */
export function keptRowNumber(body: string): string {
  const statements = readStatements(body);
  const lines = body.split('\n');
  const loops: Array<{ table: string; at: AbapStatement; moved: boolean; readRow: boolean; uses: AbapStatement[] }> = [];
  const done: typeof loops = [];
  for (const st of statements) {
    if (st.keyword === 'ENDLOOP') {
      const loop = loops.pop();
      if (loop && loop.uses.length > 0) done.push(loop);
      continue;
    }
    const change = BY_ROW.exec(st.text);
    const inner = loops.at(-1);
    // A READ TABLE that looked the row up means its own number, not the loop's.
    if (change && inner && same(change[1], inner.table) && inner.moved && !inner.readRow) inner.uses.push(st);
    if (inner) {
      if (MOVES.test(st.text)) inner.moved = true;
      if (/^READ\s+TABLE\b/i.test(st.text) || /\bsy-tabix\s*=(?!=)/i.test(st.text)) inner.readRow = true;
    }
    if (st.keyword === 'LOOP') loops.push({ table: LOOP_AT.exec(st.text)?.[1] ?? '', at: st, moved: false, readRow: false, uses: [] });
  }
  if (loops.length > 0) return body;
  const taken = body.toLowerCase();
  let n = 0;
  const kept: Array<{ after: number; line: string }> = [];
  for (const loop of done.sort((a, b) => a.at.lineStart - b.at.lineStart)) {
    const end = loop.at.lineEnd - 1;
    if (!/\.\s*(?:".*)?$/.test(lines[end])) continue;
    let name: string;
    do name = `lv_row${n++ === 0 ? '' : n}`;
    while (new RegExp(`\\b${name}\\b`).test(taken));
    for (const use of loop.uses) {
      for (let i = use.lineStart - 1; i < use.lineEnd; i++) lines[i] = lines[i].replace(/\b(INDEX\s+)sy-tabix\b/i, `$1${name}`);
    }
    kept.push({ after: end, line: `${/^\s*/.exec(lines[loop.at.lineStart - 1])![0]}  DATA(${name}) = sy-tabix.` });
  }
  for (const k of kept.reverse()) lines.splice(k.after + 1, 0, k.line);
  return lines.join('\n');
}

const ASSIGN = /^([a-z_][\w/]*(?:-[\w/]+)*)\s*=\s*(.+)$/i;
/** Method calls that only give a value of the system. */
const GIVES = /\b(?:cl_abap_context_info=>\w+|lines|strlen|xstrlen|condense|to_upper|to_lower|abs|round)\(/gi;

/** A literal or a string template with a letter in its own text, outside the braces. */
const isWords = (value: string) => /^(?:'[^']*'|`[^`]*`|\|[^|]*\|)$/.test(value.trim()) && /[a-z]/i.test(value.replace(/\{[^}]*\}/g, ' '));

/** The body without an assignment the next statement overwrites unread. */
export function withoutOverwritten(body: string): string {
  const statements = readStatements(body);
  const lines = body.split('\n');
  const drop = new Set<number>();
  for (let i = 0; i + 1 < statements.length; i++) {
    const [a, b] = [statements[i], statements[i + 1]];
    const [first, second] = [ASSIGN.exec(a.text), ASSIGN.exec(b.text)];
    if (!first || !second || a.fromChain || b.fromChain || !same(first[1], second[1]) || !isWords(second[2])) continue;
    // Read in the second one, also inside a string template, or a call that may do more than give a value.
    if (new RegExp(`(?<![\\w/])${first[1].replace(/[/-]/g, '\\$&')}(?![\\w/])`, 'i').test(second[2])) continue;
    if (/[\w/]\(|\[/.test(first[2].replace(GIVES, ' ')) || /=>|->/.test(first[2].replace(GIVES, ' '))) continue;
    if (a.lineEnd >= b.lineStart || (i > 0 && statements[i - 1].lineEnd >= a.lineStart)) continue;
    // A comment between the two keeps its line.
    for (let l = a.lineStart; l <= a.lineEnd; l++) drop.add(l - 1);
  }
  return drop.size === 0 ? body : lines.filter((_, i) => !drop.has(i)).join('\n');
}
