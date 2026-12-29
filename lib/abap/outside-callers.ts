import { formConvention } from './skeleton/recognisers';

/**
 * From engine 3.8.0: can something outside this source call its routines?
 *
 * "Nothing calls this routine" takes a finding out of the score since 3.8.0, so it has to be true, not merely
 * unseen. It is not established where
 *
 *   - a routine follows a calling convention of SAP: `FORM USEREXIT_…` (the standard program performs it) or
 *     `FORM entry USING return_code us_screen` (output control performs it);
 *   - the program runs nothing by itself — only declarations and subroutines. Such a source is a pool: a substitution
 *     or validation exit (`PROGRAM zrggbs000`), a print program, a collection of FORMs. Its callers are elsewhere.
 *
 * Pure.
 */
const PROCEDURE = /^(?:FORM|FUNCTION|METHOD|CLASS|INTERFACE|DEFINE)\b/i;
const PROCEDURE_END = /^(?:ENDFORM|ENDFUNCTION|ENDMETHOD|ENDCLASS|ENDINTERFACE|END-OF-DEFINITION)\b/i;
/** `FORM f TABLES in_par STRUCTURE itcsy out_par STRUCTURE itcsy`: the interface a SAPscript form performs a FORM with. */
const SAPSCRIPT_FORM = /^FORM\s[\s\S]*\b(?:STRUCTURE|LIKE)\s+ITCSY\b/i;

/** The FORMs of a source SAP performs by its calling conventions (upper-cased names). */
export function conventionForms(statements: ReadonlyArray<{ text: string }>): Set<string> {
  return new Set(statements.map(({ text }) => text.trim()).filter((s) => /^FORM\b/i.test(s) && (formConvention(s) || SAPSCRIPT_FORM.test(s)))
    .map((s) => /^FORM\s+([\w/]+)/i.exec(s)?.[1].toUpperCase() ?? ''));
}

/** `CLASS … DEFINITION DEFERRED | LOAD | LOCAL FRIENDS` opens no block. */
const NO_BLOCK = /^(?:CLASS\b[\s\S]*\bDEFINITION\s+(?:DEFERRED|LOAD|LOCAL\s+FRIENDS)|INTERFACE\s+\S+\s+(?:DEFERRED|LOAD))\b/i;
const DECLARATION =
  /^(?:REPORT|PROGRAM|TABLES|TYPES|TYPE-POOLS?|DATA|CONSTANTS|STATICS|FIELD-SYMBOLS|RANGES|NODES|CONTROLS|PARAMETERS?|SELECT-OPTIONS|SELECTION-SCREEN|INCLUDE|LOAD-OF-PROGRAM)\b/i;

export function calledFromOutside(statements: ReadonlyArray<{ text: string }>, options: { conventions?: boolean } = {}): boolean {
  let depth = 0;
  let runs = false;
  for (const { text } of statements) {
    const s = text.trim();
    if (!s) continue;
    if (options.conventions !== false && /^FORM\b/i.test(s) && formConvention(s)) return true;
    if (NO_BLOCK.test(s)) continue;
    if (PROCEDURE_END.test(s)) depth = Math.max(0, depth - 1);
    else if (PROCEDURE.test(s)) depth += 1;
    else if (depth === 0 && !DECLARATION.test(s)) runs = true;
  }
  return !runs;
}
