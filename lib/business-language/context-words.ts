import { formatTextDate } from '../format';
import type { AuthorComment } from '../abap/author-comments';
import type { PlainTerm } from '../abap/plain-glossary';
import {
  businessAuthorizationOf, businessFunctionOf, businessTransactionOf, callExceptionOf, standardProgramOf,
} from './activities';
import { SAP_AUTHORIZATION_OBJECTS } from '../abap/sap-dictionary';
import { businessValueOf } from './fields';
import {
  capital, libraryFieldTerm, libraryTableTerm, limitOfName, outcomeOfStep, phraseOfComment, startsWithVerb, UNKNOWN_FLAG, UNKNOWN_VALUE, withUnit,
  wordsOfCustomerTable, wordsOfName, wordsOfRoutine, wordsOfVariable, type Wide, type WordOrigin,
} from './resolver';

/**
 * The words of one program: the resolver's evidence (`resolver.ts`) read against what the source declares. Engine 3.9.0
 * (`engineReads390Apply`); `lib/abap/plain-language.ts` is the reader and gates every call.
 */
export interface SourceWords {
  constants: ReadonlyMap<string, string>;
  types: ReadonlyMap<string, string>;
  flags: ReadonlySet<string>;
  /** Internal table → the database table its rows come from. */
  sources: ReadonlyMap<string, string>;
  /** The author's comment at the declaration of a name or the definition of a routine (lower case), or null. */
  commentOf(name: string): AuthorComment | null;
  trace: WordTrace;
  /** From 3.9.1: the wider vocabulary with the glossary (`Wide`). Absent for an older engine. */
  wide?: Wide;
  /** From 3.9.1: the field a variable holds, by what the program fills it with (`filledFrom`). */
  filled?: ReadonlyMap<string, string>;
}

/** What the words of one label rest on; cleared before each label. */
export interface WordTrace {
  origins: Set<WordOrigin>;
  /** Names nothing in the code or the library explains, as the source writes them. */
  unknown: Set<string>;
  /** Comments a wording was taken from: name → the comment, word for word. */
  comments: Map<string, AuthorComment>;
}

export const newTrace = (): WordTrace => ({ origins: new Set(), unknown: new Set(), comments: new Map() });

function noted(words: string, origin: WordOrigin, ctx: SourceWords, name?: string): string {
  ctx.trace.origins.add(origin);
  if (origin === 'unknown' && name && /^[\w/<>~=-]+$/.test(name)) ctx.trace.unknown.add(name.toUpperCase());
  return words;
}

function fromComment(name: string, ctx: SourceWords): string | null {
  const comment = ctx.commentOf(name);
  const phrase = comment ? phraseOfComment(comment.text, ctx.wide) : null;
  if (!comment || !phrase) return null;
  ctx.trace.comments.set(name.toUpperCase(), comment);
  return noted(phrase, 'comment', ctx);
}

/** The field a declaration refers to: `vbap-netwr` → netwr, a data element `matnr` → matnr. */
function typedField(name: string, ctx: SourceWords): string | null {
  const type = ctx.types.get(name);
  return type ? (type.split('-').pop() ?? null) : null;
}

/** A variable's or a component's word, or null when nothing explains it. Never the name dressed up. */
export function variableWords(identifier: string, ctx: SourceWords): string | null {
  const parts = identifier.toLowerCase().replace(/[<>@!]|\[\s*\]/g, '').split(/->|=>|-|~/).filter(Boolean);
  const name = parts[parts.length - 1] ?? '';
  if (!name) return null;
  // A component is a field by its own name; `BUKRS`, `ZZBONUS`.
  if (parts.length > 1) {
    // `qals-art`: of an inspection lot `art` is what SAP calls it, of every other row the German word for "type".
    const own = (name === 'art' && /(?:^|_)(?:qals|qpl|plmk)/.test(parts[0])) || (name === 'aktiv' && /(?:^|_)anl/.test(parts[0]));
    const field = libraryFieldTerm(name, own ? false : ctx.wide);
    if (field) return noted(field.singular, 'library', ctx);
  }
  const said = wordsOfVariable(name, 'field', ctx.wide);
  // `lv_count`, `lv_sum` say that something was counted; what it was, the read that filled it says.
  if (said && parts.length === 1 && /^(?:count|number|total|sum|value|result|found|record number)$/i.test(said)) {
    const filled = filledWords(name, ctx);
    if (filled) return noted(filled, 'library', ctx);
  }
  if (said) return noted(said, libraryFieldTerm(name.replace(/^[a-z]{1,2}_/, '')) ? 'library' : 'name', ctx);
  if (parts.length === 1) {
    const typed = typedField(name, ctx);
    const term = typed ? libraryFieldTerm(typed, ctx.wide) : undefined;
    if (term) return noted(term.singular, 'library', ctx);
    const filled = filledWords(name, ctx);
    if (filled) return noted(filled, 'library', ctx);
    const comment = fromComment(name, ctx);
    if (comment) return comment;
  }
  return null;
}

/** 3.9.1: a variable by the one field the program fills it with (`SourceWords.filled`), or null. */
function filledWords(name: string, ctx: SourceWords): string | null {
  const from = ctx.filled?.get(name);
  if (!from) return null;
  const [how, what] = from.includes(':') ? from.split(':') : ['', from];
  if (how === 'count') {
    const rows = libraryTableTerm(what, ctx.wide) ?? wordsOfCustomerTable(what, ctx.wide);
    return rows ? `Number of ${rows.plural.charAt(0).toLowerCase()}${rows.plural.slice(1)}` : null;
  }
  const field = libraryFieldTerm(what, ctx.wide)?.singular ?? wordsOfName(what, 'field', ctx.wide);
  if (!field) return null;
  const lower = field.charAt(0).toLowerCase() + field.slice(1);
  if (!how) return field;
  const date = /\bdate\b/i.test(field);
  return capital(`${how === 'sum' ? 'total' : how === 'avg' ? 'average' : how === 'max' ? (date ? 'latest' : 'highest') : date ? 'earliest' : 'lowest'} ${lower}`);
}

/** The same, said as unknown when nothing explains it. `owner`: the business object the component belongs to. */
export function variableWordsOrUnknown(identifier: string, ctx: SourceWords, owner?: PlainTerm | null): string {
  const said = variableWords(identifier, ctx);
  if (said) return said;
  const name = identifier.replace(/[<>@!]|\[\s*\]/g, '');
  const flag = ctx.flags.has(name.toLowerCase());
  const words = owner ? `Unexplained field of the ${owner.singular.charAt(0).toLowerCase()}${owner.singular.slice(1)}` : flag ? UNKNOWN_FLAG : UNKNOWN_VALUE;
  return noted(words, 'unknown', ctx, name);
}

/** Words of the language and its elementary types: `TYPE TABLE OF string` names no table the reader could look up. */
const TYPE_WORD = /^(?:c|n|d|t|i|p|f|x|b|s|string|xstring|int[1248]|decfloat(?:16|34)?|utclong|any|data|clike|csequence|numeric|simple|xsequence|table|line|object|ref|abap_bool|boolean|bool|flag|(?:char|numc|text|raw|dec)\d*|string_table|stringtab|string_t)$/i;

/** A database table's object: the library, the words of a customer table's own name, what the program reads it into. */
export function tableWords(name: string, ctx: SourceWords | undefined): PlainTerm | null {
  const known = libraryTableTerm(name, ctx?.wide);
  if (known) {
    ctx?.trace.origins.add('library');
    return known;
  }
  const own = wordsOfCustomerTable(name, ctx?.wide);
  if (own) {
    ctx?.trace.origins.add('name');
    return own;
  }
  if (!ctx) return null;
  for (const [table, source] of ctx.sources) {
    if (source !== name.toLowerCase()) continue;
    const item = wordsOfVariable(table, 'item', ctx.wide);
    if (item && !/^(?:data|result|table|list|record|entry|output|selection|line|item|key|header|text|log|value|name|number|total|status)s?$/i.test(item)) {
      ctx.trace.origins.add('name');
      const lower = item.charAt(0).toLowerCase() + item.slice(1);
      const singular = lower.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');
      return { singular: capital(singular), plural: capital(/s$/.test(lower) ? lower : `${lower}s`) };
    }
  }
  // From 3.9.1 (`wide`): a type is no unexplained name.
  noted('', 'unknown', ctx, ctx.wide && TYPE_WORD.test(name) ? undefined : name);
  return null;
}

/** Families of SAP function modules named by what they do. Only read when the module itself is not listed. */
const FAMILIES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^REUSE_ALV_.*DISPLAY/, 'Show the result list'], [/^REUSE_ALV_/, 'Prepare the result list'],
  [/^ENQUEUE_/, 'Lock data for editing'], [/^DEQUEUE_/, 'Release the lock'], [/^F4(?:IF|UT)?_/, 'Offer input help'],
  [/^CONVERSION_EXIT_.*_INPUT$/, 'Convert the value for storage'], [/^CONVERSION_EXIT_.*_OUTPUT$/, 'Format the value for display'],
  [/^POPUP_/, 'Ask the user'], [/^BAL_(?:DB_LOAD|DB_SEARCH)|^BAL_.*(?:_READ|_GET)/, 'Read the run log'], [/^BAL_DSP_/, 'Show the run log'],
  [/^BAL_/, 'Write the run log'], [/^GUI_UPLOAD$/, 'Load a file from the PC'], [/^GUI_DOWNLOAD$/, 'Save a file to the PC'],
];

/** What a function module does, in business words. Unknown ones say so. */
export function functionWords(name: string, ctx: SourceWords | undefined): string {
  const upper = name.trim().toUpperCase();
  const bare = upper.replace(/^\/[^/]+\//, '');
  const listed = businessFunctionOf(upper) ?? businessFunctionOf(bare);
  if (listed) {
    ctx?.trace.origins.add('library');
    return listed;
  }
  const family = FAMILIES.find(([re]) => re.test(bare));
  if (family) {
    ctx?.trace.origins.add('library');
    return family[1];
  }
  const own = wordsOfRoutine(bare.replace(/^BAPI_/, ''), ctx?.wide);
  if (own) {
    ctx?.trace.origins.add('name');
    return own;
  }
  ctx?.trace.origins.add('unknown');
  ctx?.trace.unknown.add(upper);
  return /^[ZY]|^\//.test(upper) ? 'Run a company-specific step' : 'Run a standard SAP step';
}

/** A routine by its name, else by the comment above it; null when neither says what it does. */
export function routineWordsOf(name: string, ctx: SourceWords | undefined): string | null {
  const said = wordsOfRoutine(name, ctx?.wide);
  // One word ("Check", "Output") says what is done but not to what: the author's comment may, when it starts with a verb.
  const comment = ctx && said && !/ /.test(said) ? phraseOfComment(ctx.commentOf(name.toLowerCase().split(/->|=>|~/).pop() ?? name)?.text, ctx.wide) : null;
  if (said && !(comment && startsWithVerb(comment))) {
    ctx?.trace.origins.add('name');
    return said;
  }
  return ctx ? fromComment(name.toLowerCase().split(/->|=>|~/).pop() ?? name, ctx) : null;
}

export function transactionWords(code: string): string | undefined {
  return businessTransactionOf(code);
}

/** A report another program starts: the library, else its name in words. */
export function reportWords(name: string, ctx: SourceWords | undefined): string | null {
  const known = standardProgramOf(name);
  if (known) {
    ctx?.trace.origins.add('library');
    return known;
  }
  const said = wordsOfRoutine(name.replace(/^([ZY])R_/i, '$1_'), ctx?.wide);
  if (said) ctx?.trace.origins.add('name');
  return said;
}

export function authorizationWords(object: string): string | undefined {
  return SAP_AUTHORIZATION_OBJECTS[object.toUpperCase()] ?? businessAuthorizationOf(object);
}

/** What a value of a field means — by the field, or by its table when the field alone is ambiguous. */
export function valueWords(field: string, value: string, table?: string | null): string | undefined {
  return (table ? businessValueOf(`${table}-${field}`, value) : undefined) ?? businessValueOf(field, value);
}

/** `gc_type_manual` = 'M' beside the type → "manual": the constant's words the subject does not already say. */
export function constantMeaning(constant: string, subject: string, ctx: SourceWords): string | null {
  const name = constant.toLowerCase().split(/->|=>|-/).pop() ?? constant;
  const said = new Set(subject.toLowerCase().split(/\W+/));
  const list = (text: string) => text.toLowerCase().split(' ').filter((w) => !said.has(w) && !GENERIC.has(w)).join(' ');
  const comment = ctx.commentOf(name) ? fromComment(name, ctx) : null;
  if (comment) return comment.charAt(0).toLowerCase() + comment.slice(1);
  // `gc_lfart_ret`: one value of a type is a return, not a result.
  const words = wordsOfVariable(name.replace(/_ret$/, '_returns'), 'field', ctx.wide);
  const rest = words ? list(words) : '';
  if (!rest) return null;
  ctx.trace.origins.add('name');
  return rest;
}

/** Words of a constant's name that say nothing about its value. */
const GENERIC = new Set(['value', 'constant', 'default', 'code', 'key', 'id', 'type', 'indicator', 'status', 'number', 'of', 'the', 'name', 'text', 'category', 'group', 'list', 'field']);

/** A numeric limit held by a constant: its value with the unit its name states, and what the name calls it. */
export function limitWords(constant: string, value: string, ctx: SourceWords): { value: string; name: string | null } {
  const name = constant.toLowerCase().split(/->|=>|-/).pop() ?? constant;
  const { unit, rest } = limitOfName(name.replace(/^[a-z]{1,2}_/, ''));
  ctx.trace.origins.add('value');
  const words = rest ? wordsOfName(rest, 'field', ctx.wide) : null;
  const meaningful = words && !GENERIC.has(words.toLowerCase()) ? words.toLowerCase() : null;
  return { value: withUnit(value, unit), name: meaningful };
}

/** `EXCEPTIONS not_found = 1` → what return code 1 of the call says, or null. */
export function exceptionWords(exception: string): string | null {
  const listed = callExceptionOf(exception);
  if (listed) return capital(listed.replace(/^(?:it is |it |a |an )/, ''));
  const said = wordsOfName(exception, 'field');
  return said;
}

/** The outcome of a call in words ("Delivery created" / "Delivery not created"), or null when its name states none. */
export function callOutcome(name: string, success: boolean, ctx: SourceWords): string | null {
  // A BAPI reports its errors in a table; its return code says nothing about the business outcome.
  if (/^BAPI_/i.test(name)) return null;
  const step = outcomeOfStep(functionWords(name, ctx));
  return step ? capital(`${step.object} ${success ? '' : 'not '}${step.done}`) : null;
}

/** A date constant of the code (`20261231`) as a date; anything else unchanged. */
export function readableDate(value: string, type?: string): string {
  // 20,201,231 pieces are no day in 2020.
  if (type && /^(?:i|int8|p|f|decfloat(?:16|34)?)\b/i.test(type)) return value;
  const m = /^((?:19|20|99)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.exec(value);
  if (!m) return value;
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  // 31 February is no day: the value stays as the code writes it.
  return day.getUTCDate() === Number(m[3]) ? formatTextDate(day) ?? value : value;
}
