import { readableDate, routineWordsOf, tableWords, valueWords, variableWords, functionWords } from '../../../business-language/context-words';
import { ruleConditionText } from '../../plain-language';
import type { Test } from './conditions';
import { subjectOf } from './conditions';
import { lookup } from '../../../engine4/symbols';
import { literalOf, numberOf, type Line, type Program, type Unit } from './program';

/** Words that name a place in the program and nothing in the business: a point about them says no more than "a value". */
const EMPTY_WORDS = /^(?:value|values|field|flag|indicator|number|text|index|counter|count|line|lines|table|help|temp|return|result|status|code|key|data|record|name|type|sum|total|user command|system value|yes|no|step|mode|action|message|answer|string|character|error|errors|amount|date|time|day|days|month|from|to|check|first|last|next|old|new|current|maximum|minimum|limit|test run|abbreviation|open|lead|rate|percentage|points|list|entry|entries|unit|hours|quantity|minutes|months|year|years|weight|price)$/i;

/** A field's business word in the middle of a sentence, or null where neither the code nor the library explains it. */
export function word(p: Program, name: string, strict = false): string | null {
  if (!p.words.words || /^(?:SY|SYST)-/.test(name)) return null;
  const said = variableWords(name, p.words.words);
  if (!said || /unexplained|\d$|^.{0,2}$/i.test(said) || (strict && EMPTY_WORDS.test(said))) return null;
  // A whole number called after a period counts periods: `p_monate TYPE i` is no posting period.
  const type = lookup(p.table, name.split('-')[0], p.lines.length - 1)?.type.name;
  if (/^(?:posting )?(?:period|month|year)$/i.test(said) && type === 'I') return `number of ${/year/i.test(said) ? 'years' : 'months'}`;
  return lower(said);
}

/** Lower case at the start, unless the first word is an abbreviation. */
export function lower(text: string): string {
  return /^[A-Z]{2}|^[A-Z]\d|^(?:SAP|IBAN|Incoterms)\b/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

export const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** 25000.00 → 25,000; 0000400000 stays a number without leading zeros and without separators. */
export function value(text: string): string {
  const raw = text.trim();
  if (/^(?:19|20|99)\d{6}$/.test(raw)) return readableDate(raw);
  if (/^0\d+$/.test(raw)) return raw.replace(/^0{3,}(?=\d{4})/, '');
  const n = numberOf(raw);
  if (n === null) return raw;
  return n.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

/** What a comparison says about its field: "above 30", "from 1,000 to 5,000". Null where the other side is no value. */
export function range(p: Program, t: Test, at: number, number?: (u: readonly Unit[], at: number) => number | null): string | null {
  const counted = (u: readonly Unit[]): string | null => {
    const n = number?.(u, at) ?? null;
    return n === null ? null : value(String(n));
  };
  const say = (u: readonly Unit[]): string | null => {
    if (u.length === 3 && u[1].up === '*' && u[0].kind === 'name' && u[2].kind === 'number') {
      const w = word(p, u[0].up);
      return w ? `${u[2].value === '2' ? 'twice' : `${u[2].value} times`} the ${w}` : counted(u);
    }
    if (u.length !== 1) return counted(u);
    const lit = literalOf(p, u[0], at);
    if (lit !== null) return lit.trim() ? value(lit) : null;
    const named = u[0].kind === 'name' && !u[0].part && !u[0].call ? word(p, u[0].up) : null;
    return named ? `the ${named}` : counted(u);
  };
  const a = say(t.right);
  if (a === null) return null;
  if (t.op === 'between') { const b = t.to ? say(t.to) : null; return b === null ? null : `from ${a} to ${b}`; }
  const shape: Record<string, string> = { '=': a, '<': `below ${a}`, '<=': `up to ${a}`, '>': `above ${a}`, '>=': `from ${a} on` };
  return shape[t.op] ?? null;
}

/** "delay above 30"; without a word for the field "a value above 30". */
export function testWords(p: Program, t: Test, at: number, number?: (u: readonly Unit[], at: number) => number | null): string | null {
  const r = range(p, t, at, number);
  if (r === null) return null;
  const s = subjectOf(t);
  const w = s ? word(p, s) : null;
  if (t.op === '=' && t.right.length === 1) {
    const lit = literalOf(p, t.right[0], at);
    const said = s && lit !== null ? valueWords((s.split('-').pop() ?? '').toLowerCase(), lit) : undefined;
    return w ? `${w} ${said ? `${lower(said)} (${r})` : r}` : null;
  }
  return `${w ?? 'a value'} ${r}`;
}

/** Said by the engine where it does not know a word, or words that need the code beside them. */
const UNREADABLE = /unexplained|compared value|could not|character|system value|previous step|sap reported|\bfield [A-Z]|not derived|starts with|contains|\*|\/|_|no entries|entries present/i;

/** A whole condition in words for the middle of a sentence, or null where a reader would stumble over it. */
export function conditionWords(p: Program, s: Line): string | null {
  const full = ruleConditionText(conditionText(p, s), p.words, s.row).full;
  if (!full || UNREADABLE.test(full) || full.length > 90) return null;
  return lower(full);
}

/** The condition as the source writes it, without the keyword. */
export function conditionText(p: Program, s: Line): string {
  const st = p.statements[s.index];
  const own = st.tokens.slice(1);
  if (!own.length) return '';
  let text = '';
  for (const t of own) text += (text && t.spaceBefore ? ' ' : '') + t.text;
  return text;
}

/** One record of a table, in business words: "purchase order", "exchange rate"; null for one nothing explains. */
export function recordOf(p: Program, table: string): string | null {
  const said = p.words.words ? tableWords(table, p.words.words) : null;
  return said ? lower(said.singular) : null;
}

export function routine(p: Program, name: string): string | null {
  const said = routineWordsOf(name, p.words.words);
  return said && !/unexplained/i.test(said) ? said : null;
}

/** What a piece of code does, read off its most telling statement: a routine, a call, a message, a change. */
export function deed(p: Program, lines: readonly Line[]): string | null {
  for (const s of lines) {
    if (s.kind === 'Perform' && s.units[1]?.kind === 'name') { const w = routine(p, s.units[1].up); if (w) return w; }
  }
  for (const s of lines) {
    const name = s.kind === 'CallFunction' ? s.units[2]?.value : undefined;
    if (name && p.words.words) { const w = functionWords(name, p.words.words); if (w && !/^run |unexplained|does not/i.test(w)) return w; }
  }
  return null;
}
