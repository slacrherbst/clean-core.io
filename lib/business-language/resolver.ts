import { hasGermanWord, isUntranslatable, translateGermanText, translateGermanWords, type WordSources } from '../abap/german-terms';
import { ACRONYMS, FIELD_TERMS_EN, TABLE_TERMS_EN, type PlainTerm } from '../abap/plain-glossary';
import { SAP_FIELDS, SAP_TABLES } from '../abap/sap-dictionary';
import { BUSINESS_FIELDS, businessFieldOf } from './fields';
import { BUSINESS_OBJECTS, businessObjectOf } from './objects';
import { ENGLISH_NAME_WORDS, ENGLISH_VERBS, MODULE_PREFIXES, NAME_STEMS, ROUTINE_STEMS, TECHNICAL_PREFIXES } from './words';

/**
 * From a name in the code to business words — the naming resolver of engine 3.9.0 (ADR-151).
 *
 * Order of evidence, first hit wins; every label can say which one it used (`PlainLabels.evidence`):
 *
 *   text     the program's own words: a message text, a selection text, a dictionary text the customer uploaded
 *   library  what SAP's field, table, function or transaction holds (`plain-glossary`, `sap-dictionary`, this folder)
 *   value    what a constant holds — its value, never its name
 *   name     the name itself, when **every** part of it is a known word
 *   comment  the comment that stands directly on the declaration or the routine, when the name says nothing
 *   unknown  none of these: said as unknown, with the technical name in the element's detail — never a dressed-up name
 *
 * A comment stands behind the name on purpose: it is the author's word and can be old (owner decision E2, 06.11.2026).
 * Pure and deterministic: no model, no network, the source is the only input.
 */
export type WordOrigin = 'text' | 'library' | 'value' | 'name' | 'comment' | 'unknown';

const own = <T,>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
  (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);

/** What a value without a known meaning is called; a flag is an indicator. */
export const UNKNOWN_VALUE = 'Unexplained value';
export const UNKNOWN_FLAG = 'Unexplained indicator';

/** A field's or data element's word: the glossaries every engine reads, then the library. */
export function libraryFieldTerm(field: string): PlainTerm | undefined {
  const key = field.trim().toLowerCase();
  // The period columns of a totals table: `wkg001`, `meg012`.
  const period = /^(wkg|wog|wtg|meg)(0\d\d)$/.exec(key);
  if (period) return sentenceTerm({ singular: `${period[1] === 'meg' ? 'quantity' : 'value'} in period ${Number(period[2])}`, plural: `${period[1] === 'meg' ? 'quantities' : 'values'} in period ${Number(period[2])}` });
  return own(FIELD_TERMS_EN, key) ?? own(SAP_FIELDS, key) ?? sentenceTerm(businessFieldOf(key));
}

/** A database table's word: the glossaries every engine reads, then the library. */
export function libraryTableTerm(table: string): PlainTerm | undefined {
  const key = table.trim().toLowerCase();
  return own(TABLE_TERMS_EN, key) ?? own(SAP_TABLES, key) ?? sentenceTerm(businessObjectOf(key));
}

function sentenceTerm(term: { singular: string; plural: string } | undefined): PlainTerm | undefined {
  return term ? { singular: capital(term.singular), plural: capital(term.plural) } : undefined;
}

export function capital(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

let words: Set<string> | null = null;

/** Every English word a name may carry: the word list and the words of the library itself. */
export function businessWords(): ReadonlySet<string> {
  if (words) return words;
  const all = new Set<string>([...ENGLISH_NAME_WORDS, ...ENGLISH_VERBS]);
  const add = (text: string) => { for (const w of text.toLowerCase().match(/[a-z]{4,}/g) ?? []) all.add(w); };
  for (const t of [...Object.values(BUSINESS_FIELDS), ...Object.values(BUSINESS_OBJECTS)]) add(`${t.singular} ${t.plural}`);
  for (const t of [...Object.values(FIELD_TERMS_EN), ...Object.values(TABLE_TERMS_EN), ...Object.values(SAP_FIELDS), ...Object.values(SAP_TABLES)]) add(`${t.singular} ${t.plural}`);
  words = all;
  return all;
}

/** SAP field names that are also everyday words in a name (`name`, `text`): read as the word. */
const PLAIN_KEYS = new Set(['where', 'form', 'case', 'func', 'rows', 'keys', 'text', 'type', 'name', 'land', 'kind', 'mode', 'menu', 'data', 'direct']);

/** One part of a name in English, or null. `routine`: the part stands in a routine's name. */
function partWord(part: string, routine: boolean): string | null {
  const stem = (routine ? own(ROUTINE_STEMS, part) : undefined) ?? own(NAME_STEMS, part);
  if (stem) return stem;
  if (ACRONYMS.has(part)) return part.toUpperCase();
  if (part.length >= 4 && !PLAIN_KEYS.has(part) && !hasGermanWord(part, { reads310: true })) {
    const term = libraryFieldTerm(part) ?? libraryTableTerm(part);
    if (term && !isEnglish(part)) return lower(term.singular);
  }
  return isEnglish(part) ? part : null;
}

/** An English word of the vocabulary, or a regular form of one (`heads`, `reminded`, `packing`). */
export function isEnglish(word: string): boolean {
  const all = businessWords();
  if (all.has(word)) return true;
  if (word.length < 5) return false;
  const base = /ies$/.test(word) ? `${word.slice(0, -3)}y` : /[^s]s$/.test(word) ? word.slice(0, -1) : /ed$/.test(word) ? word.slice(0, -2) : /ing$/.test(word) ? word.slice(0, -3) : '';
  return base.length >= 3 && (all.has(base) || all.has(`${base}e`));
}

function lower(text: string): string {
  return /^[A-Z0-9]{2,}\b/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

/** `maxqty` → max|qty: an unknown part made of exactly two known ones, each at least three letters. */
function twoParts(part: string, routine: boolean): string[] | null {
  if (!/^[a-z]{6,}$/.test(part)) return null;
  const known = (p: string) => !!(own(NAME_STEMS, p) ?? (routine ? own(ROUTINE_STEMS, p) : undefined)) || (p.length >= 4 && businessWords().has(p));
  for (let cut = part.length - 3; cut >= 3; cut--) {
    const [a, b] = [part.slice(0, cut), part.slice(cut)];
    if (known(a) && known(b)) return [a, b];
  }
  return null;
}

const VERBS: ReadonlySet<string> = new Set([
  ...ENGLISH_VERBS, ...Object.values(ROUTINE_STEMS).filter((v) => !/^(?:status|simulated entry|record|log)$/.test(v)).map((v) => v.split(' ')[0]),
]);

/** Verbs that are as often a noun in a name: `ORDER_CREATE` creates an order, `RELEASE_CHECK` checks a release. */
const NOUN_VERBS: ReadonlySet<string> = new Set(
  ('order block release report count number level price value rate charge flag list index project label transport score load place view query trace '
    + 'stamp group net claim test work record total plan park book process write run schedule match split copy change update display show print approve '
    + 'invoice bill document supply offer stage credit log screen view stock text review report sum estimate forecast request reserve issue cover demand '
    + 'market mail email force measure level link map mark notice need queue rank return search sort store track').split(' '),
);

/** Verbs that end a name as its action even after a noun that is also a verb: `PRICE_CALCULATE`, `ORDER_CREATE`. */
const ACTIONS: ReadonlySet<string> = new Set(
  ('create delete update change check calculate compute determine read get set save select send post confirm convert validate verify maintain modify '
    + 'cancel close fill clear insert add remove display show print process approve reject park reverse write build find fetch collect receive request').split(' '),
);

/** Whether the last word of a routine's name is what it does: `write_log` ends with a noun, `log_write` with the action. */
const standsForAction = (word: string): boolean => VERBS.has(word) && (ACTIONS.has(word) || !NOUN_VERBS.has(word));

/**
 * The words of a name (prefix already gone), or null when one part is not known. `field`: a variable; `item`: one row of
 * a table; `routine`: a routine, a method or a function module — its verb comes first.
 */
export function wordsOfName(name: string, mode: 'field' | 'item' | 'routine'): string | null {
  const routine = mode === 'routine';
  const parts = name.toLowerCase().replace(/(^|_)write_(off|down|up)(?=_|$)/g, '$1write-$2').split(/[_\s]+|(?<!write)-/).filter(Boolean).flatMap((p) => {
    if (/^\d+$|^write-(?:off|down|up)$/.test(p)) return [p];
    if (partWord(p, routine) !== null) return [p];
    const numbered = /^([a-z]{3,}?)(\d{1,2})$/.exec(p);
    if (numbered && partWord(numbered[1], routine) !== null) return [numbered[1], numbered[2]];
    return twoParts(p, routine) ?? [p];
  });
  if (!parts.length || parts.every((p) => /^\d+$/.test(p))) return null;
  // `url_sperre`: a leave or a web address — beside German words the three letters do not say which.
  if (parts.includes('url') && parts.some((p) => p !== 'url' && hasGermanWord(p, { reads310: true }))) return null;
  // `no_more_items` says there are none; `item_no` is a number.
  const known = parts.map((p, i) => (/^\d+$/.test(p) ? p : p === 'no' && i === 0 && parts.length > 1 ? 'no' : /^write-/.test(p) ? p : partWord(p, routine)));
  // The head of a department, not the header of a document.
  known.forEach((w, i) => { if (w === 'header' && /^(?:department|unit|team|section|division|group|project|cost center)$/.test(known[i - 1] ?? '')) known[i] = 'head'; });
  // `chargeable_kg`: the weight in that unit, not a thing called "kg".
  if (known.length > 1 && known[known.length - 1] === 'kg' && !/^(?:in|to|per|into)$/.test(known[known.length - 2] ?? '')) {
    known.splice(-1, 1, ...(/^(?:gross|net|total|maximum|minimum)$/.test(known[known.length - 2] ?? '') ? ['weight in kg'] : ['in kg']));
  }
  // `to_kg`: a conversion.
  if (routine && known.length > 1 && known[0] === 'to') known.unshift('convert');
  if (known.every((w): w is string => w !== null)) return joinWords(known, routine);
  // One part is no English word and no stem: German, read as German — or not read at all.
  const sources: WordSources = {
    abbreviations: { ...NAME_STEMS, ...(routine ? ROUTINE_STEMS : {}) }, acronyms: ACRONYMS, reads310: true,
    known: (w) => partWord(w, routine),
  };
  // A two-letter token the German reading would pass through as an abbreviation is unknown here.
  if (parts.some((p, i) => known[i] === null && p.length <= 3 && !hasGermanWord(p, { reads310: true }))) return null;
  const german = translateGermanWords(parts, mode, sources);
  if (!german || isUntranslatable(german)) return null;
  // The words of a stem carry no part of speech for the German reading: a verb it left at the end is said first.
  return routine ? joinWords(german.english.toLowerCase().split(' '), true) : collapse(german.english);
}

function joinWords(list: readonly string[], routine: boolean): string {
  let out = [...list];
  // `BDC_CLOSE_GROUP`: closes a group of simulated entries.
  if (routine && out.length > 2 && out[0] === 'simulated entry' && out[1] !== 'to') out = [...out.slice(1), out[0]];
  // `price_calc`, `order_create`: the verb stands last and is said first; a first word that is also a noun is no verb there.
  const [first, last] = [out[0].split(' ')[0], out[out.length - 1].split(' ')[0]];
  if (routine && out.length > 1 && !out.includes('and') && !out.includes('or') && standsForAction(last)
    && (!VERBS.has(first) || (NOUN_VERBS.has(first) && !ACTIONS.has(first) && ACTIONS.has(last)))) out.unshift(out.pop() as string);
  // `cnt_items`, `anz_tage`: a number of them.
  if (!routine && out.length === 2 && out[0] === 'number' && /[^s]s$/.test(out[1])) out.splice(0, 1, 'number of');
  // `change_order_bdc`: by simulated entry, not an entry that is changed; `fill_bdc` fills the entry itself.
  if (routine && out.length > 2 && out[out.length - 1] === 'simulated entry') out[out.length - 1] = 'by simulated entry';
  return collapse(out.join(' '));
}

/** "order order number" → "order number"; sentence case. */
function collapse(text: string): string {
  return capital(text.replace(/\s+/g, ' ').trim().replace(/\b([a-z]+(?: [a-z]+)?) \1\b/gi, '$1'));
}

/** Does a routine's wording start with what it does? */
export function startsWithVerb(text: string): boolean {
  return VERBS.has(text.trim().toLowerCase().split(' ')[0]);
}

/**
 * A variable's name without what only says its technical kind: `lv_`, `gt_`, `w_`, `pv_`. A short unknown first part of a
 * longer name is a prefix as well when the rest is words. The words, or null.
 */
export function wordsOfVariable(name: string, mode: 'field' | 'item' = 'field'): string | null {
  let parts = name.toLowerCase().split('_').filter(Boolean);
  if (parts.length > 1 && (TECHNICAL_PREFIXES.has(parts[0]) || /^[zy]{1,2}$/.test(parts[0]))) parts = parts.slice(1);
  else if (parts.length === 1) parts = [parts[0].replace(/^zz(?=[a-z]{3})/, '')];
  // `lv_eur`: an amount in that currency.
  if (parts.length === 1 && CURRENCIES.has(parts[0]) && parts[0] !== 'try') return `Amount in ${parts[0].toUpperCase()}`;
  const whole = libraryFieldTerm(parts.join('_'));
  if (whole && !PLAIN_KEYS.has(parts.join('_'))) return whole.singular;
  if (parts.length === 1 && parts[0] === 'kg') return 'Weight in kg';
  // `p_test`: a run for test.
  if (parts.length === 1 && parts[0] === 'test') return 'Test run';
  // `pv_act`: what is to be done; `act_qty` is the actual quantity.
  if (parts.length === 1 && parts[0] === 'act') return 'Action';
  // `gc_act_del`: the action itself; `gc_max_hr`: a limit in hours, not human resources.
  if (parts.length === 2 && parts[0] === 'act' && /^(?:set|del|delete|none|create|change|block|release|reset|insert|update|skip|send)$/.test(parts[1])) {
    return `Action ${parts[1] === 'del' ? 'delete' : parts[1]}`;
  }
  if (parts.length === 2 && /^(?:max|min)$/.test(parts[0]) && /^hrs?$/.test(parts[1])) return `${parts[0] === 'max' ? 'Maximum' : 'Minimum'} hours`;
  // `lv_to`, `gv_from`: a preposition names nothing.
  if (parts.length === 1 && /^(?:to|from|on|by|in|at|of|for|with|and|or|up|is|has|von|bis|zu|an|ab|mit|und|oder)$/.test(parts[0])) return null;
  const said = wordsOfName(parts.join('_'), mode);
  if (said) return said;
  if (parts.length > 1 && parts[0].length <= 3 && partWord(parts[0], false) === null && !hasGermanWord(parts[0], { reads310: true })) {
    return wordsOfName(parts.slice(1).join('_'), mode);
  }
  return null;
}

/**
 * A routine's name in words. The customer's namespace and an application prefix (`ZFI_`, `Z_SD_`) say where it belongs
 * and are dropped, and so are short unknown tokens at the end (`_V2`, `_01`). Null when a part in between is unknown.
 */
export function wordsOfRoutine(name: string): string | null {
  let parts = name.trim().toLowerCase().replace(/^\/\w+\//, '').split(/[_\s-]+/).filter(Boolean);
  if (parts.length > 1 && /^[zy]{1,2}$/.test(parts[0])) parts = parts.slice(1);
  else if (parts.length > 1 && /^[zy][a-z]{1,4}$/.test(parts[0]) && (MODULE_PREFIXES.has(parts[0].slice(1)) || partWord(parts[0], true) === null)) parts = parts.slice(1);
  if (parts.length > 1 && (MODULE_PREFIXES.has(parts[0]) || /^(?:f|frm|sub|lcl|lif|zcl|zif|cl|if|do|execute|run|perform|sr|fm)$/.test(parts[0]))) {
    // `execute_bapi_creation`: without another verb behind it, it is the verb.
    const rest = parts.slice(1);
    const verb = /^(?:execute|run|perform)$/.test(parts[0]);
    const acts = (part: string) => VERBS.has((partWord(part, true) ?? part).split(' ')[0]);
    if (!verb || acts(rest[0]) || acts(rest[rest.length - 1])) parts = rest;
  }
  // `F02_CHECK_POLICY`: a numbered module or function group.
  if (parts.length > 1 && /^[a-z]{1,3}\d{2,3}$/.test(parts[0])) parts = parts.slice(1);
  while (parts.length > 1 && /^(?:v?\d+|new|neu|old|alt|durchfuehren|ausfuehren)$/.test(parts[parts.length - 1])) parts = parts.slice(0, -1);
  // `A`, `P1`: a letter is no name.
  return parts.join('').replace(/\d/g, '').length < 2 ? null : wordsOfName(parts.join('_'), 'routine');
}

/** A customer table (`ZFI_ABGRENZ`, `ZMM_INV_HEAD`) by the words of its own name, or null. */
export function wordsOfCustomerTable(name: string): PlainTerm | null {
  let parts = name.trim().toLowerCase().replace(/^\/\w+\//, '').split('_').filter(Boolean);
  if (!parts.length || !/^[zy]/.test(name.trim().toLowerCase())) return null;
  const head = parts[0].replace(/^[zy]/, '');
  // `ZLOG` is a log, not the module LO with a letter behind it: a name of one part keeps it.
  if (parts.length === 1) parts[0] = head;
  else if (!head || MODULE_PREFIXES.has(head) || MODULE_PREFIXES.has(head.slice(0, -1)) || (parts.length > 1 && head.length <= 4 && partWord(head, false) === null)) parts = parts.slice(1);
  else parts[0] = head;
  parts = parts.filter((p, i) => !(i > 0 && /^\d+$/.test(p)));
  if (parts.length > 1 && /^t|tab|tbl|tabelle$/.test(parts[0]) && parts[0].length <= 3) parts = parts.slice(1);
  if (!parts.length) return null;
  // `T001_EXT`, `EKKO_ADD`: the standard table's object, said as the company's own addition to it.
  const said = wordsOfName(parts.join('_'), 'item');
  if (!said) return null;
  const singular = singularPhrase(lower(said));
  return { singular: capital(singular), plural: capital(pluralPhrase(singular)) };
}

/** Words of a name that stand for a thing by themselves; any other single word ("new", "mobile") needs one beside it. */
const THINGS = new Set(('date amount quantity price status text name message result total sum value count number percentage share balance difference score '
  + 'reason action level class limit rest age loss gain rule currency plant country user file report order item customer supplier vendor material '
  + 'description note mode address language rate weight tax bank account document period year month day week time hour error warning '
  + 'tolerance threshold minimum maximum stock batch route shift job program answer line position type group limit cap code key interest discount quota run size').split(' '));

/** Does the phrase end in a word that names a thing ("tolerance", "maximum payout")? */
export const isThing = (phrase: string): boolean => {
  const last = phrase.toLowerCase().split(' ').pop() ?? '';
  return THINGS.has(last) || (phrase.includes(' ') && libraryFieldTerm(last) !== undefined);
};

export function singularPhrase(phrase: string): string {
  if (/(?:status|data|analysis|news|series|ss|us|is|terms|details|goods|receivables|payables|figures|settings|days|hours|times|statistics)$/.test(phrase)) return phrase;
  if (/ies$/.test(phrase)) return `${phrase.slice(0, -3)}y`;
  if (/(?:ch|sh|x)es$/.test(phrase)) return phrase.slice(0, -2);
  return /[^s]s$/.test(phrase) ? phrase.slice(0, -1) : phrase;
}

export function pluralPhrase(phrase: string): string {
  if (/(?:data|stock|status|equipment|information|history|staff|personnel|inventory|availability|terms|details|goods|receivables|payables|figures|settings|days|hours|statistics)$/.test(phrase)) return phrase;
  if (/(?:ss|sh|ch|x)$/.test(phrase)) return `${phrase}es`;
  if (/s$/.test(phrase)) return phrase;
  // "discount requested": no noun at the end.
  if (/[a-z]{3}ed$/.test(phrase) && phrase.includes(' ')) return `${phrase} entries`;
  return /[^aeiou]y$/.test(phrase) ? `${phrase.slice(0, -1)}ies` : `${phrase}s`;
}

/**
 * The author's comment as a short name, or null: only a real phrase — one to eight words, no code, no name of a variable,
 * English or German this vocabulary reads in full. It names; it never says what the code does (the caller marks it).
 */
export function phraseOfComment(comment: string | null | undefined): string | null {
  const text = String(comment ?? '').replace(/\s+/g, ' ').trim().replace(/[.:;,!]+$/, '');
  if (!text || text.length > 60 || /[_=<>{}[\]|&@#$%]|->|\*|'|"|\bsy-|\b(?:abap|bapi|hardcoded|hard-coded|obsolete|legacy|old|wrong|bug|fix|test|temp|dummy|local|global|variable|structure|internal table|work ?area|flag|type|counter)\b/i.test(text)) return null;
  const list = text.split(' ');
  if (list.length > 8 || /\b[A-Z][A-Z0-9]{3,}\b/.test(text) || /[?]/.test(text)) return null;
  const sources: WordSources = { abbreviations: NAME_STEMS, acronyms: ACRONYMS, reads310: true };
  if (hasGermanWord(text, sources) || /[äöüß]/i.test(text)) return translateGermanText(text, sources)?.english ?? null;
  const known = list.filter((w) => {
    const bare = w.toLowerCase().replace(/[^a-z]/g, '');
    return !bare || isEnglish(bare);
  }).length;
  // Every word but one: a comment may carry a name ("Contoso rebate limit"); more unknown words are no English.
  return known >= list.length - (list.length > 3 ? 1 : 0) ? capital(text.replace(/^(?:the|a|an) /i, '')) : null;
}

/** Verb → participle, for "Purchase order created?". */
const PARTICIPLES: Readonly<Record<string, string>> = Object.freeze({
  send: 'sent', find: 'found', read: 'read', get: 'read', set: 'set', run: 'run', write: 'written', split: 'split', put: 'put', pay: 'paid',
  submit: 'submitted', stop: 'stopped', plan: 'planned', withdraw: 'withdrawn', park: 'parked', cancel: 'cancelled', hold: 'held', show: 'shown',
});

/**
 * What a step did, from its name: "Create the delivery" → { object: "delivery", done: "created" }. Null for a wording
 * without a plain verb and object. Used for "Delivery created?" after a call that reports its result.
 */
export function outcomeOfStep(step: string): { object: string; done: string } | null {
  const m = /^([A-Z][a-z]+) (?:the |an? )?([a-zA-Z][\w /-]+)$/.exec(step.trim());
  if (!m || /\b(?:by|with|from|to|for|and|or|in|as|per|of|on|into|if|whether)\b/.test(m[2])) return null;
  const verb = m[1].toLowerCase();
  if (!VERBS.has(verb) && !own(PARTICIPLES, verb)) return null;
  const done = own(PARTICIPLES, verb) ?? (/e$/.test(verb) ? `${verb}d` : /[^aeiou]y$/.test(verb) ? `${verb.slice(0, -1)}ied` : `${verb}ed`);
  return { object: m[2], done };
}

const CURRENCIES = new Set(['eur', 'usd', 'gbp', 'chf', 'jpy', 'cny', 'sek', 'nok', 'dkk', 'pln', 'czk', 'huf', 'cad', 'aud', 'inr', 'brl', 'mxn', 'try', 'zar']);

/**
 * The unit a limit's own name states — `gc_tol_eur` → EUR, `gc_max_days` → days, `gc_lim_pct` → % — and what is left of
 * the name. No unit in the name, no unit in the words.
 */
export function limitOfName(name: string): { unit: string | null; rest: string } {
  const parts = name.toLowerCase().replace(/^(?:\w+(?:=>|->|-))/, '').split('_').filter(Boolean);
  const kept: string[] = [];
  let unit: string | null = null;
  parts.forEach((p, i) => {
    if (i > 0 && CURRENCIES.has(p)) unit = p.toUpperCase();
    else if (i > 0 && /^(?:days|day|tage|tg)$/.test(p)) unit = 'days';
    else if (i > 0 && /^(?:pct|perc|percent|proz|prozent)$/.test(p)) unit = '%';
    else if (i > 0 && /^(?:hours|hrs|stunden|std)$/.test(p)) unit = 'hours';
    else if (i > 0 && /^(?:months|monate)$/.test(p)) unit = 'months';
    else if (i > 0 && /^(?:kg|ton|km)$/.test(p)) unit = p;
    else kept.push(p);
  });
  return { unit, rest: kept.join('_') };
}

/** A value with its unit: "EUR 100", "30 days", "5 %". */
export function withUnit(value: string, unit: string | null): string {
  if (!unit) return value;
  if (/^[A-Z]{3}$/.test(unit)) return `${unit} ${value}`;
  return unit === '%' ? `${value} %` : `${value} ${value === '1' ? unit.replace(/s$/, '') : unit}`;
}
