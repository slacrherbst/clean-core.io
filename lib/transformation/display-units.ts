/**
 * A routine that only shows what the run holds (RAP, scaffold version 28): the engine writes its body.
 *
 * `FORM show_alv` fills a field catalogue and calls the ALV for a global table. In the package the app shows that
 * table — the frame says so already — and nothing is left to port. Asked for a body all the same, the model left the
 * unit empty, and the whole package read as incomplete. Now such a unit has no fill region: the engine writes what is
 * left of it, no model is called, and the trace counts it as written by the engine.
 *
 * Every statement has to be one of a list's: the display itself, its layout, its declarations. One other statement —
 * a calculation, a SORT of the table, a filter in the loop — and the unit stays the model's.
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
}

const blank = (t: string) => t.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\|/g, "''");
/** Types of the list display: they exist only for it. */
const LIST_TYPE = /\b(?:slis_|lvc_|slis\b|kkblo_|cl_salv_|cl_gui_|cx_salv_|if_salv_)/i;
const LIST_OUTPUT = /^(?:WRITE|ULINE|SKIP|NEW-LINE|NEW-PAGE|FORMAT|RESERVE|POSITION|HIDE)$/i;

/** The body of a unit that only shows, or null where it does anything else. */
export function displayBody(input: DisplayInput): string[] | null {
  const own = (name: string) => input.isLocal(name) || LIST_TYPE.test(input.declaredAs(name));
  const body: string[] = [];
  const shown = new Set<string>();
  let loop: { table: string; row: string | null } | null = null;
  let afterDisplay = false;
  let inCheck = false;
  let wrote = false;
  for (const s of input.statements) {
    const text = blank(s.text);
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
    const head: RegExpExecArray | null = /^LOOP\s+AT\s+([\w/]+)(?:\[\])?(?:\s+(INTO|ASSIGNING|REFERENCE\s+INTO)\s+(?:(?:DATA|FIELD-SYMBOL)\(\s*)?(<?[\w/]+>?)(?:\s*\))?)?$/i.exec(text);
    if (head) {
      if (loop || !input.isGlobalTable(head[1].toLowerCase())) return null;
      const row = /^INTO$/i.test(head[2] ?? '') ? head[3].toLowerCase() : null;
      loop = { table: head[1].toLowerCase(), row: row && input.isGlobal(row) && !input.isLocal(row) ? row : null };
      continue;
    }
    if (/^ENDLOOP$/i.test(s.keyword) && loop) {
      // The loop leaves its last row in the global it reads into, and a later routine may read it there.
      if (loop.row) body.push(`IF ${loop.table} IS NOT INITIAL.`, `  ${loop.row} = ${loop.table}[ lines( ${loop.table} ) ].`, 'ENDIF.');
      loop = null;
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
  if ((shown.size === 0 && !wrote) || loop || inCheck) return null;
  const names = shown.size > 0 ? [...shown].map((t) => t.toUpperCase()).join(', ') : 'lines of its list';
  return [`" Written by the engine: the original only shows ${names} here, and the app does that.`, ...body];
}
