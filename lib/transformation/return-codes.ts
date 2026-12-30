/**
 * What `sy-subrc` stands for at a check, once the statement that set it is gone (RAP, scaffold version 28).
 *
 * `FETCH NEXT CURSOR … IF sy-subrc <> 0. EXIT. ENDIF.` asks whether the cursor is at its end. The access layer hands
 * all rows over at once, so there is no fetch and nothing to ask — but the fill check still demanded a call of the
 * guard's predicate, and a body wrote `DATA(lv_subrc) = 4. IF when_g0092( … ).` with an empty branch to satisfy it.
 * Now the frame says at the place why the check is gone (`answered`), and no body has to call it.
 *
 * Where the statement still has a counterpart, its answer comes back in another form (`cv_found`, the rows, an
 * exception): `shown` is what a body hands to the predicate instead of `sy-subrc`.
 *
 * Pure: statements in.
 */

import type { AbapStatement } from '../abap/statement-reader';
import type { EffectView } from './external-effects';

export interface ReturnCode {
  /** Why no body asks: the check can no longer end anything. */
  answered?: string;
  /** What the body hands over as `sy-subrc`. */
  shown?: string;
}

const blank = (t: string) => t.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\|/g, "''");
/** Statements that leave sy-subrc as it was, and openers a run passes on the way to the check. */
const KEEPS = /^(?:DATA|TYPES|CONSTANTS|STATICS|FIELD-SYMBOLS|CLEAR|REFRESH|FREE|MOVE|ADD|SUBTRACT|MULTIPLY|DIVIDE|COMPUTE|APPEND|WRITE|SORT|FORMAT|ULINE|SKIP|NEW-LINE|TRY|IF)$/i;

/** The statement whose return code the check reads; null where two could have set it. */
export function setterBefore(statements: readonly AbapStatement[], index: number): AbapStatement | null {
  for (let i = index - 1; i >= 0; i--) {
    const s = statements[i];
    if (KEEPS.test(s.keyword)) continue;
    const text = blank(s.text);
    // An assignment without a method call.
    if (/^<?[\w/]+>?(?:(?:-|->|=>)[\w/]+)*(?:\+\d+)?(?:\(\d+\))?\s*[-+*/]?=(?![>=])/.test(text) && !/[\w>]\(\s/.test(text.replace(/\b(?:VALUE|CONV|COND|SWITCH|CORRESPONDING|EXACT)\s+[\w#/]+\(/gi, ' ').replace(/\blines\(/gi, ' '))) continue;
    // ENDIF, ELSE, a loop's end, the head of the routine: more than one statement, or none, could have set it.
    if (/^(?:END\w*|ELSE|ELSEIF|WHEN|CASE|CATCH|CLEANUP|LOOP|DO|WHILE|FORM|METHOD|MODULE|FUNCTION|START-OF-SELECTION|INITIALIZATION|AT|REPORT|PROGRAM)$/i.test(s.keyword)) return null;
    return s;
  }
  return null;
}

/** Whether a plain condition on sy-subrc holds for one return code; null for any other condition. */
function holds(condition: string, code: number): boolean | null {
  const c = condition.trim().replace(/\s+/g, ' ');
  if (/^sy-subrc IS (?:NOT INITIAL)$/i.test(c)) return code !== 0;
  if (/^sy-subrc IS INITIAL$/i.test(c)) return code === 0;
  const m = /^sy-subrc (=|EQ|<>|NE|>|GT|>=|GE|<|LT|<=|LE) (\d+)$/i.exec(c);
  if (!m) return null;
  const n = Number(m[2]);
  const op = m[1].toUpperCase();
  return op === '=' || op === 'EQ' ? code === n : op === '<>' || op === 'NE' ? code !== n : op === '>' || op === 'GT' ? code > n : op === '>=' || op === 'GE' ? code >= n : op === '<' || op === 'LT' ? code < n : code <= n;
}

const ALWAYS_ZERO: ReadonlyArray<[RegExp, string]> = [
  [/^(?:COMMIT|ROLLBACK)\b/i, "RAP's save sequence ends the transaction, and the framework reports a save that fails"],
  [/^CALL\s+FUNCTION\s+'BAPI_TRANSACTION_(?:COMMIT|ROLLBACK)'/i, "RAP's save sequence ends the transaction, and the framework reports a save that fails"],
  [/^CALL\s+FUNCTION\s+'REUSE_ALV_/i, 'the app shows the list, so there is no display that can fail here'],
  [/^CLOSE\s+(?:CURSOR|DATASET)\b/i, 'there is nothing to close: the access layer hands everything over at once'],
];

/**
 * The return code a check on sy-subrc reads. `leavesWhen`: the condition under which the original leaves (for a CHECK
 * the opposite of what it says); `ending`: how it leaves.
 */
export function returnCodeAt(
  statements: readonly AbapStatement[],
  index: number,
  check: { condition: string; negated: boolean; ending: string },
  view: Pick<EffectView, 'queries' | 'kept'>,
  exception: string,
): ReturnCode {
  const setter = setterBefore(statements, index);
  if (!setter) return {};
  const leaves = (code: number): boolean | null => {
    const h = holds(check.condition, code);
    return h === null ? null : check.negated ? !h : h;
  };
  const only4 = leaves(0) === false && leaves(4) === true;
  const at = setter.lineStart;
  if (/^(?:FETCH|READ\s+DATASET)\b/i.test(setter.text)) {
    // It only leaves the loop that reads: a RETURN would leave the routine as well, and stays the body's.
    if (!only4 || !/^EXIT\b/i.test(check.ending)) return {};
    return { answered: /^FETCH/i.test(setter.text) ? `it ends the loop when the cursor at L${at} has no more rows. The access layer hands all rows over at once, and LOOP AT ends by itself` : `it ends the loop at the end of the file read at L${at}. The access layer hands all lines over at once, and LOOP AT ends by itself` };
  }
  const zero = ALWAYS_ZERO.find(([re]) => re.test(setter.text))?.[1] ?? (view.kept.some((k) => k.line === at && !k.stored) ? 'the class kept the value itself, so it is always there' : undefined);
  if (zero) return leaves(0) === false ? { answered: `it asks what L${at} returned: ${zero}` } : { shown: '0' };
  const q = view.queries.find((x) => x.line === at);
  if (q && /^(?:SELECT|OPEN)\b/i.test(setter.text)) {
    if (q.shape === 'row') return { shown: q.value ? '0' : 'COND #( WHEN lv_found = abap_true THEN 0 ELSE 4 )' };
    if (q.shape === 'count') return { shown: 'COND #( WHEN lv_count > 0 THEN 0 ELSE 4 )' };
    const rows = q.target && !q.appending && !q.loop && !/[-<]/.test(q.target) ? q.target : 'lt_rows';
    return { shown: `COND #( WHEN ${rows} IS NOT INITIAL THEN 0 ELSE 4 )` };
  }
  if (/^(?:CALL\s+(?:FUNCTION|TRANSACTION|CUSTOMER-FUNCTION)|SUBMIT|UPDATE|INSERT|DELETE|MODIFY|OPEN\s+DATASET)\b/i.test(setter.text)) return { shown: `<0, or 4 where ${exception} is caught>` };
  return {};
}
