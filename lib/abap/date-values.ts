import type { BusinessRule } from './business-rule-set';
import type { AbapStatement } from './statement-reader';
import { formatTextDate } from '../format';

/**
 * Dates in the explained business rules (3.9.0). ABAP writes a date as eight digits, `'20201231'`, and the explanation
 * read them as a number: "Posting date below 20,201,231", with the example "20,201,232", a day no calendar has. The
 * value is a date only when it is a calendar day and the field or constant it belongs to holds dates; an amount of
 * 20,201,231 stays an amount.
 *
 * Pure.
 */

const DAY_MS = 86_400_000;

/** The day eight digits name, or null: a real calendar day from 1900 to 2100, or the "no end" date 9999-12-31. */
function dayOf(value: string): Date | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  if ((year < 1900 || year > 2100) && value !== '99991231') return null;
  const at = new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3])));
  return at.getUTCMonth() === Number(m[2]) - 1 && at.getUTCDate() === Number(m[3]) ? at : null;
}

const NUMBER_TYPE = /^(?:i|int8|p|f|decfloat(?:16|34)?)$/;
const DATE_TYPE = /^(?:d|dats|datum|(?:sy|syst)-dat(?:um|lo))$/;
/** The last part of a field name that says "date": `budat`, `datab`, `valid_date`, `cutoff_datum`. */
const DATE_NAME = /(?:^|_)(?:[a-z]{2}dat|dat(?:um|ab|bi)|vdatu|edatu|date)$/;
const lastPart = (name: string): string => name.toLowerCase().split(/->|=>|-|~/).filter(Boolean).pop() ?? '';

/** The declared type of every constant, variable and parameter, lower case. */
export function declaredScalarTypes(statements: readonly AbapStatement[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of statements) {
    if (!/^(?:CONSTANTS|DATA|STATICS|CLASS-DATA|PARAMETERS?)$/i.test(s.keyword)) continue;
    for (const m of s.text.matchAll(/([\w/]+)(?:\(\d+\))?\s+(?:TYPE|LIKE)\s+([\w/-]+)/gi)) {
      if (!out.has(m[1].toLowerCase())) out.set(m[1].toLowerCase(), m[2].toLowerCase());
    }
  }
  return out;
}

function holdsDates(name: string | null | undefined, types: ReadonlyMap<string, string>): boolean {
  if (!name) return false;
  const type = types.get(name.toLowerCase());
  if (type && NUMBER_TYPE.test(type)) return false;
  if (type && (DATE_TYPE.test(type) || DATE_NAME.test(lastPart(type)))) return true;
  return DATE_NAME.test(lastPart(name)) || DATE_TYPE.test(name.toLowerCase());
}

/** The eight-digit values of a rule that are dates: their field, or the constant that carries them, holds dates. */
export function dateValuesOf(rule: Pick<BusinessRule, 'parameters'>, types: ReadonlyMap<string, string>): string[] {
  const out = new Set<string>();
  for (const p of rule.parameters) {
    if (!holdsDates(p.subject, types) && !holdsDates(p.viaConstant, types)) continue;
    for (const raw of [p.literal, ...p.values]) {
      const value = raw.trim().replace(/^(['`])(.*)\1$/, '$2');
      if (dayOf(value)) out.add(value);
    }
  }
  return [...out];
}

const grouped = (digits: string): string => digits.replace(/\B(?=(?:\d{3})+$)/g, ',');

/** A sentence with those values as dates, "31 Dec 2020"; the value beside one, which an example names, is the day beside it. */
export function withDatesInWords(text: string, values: readonly string[]): string {
  const words = new Map<string, string>();
  for (const step of [0, -1, 1]) {
    for (const value of values) {
      const digits = String(Number(value) + step);
      const day = formatTextDate(new Date(dayOf(value)!.getTime() + step * DAY_MS));
      for (const written of [digits, grouped(digits)]) if (day && !words.has(written)) words.set(written, day);
    }
  }
  return text.replace(/(?<![\w.,])(?:\d{8}|\d{2},\d{3},\d{3})(?![\w]|[.,]\d)/g, (m) => words.get(m) ?? m);
}

/** Every text of an explanation with its dates in words; ids and anchors stay. */
export function datesInWords<T>(of: T, values: readonly string[]): T {
  if (values.length === 0) return of;
  const walk = (v: unknown): unknown =>
    typeof v === 'string'
      ? withDatesInWords(v, values)
      : Array.isArray(v)
        ? v.map(walk)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v;
  return walk(of) as T;
}
