/**
 * A routine that only shows what the run holds (RAP, scaffold version 28): the engine writes its body.
 *
 * `FORM show_alv` fills a field catalogue and calls the ALV for a global table. In the package the app shows that
 * table — the frame says so already — and nothing is left to port. Asked for a body all the same, the model left the
 * unit empty, and the whole package read as incomplete. Now such a unit has no fill region: the engine writes what is
 * left of it, no model is called, and the trace counts it as written by the engine.
 *
 * Every statement has to be one of a list's: the display itself, its layout, its declarations. One other statement —
 * a calculation, a SORT of the table — and the unit stays the model's. From engine 3.9.2 the shape of the list is no other
 * statement: group headings and totals (`AT NEW`, `AT END OF`, `SUM`), and a condition that only decides what is printed.
 * Which rows the app shows stays the open decision `readListOutput` puts into the frame.
 *
 * Pure: the engine's facts in.
 */

import type { AbapStatement } from '../abap/statement-reader';

export interface DisplayInput {
  /** The statements of the unit's lines a run reaches, in order, without the frame's own (FORM, METHOD). */
  statements: readonly AbapStatement[];
  /** Whether a name is a data object of the routine itself. */
  isLocal(name: string): boolean;
  /** The declared type of a data object as the original writes it, lower case; empty where it has none. */
  declaredAs(name: string): string;
  /** Whether a name is a global table of the run. */
  isGlobalTable(name: string): boolean;
  /** Whether a name is a global of the run a loop leaves its last row in. */
  isGlobal(name: string): boolean;
  /** From engine 3.9.2: group headings, totals and conditions of the list belong to it. */
  listShape?: boolean;
}

/** The statements that open, divide and close a group or a condition of a list. */
const SHAPE_OPEN = /^(?:AT\s+(?:NEW|END\s+OF|FIRST|LAST)\b|ON\s+CHANGE\s+OF\b|IF\b|CASE\b)/i;
const SHAPE_CLOSE = /^(?:ENDAT|ENDON|ENDIF|ENDCASE)$/i;
const SHAPE_BETWEEN = /^(?:ELSEIF|ELSE|WHEN)$/i;
/** A condition that calls something may do more than decide. */
const CALLS = /->|=>|[\w>]\(\s/;

const blank = (t: string) => t.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\|/g, "''");
/** Types of the list display: they exist only for it. */
const LIST_TYPE = /\b(?:slis_|lvc_|slis\b|kkblo_|cl_salv_|cl_gui_|cx_salv_|if_salv_)/i;
const LIST_OUTPUT = /^(?:WRITE|ULINE|SKIP|NEW-LINE|NEW-PAGE|FORMAT|RESERVE|POSITION|HIDE)$/i;

/** `matkl = 'A'`, `menge > gv_min`: a component against a literal or a global of the run, which the class has under the same name. */
function simpleTest(condition: string, input: DisplayInput): boolean {
  const value = /^\w+\s+(?:=|<>|<=?|>=?|EQ|NE|LT|LE|GT|GE)\s+(?:''|-?\d+|(\w+)(?:-\w+)?)$/i.exec(condition.trim());
  return !!value && (!value[1] || (input.isGlobal(value[1].toLowerCase()) && !input.isLocal(value[1].toLowerCase())));
}

/** The body of a unit that only shows, or null where it does anything else. */
export function displayBody(input: DisplayInput): string[] | null {
  const own = (name: string) => input.isLocal(name) || LIST_TYPE.test(input.declaredAs(name));
  const body: string[] = [];
  const shown = new Set<string>();
  let loop: { table: string; row: string | null } | null = null;
  let afterDisplay = false;
  let inCheck = false;
  let wrote = false;
  /** Open groups and conditions, and how many of them stood open at the loop. */
  let open = 0;
  let shaped = false;
  /** The loop over some rows, where its work area is read after it. */
  let lastRow: string[] | null = null;
  for (const s of input.statements) {
    let text = blank(s.text);
    const display = afterDisplay;
    afterDisplay = false;
    if (inCheck) {
      if (/^MESSAGE$/i.test(s.keyword)) continue;
      if (!/^ENDIF$/i.test(s.keyword)) return null;
      inCheck = false;
      continue;
    }
    if (/^(?:DATA|TYPES|CONSTANTS|FIELD-SYMBOLS|TRY|ENDTRY)$/i.test(s.keyword)) continue;
    if (/^CATCH\s+cx_salv_\w+(?:\s+cx_salv_\w+)*(?:\s+INTO\s+\S+)?$/i.test(text) || /^MESSAGE\s+\w+(?:->get_text\(\s*\))?\s+TYPE\s+''$/i.test(text)) continue;
    // `IF sy-subrc <> 0. MESSAGE … ENDIF.` right behind the display: what it reports cannot happen here.
    if (display && /^IF\s+sy-subrc\s*(?:<>|NE)\s*0$/i.test(text)) {
      inCheck = true;
      continue;
    }
    if (LIST_OUTPUT.test(s.keyword)) {
      if (/\sTO\s+<?[a-z_]/i.test(text)) return null;
      wrote = true;
      if (loop) shown.add(loop.table);
      continue;
    }
    if (input.listShape && !CALLS.test(text)) {
      if (SHAPE_OPEN.test(text)) {
        open += 1;
        shaped = true;
        continue;
      }
      if (open > 0 && SHAPE_CLOSE.test(s.keyword)) {
        open -= 1;
        continue;
      }
      if (open > 0 && SHAPE_BETWEEN.test(s.keyword)) continue;
      if (loop && /^(?:SUM|CHECK|CONTINUE)$/i.test(s.keyword)) {
        shaped = true;
        continue;
      }
      // Rows a condition of the loop leaves out. A global work area keeps the last row that fits: the loop stays for that.
      const some = /^(LOOP\s+AT\s+[\s\S]*?)\s+WHERE\s+([\s\S]+)$/i.exec(text);
      if (some) {
        const row = /\bINTO\s+([\w/]+)$/i.exec(some[1])?.[1].toLowerCase();
        const kept = !!row && input.isGlobal(row) && !input.isLocal(row);
        if (kept && !some[2].split(/\s+(?:AND|OR)\s+/i).every((c) => simpleTest(c, input))) return null;
        text = some[1];
        shaped = true;
        lastRow = kept ? [`${s.text.trim().replace(/\s+/g, ' ')}.`, 'ENDLOOP.'] : null;
      }
    }
    const head: RegExpExecArray | null = /^LOOP\s+AT\s+([\w/]+)(?:\[\])?(?:\s+(INTO|ASSIGNING|REFERENCE\s+INTO)\s+(?:(?:DATA|FIELD-SYMBOL)\(\s*)?(<?[\w/]+>?)(?:\s*\))?)?$/i.exec(text);
    if (head) {
      // A loop under a condition: the whole list may stay away, which nothing in the package would say.
      if (loop || open > 0 || !input.isGlobalTable(head[1].toLowerCase())) return null;
      const row = /^INTO$/i.test(head[2] ?? '') ? head[3].toLowerCase() : null;
      loop = { table: head[1].toLowerCase(), row: row && input.isGlobal(row) && !input.isLocal(row) ? row : null };
      continue;
    }
    if (/^ENDLOOP$/i.test(s.keyword) && loop) {
      // The loop leaves its last row in the global it reads into, and a later routine may read it there.
      if (lastRow) body.push(...lastRow);
      else if (loop.row) body.push(`IF ${loop.table} IS NOT INITIAL.`, `  ${loop.row} = ${loop.table}[ lines( ${loop.table} ) ].`, 'ENDIF.');
      loop = null;
      lastRow = null;
      continue;
    }
    if (loop) return null;
    if (/^CALL\s+FUNCTION\s+'REUSE_ALV_/i.test(s.text) || /\bcl_salv_table=>factory\s*\(/i.test(text)) {
      const table = /\b(?:t_outtab|t_table)\s*=\s*([\w/]+)/i.exec(text)?.[1].toLowerCase();
      if (table) {
        if (!input.isGlobalTable(table)) return null;
        shown.add(table);
      }
      afterDisplay = true;
      continue;
    }
    // A call on an object of the list (`lo_alv->display( )`), a value of its layout, its field catalogue.
    const call = /^(?:CALL\s+METHOD\s+)?([\w/]+)->/i.exec(text) ?? /^[\w/]+\s*=\s*([\w/]+)->/i.exec(text);
    if (call && LIST_TYPE.test(input.declaredAs(call[1].toLowerCase()))) {
      const table = /\b(?:it_outtab|t_table)\s*=\s*([\w/]+)/i.exec(text)?.[1].toLowerCase();
      if (table && !input.isGlobalTable(table)) return null;
      if (table) shown.add(table);
      continue;
    }
    const target = /^(?:CLEAR|REFRESH|FREE)\s*:?\s*([\w/]+)/i.exec(text)?.[1] ?? /^(?:APPEND|INSERT)\s+[\w/]+\s+(?:TO|INTO(?:\s+TABLE)?)\s+([\w/]+)$/i.exec(text)?.[1] ?? /^([\w/]+)(?:-[\w/]+)*\s*=(?![>=])/.exec(text)?.[1];
    if (target && own(target.toLowerCase()) && !/->|=>|[\w>]\(\s/.test(text)) continue;
    return null;
  }
  if ((shown.size === 0 && !wrote) || loop || inCheck || open > 0) return null;
  const names = shown.size > 0 ? [...shown].map((t) => t.toUpperCase()).join(', ') : 'lines of its list';
  if (shaped) return [`" Written by the engine: the original only prints ${names} here.`, shown.size > 0 ? '" The rows are the result of the run, and the app shows them; headings and totals of the list belong to the app.' : '" Lines of a list belong to the app.', ...body];
  return [`" Written by the engine: the original only shows ${names} here, and the app does that.`, ...body];
}
