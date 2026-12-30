/**
 * The access method of one database statement (scaffold version 28): its parameters, what a body writes to call it, and
 * what the interface and the default implementation say about it. `access-queries.ts` reads the statement; the types
 * come from the class contract (`scaffold-rap.ts`).
 *
 * Pure.
 */

import type { AccessPoint } from './access-layer';
import type { AccessQuery } from './access-queries';
import type { RapParam } from './rap-contract';

export interface QueryTypes {
  /** The type phrase of an operand at a line of the original; null where the program does not say it. */
  operand(actual: string, line: number): string | null;
  /** The phrase as a METHODS parameter can carry it. */
  param(phrase: string | null, hint: string, generic: 'table' | 'any'): string;
  /** The row type the class declares for a database table; null where it has none. */
  row(table: string): string | null;
}

type Site = NonNullable<AccessPoint['sites']>[number];

const byName = (q: AccessQuery) => !!q.target && !/[-<]/.test(q.target) && (q.corresponding || /^SELECT (?:SINGLE )?(?:FOR UPDATE )?(?:DISTINCT )?\* /i.test(q.statement));
/** The table a body may hand in as it is: the original fills it by column name, and replaces what it holds. */
const direct = (q: AccessQuery) => q.shape === 'rows' && !q.appending && !q.cursor && !q.loop && byName(q);
/** The structure a body may hand in as it is: the columns read land in it by name, its other components stay. */
const directRow = (q: AccessQuery) => q.shape === 'row' && !q.value && byName(q);

/** The parameters of a statement's method: the values of its condition in, its result back. */
export function queryParams(point: AccessPoint, types: QueryTypes): Array<RapParam & { optional: boolean }> {
  const q = point.query!;
  const sites = point.sites ?? [];
  const out: Array<RapParam & { optional: boolean }> = q.pairs.map((p) => {
    const at = sites.flatMap((s) => s.pairs.filter((x) => x.formal === p.formal).map((x) => ({ actual: x.actual, phrase: types.operand(x.actual, s.line) })));
    const phrases = new Set(at.map((a) => a.phrase?.toLowerCase() ?? ''));
    // Handed over from operands of different types, or of one the program does not say: any elementary value.
    const own = p.phrase ?? (phrases.size === 1 ? at[0].phrase : null);
    const table = p.section === 'tables';
    const phrase = own ? types.param(own, p.formal, table ? 'table' : 'any') : table ? 'TYPE ANY TABLE' : 'TYPE simple';
    return { name: p.formal, direction: 'importing', phrase, original: [...new Set(at.map((a) => a.actual))].join(', '), optional: false };
  });
  const back = (name: string, phrase: string, original: string, optional = false) => out.push({ name, direction: 'changing', phrase, original, optional });
  if (q.shape === 'rows') back('ct_rows', 'TYPE ANY TABLE', 'the rows read');
  else if (q.shape === 'count') back('cv_count', 'TYPE i', 'the number of rows');
  else if (q.shape === 'row' && q.value) back('cv_value', 'TYPE any', 'the value');
  else if (q.shape === 'row') {
    // The original's own structure is handed in where it fills one by name: its type is the original's, not the table's.
    const own = sites.some((s) => directRow(s.query ?? q));
    back('cs_row', (q.joined === 1 && !own ? types.row(q.tables[0].toLowerCase()) : null) ?? 'TYPE any', 'the row');
    back('cv_found', 'TYPE abap_bool', 'whether there is one', true);
  }
  return out;
}

/** The call a body writes at one place of the original: `read_bseg_by_belnr( EXPORTING iv_belnr = gs_pay-belnr CHANGING cs_row = ls_row cv_found = lv_found )`. */
export function queryCall(point: AccessPoint, site: Site): string {
  const q = site.query ?? point.query!;
  const imp = site.pairs.map((p) => `${p.formal} = ${/^[a-z]/i.test(p.actual) ? p.actual.toLowerCase() : p.actual}`);
  const chg =
    q.shape === 'rows' ? `ct_rows = ${direct(q) ? q.target : 'lt_rows'}` : q.shape === 'count' ? 'cv_count = lv_count' : q.shape === 'row' ? (q.value ? 'cv_value = lv_value' : `cs_row = ${directRow(q) ? q.target : 'ls_row'} cv_found = lv_found`) : '';
  const args = chg ? `${imp.length > 0 ? `EXPORTING ${imp.join(' ')} ` : ''}CHANGING ${chg}` : imp.join(' ');
  return `mo_access->${point.method}( ${args} )`.replace('(  )', '( )');
}

/** What a body does with the result, where the call alone does not say it. */
export function queryAfter(q: AccessQuery): string {
  const to = q.target?.toUpperCase();
  if (q.cursor) return '; no cursor: LOOP AT lt_rows stands where the original fetches';
  if (q.loop && q.shape === 'rows') return `; LOOP AT lt_rows stands for the lines up to ENDSELECT${to ? `, each row to ${to}` : ''}`;
  if (q.shape === 'rows' && !direct(q)) return `; the rows are the columns by name${to ? `: ${q.appending ? 'append them to' : 'fill'} ${to} from them` : ''}`;
  if (q.shape === 'row' && q.value) return to ? `; ${to} gets it` : '';
  if (q.shape === 'row' && !directRow(q)) {
    if (q.fields.length > 0 && q.fields.length === q.targets.length) return `; only where lv_found is set: ${q.targets.map((t, i) => `${t} = ls_row-${q.fields[i]}`).join(', ')}`;
    if (to) return `; only where lv_found is set, ${to} gets the columns read, in their order`;
  }
  return '';
}

const RESULT: Readonly<Record<AccessQuery['shape'], string>> = {
  rows: 'ct_rows gets every row found, filled by column name',
  row: 'cs_row gets the row, filled by column name, and cv_found says whether there is one',
  count: 'cv_count gets the number of rows',
  change: 'Changes the rows of this condition and only these columns',
  delete: 'Deletes the rows of this condition',
};

/** The statement and what the method answers, as plain sentences. */
export function queryWords(point: AccessPoint): { statement: string; result: string; values: string } {
  const q = point.query!;
  const values = q.pairs.map((p) => {
    const actuals = [...new Set((point.sites ?? []).flatMap((s) => s.pairs.filter((x) => x.formal === p.formal).map((x) => x.actual)))];
    return `${p.formal} is ${actuals.join(' or ')}`;
  });
  const limit = q.shape === 'rows' && q.cursor ? ' (the original fetches them through a cursor: here they come at once)' : '';
  return { statement: q.statement, result: `${q.value ? 'cv_value gets the value' : RESULT[q.shape]}${limit}`, values: values.join(', ') };
}
