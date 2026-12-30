/**
 * The technical type of an SAP field a declaration names and ABAP Cloud does not release (release 3.9.3).
 *
 * `TYPE bseg-dmbtr` became `TYPE string`, and so did a rate, a quantity and the difference the original calculates from
 * them: the arithmetic then ran on text. Two sources, in this order:
 *
 *   1. a field name whose dictionary type is the same wherever SAP's tables use it (`KNOWN_FIELD_TYPES`): amounts,
 *      quantities, rates and factors as packed numbers, dates, times, years and periods. An amount is as wide as
 *      S/4HANA's longest one, so nothing is cut off;
 *   2. the code: a variable it calculates with, compares with a number or fills from a number is a number
 *      (`readNumericUse`). Its places are not known here, so it is `decfloat34`, which holds any packed value exactly,
 *      and the class says that the type is derived.
 *
 * Everything else stays `string`: text only.
 *
 * Pure: statements in, types out.
 */

import type { AbapStatement } from '../abap/statement-reader';

/** The type of a number whose places the source does not say. */
export const DERIVED_NUMBER = 'decfloat34';

const each = (names: string, type: string) => names.split(' ').map((n) => [n, type] as const);
const KNOWN_FIELD_TYPES: ReadonlyMap<string, string> = new Map([
  // Amounts in a currency: two places in the dictionary, up to 23 digits since S/4HANA.
  ...each(
    'dmbtr wrbtr dmbe2 dmbe3 hsl wsl ksl osl tsl netwr brtwr effwr mwsbp wavwr netpr stprs verpr salk3 kwert skfbt sknto wskto hwbas fwbas hwste fwste wmwst mwsts nebtr wtgbtr wkgbtr wogbtr rmwwr rwbtr pswbt bwert kzwi1 kzwi2 kzwi3 kzwi4 kzwi5 kzwi6',
    'p LENGTH 12 DECIMALS 2',
  ),
  ...each(
    'menge kwmeng klmeng lfimg fkimg fklmg labst insme speme einme umlme bdmng enmng gamng gmnga igmng wemng wamng ktmng lsmng bpmng erfmg lbkum omeng bmeng lgmng clabs cinsm cspem vemng ntgew brgew volum',
    'p LENGTH 8 DECIMALS 3',
  ),
  ...each('kursf ukurs wkurs kurrf kursk kurs2 kurs3', 'p LENGTH 5 DECIMALS 5'),
  ...each('ffact tfact', 'p LENGTH 5 DECIMALS 0'),
  ...each('peinh umrez umren bpumz bpumn zbd1t zbd2t zbd3t', 'p LENGTH 3 DECIMALS 0'),
  ...each('budat bldat cpudt erdat ersda laeda aedat bedat eindt lfdat wadat fkdat audat vdatu edatu zfbdt augdt valut datab datbi kdatb kdate prsdt gstrp gltrp begda endda', 'd'),
  ...each('cputm erzet uzeit', 't'),
  ...each('gjahr mjahr', 'n LENGTH 4'),
  ...each('monat', 'n LENGTH 2'),
]);

/** The built-in type of a field of an SAP table by its name, or null when it is not certain. */
export const knownFieldType = (field: string): string | null => KNOWN_FIELD_TYPES.get(field.toLowerCase()) ?? null;

export interface NumericUse {
  /** Variables and components the code uses as numbers, by their last name, lower case (`gs_item-rate` → `rate`). */
  names: ReadonlySet<string>;
  /** Dictionary fields such a variable is declared by (`zmm_ctl-factor`), lower case. */
  fields: ReadonlySet<string>;
}

const blank = (t: string) => t.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\|/g, "''");
/** An operand: a data object with its components, a field symbol, a reference. Never a system field. */
const OPERAND = String.raw`(?:<?[a-z_][\w/]*>?)(?:(?:-|->)[a-z_][\w/]*)*`;
const last = (operand: string) => operand.toLowerCase().replace(/[<>]/g, ' ').trim().split(/[- ]+/).pop()!;
const ELEMENTARY = /\bTYPE\s+(?:p|i|int8|f|decfloat16|decfloat34)\b(?![-/])/i;
/** A date plus days is a date: such a statement says nothing about a number. */
const DATES = /\bsy-(?:datum|uzeit|datlo|timlo)\b/i;

/** What the code itself says is a number. */
export function readNumericUse(statements: readonly Pick<AbapStatement, 'text' | 'keyword'>[]): NumericUse {
  const names = new Set<string>();
  const declared = new Set<string>();
  const typedBy: Array<[string, string]> = [];
  for (const s of statements) {
    const d = /^(?:DATA|CLASS-DATA|STATICS|CONSTANTS|TYPES|PARAMETERS?)\s*:?\s*([\w/]+)(?:\(\d+\))?\s+([\s\S]*)$/i.exec(s.text);
    if (d && ELEMENTARY.test(blank(d[2]))) declared.add(d[1].toLowerCase());
    for (const m of s.text.matchAll(/([\w/]+)\s*\)?\s+(?:TYPE|LIKE)\s+([\w/]+-[\w/]+)(?![\w/-])/gi)) typedBy.push([m[1].toLowerCase(), m[2].toLowerCase()]);
  }
  const moves: Array<[string, string]> = [];
  const add = (operand: string | undefined) => {
    if (operand && !/^(?:sy|syst)-/i.test(operand) && !/^(?:div|mod|and|or|not|abs|to|from|by|then|else|when)$/i.test(operand)) names.add(last(operand));
  };
  for (const s of statements) {
    // `WRITE: / name` starts a line, `SELECT *` names every column: neither is a calculation.
    if (/^(?:TYPES|TABLES|SELECT-OPTIONS|INCLUDE|WRITE|ULINE|SKIP|FORMAT|NEW-LINE|MESSAGE|POSITION)$/i.test(s.keyword) || DATES.test(s.text)) continue;
    if (/^(?:SELECT|OPEN|WITH)$/i.test(s.keyword)) {
      for (const m of blank(s.text).matchAll(/\b(?:SUM|AVG)\(\s*(?:\w+~)?([a-z_]\w*)\s*\)/gi)) add(m[1]);
      continue;
    }
    // `'0.92'` is how ABAP writes a number with places; a literal without places may be a key or a flag.
    const text = blank(s.text.replace(/'-?\d+\.\d+'/g, '0'));
    // Both sides of an arithmetic operator (blanks around it: `a-b` is a component).
    for (const m of text.matchAll(new RegExp(String.raw`(?:^|[\s(])(${OPERAND})\s+(?:[-+*/]|\*\*|DIV|MOD)(?=\s)`, 'gi'))) add(m[1]);
    for (const m of text.matchAll(new RegExp(String.raw`\s(?:[-+*/]|\*\*|DIV|MOD)\s+(?:\(\s*)*(${OPERAND})(?![\w/(-])`, 'gi'))) add(m[1]);
    // The target of a calculation, and of a number.
    const assign = new RegExp(String.raw`^(?:COMPUTE\s+)?(${OPERAND})\s*(?:[-+*/]?=)\s*([\s\S]+)$`, 'i').exec(text);
    if (assign) {
      let depth = 0;
      const top = [...assign[2]].map((c) => (c === '(' ? (depth++, ' ') : c === ')' ? (depth--, ' ') : depth > 0 ? ' ' : c)).join('');
      if (/\s(?:[-+*/]|\*\*|DIV|MOD)\s/i.test(` ${top} `) || /^(?:abs|round|floor|ceil|trunc|frac)\(/i.test(assign[2])) add(assign[1]);
      const from = new RegExp(String.raw`^(${OPERAND})$`, 'i').exec(assign[2].trim());
      if (from) moves.push([last(assign[1]), last(from[1])]);
    }
    // Compared with, or filled from, a number: `rate > 0`, `rate = 1`, `VALUE #( rate = 1 )`.
    for (const m of text.matchAll(new RegExp(String.raw`(?:^|[\s(])(${OPERAND})\s*(?:<>|>=|<=|=|<|>|\b(?:EQ|NE|GT|GE|LT|LE)\b)\s*-?\d+(?![\w.])`, 'gi'))) add(m[1]);
    const old = new RegExp(String.raw`^(?:ADD|SUBTRACT)\s+\S+\s+(?:TO|FROM)\s+(${OPERAND})|^(?:MULTIPLY|DIVIDE)\s+(${OPERAND})\s+BY\b`, 'i').exec(text);
    if (old) add(old[1] ?? old[2]);
  }
  // `gs_item-tolerance = gc_limit` with a packed constant: the target is a number too.
  for (let changed = true; changed; ) {
    changed = false;
    for (const [to, from] of moves) {
      if (!names.has(to) && declared.has(from)) {
        names.add(to);
        changed = true;
      }
    }
  }
  return { names, fields: new Set(typedBy.filter(([n]) => names.has(n)).map(([, f]) => f)) };
}

/**
 * The type of `DATA(x) = <expression>` where the expression is a calculation: `i` for whole numbers only, else the
 * derived number. Null for anything that is no calculation.
 */
export function calculatedType(expression: string, isInteger: (operand: string) => boolean): string | null {
  const text = blank(expression.replace(/'-?\d+\.\d+'/g, '0.0'));
  let depth = 0;
  const top = [...text].map((c) => (c === '(' ? (depth++, ' ') : c === ')' ? (depth--, ' ') : depth > 0 ? ' ' : c)).join('');
  if (!/\s(?:[-+*/]|\*\*|DIV|MOD)\s/i.test(` ${top} `) && !/^(?:abs|round|floor|ceil|trunc|frac)\(/i.test(text.trim()) && !/^\(\s[\s\S]*\s[-+*/]\s/.test(text.trim())) return null;
  if (DATES.test(expression)) return null;
  const operands = [...text.matchAll(new RegExp(String.raw`(?<![\w-])(${OPERAND})(?!\w|\()`, 'gi'))].map((m) => m[1]).filter((o) => !/^(?:div|mod)$/i.test(o));
  return !/\s\/\s|\*\*|0\.0|\w\(/.test(text) && operands.every(isInteger) ? 'i' : DERIVED_NUMBER;
}
