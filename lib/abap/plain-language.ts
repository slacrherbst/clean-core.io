import type { ProcessSkeleton, SkeletonEdge, SkeletonNode } from './process-skeleton';
import {
  ACRONYMS,
  EVENT_TERMS_EN,
  FIELD_TERMS_EN,
  FIELD_VALUE_TERMS_EN,
  FUNCTION_TERMS_EN,
  ROUTINE_ABBREVIATIONS,
  STEM_ABBREVIATIONS,
  TABLE_TERMS_EN,
  TRANSACTION_TERMS_EN,
  type PlainTerm,
} from './plain-glossary';
import {
  hasGermanWord,
  isUntranslatable,
  translateGermanText,
  translateGermanWords,
  type WordSources,
} from './german-terms';
import { engineReads310Apply } from './engine-reads-310-gate';
import { ENGINE_READS_390_FROM, engineReads390Apply } from './engine-reads-390-gate';
import { engineReads391Apply } from './engine-reads-391-gate';
import { engineReads395Apply } from './engine-reads-395-gate';
import { nameOfContent, saysWork, type ContentStep } from './step-content';
import { engineReads392Apply } from './engine-reads-392-gate';
import {
  authorizationWords, callOutcome, constantMeaning, exceptionWords, functionWords, limitWords, newTrace, readableDate, reportWords, routineWordsOf,
  tableWords, transactionWords, valueWords, variableWords, variableWordsOrUnknown, type SourceWords, type WordTrace,
} from '../business-language/context-words';
import {
  argumentDetail, callDetail, printedDetail, readDetail, screenEntryDetail, updatedFields, whereColumns, writtenFrom, type DetailWords,
} from './step-detail';
import { additionFor, isWeakName, textsOfArm, withAddition } from './step-context';
import { tellApart } from '@/lib/abap/tell-apart';
import { fieldSwitchOf } from '../business-language/activities';
import { processAreaOf } from '../business-language/areas';
import { glossaryGermanIn } from '../business-language/glossary';
import {
  capital, germanSources, isThing, libraryFieldTerm, libraryTableTerm, phraseOfComment, phraseOfText, pluralPhrase, singularPhrase as singularWords, UNKNOWN_FLAG, UNKNOWN_VALUE, wordsOfVariable, type WordOrigin,
} from '../business-language/resolver';
import { businessValueOf } from '../business-language/fields';
import { authorCommentsOf, type AuthorComment } from './author-comments';
import { CUSTOMER_TEXT_LABEL, isCustomerTexts, type CustomerTexts } from './customer-texts';
import {
  NAMING_ABBREVIATIONS,
  SAP_FIELD_VALUES,
  SAP_FIELDS,
  SAP_FUNCTIONS,
  SAP_TABLES,
  SAP_TRANSACTIONS,
  SAP_AUTHORIZATION_OBJECTS,
  dictionaryWords,
} from './sap-dictionary';
import { APP_VERSION } from '../version';
import { parsedSource, parseOnceFallback, periodStatements, PARSE_ONCE_READER, type ParsedSource } from './statement-reader';
import { entityStatementName, entityStepName } from './entity-statements';
import { readStateMachine, stateWords, transitionsIn, type CommandArm, type ScenarioDriver, type StateMachine, type StateTransition } from './state-machine';
import { interfaceOfMethod, isConstructorName, isTechnicalMethodName, ownMethodName } from './technical-methods';

/**
 * Plain-language wording for the process map — deterministic, no model.
 *
 * The skeleton (`process-skeleton.ts`) names every element with a token out of
 * the source: `IF s_vkorg[] IS INITIAL`, `E001`, `SELECT EBAN`. That is exact
 * and unreadable for a business reader. This module turns each of those tokens
 * into a short English label built only from what the code says: the condition
 * of a branch, the declaration of a selection field, the table a statement
 * reads, the literal text of a message, the name of a routine.
 *
 * Rules that hold everywhere:
 *
 * - **Nothing is guessed.** An identifier without an entry in
 *   `plain-glossary.ts` is shown as its humanised name, never as a business
 *   meaning the code does not support. A condition that cannot be parsed is
 *   shown humanised and literal, or as the neutral "Condition met?".
 * - **Deterministic and total.** Same input, same output; no function throws.
 * - **Provenance is `reconstructed`** (`lib/provenance.ts`), never "model".
 *   The optional model layer (`lib/process-naming.ts`) stays a layer on top.
 * - **Short.** A label stays within `MAX_LABEL` characters; a longer
 *   rendering falls back to a shorter, still literal one.
 */

export const PLAIN_LABEL_PROVENANCE = 'reconstructed' as const;

/**
 * No label this module produces is longer than this — apart from the original
 * of a translated German name in parentheses, which may add up to
 * `ORIGINAL_NOTE_ROOM` characters.
 */
export const MAX_LABEL = 48;
export const ORIGINAL_NOTE_ROOM = 28;

/* ------------------------------------------------------------------ *
 * Context: what the source declares
 * ------------------------------------------------------------------ */

interface PlainStatement {
  /** 1-based line the statement starts on. */
  line: number;
  /** 1-based line the statement ends on. */
  endLine: number;
  /** The statement without comments, whitespace collapsed, without the period. */
  text: string;
}

interface SelectionField {
  /** `vbak-vkorg` for `SELECT-OPTIONS s_vkorg FOR vbak-vkorg`, `null` without one. */
  ref: string | null;
  /** `AS CHECKBOX` / `RADIOBUTTON`. */
  checkbox: boolean;
  selectOption: boolean;
}

export interface PlainContext {
  /** Source lines, CRLF normalised, BOM removed. */
  readonly lines: readonly string[];
  readonly statements: readonly PlainStatement[];
  /** `PARAMETERS` and `SELECT-OPTIONS`, by lower-case name. */
  readonly selections: ReadonlyMap<string, SelectionField>;
  /** `CONSTANTS … VALUE <literal>`, by lower-case name → the literal without quotes. */
  readonly constants: ReadonlyMap<string, string>;
  /** `DATA x TYPE y` / `LIKE y`, by lower-case name → lower-case type reference. */
  readonly types: ReadonlyMap<string, string>;
  /** Names declared as internal tables. */
  readonly tables: ReadonlySet<string>;
  /** Names declared `TYPE abap_bool` / `AS CHECKBOX`. */
  readonly flags: ReadonlySet<string>;
  /**
   * From engine 3.1.0 (`ENGINE_READS_310_FROM`): the business-language readings — positive questions, the result
   * check of a BAPI, internal tables named after their source, a stop said by its message's own text. False (or
   * absent) for an older engine, which keeps its picture.
   */
  readonly reads310?: boolean;
  /** From 3.9.0: a subroutine or method call ends the search for what set `sy-subrc`. */
  readonly reads390?: boolean;
  /** From 3.9.1: a constant named after its value has no meaning beside it, and every rule asks its own question. A step
   * says what it works on (`step-detail.ts`), and two steps of one name are told apart. */
  readonly reads391?: boolean;
  /** From 3.9.3: a commit, a rollback, a started program and a method call are told as what a branch does. */
  readonly reads393?: boolean;
  /** From 3.9.2: a step reads its own statement where several stand on one line, and says what it is about (`step-context.ts`). */
  readonly reads392?: boolean;
  /** From 3.9.5: a step whose name explains nothing is named by what its routine does (`step-content.ts`). */
  readonly reads395?: boolean;
  /** 3.9.2: what the rows of an internal table are, where the WHERE that fills it fixes the document category. */
  readonly categories?: ReadonlyMap<string, PlainTerm>;
  /**
   * Where an internal table's rows come from, by lower-case table name → lower-case database table: the table a
   * `SELECT … INTO TABLE` fills it from, or the row type of `TYPE [STANDARD] TABLE OF <dbtab>`. Read for 3.1.0.
   */
  readonly sources?: ReadonlyMap<string, string>;
  /** Database tables the source selects from, lower case. */
  readonly selected?: ReadonlySet<string>;
  /**
   * 3.1.0 (H5b, owner decision 06.11.2026): the customer's own dictionary texts from the uploaded abapGit package —
   * the first source of words for this project. Absent without an upload that had them, and for an older engine.
   */
  readonly customer?: CustomerTexts;
  /** 3.1.0: the customer texts a label was just built from, code → text — read and cleared by `plainLabels`. */
  readonly customerUsed?: Map<string, string>;
  /**
   * 3.1.0 (AB-15a): the program's status workflow (`lib/abap/state-machine.ts`), read once on first use — null when
   * the code shows none. Absent for an older engine, which keeps its picture.
   */
  readonly stateMachine?: () => StateMachine | null;
  /**
   * 3.9.0 (ADR-151): the business language library read against this source — every name through the resolver's order of
   * evidence (`lib/business-language/resolver.ts`), what nothing explains said as unexplained. Absent for an older engine.
   */
  readonly words?: SourceWords;
}

/** What `plainContext` and `plainLabels` read besides the source. */
export interface PlainOptions {
  /** The engine the wording is read for (`engineVersionOfProject`). Absent: this release's readings, without the library (`wordingEngine`). */
  engineVersion?: string | null;
  /** 3.1.0 (H5b): the project's customer texts (`lib/abap/customer-texts.ts`); read only from that engine on. */
  customerTexts?: CustomerTexts | null;
}

/**
 * 3.9.0: the engine a caller words for, when it reads the business language library — undefined for an older one, so a
 * caller that always read this release's wording keeps it. Only a named engine reads the library: a call that names
 * none may stand for a run of any engine, and an older run keeps its words.
 */
export function wordingEngine(engineVersion: string | null | undefined): string | undefined {
  return engineVersion && engineReads390Apply(engineVersion) ? engineVersion : undefined;
}

const EMPTY_CONTEXT: PlainContext = Object.freeze({
  lines: [] as string[],
  statements: [] as PlainStatement[],
  selections: new Map<string, SelectionField>(),
  constants: new Map<string, string>(),
  types: new Map<string, string>(),
  tables: new Set<string>(),
  flags: new Set<string>(),
});

/**
 * Statements of the source (line ends normalised to `\n`, no BOM), comments removed, one entry per period.
 *
 * Parse once (3.5.0; docs/design/engine4.md, "Retiring the other splitters"): read off the parse-once tokens
 * (`periodStatements`), whitespace collapsed as the scan below collapses it. Where `parseOnceFallback` names a
 * reason, and where an indented `*` line stands (a comment for the lexer, code for the scan below), the scan
 * answers; `scripts/engine/splitter-neutrality.ts` proves the rest byte for byte.
 */
export function plainStatements(normalized: string): PlainStatement[] {
  const lines = normalized.split('\n');
  if (!PARSE_ONCE_READER) return splitStatements(lines);
  const parsed = parsedSource(normalized);
  if (plainStatementsFallback(parsed) !== null) return splitStatements(lines);
  const list = periodStatements(parsed).map((p) => ({
    line: p.row,
    endLine: p.terminated ? p.endRow : lines.length,
    text: p.pieces.join(' ').replace(/\s+/g, ' ').trim(),
  }));
  if (typeof process !== 'undefined' && process.env?.ENGINE_PARSE_ONCE_VERIFY === '1') {
    const shipping = splitStatements(lines);
    if (JSON.stringify(shipping) !== JSON.stringify(list)) {
      throw new Error(`parse once is not neutral in plainStatements: ${JSON.stringify(shipping.find((x, k) => JSON.stringify(x) !== JSON.stringify(list[k])) ?? null)}`);
    }
  }
  return list;
}

/** Why the scan reads a (normalised) source instead of the parse-once tokens, or null. */
export function plainStatementsFallback(parsed: ParsedSource): string | null {
  const reason = parseOnceFallback(parsed);
  if (reason) return reason;
  if (/^[ \t]+\*/m.test(parsed.source)) return 'indented-asterisk';
  // `|a\|b|`: the scan below knows no escape in a template and ends it at the escaped bar.
  if (parsed.tokens.some((t) => t.kind.startsWith('template') && t.text.includes('\\'))) return 'template-escape';
  return null;
}

/** The 3.x scan, kept as the reference and the fallback. */
export function splitStatements(lines: readonly string[]): PlainStatement[] {
  const out: PlainStatement[] = [];
  let buffer = '';
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.startsWith('*')) continue;
    let quote: string | null = null;
    for (let j = 0; j < raw.length; j++) {
      const ch = raw[j];
      if (quote) {
        buffer += ch;
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"') break;
      if (!buffer.trim() && !/\s/.test(ch)) start = i + 1;
      if (ch === "'" || ch === '`' || ch === '|') {
        quote = ch;
        buffer += ch;
        continue;
      }
      if (ch === '.') {
        const text = buffer.replace(/\s+/g, ' ').trim();
        if (text) out.push({ line: start, endLine: i + 1, text });
        buffer = '';
        continue;
      }
      buffer += ch;
    }
    buffer += ' ';
  }
  const rest = buffer.replace(/\s+/g, ' ').trim();
  if (rest) out.push({ line: start, endLine: lines.length, text: rest });
  return out;
}

/** Splits on a separator outside literals and parentheses. */
function splitOutside(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';
  for (const ch of text) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '`') quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === separator && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function unquote(literal: string): string {
  const m = /^(['`])([\s\S]*)\1(?:\(\w{1,3}\))?$/.exec(literal.trim());
  if (!m) return literal.trim();
  return m[2].split(m[1] + m[1]).join(m[1]);
}

const DECLARATION = /^(PARAMETERS|PARAMETER|SELECT-OPTIONS|DATA|CLASS-DATA|STATICS|CONSTANTS)\b\s*:?\s*([\s\S]*)$/i;

/**
 * Reads what the source declares: selection fields, constants, data types,
 * internal tables and flags. Pure — the source is the only input.
 */
export function plainContext(source: string, options: PlainOptions = {}): PlainContext {
  try {
    const lines = String(source ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
    const statements = plainStatements(lines.join('\n'));
    const selections = new Map<string, SelectionField>();
    const constants = new Map<string, string>();
    const types = new Map<string, string>();
    const tables = new Set<string>();
    const flags = new Set<string>();
    const reads310 = engineReads310Apply(options.engineVersion === undefined ? APP_VERSION : options.engineVersion);
    const reads390 = engineReads390Apply(options.engineVersion === undefined ? APP_VERSION : options.engineVersion);
    // The words of 3.9.1 go to a reader that says which engine it reads for, like those of 3.9.0 (`wordingEngine`).
    const reads391 = engineReads391Apply(wordingEngine(options.engineVersion));
    const reads392 = engineReads392Apply(wordingEngine(options.engineVersion));
    const reads395 = engineReads395Apply(wordingEngine(options.engineVersion));
    const sources = new Map<string, string>();
    const selected = new Set<string>();
    /** Tables whose `sources` entry is only their declared row type: a `SELECT` that fills them says more. */
    const rowTyped = new Set<string>();
    for (const statement of statements) {
      if (reads310) readSelectSource(statement.text, sources, selected, rowTyped);
      const m = DECLARATION.exec(statement.text);
      if (!m) continue;
      const keyword = m[1].toUpperCase();
      for (const part of splitOutside(m[2], ',')) {
        const words = part.split(/\s+/);
        const name = words[0]?.toLowerCase().replace(/\(\d+\)$/, '');
        if (!name || /^(BEGIN|END)$/i.test(name)) continue;
        const rest = words.slice(1).join(' ');
        if (keyword === 'SELECT-OPTIONS') {
          const ref = /\bFOR\s+([\w/-]+)/i.exec(rest)?.[1]?.toLowerCase() ?? null;
          selections.set(name, { ref, checkbox: false, selectOption: true });
          continue;
        }
        if (keyword.startsWith('PARAMETER')) {
          const ref = /\b(?:TYPE|LIKE)\s+([\w/]+-[\w/]+)/i.exec(rest)?.[1]?.toLowerCase() ?? null;
          const checkbox = /\bAS\s+CHECKBOX\b|\bRADIOBUTTON\b/i.test(rest);
          selections.set(name, { ref, checkbox, selectOption: false });
          if (checkbox) flags.add(name);
          continue;
        }
        if (keyword === 'CONSTANTS') {
          const value = /\bVALUE\s+('(?:[^']|'')*'|`[^`]*`|-?\d+)/i.exec(rest)?.[1];
          if (value !== undefined) constants.set(name, unquote(value));
          // 3.9.0: a number of eight digits is no date.
          const number = /\bTYPE\s+(i|int8|p|f|decfloat(?:16|34)?)\b/i.exec(rest)?.[1];
          if (number && wordingEngine(options.engineVersion)) types.set(name, number.toLowerCase());
          continue;
        }
        if (/\b(?:TABLE\s+OF|RANGE\s+OF)\b/i.test(rest)) tables.add(name);
        // 3.1.0: the row type of a table typed on a database table — `TYPE STANDARD TABLE OF vbak`.
        const row = /\bTABLE\s+OF\s+(?!REF\b)([\w/]+)/i.exec(rest)?.[1]?.toLowerCase();
        if (reads310 && row && !sources.has(name)) {
          sources.set(name, row);
          rowTyped.add(name);
        }
        const type = /\b(?:TYPE|LIKE)\s+(?:REF\s+TO\s+)?([\w/-]+)/i.exec(rest)?.[1]?.toLowerCase();
        if (type) {
          types.set(name, type);
          if (type === 'abap_bool' || type === 'boole_d' || type === 'xfeld' || type === 'flag') flags.add(name);
        }
      }
    }
    const customer = reads310 && isCustomerTexts(options.customerTexts) ? options.customerTexts : undefined;
    let machine: StateMachine | null | undefined;
    const stateMachine = () => (machine === undefined ? (machine = readStateMachine(lines.join('\n'), undefined, { reads391 })) : machine);
    const words = wordingEngine(options.engineVersion)
      ? { words: sourceWords(lines, statements, { constants, types, flags, sources }, reads391 ? [...selected] : null, reads392) } : {};
    return reads310
      ? { lines, statements, selections, constants, types, tables, flags, reads310, ...(reads390 ? { reads390 } : {}), ...(reads391 ? { reads391 } : {}), ...(reads392 ? { reads392, categories: readCategories(statements, constants) } : {}), ...(reads395 ? { reads395 } : {}), sources, selected, stateMachine, ...words, ...(customer ? { customer, customerUsed: new Map<string, string>() } : {}) }
      : { lines, statements, selections, constants, types, tables, flags };
  } catch {
    return EMPTY_CONTEXT;
  }
}

/** 3.9.0: what the resolver reads of a source, with the author's comment at a declaration or a routine's definition. */
function sourceWords(
  lines: readonly string[], statements: readonly PlainStatement[], declared: Pick<SourceWords, 'constants' | 'types' | 'flags' | 'sources'>,
  /** From 3.9.1: the tables the program reads, which tell its process area. Null for an older engine. */
  tables: readonly string[] | null = null,
  reads392 = false,
): SourceWords {
  const wide = tables ? glossaryGermanIn(processAreaOf(tables, [])?.id, reads392) : undefined;
  let at: Map<string, PlainStatement> | null = null;
  let comments: ReturnType<typeof authorCommentsOf> | null = null;
  const declarations = (): Map<string, PlainStatement> => {
    if (at) return at;
    at = new Map();
    for (const s of statements) {
      const names = /^(?:FORM|METHOD|MODULE|FUNCTION)\s+([\w/~]+)/i.exec(s.text)?.[1] ?? /^(?:DATA|CONSTANTS|STATICS|CLASS-DATA|PARAMETERS?)\b\s*:?\s*([\w/]+)[^,]*$/i.exec(s.text)?.[1];
      const name = names?.toLowerCase().split('~').pop();
      if (name && !at.has(name)) at.set(name, s);
    }
    return at;
  };
  return {
    ...declared,
    commentOf(name) {
      const key = name.toLowerCase();
      const own = declarations().get(key);
      comments ??= authorCommentsOf(lines.join('\n'));
      if (own) return comments.at(own.line, own.endLine);
      // A chained declaration (`CONSTANTS: gc_a …, " comment`): the comment on the name's own line.
      const row = lines.findIndex((l) => new RegExp(`^\\s*(?:(?:DATA|CONSTANTS|STATICS)\\s*:\\s*)?${key.replace(/[^\w]/g, '')}\\b[^']*(?:'[^']*'[^']*)*[,.]\\s*"`, 'i').test(l));
      return row < 0 ? null : comments.at(row + 1, row + 1);
    },
    trace: newTrace(),
    ...(wide ? { wide, filled: filledFrom(statements, declared.types) } : {}),
  };
}

/**
 * 3.9.1: what a variable of a technical name holds, by the one thing the program fills it with: a column of a read
 * (`SELECT SINGLE grenze … INTO lv_g`), a count of rows, a field it is assigned. A variable filled from two different
 * things is not in the map. The entry is the field's name, or `count:<table>`, `sum:<field>` for an aggregate.
 */
function filledFrom(statements: readonly PlainStatement[], types: ReadonlyMap<string, string>): ReadonlyMap<string, string> {
  const filled = new Map<string, string | null>();
  const note = (target: string, from: string | null) => {
    const name = target.toLowerCase().replace(/^@/, '').replace(/^data\(\s*/, '').replace(/[)\s]/g, '');
    if (!/^[\w<>]+$/.test(name)) return;
    filled.set(name, filled.has(name) && filled.get(name) !== from ? null : from);
  };
  for (const { text } of statements) {
    if (/^SELECT\b/i.test(text)) {
      const table = /\bFROM\s+([\w/]+)/i.exec(text)?.[1]?.toLowerCase();
      const into = /\bINTO\s+(\([^)]*\)|@?DATA\(\s*\w+\s*\)|@?[\w<>]+)(?=\s|$)/i.exec(text)?.[1];
      const list = /^SELECT\s+(?:SINGLE\s+)?([\s\S]*?)\s+(?:FROM|INTO)\b/i.exec(text)?.[1] ?? '';
      if (!table || !into || /^(?:TABLE|CORRESPONDING)$/i.test(into)) continue;
      const columns = [...list.matchAll(/\b(SUM|MAX|MIN|AVG|COUNT)\s*\(\s*(?:DISTINCT\s+)?([\w~*]*)\s*\)|[\w~/]+/gi)]
        .map((m) => (m[1] ? (/^COUNT$/i.test(m[1]) ? `count:${table}` : `${m[1].toLowerCase()}:${m[2].split('~').pop()?.toLowerCase()}`) : m[0].split('~').pop()!.toLowerCase()));
      const targets = into.startsWith('(') ? into.slice(1, -1).split(',').map((t) => t.trim()) : [into];
      if (targets.length === columns.length && !list.includes('*') || /^\s*COUNT/i.test(list)) targets.forEach((t, i) => note(t, columns[i] ?? null));
      continue;
    }
    const m = /^([\w<>]+)\s*=\s*([\s\S]+)$/.exec(text);
    if (!m) continue;
    const field = /^[\w<>]+-(\w+)$/.exec(m[2].trim())?.[1]?.toLowerCase();
    // Setting it back to nothing says nothing about what it holds.
    if (/^(?:0|space|''|' ')$/i.test(m[2].trim())) continue;
    note(m[1], field ?? null);
  }
  for (const [name] of types) if (filled.get(name) === null) filled.delete(name);
  return new Map([...filled].filter((e): e is [string, string] => e[1] !== null));
}

/**
 * 3.1.0: what a `SELECT` says about where an internal table's rows come from. `SELECT … FROM vbak … INTO TABLE
 * gt_auftr` (or `APPENDING`, `CORRESPONDING FIELDS OF`, `@DATA(…)`) makes `gt_auftr` rows of VBAK. A join records
 * the table it reads, never a source.
 */
function readSelectSource(text: string, sources: Map<string, string>, selected: Set<string>, rowTyped: Set<string>): void {
  if (!/^SELECT\b/i.test(text)) return;
  const from = /\bFROM\s+([\w/]+)/i.exec(text)?.[1]?.toLowerCase();
  if (!from) return;
  selected.add(from);
  if (/\bJOIN\b/i.test(text)) return;
  const into = /\b(?:INTO|APPENDING)\s+(?:CORRESPONDING\s+FIELDS\s+OF\s+)?TABLE\s+@?(?:DATA\(\s*)?([\w<>/]+)/i.exec(text)?.[1]?.toLowerCase();
  // The table a SELECT fills a table from wins over its declared row type, which may be a local type (`ty_row`) that
  // names no table at all; the first SELECT still wins over a later one.
  if (into && (!sources.has(into) || rowTyped.has(into))) {
    sources.set(into, from);
    rowTyped.delete(into);
  }
}

/**
 * From 3.9.2: which document a `SELECT` reads where SAP keeps several in one table: VBAK holds inquiries, quotations,
 * orders and contracts, told apart by the document category (VBTYP), EKKO likewise by BSTYP. Only a category the WHERE
 * fixes with one value, and only the words SAP's own value list gives it.
 */
const CATEGORY_FIELD: Readonly<Record<string, string>> = Object.freeze({ vbak: 'vbtyp', ekko: 'bstyp' });

function documentCategoryOf(text: string, constants: ReadonlyMap<string, string>): PlainTerm | null {
  const from = /\bFROM\s+([\w/]+)/i.exec(text)?.[1]?.toLowerCase() ?? '';
  const field = Object.hasOwn(CATEGORY_FIELD, from) ? CATEGORY_FIELD[from] : null;
  const where = /\bWHERE\s+([\s\S]+)$/i.exec(text)?.[1] ?? '';
  if (!/^SELECT\b/i.test(text) || !field || /\bJOIN\b/i.test(text) || /\b(?:OR|NOT)\b/i.test(where)) return null;
  const operand = new RegExp(`(?:^|[\\s~])${field}\\s*(?:=|EQ)\\s*('[^']*'|@?[\\w]+)`, 'i').exec(where)?.[1];
  const value = !operand ? undefined : operand.startsWith("'") ? unquote(operand) : constants.get(operand.replace(/^@/, '').toLowerCase());
  // The ordinary document of the table keeps the table's own word ("sales order", "purchase order").
  const said = value && !(from === 'vbak' ? 'C' : 'F').includes(value.toUpperCase()) ? businessValueOf(field, value) : undefined;
  return said ? { singular: capital(said), plural: capital(pluralPhrase(said)) } : null;
}

/** The internal tables every `SELECT` fills with one and the same category of document. */
function readCategories(statements: readonly PlainStatement[], constants: ReadonlyMap<string, string>): Map<string, PlainTerm> {
  const found = new Map<string, PlainTerm | null>();
  for (const { text } of statements) {
    if (!/^SELECT\b/i.test(text)) continue;
    const into = /\b(?:INTO|APPENDING)\s+(?:CORRESPONDING\s+FIELDS\s+OF\s+)?TABLE\s+@?(?:DATA\(\s*)?([\w<>/]+)/i.exec(text)?.[1]?.toLowerCase();
    if (!into) continue;
    const term = documentCategoryOf(text, constants);
    found.set(into, found.has(into) && found.get(into)?.singular !== term?.singular ? null : term);
  }
  return new Map([...found].filter((e): e is [string, PlainTerm] => e[1] !== null));
}

function contextOf(ctx?: PlainContext): PlainContext {
  return ctx ?? EMPTY_CONTEXT;
}

/** The statement that starts on (or spans) a line. */
function statementAt(ctx: PlainContext, line: number | undefined): PlainStatement | undefined {
  if (!line) return undefined;
  return ctx.statements.find((s) => s.line === line)
    ?? ctx.statements.find((s) => s.line <= line && s.endLine >= line);
}

/** The statements a node of the map is drawn from, by its kind. */
const CONSTRUCT_OF: Readonly<Record<string, RegExp>> = Object.freeze({
  gateway: /^(?:IF|ELSEIF|CASE|WHEN|CHECK|WHILE)\b/i,
  loop: /^(?:LOOP|DO|WHILE|SELECT|PROVIDE)\b/i,
  read: /^(?:SELECT|READ|FETCH|OPEN\s+CURSOR|WITH|GET|IMPORT)\b/i,
  write: /^(?:INSERT|UPDATE|MODIFY|DELETE|EXEC)\b/i,
  'end-error': /^(?:MESSAGE|RAISE|LEAVE|STOP|CALL|THROW)\b/i,
  'service-task': /^CALL\b/i,
  'send-task': /^CALL\b/i,
  'user-task': /^(?:CALL|MESSAGE)\b/i,
  transaction: /^CALL\s+TRANSACTION\b/i,
  output: /^(?:WRITE|OPEN|CLOSE|READ|DELETE|TRANSFER|CALL)\b/i,
});

/** From 3.9.2: the statement of a construct on a line that holds several (`IF sy-subrc <> 0. MESSAGE e001. ENDIF.`); the first one otherwise. */
function constructAt(ctx: PlainContext, line: number | undefined, construct: RegExp | undefined, names?: string): PlainStatement | undefined {
  const first = statementAt(ctx, line);
  if (!ctx.reads392 || !construct || !first) return first;
  const here = ctx.statements.filter((s) => s.line === line && construct.test(s.text));
  // Two reads on one line: the one that names the table or the module of the step.
  const named = names && here.length > 1 ? here.find((s) => s.text.toLowerCase().includes(names.toLowerCase())) : undefined;
  return named ?? here[0] ?? first;
}

/** The statement a step of the map stands for. */
function statementOf(ctx: PlainContext, node: SkeletonNode | undefined): PlainStatement | undefined {
  return constructAt(ctx, node?.anchor?.lineStart, node ? (isCallSite(node) ? /^(?:PERFORM|CALL|\S+\s*=|\S+\()/i : own(CONSTRUCT_OF, node.kind)) : undefined, node?.label);
}

/* ------------------------------------------------------------------ *
 * Words
 * ------------------------------------------------------------------ */

const IDENTIFIER_PREFIX =
  /^(?:lv|gv|ls|lt|gt|gs|iv|ev|cv|rv|it|et|ct|rt|is|es|cs|rs|lo|go|io|ro|mv|ms|mt|mo|lc|gc|fs|wa|p|s|c|r|i|e)_/;

const SY_TERMS: Readonly<Record<string, string>> = Object.freeze({
  'sy-datum': 'Today',
  'sy-uzeit': 'Current time',
  'sy-uname': 'User',
  'sy-tabix': 'Row number',
  'sy-index': 'Pass number',
  'sy-dbcnt': 'Rows processed',
  'sy-batch': 'Background run',
  'sy-ucomm': 'User command',
  'sy-tcode': 'Transaction',
  'sy-langu': 'Language',
  'sy-mandt': 'Client',
  'sy-msgid': 'Message class',
  'sy-msgno': 'Message number',
});

/** 3.9.0: more system fields a decision reads, for a business reader. */
const SY_TERMS_390: Readonly<Record<string, string>> = Object.freeze({
  'sy-subrc': 'Result of the previous step', 'sy-sysid': 'SAP system', 'sy-repid': 'Program', 'sy-cprog': 'Program', 'sy-dynnr': 'Screen',
  'sy-host': 'Server', 'sy-tfill': 'Number of entries', 'sy-lsind': 'List level', 'sy-pagno': 'Page', 'sy-linno': 'Line', 'sy-msgty': 'Message type',
  'sy-datlo': 'Today', 'sy-timlo': 'Current time', 'sy-zonlo': 'Time zone', 'sy-uname': 'User', 'sy-saprl': 'SAP release', 'sy-binpt': 'Simulated entry',
  'sy-calld': 'Called by another program', 'sy-fdpos': 'Position found', 'sy-lilli': 'Selected line', 'sy-curow': 'Cursor line', 'sy-title': 'Title',
});

/** Words that read as a state on their own: `gv_rejected = abap_true` → "Rejected". */
const STATE_WORDS = new Set(['ok', 'valid', 'invalid', 'active', 'inactive', 'open', 'closed', 'on hold', 'due']);

function sentenceCase(text: string): string {
  const s = text.trim();
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Lower-cases the first letter, unless the first word is an acronym (MRP, ID, ALV). */
function lcFirst(text: string): string {
  if (/^[A-Z0-9]{2,}\b/.test(text) || /^[A-Z][A-Z/]/.test(text)) return text;
  return text ? text[0].toLowerCase() + text.slice(1) : text;
}

function wordCase(word: string): string {
  return ACRONYMS.has(word) ? word.toUpperCase() : word;
}

/** Strips brackets, field-symbol angles, `@` and `!`, and lower-cases. */
function cleanIdentifier(identifier: string): string {
  return identifier.trim().replace(/\[\s*\]/g, '').replace(/[<>@!]/g, '').toLowerCase();
}

/** The name part of an identifier: after the last component selector, without prefix. */
function stemOf(identifier: string): string {
  let name = cleanIdentifier(identifier);
  const parts = name.split(/->|=>|-|~/).filter(Boolean);
  name = parts[parts.length - 1] ?? name;
  const stripped = name.replace(IDENTIFIER_PREFIX, '');
  return stripped || name;
}

/**
 * 3.1.0 (H5): a field's business word — the glossary every engine reads first, then the dictionary of 3.1.0
 * (`sap-dictionary.ts`). An older engine reads the glossary alone.
 */
function fieldTermOf(key: string, ctx: PlainContext | undefined): PlainTerm | undefined {
  const k = key.toLowerCase();
  const customer = customerWord(ctx, 'fields', k);
  if (customer) return { singular: customer, plural: customer };
  if (ctx?.words) return libraryFieldTerm(k, ctx.words.wide);
  return own(FIELD_TERMS_EN, k) ?? (ctx?.reads310 ? own(SAP_FIELDS, k) : undefined);
}

/** 3.1.0 (H5b): the customer's own text for a field, a table or a selection field, noted as used. */
function customerWord(ctx: PlainContext | undefined, kind: 'fields' | 'tables' | 'selections', key: string): string | undefined {
  const texts = ctx?.customer?.[kind];
  const text = texts ? own(texts, key.toLowerCase()) : undefined;
  if (text) ctx?.customerUsed?.set(key.toUpperCase(), text);
  if (text) ctx?.words?.trace.origins.add('text');
  return text;
}

/** A key of one of the tables — never an inherited one (`constructor`, `toString`). */
function own<T>(table: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/** Word-by-word English for an identifier stem without a glossary entry. */
function humaniseStem(stem: string, ctx?: PlainContext): string {
  const key = stem.toLowerCase();
  const hit = fieldTermOf(key, ctx);
  if (hit) return hit.singular;
  if (ctx?.words) return variableWords(key, ctx.words) ?? unexplained(key, ctx);
  // A German name (`ausgabe`, `lieferdatum`) in English — or, when it cannot be
  // read in full, the name as the source writes it, never a half translation.
  const german = translateGermanWords(key.split(/[_\s]+/), 'field', ctx?.reads310 ? FIELD_SOURCES_310 : FIELD_SOURCES);
  if (isUntranslatable(german)) return stem.toUpperCase();
  if (german) return german.english;
  const words = key.split(/[_\s]+/).filter(Boolean).map((w) => {
    const abbreviation = own(STEM_ABBREVIATIONS, w) ?? (ctx?.reads310 ? own(NAMING_ABBREVIATIONS, w) : undefined);
    if (abbreviation) return abbreviation;
    const term = fieldTermOf(w, ctx);
    if (term && w.length >= 4 && !PLAIN_WORD_KEYS.has(w)
      && term.singular.toLowerCase().replace(/s$/, '') !== w.replace(/s$/, '')) {
      return lcFirst(term.singular);
    }
    return wordCase(w);
  });
  return sentenceCase(words.join(' ')) || stem;
}

/** 3.9.0: a name nothing explains, noted for the element's detail. */
function unexplained(identifier: string, ctx: PlainContext): string {
  return ctx.words ? variableWordsOrUnknown(identifier, ctx.words) : identifier.toUpperCase();
}

let glossaryWords: Set<string> | null = null;

/** Every English word the glossary uses — what a component name may be and still read as a word. */
function englishGlossaryWords(): Set<string> {
  if (glossaryWords) return glossaryWords;
  const words = new Set<string>();
  const add = (text: string) => { for (const w of text.toLowerCase().match(/[a-z]{3,}/g) ?? []) words.add(w); };
  for (const t of Object.values(FIELD_TERMS_EN)) add(`${t.singular} ${t.plural}`);
  for (const t of Object.values(TABLE_TERMS_EN)) add(`${t.singular} ${t.plural}`);
  for (const v of [...Object.values(STEM_ABBREVIATIONS), ...Object.values(ROUTINE_ABBREVIATIONS),
    ...Object.values(FUNCTION_TERMS_EN), ...Object.values(TRANSACTION_TERMS_EN), ...Object.values(EVENT_TERMS_EN)]) add(v);
  // Read only by `isFieldCode` and `customTableTerm`, both of 3.1.0: the dictionary's words are English words too.
  for (const v of dictionaryWords()) add(v);
  glossaryWords = words;
  return words;
}

/**
 * 3.1.0: English words of four to six letters a program author names a component with, which the glossaries do not
 * hold because they name no business object of their own. Read only by `isFieldCode`.
 */
const PLAIN_FIELD_WORDS: ReadonlySet<string> = new Set([
  'kind', 'mode', 'flag', 'note', 'notes', 'level', 'stage', 'phase', 'step', 'state', 'rank', 'size', 'score',
  'action', 'reason', 'result', 'source', 'target', 'origin', 'remark',
]);

/**
 * 3.1.0: is a structure component (`is_delivery-gewei`) a dictionary field code rather than a word? Four to six
 * letters or digits, the shape of SAP's field names; no glossary entry, no English word the glossary uses, no German
 * word the engine can translate. `menge`, `price`, `status` are words; `gewei`, `profl`, `mmsta` are codes. Nor a
 * plain English word a program author names a component with (`kind TYPE c LENGTH 3`): "Field KIND" says less than
 * "Kind" (`PLAIN_FIELD_WORDS`).
 */
function isFieldCode(field: string): boolean {
  const f = field.toLowerCase();
  if (!/^[a-z][a-z0-9]{3,5}$/.test(f)) return false;
  if (PLAIN_FIELD_WORDS.has(f)) return false;
  if (own(FIELD_TERMS_EN, f) || own(STEM_ABBREVIATIONS, f) || englishGlossaryWords().has(f) || englishGlossaryWords().has(f.replace(/s$/, ''))) return false;
  const german = translateGermanWords([f], 'field', FIELD_SOURCES);
  return !german || isUntranslatable(german);
}

/**
 * 3.1.0 (H5, owner decision 06.11.2026): a dictionary field — said by its word, never as "Field PROFL" — whose
 * purpose the code does not state. The decision that tests it carries the note `UNSTATED_CHECK`.
 */
function isDictionaryField(field: string, ctx: PlainContext): boolean {
  const f = field.toLowerCase();
  return !!ctx.reads310 && !own(FIELD_TERMS_EN, f) && !!own(SAP_FIELDS, f);
}

/** A word of a name the glossary knows (`kunnr` → "customer number"). */
function knownWord(word: string): string | null {
  const term = own(FIELD_TERMS_EN, word);
  return term && word.length >= 4 && !PLAIN_WORD_KEYS.has(word) ? lcFirst(term.singular) : null;
}

/** 3.1.0: the same, with the dictionary (`sap-dictionary.ts`). */
function knownWord310(word: string): string | null {
  const base = knownWord(word);
  if (base) return base;
  const term = own(SAP_FIELDS, word);
  return term && word.length >= 4 && !PLAIN_WORD_KEYS.has(word) ? lcFirst(term.singular) : null;
}

/** What the German translation may lean on, for variable names and for routine names. */
const FIELD_SOURCES: WordSources = { abbreviations: STEM_ABBREVIATIONS, acronyms: ACRONYMS, known: knownWord };
const ROUTINE_SOURCES: WordSources = { abbreviations: ROUTINE_ABBREVIATIONS, acronyms: ACRONYMS, known: knownWord };
/** 3.1.0: the sources with the dictionary and the larger German vocabulary (`german-terms.ts`, `reads310`). */
const FIELD_SOURCES_310: WordSources = {
  abbreviations: { ...STEM_ABBREVIATIONS, ...NAMING_ABBREVIATIONS, ...STEM_ABBREVIATIONS }, acronyms: ACRONYMS, known: knownWord310, reads310: true,
};
/** 3.1.0: the words of a customer table's name — German and SAP field words, no abbreviation of a variable name. */
/** The German vocabulary an engine reads: its own of 3.1.0, from 3.9.1 with the business glossary behind it. */
const sourcesOf = (older: WordSources, newer: WordSources, ctx: PlainContext | undefined): WordSources =>
  (ctx?.words?.wide ? { ...newer, ...germanSources(ctx.words.wide) } : ctx?.reads310 ? newer : older);
const TABLE_SOURCES_310: WordSources = { acronyms: ACRONYMS, known: knownWord310, reads310: true };
const ROUTINE_SOURCES_310: WordSources = { abbreviations: ROUTINE_ABBREVIATIONS, acronyms: ACRONYMS, known: knownWord310, reads310: true };

/** Glossary keys that are ordinary English words — not expanded inside a compound stem. */
const PLAIN_WORD_KEYS = new Set(['where', 'form', 'case', 'func', 'rows', 'keys', 'text', 'type', 'name', 'land']);

/**
 * A database table's business object. `dbTable`: the caller knows the name is a database table (a `SELECT`, a write);
 * otherwise a customer table's own words (`customTableTerm`) are read only for a table the source selects from.
 */
function tableTermOf(name: string, ctx?: PlainContext, dbTable = false): PlainTerm | null {
  const key = name.trim().toLowerCase();
  const customer = dbTable || ctx?.selected?.has(key) ? customerWord(ctx, 'tables', key) : undefined;
  if (customer) return { singular: customer, plural: customer };
  if (ctx?.words) return dbTable || ctx.selected?.has(key) ? tableWords(key, ctx.words) : libraryTable(key, ctx);
  const base = own(TABLE_TERMS_EN, key);
  if (base || !ctx?.reads310) return base ?? null;
  const sap = own(SAP_TABLES, key);
  if (sap) return sap;
  return dbTable || ctx.selected?.has(key) ? customTableTerm(key) : null;
}

/** 3.9.0: a table the library knows; a name that is only an internal table's stem is not read as a customer table. */
function libraryTable(key: string, ctx?: PlainContext): PlainTerm | null {
  return /^[a-z]{4}$|^[a-z]+\d*[a-z]*$/.test(key) && key.length >= 3 ? libraryTableTerm(key, ctx?.words?.wide) ?? null : null;
}

/**
 * 3.1.0 (H5/H8): a database table's business object as the Business view of `engineVersion` words it — the glossary,
 * then the dictionary and a customer table's own words. For callers outside the process map ("In short"). Null before
 * 3.1.0 for anything the glossary does not know.
 */
export function businessTableTerm(name: string, options: PlainOptions = {}): PlainTerm | null {
  return tableTermOf(name, looseContext(options), true);
}

/** A context without a source, for one word asked outside the process map. */
function looseContext(options: PlainOptions): PlainContext {
  const version = options.engineVersion === undefined ? APP_VERSION : options.engineVersion;
  if (!engineReads310Apply(version)) return EMPTY_CONTEXT;
  return {
    ...EMPTY_CONTEXT, reads310: true, ...(isCustomerTexts(options.customerTexts) ? { customer: options.customerTexts } : {}),
    ...(wordingEngine(options.engineVersion) ? { words: sourceWords([], [], { constants: new Map(), types: new Map(), flags: new Set(), sources: new Map() }) } : {}),
  };
}

/** 3.1.0: whether `businessTableTerm` names a customer table by the words of its own name (its code then stays beside it). */
export function isCustomTableWorded(name: string, options: PlainOptions = {}): boolean {
  const reads310 = engineReads310Apply(options.engineVersion === undefined ? APP_VERSION : options.engineVersion);
  const customer = reads310 && isCustomerTexts(options.customerTexts) ? { customer: options.customerTexts } : {};
  return reads310 && isCustomTableWord(name, { ...EMPTY_CONTEXT, reads310: true, ...customer });
}

/** 3.1.0: a function module's or transaction's business word, the glossary first, then the dictionary. */
export function businessCallWord(name: string, kind: 'function' | 'transaction', options: PlainOptions = {}): string | null {
  const key = name.trim().toUpperCase();
  const base = kind === 'transaction' ? own(TRANSACTION_TERMS_EN, key) : own(FUNCTION_TERMS_EN, key);
  if (base) return base;
  const words = looseContext(options).words;
  if (words) {
    const listed = kind === 'transaction' ? own(SAP_TRANSACTIONS, key) ?? transactionWords(key) : own(SAP_FUNCTIONS, key) ?? functionWords(key, words);
    return listed && !words.trace.origins.has('unknown') ? listed : null;
  }
  if (!engineReads310Apply(options.engineVersion === undefined ? APP_VERSION : options.engineVersion)) return null;
  return (kind === 'transaction' ? own(SAP_TRANSACTIONS, key) : own(SAP_FUNCTIONS, key)) ?? null;
}

/** The application prefixes of a customer table's name (`ZSD_`, `ZMM_`, `YFI_`): they say where it belongs, not what it holds. */
const MODULE_PREFIX = new Set(['sd', 'mm', 'fi', 'co', 'pp', 'pm', 'qm', 'wm', 'hr', 'ps', 'ca', 'bc', 'cs', 'le', 'im', 're',
  'tr', 'fm', 'ehs', 'gts', 'ewm', 'tm', 'crm', 'srm', 'bw', 'if', 'int', 'ic', 'mdg', 'pa', 'py', 'pt', 'om', 'tv', 'aa', 'gl',
  'ap', 'ar', 'cm', 'ml', 'pi', 'ecc', 'cc']);

/**
 * 3.1.0 (H5): a customer table (`ZFI_ABGRENZ`, `ZSD_PRICE_STRAT`) in the words its own name is made of — only when
 * every word of it is a word the engine knows (German through `german-terms.ts`, English through the glossary and the
 * dictionary). Its prefix (`Z`, `ZSD_`) says where it belongs and is dropped. Null where one word is not known: the
 * table is then said as the code it is. The code stays beside the words wherever the table is read (`readName`).
 */
function customTableTerm(key: string): PlainTerm | null {
  if (!/^[zy]/.test(key) || key.includes('/')) return null;
  const words = key.split('_').filter(Boolean);
  const head = words[0].slice(1);
  // `ZSD_…`, `Z_…`, and a customer's own short prefix (`ZFT_`, `ZPOS_`) when more words follow.
  if (MODULE_PREFIX.has(head) || head === '' || (head.length <= 3 && words.length > 1)) words.shift();
  else words[0] = head;
  // Every word at least three letters: a two-letter part (`BG`, `RR`) is an abbreviation no one has written down.
  if (!words.length || words.some((w) => w.length < 3 || /\d/.test(w))) return null;
  const german = translateGermanWords(words, 'item', TABLE_SOURCES_310);
  if (isUntranslatable(german)) return null;
  let singular: string;
  if (german) singular = singularPhrase(german.english.toLowerCase());
  else {
    const english = englishGlossaryWords();
    if (words.some((w) => !english.has(w))) return null;
    singular = singularPhrase(words.join(' '));
  }
  if (!singular.trim()) return null;
  return { singular: sentenceCase(singular), plural: sentenceCase(pluralOf(singular)) };
}

/** The singular of a phrase: its last word, unless that word does not inflect ("status", "data"). */
function singularPhrase(phrase: string): string {
  return /(?:status|data|analysis|ss|us)$/.test(phrase) ? phrase : singularOf(phrase);
}

/** 3.1.0: a table the label names by the words of its customer name (`customTableTerm`) — its code then stays beside it. */
function isCustomTableWord(name: string, ctx: PlainContext | undefined): boolean {
  const key = name.trim().toLowerCase();
  // 3.9.0: the table's code stands in the element's technical text, not in its label.
  if (ctx?.words) return false;
  if (ctx?.customer && own(ctx.customer.tables, key)) return true;
  return !!ctx?.reads310 && !own(TABLE_TERMS_EN, key) && !own(SAP_TABLES, key) && customTableTerm(key) !== null;
}

function isInternalTable(identifier: string, ctx: PlainContext): boolean {
  const lower = cleanIdentifier(identifier);
  const base = lower.split(/->|=>|-|~/)[0];
  const selection = ctx.selections.get(base);
  if (selection?.selectOption) return false;
  if (/\[\s*\]/.test(identifier)) return true;
  if (ctx.tables.has(base)) return true;
  return /^(?:gt|lt|it|et|ct|mt|rt)_/.test(base) && !lower.includes('-');
}

function isSelectionField(identifier: string, ctx: PlainContext): boolean {
  const lower = cleanIdentifier(identifier);
  return ctx.selections.has(lower) || /^p_/.test(lower);
}

function singularOf(word: string): string {
  if (/ies$/.test(word)) return word.slice(0, -3) + 'y';
  if (/[^s]s$/.test(word)) return word.slice(0, -1);
  return word;
}

function pluralOf(word: string): string {
  if (/(?:ss|sh|ch|x)$/.test(word) && !/status$/.test(word)) return `${word}es`;
  if (/s$/.test(word) || / data$|stock$|status$/.test(word)) return word;
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + 'ies';
  return `${word}s`;
}

/**
 * 3.1.0: the return table of a BAPI by its usual names — `gt_return`, `lt_ret`, `et_bapiret2`, `lt_messages`.
 * What it holds is the messages SAP returned, and that is what the label says.
 */
const RETURN_STEM = /^(?:return|returns|ret|rets|bapiret[12]?|bapireturn|messages|msgs|rettab|return_tab)$/;
const SAP_MESSAGE: PlainTerm = Object.freeze({ singular: 'message from SAP', plural: 'messages from SAP' });

/**
 * Whether the stem of a table names the messages SAP returned. 3.9.0: not when the program declares the table with
 * a row type of its own — `gt_ret TYPE TABLE OF gty_ret` holds the customer returns, not a BAPI's answer.
 */
function isReturnStem(identifier: string, ctx: PlainContext | undefined): boolean {
  const stem = stemOf(identifier);
  if (!RETURN_STEM.test(stem)) return false;
  if (!ctx?.words || !/^rets?$|^returns?$/.test(stem)) return true;
  const base = cleanIdentifier(identifier).split(/->|=>|-|~/)[0];
  const source = ctx.sources?.get(base) ?? '';
  // Rows a SELECT reads from a database table are no answer of a BAPI.
  if (ctx.selected?.has(source)) return false;
  const declared = ctx.types.get(base) ?? '';
  // `TYPE [STANDARD] TABLE OF gty_ret`: the row type says it, not the word "table".
  const type = /^(?:table|standard|sorted|hashed)$/.test(declared) ? source : declared;
  return !/^(?:g|l)?(?:ty|t|s|ts|tt)_/.test(type) || /bapiret/.test(type);
}

/**
 * 3.1.0: what the rows of an internal table are, from where they come — the table's own name when it is a database
 * table the glossary knows (`gt_kna1`), the table a `SELECT` fills it from or its row type (`gt_auftr` from VBAK →
 * "sales order"), the messages SAP returned. Null before 3.1.0 and where nothing says it.
 */
function sourceTermOf(identifier: string, ctx: PlainContext | undefined): PlainTerm | null {
  if (!ctx?.reads310) return null;
  const base = cleanIdentifier(identifier).split(/->|=>|-|~/)[0];
  const stem = stemOf(identifier);
  if (isReturnStem(identifier, ctx)) return SAP_MESSAGE;
  const source = ctx.sources?.get(base);
  return ctx.categories?.get(base) ?? tableTermOf(stem, ctx) ?? (source ? tableTermOf(source, ctx, true) : null);
}

/**
 * 3.1.0: the database table an internal table is named after or filled from, when the glossary has no word for it
 * — said as the code it is ("entries of VBEP"), never as a plural made up from a table name ("vbeps").
 */
function sourceCodeOf(identifier: string, ctx: PlainContext | undefined): string | null {
  if (!ctx?.reads310) return null;
  const base = cleanIdentifier(identifier).split(/->|=>|-|~/)[0];
  const stem = stemOf(identifier);
  if (ctx.selected?.has(stem)) return stem.toUpperCase();
  const source = ctx.sources?.get(base);
  return source && ctx.selected?.has(source) ? source.toUpperCase() : null;
}

/** What one entry of an internal table is called: `gt_orders` → "order". */
function itemOf(identifier: string, ctx?: PlainContext): string {
  const stem = stemOf(identifier);
  const term = fieldTermOf(stem, ctx);
  if (term && !isReturnStem(identifier, ctx)) return lcFirst(term.singular);
  const fromSource = sourceTermOf(identifier, ctx);
  if (fromSource) return lcFirst(fromSource.singular);
  if (term) return lcFirst(term.singular);
  if (ctx?.words) return wordedItem(identifier, ctx) ?? 'entry';
  const german = germanItem(stem, ctx);
  const code = sourceCodeOf(identifier, ctx);
  if (code && !german) return `entry of ${code}`;
  if (german === null) return `entry of ${technicalName(identifier)}`;
  if (german) return lcFirst(singularOf(german));
  return lcFirst(singularOf(humaniseStem(stem, ctx)));
}

/**
 * 3.1.0: what one row of an internal table is, only where something says it — the glossary, the dictionary, the
 * customer's texts, the table it is filled from, or a German name read in full. Null where only the name made into
 * words would say it ("meld", "esc").
 */
function knownItemOf(identifier: string, ctx: PlainContext): string | null {
  const stem = stemOf(identifier);
  const term = fieldTermOf(stem, ctx);
  if (term && !isReturnStem(identifier, ctx)) return lcFirst(term.singular);
  const fromSource = sourceTermOf(identifier, ctx);
  if (fromSource) return lcFirst(fromSource.singular);
  if (ctx.words) return wordedItem(identifier, ctx);
  const german = germanItem(stem, ctx);
  return german ? lcFirst(singularOf(german)) : null;
}

/** 3.9.0: one row of an internal table by its name in words ("open item"), or null when the name says nothing. */
function wordedItem(identifier: string, ctx: PlainContext): string | null {
  const said = wordsOfVariable(cleanIdentifier(identifier).split(/->|=>|-|~/)[0], 'item', ctx.words?.wide);
  if (!said || /^(?:table|list|data|result|output|record|line|value|item list|tab)$/i.test(said)) return null;
  ctx.words?.trace.origins.add('name');
  return lcFirst(singularWords(said));
}

/** One row of a German-named table in English ("output line"); `null` when it cannot be read; '' when not German. */
function germanItem(stem: string, ctx?: PlainContext): string | null {
  const german = translateGermanWords(stem.split(/[_\s]+/), 'item', sourcesOf(FIELD_SOURCES, FIELD_SOURCES_310, ctx));
  if (isUntranslatable(german)) return null;
  return german ? german.english : '';
}

/** An identifier as the source writes it, for a label that cannot word it. */
function technicalName(identifier: string): string {
  return cleanIdentifier(identifier).toUpperCase();
}

/** What several entries are called: `gt_orders` → "orders", `lt_kunnr` → "customer numbers". */
function itemsOf(identifier: string, ctx?: PlainContext): string {
  const stem = stemOf(identifier);
  const term = fieldTermOf(stem, ctx);
  if (term && !isReturnStem(identifier, ctx)) return lcFirst(term.plural);
  const fromSource = sourceTermOf(identifier, ctx);
  if (fromSource) return lcFirst(fromSource.plural);
  if (term) return lcFirst(term.plural);
  if (ctx?.words) {
    const item = wordedItem(identifier, ctx);
    return item ? pluralPhrase(item) : 'entries';
  }
  const german = germanItem(stem, ctx);
  const code = sourceCodeOf(identifier, ctx);
  if (code && !german) return `entries of ${code}`;
  if (german === null) return `entries in ${technicalName(identifier)}`;
  if (german) return lcFirst(pluralOf(german));
  return lcFirst(pluralOf(humaniseStem(stem, ctx)));
}

/**
 * The business word for an identifier.
 *
 * `gs_eban-werks` → "Plant"; `s_vkorg` → "Sales organization" (through its
 * `FOR vbak-vkorg`); `p_lim` → "Limit"; `c_max_items` → its value when that
 * is a short literal; `gs_eban-xyz` → "XYZ of purchase requisition"; anything
 * else → the humanised name, never a guess.
 */
export function humaniseField(identifier: string, ctx?: PlainContext): string {
  return fieldWord(identifier, ctx, false);
}

function termWord(term: PlainTerm, short: boolean): string {
  return short && term.short ? term.short : term.singular;
}

function fieldWord(identifier: string, ctx: PlainContext | undefined, short: boolean): string {
  try {
    const c = contextOf(ctx);
    const raw = String(identifier ?? '').trim();
    if (!raw) return '';
    if (/^['`]/.test(raw)) return unquote(raw);
    if (/^-?\d+(?:\.\d+)?$/.test(raw)) return raw;
    const lower = cleanIdentifier(raw);
    if (lower === 'abap_true') return 'Yes';
    if (lower === 'abap_false' || lower === 'space') return 'No';
    if (c.words && (lower.startsWith('sy-') || lower.startsWith('syst-'))) return SY_TERMS[lower] ?? SY_TERMS_390[lower.replace(/^syst-/, 'sy-')] ?? 'System value';
    if (lower.startsWith('sy-')) return SY_TERMS[lower] ?? humaniseStem(lower.slice(3), c);
    const constant = c.constants.get(lower);
    if (constant !== undefined && constant.trim() && constant.length <= 12) return constant;
    const selection = c.selections.get(lower);
    // 3.1.0 (H5b): the program's own selection text says what someone enters here.
    const selectionText = selection ? customerWord(c, 'selections', lower) : undefined;
    if (selectionText) return selectionText;
    if (selection?.ref) {
      const field = selection.ref.split('-').pop() ?? '';
      const term = fieldTermOf(field, c);
      if (term) return termWord(term, short);
    }
    const parts = lower.split(/->|=>|-|~/).filter(Boolean);
    if (parts.length > 1) {
      const field = parts[parts.length - 1];
      const term = fieldTermOf(field, c);
      if (term) c.words?.trace.origins.add('library');
      if (term) return termWord(term, short);
      const owner = parts[parts.length - 2];
      if (c.words) {
        const said = variableWords(lower, c.words);
        const source = c.sources?.get(owner) ?? (c.types.get(owner) ?? owner.replace(IDENTIFIER_PREFIX, ''));
        return said ?? variableWordsOrUnknown(lower, c.words, libraryTable(source, c));
      }
      const ownerType = c.types.get(owner) ?? owner.replace(IDENTIFIER_PREFIX, '');
      const table = tableTermOf(ownerType, c);
      if (table && !field.includes('_') && field.length <= 10) {
        return `${field.toUpperCase()} of ${lcFirst(table.singular)}`;
      }
      // 3.1.0: a dictionary field the glossary does not know is said as the code it is — "field PROFL" — never as
      // a word made up from it ("Profl"). The engine cannot know what the customer uses it for, and says so.
      if (c.reads310 && isFieldCode(field)) return `Field ${field.toUpperCase()}`;
      return humaniseStem(field.replace(IDENTIFIER_PREFIX, '') || field, c);
    }
    const stemTerm = fieldTermOf(stemOf(lower), c);
    if (stemTerm) c.words?.trace.origins.add('library');
    if (stemTerm) return termWord(stemTerm, short);
    if (c.words) return variableWordsOrUnknown(lower, c.words);
    // 3.1.0: a variable typed on a dictionary field (`lv_profl TYPE mara-profl`) — the same: the field's code.
    const typedOn = c.types.get(lower) ?? '';
    const typedField = /^[\w/]+-([\w]+)$/.exec(typedOn)?.[1];
    if (c.reads310 && typedField && typedField === stemOf(lower) && isFieldCode(typedField)) return `Field ${typedField.toUpperCase()}`;
    // 3.1.0: typed on a field the dictionary knows (`lv_x TYPE mara-profl`) — the field's word.
    const typedTerm = c.reads310 && typedField ? own(SAP_FIELDS, typedField) : undefined;
    if (typedTerm) return termWord(typedTerm, short);
    return humaniseStem(stemOf(lower), c);
  } catch {
    return String(identifier ?? '');
  }
}

/** 3.9.0: the lane of a check whose object the library does not know. */
export const UNKNOWN_AUTHORIZATION = 'Authorization check';

/** 3.9.0: a routine neither its name nor its comment explains; its code name stays the element's technical name. */
export const UNKNOWN_STEP = 'Run a step the code does not describe';

/**
 * A routine, function module or event name as words: `READ_REQUISITION` →
 * "Read requisition", `CHANGE_SALES_ORDER_BDC` → "Change sales order by simulated entry".
 */
export function humaniseRoutine(name: string, ctx?: PlainContext): string {
  return routineWords(name, true, ctx);
}

/**
 * A step's name inside a sentence of a rule. 3.9.0: read with the business language library, a function module and a
 * transaction by what they do, without the German original. An older engine: the name in words, as it always was.
 */
export function stepWords(name: string, ctx: PlainContext, kind: 'routine' | 'function' | 'transaction' = 'routine'): string {
  if (!ctx.words) return humaniseRoutine(name);
  if (kind === 'function') return functionName(name, false, ctx);
  if (kind === 'transaction') return businessCallWord(name, 'transaction', { engineVersion: ENGINE_READS_390_FROM }) ?? 'another transaction';
  return routineWords(name, false, ctx);
}

/**
 * `withOriginal`: a translated German name carries its original in
 * parentheses — for a step. Inside a condition ("Check not set?") it does not.
 */
function routineWords(name: string, withOriginal: boolean, ctx?: PlainContext): string {
  try {
    let words = String(name ?? '').trim().toLowerCase()
      .replace(/^\/\w+\//, '')
      .split(/[_\s-]+/).filter(Boolean);
    if (words.length > 1 && (words[0] === 'z' || words[0] === 'y')) words = words.slice(1);
    else if (words.length && /^[zy][a-z]{0,2}$/.test(words[0]) && words.length > 1 && words[0].length === 1) {
      words = words.slice(1);
    }
    // A German name in English, the original in parentheses: `DATEN_LESEN` →
    // "Read data (Daten lesen)". One that cannot be read in full is shown as
    // the source writes it.
    const german = translateGermanWords(words, 'routine', sourcesOf(ROUTINE_SOURCES, ROUTINE_SOURCES_310, ctx));
    if (ctx?.words && (!german || isUntranslatable(german) || /\b[A-Z][A-Z0-9]\b/.test(german.english))) {
      const said = routineWordsOf(name, ctx.words);

      if (said) return sentenceCase(withoutTechnique(said));
      ctx.words.trace.origins.add('unknown');
      ctx.words.trace.unknown.add(String(name).trim().toUpperCase());
      return UNKNOWN_STEP;
    }
    if (isUntranslatable(german)) return String(name).trim().toUpperCase();
    if (german) {
      const english = withoutTechnique(german.english);
      return withOriginal ? `${english} (${german.original ?? String(name).trim().toUpperCase()})` : english;
    }
    const out = words.map((w) => (Object.prototype.hasOwnProperty.call(ROUTINE_ABBREVIATIONS, w) ? ROUTINE_ABBREVIATIONS[w] : wordCase(w)));
    return sentenceCase(withoutTechnique(out.join(' ')));
  } catch {
    return String(name ?? '');
  }
}

/**
 * A routine name says what the routine does in the words its developer chose —
 * and those words often name the SAP technique instead (owner, 11.10.2026:
 * "does a business consumer understand 'ALV list'?"). The technique words of a
 * name are said in business words; nothing is added that the name does not say:
 *
 * - `batch input` (and `BDC`, through `ROUTINE_ABBREVIATIONS`) is the way the
 *   step does its work, so it moves behind what is done — `CREATE_PO_BATCH_INPUT`
 *   → "Create purchase order by simulated entry";
 * - `field catalog` is what an ALV list calls its column definition → "list columns".
 *
 * `ALV` itself is "result list" in `ROUTINE_ABBREVIATIONS`. The name as the
 * source writes it stays the element's technical name.
 */
function withoutTechnique(words: string): string {
  let text = words.replace(/\bfield catalog\b/gi, 'list columns');
  if (/\bbatch input\b/i.test(text)) {
    const rest = text.replace(/\s*\bbatch input\b\s*/gi, ' ').replace(/\s+/g, ' ').trim();
    text = rest ? `${rest} by simulated entry` : 'simulated entry';
  }
  return text;
}

function humaniseLiteralValue(value: string): string {
  const text = unquote(value);
  if (/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(text)) return sentenceCase(text.toLowerCase().replace(/_/g, ' '));
  return text;
}

/** Shortens free text to about six words. */
function shortText(text: string, words = 6): string {
  const parts = text.replace(/\s+/g, ' ').trim().replace(/[.:;,]+$/, '').split(' ');
  if (parts.length <= words) return parts.join(' ');
  return `${parts.slice(0, words).join(' ')}…`;
}

/** Keeps a label within `max` characters, cutting at a word boundary. */
function fit(label: string, max = MAX_LABEL): string {
  const s = label.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  // The original of a translated name ("Read data (Daten lesen)") does not count
  // against the limit while it is short; a long one is dropped, never cut.
  const note = /^(.+) \([^()]+\)$/.exec(s);
  if (note) {
    if (note[1].length <= max && s.length <= max + ORIGINAL_NOTE_ROOM) return s;
    return fit(note[1], max);
  }
  const question = s.endsWith('?');
  const room = max - 1 - (question ? 1 : 0);
  let cut = s.slice(0, room);
  const space = cut.lastIndexOf(' ');
  if (space > room / 2) cut = cut.slice(0, space);
  return `${cut.replace(/[\s,:;–-]+$/, '')}…${question ? '?' : ''}`;
}

/** The first wording that fits a label whole; the last one, shortened, when none does. */
function firstFitting(candidates: readonly string[]): string {
  const whole = candidates.find((c) => c.replace(/\s+/g, ' ').trim().length <= MAX_LABEL);
  return fit(whole ?? candidates[candidates.length - 1] ?? '');
}

/* ------------------------------------------------------------------ *
 * Conditions
 * ------------------------------------------------------------------ */

type CmpOp =
  | '=' | '<>' | '>' | '<' | '>=' | '<='
  | 'CP' | 'NP' | 'CS' | 'NS' | 'CO' | 'CN' | 'CA' | 'NA'
  | 'initial' | 'notinitial' | 'bound' | 'notbound'
  | 'in' | 'notin' | 'between' | 'notbetween' | 'truthy' | 'falsy';

type Cond =
  | { k: 'and' | 'or'; parts: Cond[] }
  | { k: 'cmp'; left: string; op: CmpOp; right: string; right2?: string };

const COMPARE: Readonly<Record<string, CmpOp>> = Object.freeze({
  '=': '=', EQ: '=', '<>': '<>', NE: '<>', '><': '<>', '>': '>', GT: '>', '<': '<', LT: '<',
  '>=': '>=', GE: '>=', '=>': '>=', '<=': '<=', LE: '<=', '=<': '<=',
  CP: 'CP', NP: 'NP', CS: 'CS', NS: 'NS', CO: 'CO', CN: 'CN', CA: 'CA', NA: 'NA',
});

const NEGATE: Readonly<Record<CmpOp, CmpOp>> = Object.freeze({
  '=': '<>', '<>': '=', '>': '<=', '<=': '>', '<': '>=', '>=': '<',
  CP: 'NP', NP: 'CP', CS: 'NS', NS: 'CS', CO: 'CN', CN: 'CO', CA: 'NA', NA: 'CA',
  initial: 'notinitial', notinitial: 'initial', bound: 'notbound', notbound: 'bound',
  in: 'notin', notin: 'in', between: 'notbetween', notbetween: 'between', truthy: 'falsy', falsy: 'truthy',
});

const ARITHMETIC = new Set(['+', '-', '*', '/', '**', 'MOD', 'DIV']);
const LOGICAL = new Set(['AND', 'OR', 'NOT', 'EQUIV']);

function tokenize(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === ch) {
          if (text[j + 1] === ch) {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      let end = Math.min(j + 1, text.length);
      const symbol = /^\(\w{1,3}\)/.exec(text.slice(end));
      if (symbol) end += symbol[0].length;
      out.push(text.slice(i, end));
      i = end;
      continue;
    }
    let j = i;
    while (j < text.length && !/\s/.test(text[j]) && text[j] !== "'" && text[j] !== '`') j++;
    out.push(text.slice(i, j));
    i = j;
  }
  return out;
}

class ConditionParser {
  private i = 0;
  constructor(private readonly tokens: string[]) {}

  parse(): Cond | null {
    const c = this.or();
    return c && this.i === this.tokens.length ? c : null;
  }

  private peek(): string {
    return this.tokens[this.i] ?? '';
  }

  private up(): string {
    return this.peek().toUpperCase();
  }

  private or(): Cond | null {
    const parts: Cond[] = [];
    const first = this.and();
    if (!first) return null;
    parts.push(first);
    while (this.up() === 'OR') {
      this.i++;
      const next = this.and();
      if (!next) return null;
      parts.push(next);
    }
    return parts.length === 1 ? parts[0] : { k: 'or', parts };
  }

  private and(): Cond | null {
    const parts: Cond[] = [];
    const first = this.not();
    if (!first) return null;
    parts.push(first);
    while (this.up() === 'AND') {
      this.i++;
      const next = this.not();
      if (!next) return null;
      parts.push(next);
    }
    return parts.length === 1 ? parts[0] : { k: 'and', parts };
  }

  private not(): Cond | null {
    if (this.up() === 'NOT') {
      this.i++;
      const inner = this.not();
      return inner ? negate(inner) : null;
    }
    return this.primary();
  }

  private primary(): Cond | null {
    if (this.peek() === '(') {
      this.i++;
      const inner = this.or();
      if (!inner || this.peek() !== ')') return null;
      this.i++;
      return inner;
    }
    return this.relation();
  }

  private term(): string | null {
    const token = this.peek();
    if (!token || token === ')' || token === '(') return null;
    const upper = token.toUpperCase();
    if (LOGICAL.has(upper) || COMPARE[upper] || upper === 'IS' || upper === 'IN' || upper === 'BETWEEN') {
      return null;
    }
    this.i++;
    if (!token.endsWith('(')) return token;
    // A functional call or a table expression: collect up to the matching parenthesis.
    const parts = [token];
    let depth = 1;
    while (this.i < this.tokens.length && depth > 0) {
      const t = this.tokens[this.i++];
      parts.push(t);
      if (t.endsWith('(')) depth++;
      if (t.startsWith(')')) depth--;
    }
    return depth === 0 ? parts.join(' ') : null;
  }

  private operand(): string | null {
    const first = this.term();
    if (first === null) return null;
    const parts = [first];
    while (ARITHMETIC.has(this.up())) {
      parts.push(this.tokens[this.i++].toUpperCase());
      const next = this.term();
      if (next === null) return null;
      parts.push(next);
    }
    return parts.join(' ');
  }

  private relation(): Cond | null {
    const left = this.operand();
    if (left === null) return null;
    const op = this.up();
    if (op === 'IS') {
      this.i++;
      let negated = false;
      if (this.up() === 'NOT') {
        negated = true;
        this.i++;
      }
      const what = this.up();
      this.i++;
      let base: CmpOp;
      if (what === 'INITIAL') base = 'initial';
      else if (what === 'BOUND' || what === 'ASSIGNED' || what === 'SUPPLIED' || what === 'REQUESTED') base = 'bound';
      else if (what === 'INSTANCE') {
        if (this.up() !== 'OF') return null;
        this.i += 2;
        base = 'bound';
      } else return null;
      return { k: 'cmp', left, op: negated ? NEGATE[base] : base, right: '' };
    }
    let negated = false;
    if (op === 'NOT' && (this.tokens[this.i + 1] ?? '').toUpperCase().match(/^(BETWEEN|IN)$/)) {
      negated = true;
      this.i++;
    }
    const keyword = this.up();
    if (keyword === 'BETWEEN') {
      this.i++;
      const low = this.operand();
      if (low === null || this.up() !== 'AND') return null;
      this.i++;
      const high = this.operand();
      if (high === null) return null;
      return { k: 'cmp', left, op: negated ? 'notbetween' : 'between', right: low, right2: high };
    }
    if (keyword === 'IN') {
      this.i++;
      const range = this.operand();
      if (range === null) return null;
      return { k: 'cmp', left, op: negated ? 'notin' : 'in', right: range };
    }
    const compare = COMPARE[keyword];
    if (compare) {
      this.i++;
      const right = this.operand();
      if (right === null) return null;
      return { k: 'cmp', left, op: compare, right };
    }
    // A predicate on its own: `line_exists( … )`, a boolean method call.
    return { k: 'cmp', left, op: 'truthy', right: '' };
  }
}

function negate(c: Cond): Cond {
  if (c.k === 'cmp') return { ...c, op: NEGATE[c.op] };
  return { k: c.k === 'and' ? 'or' : 'and', parts: c.parts.map(negate) };
}

/** `IF x.` → `x`: the keyword and the period go, the condition stays. */
function stripCondition(condition: string): string {
  return String(condition ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:IF|ELSEIF|CHECK|WHILE|WHEN)\s+/i, '')
    .replace(/\s*\.$/, '');
}

function parseCondition(condition: string): Cond | null {
  try {
    const text = stripCondition(condition);
    if (!text) return null;
    return new ConditionParser(tokenize(text)).parse();
  } catch {
    return null;
  }
}

/* --- what set sy-subrc -------------------------------------------------- */

type Setter =
  | { kind: 'select'; table: string; single: boolean }
  | { kind: 'read-table'; table: string }
  /** 3.1.0: `READ TABLE gt_return … WITH KEY type = 'E'` — a search for an error message SAP returned. */
  | { kind: 'sap-error' }
  /** 3.9.0: the call with its name and what each return code says (`EXCEPTIONS not_found = 1`); the object of a check. */
  | { kind: 'call'; name?: string; exceptions?: ReadonlyMap<string, string> }
  | { kind: 'authority'; object?: string }
  | { kind: 'write'; table?: string; operation?: string }
  | { kind: 'open' | 'dataset' | 'loop' | 'assign' | 'find' | 'unknown' };

const BLOCK_START = /^(?:FORM|ENDFORM|METHOD|ENDMETHOD|MODULE|ENDMODULE|FUNCTION|ENDFUNCTION|START-OF-SELECTION|END-OF-SELECTION|INITIALIZATION|AT\s|LOAD-OF-PROGRAM|TOP-OF-PAGE)\b/i;

/** A method call anywhere in the statement (`lv_ok = lo_reader->read( )`); a literal and the text of a template hold none. */
function callsMethod(text: string): boolean {
  const code = text.replace(/'[^']*'|`[^`]*`/g, "''").replace(/\|[^|]*\|/g, (t) => (t.match(/\{[^}]*\}/g) ?? []).join(' '));
  return /[\w)>](?:->|=>)[\w/~]+\(/.test(code);
}

/** Looks backwards from a line for the statement whose `sy-subrc` the condition reads. */
function setterBefore(ctx: PlainContext, line: number | undefined): Setter {
  if (!line) return { kind: 'unknown' };
  let before = ctx.statements.filter((s) => s.line < line);
  if (ctx.reads392) {
    // `SELECT SINGLE … . IF sy-subrc = 0.` on one line: what stands on the line before the question has set the code too.
    const asking = ctx.statements.flatMap((s, i) => (s.line === line && ASKS_SUBRC.test(s.text) ? [i] : []));
    // Two questions on one line: the line does not say which one is asked here.
    if (asking.length > 1) return { kind: 'unknown' };
    if (asking.length) before = ctx.statements.slice(0, asking[0]);
  }
  let closed = 0;
  for (let i = before.length - 1; i >= 0; i--) {
    const text = before[i].text;
    if (BLOCK_START.test(text)) break;
    if (/^SELECT\b/i.test(text)) {
      const table = /\bFROM\s+([\w/]+)/i.exec(text)?.[1] ?? '';
      const single = /^SELECT\s+SINGLE\b/i.test(text) || /\bUP\s+TO\s+1\s+ROWS\b/i.test(text);
      return { kind: 'select', table, single };
    }
    if (/^READ\s+TABLE\b/i.test(text)) {
      const table = /^READ\s+TABLE\s+([\w<>\-[\]/]+)/i.exec(text)?.[1] ?? '';
      if (ctx.reads310 && isReturnTable(table, ctx) && /\bWITH\s+KEY\b[\s\S]*\b(?:type|msgty)\s*=\s*'[EA]'/i.test(text)) {
        return { kind: 'sap-error' };
      }
      return { kind: 'read-table', table };
    }
    if (/^READ\s+DATASET\b/i.test(text)) return { kind: 'dataset' };
    if (ctx.words && /^AUTHORITY-CHECK\b/i.test(text)) return { kind: 'authority', object: /\bOBJECT\s+'([^']+)'/i.exec(text)?.[1] };
    if (/^AUTHORITY-CHECK\b/i.test(text)) return { kind: 'authority' };
    if (ctx.words && /^CALL\s+FUNCTION\b/i.test(text)) return callSetter(text);
    if (/^CALL\s+(?:FUNCTION|TRANSACTION|METHOD|DIALOG)\b/i.test(text)) return { kind: 'call' };
    // From 3.9.0: a subroutine or a method may run its own statements, so what stood before it no longer set the code.
    // A call inside a branch that is already closed again does not count: the run need not have passed it.
    if (/^END(?:IF|CASE|TRY|LOOP|DO|WHILE)\b/i.test(text)) closed += 1;
    else if (closed > 0 && /^(?:IF|CASE|TRY|LOOP|DO|WHILE)\b/i.test(text)) closed -= 1;
    // From 3.9.2: the run may have come through that branch, so the call may have set the code — unless the branch leaves.
    if (ctx.reads392 && closed > 0 && (/^PERFORM\b/i.test(text) || callsMethod(text)) && !leavesAfter(before, i)) return { kind: 'unknown' };
    if (ctx.reads390 && closed === 0 && (/^PERFORM\b/i.test(text) || callsMethod(text))) return { kind: 'call' };
    if (/^OPEN\s+DATASET\b/i.test(text)) return { kind: 'open' };
    if (/^(?:INSERT|UPDATE|MODIFY|DELETE)\b/i.test(text)) return ctx.words ? writeSetter(text, ctx) : { kind: 'write' };
    if (/^(?:LOOP\s+AT|ENDLOOP)\b/i.test(text)) return { kind: 'loop' };
    if (/^ASSIGN\b/i.test(text)) return { kind: 'assign' };
    if (/^FIND\b/i.test(text)) return { kind: 'find' };
  }
  return { kind: 'unknown' };
}

const ASKS_SUBRC = /^(?:IF|ELSEIF|CASE|CHECK|WHILE)\b[\s\S]*\bsys?t?-subrc\b/i;

/** Does the arm a statement stands in end the way (`PERFORM error. EXIT. ENDIF.`)? Then nothing behind the branch runs after it. */
function leavesAfter(statements: readonly PlainStatement[], at: number): boolean {
  let depth = 0;
  for (let i = at + 1; i < statements.length; i++) {
    const text = statements[i].text;
    if (/^(?:IF|CASE|TRY|LOOP|DO|WHILE)\b/i.test(text)) depth += 1;
    else if (/^END(?:IF|CASE|TRY|LOOP|DO|WHILE)\b/i.test(text)) { if (depth === 0) return false; depth -= 1; }
    else if (depth === 0 && /^(?:ELSE|ELSEIF|WHEN|CATCH)\b/i.test(text)) return false;
    else if (depth === 0 && /^(?:EXIT|RETURN|STOP|CONTINUE|RAISE|LEAVE|REJECT|MESSAGE\s+[EAX]\d{3}|MESSAGE\b[\s\S]*\bTYPE\s+'[EAX]')/i.test(text)) return true;
  }
  return false;
}

/** 3.9.0: a function call with the meaning its `EXCEPTIONS` list gives each return code. */
function callSetter(text: string): Setter {
  const name = /^CALL\s+FUNCTION\s+'([^']+)'/i.exec(text)?.[1];
  const exceptions = new Map<string, string>();
  for (const m of (/\bEXCEPTIONS\s+([\s\S]+)$/i.exec(text)?.[1] ?? '').matchAll(/([\w/]+)\s*=\s*(\d+)/g)) {
    // Two exceptions on one code: the code alone no longer says which one it was.
    exceptions.set(m[2], exceptions.has(m[2]) ? '' : m[1].toLowerCase());
  }
  return { kind: 'call', name, exceptions };
}

/** 3.9.0: a database change with the table it changes. A change to an internal table is none. */
function writeSetter(text: string, ctx: PlainContext): Setter {
  const operation = /^\w+/.exec(text)?.[0].toUpperCase();
  const table = /^(?:INSERT\s+(?:INTO\s+)?|UPDATE\s+|MODIFY\s+|DELETE\s+(?:FROM\s+)?)([\w/]+)/i.exec(text)?.[1];
  return table && !isInternalTable(table, ctx) && !/^(?:table|adjacent|lines|line)$/i.test(table) ? { kind: 'write', table, operation } : { kind: 'write' };
}

/** 3.1.0: a table or structure that holds the messages a BAPI returned — by its name or its type (`BAPIRET2`). */
function isReturnTable(identifier: string, ctx: PlainContext): boolean {
  const lower = cleanIdentifier(identifier);
  const base = lower.split(/->|=>|-|~/)[0];
  if (isReturnStem(base, ctx)) return true;
  const type = ctx.types.get(base) ?? ctx.sources?.get(base) ?? '';
  return /^bapiret|^bapireturn/.test(type);
}

/**
 * 3.1.0: does a comparison ask whether SAP returned an error? `ls_return-type = 'E'`, `ls_ret-type CA 'EA'`,
 * `line_exists( lt_return[ type = 'E' ] )` → true; their negations → false; anything else → null. Only on a table or
 * structure the code names or types as a BAPI's return (`isReturnTable`), and only for the types E and A.
 */
function sapErrorCheck(c: Extract<Cond, { k: 'cmp' }>, ctx: PlainContext): boolean | null {
  if (!ctx.reads310) return null;
  const left = c.left.trim();
  const exists = /^line_exists\(\s*([\w<>/-]+)\s*\[\s*(?:type|msgty)\s*=\s*'([EA])'\s*\]\s*\)$/i.exec(left);
  if (exists && isReturnTable(exists[1], ctx)) {
    if (c.op === 'truthy') return true;
    if (c.op === 'falsy') return false;
    return null;
  }
  const field = /^([\w<>/]+)-(?:type|msgty)$/i.exec(left);
  if (!field || !isReturnTable(field[1], ctx)) return null;
  const value = unquote(c.right).toUpperCase();
  if ((c.op === '=' || c.op === '<>') && /^[EA]$/.test(value)) return c.op === '=';
  if ((c.op === 'CA' || c.op === 'NA') && /^[EAX]+$/.test(value) && /E/.test(value)) return c.op === 'CA';
  return null;
}

/** "Found"/"Nothing found" and their kin, as specific as the setter allows. */
function subrcPhrase(setter: Setter, success: boolean, short: boolean, ctx?: PlainContext): string {
  switch (setter.kind) {
    case 'sap-error': return success ? 'SAP reported an error' : 'No error from SAP';
    case 'select': {
      const term = tableTermOf(setter.table, ctx, true);
      if (!term || short) return success ? 'Found' : 'Nothing found';
      const word = setter.single ? term.singular : term.plural;
      return success ? `${word} found` : `No ${lcFirst(word)} found`;
    }
    case 'read-table': {
      if (short || !setter.table) return success ? 'Found' : 'Nothing found';
      const item = itemOf(setter.table, ctx);
      return success ? `${sentenceCase(item)} found` : `No ${item} found`;
    }
    case 'authority': {
      const whole = ctx?.words && setter.object ? authorizationWords(setter.object) : undefined;
      // "Accounting documents by company code", short: "company code".
      const object = short ? / by ([^,]+)$/.exec(whole ?? '')?.[1] ?? null : whole;
      if (object) return `${success ? 'Authorized' : 'Not authorized'} for ${lcFirst(object)}`;
      return success ? 'Authorized' : 'Not authorized';
    }
    case 'call': {
      const outcome = ctx?.words && setter.name ? callOutcome(setter.name, success, ctx.words) : null;
      if (outcome) return outcome;
      if (ctx?.words && setter.name && /^ENQUEUE_/i.test(setter.name)) return success ? 'Lock obtained' : 'Lock not obtained';
      const step = ctx?.words && setter.name && !short ? stepWords(setter.name, ctx, 'function') : null;
      if (step && step !== UNKNOWN_STEP && !/^Run a /.test(step)) return `“${step}” ${success ? 'successful' : 'failed'}`;
      if (ctx?.words) return success ? 'Previous step successful' : 'Previous step failed';
      return success ? 'Call successful' : 'Call failed';
    }
    case 'open': return success ? 'File opened' : 'File not opened';
    case 'dataset': return success ? 'Line read' : 'End of file';
    case 'write': {
      const term = ctx?.words && setter.table ? tableTermOf(setter.table, ctx, true) : null;
      if (term) return `${term.singular} ${success ? '' : 'not '}${({ INSERT: 'created', UPDATE: 'updated', DELETE: 'deleted' } as Record<string, string>)[setter.operation ?? ''] ?? 'saved'}`;
      return success ? 'Saved' : 'Not saved';
    }
    case 'loop': return success ? 'Entries found' : 'No entries';
    case 'assign': return success ? 'Assigned' : 'Not assigned';
    case 'find': return success ? 'Found' : 'Not found';
    default:
      if (ctx?.words) return success ? 'Previous step successful' : 'Previous step failed';
      return success ? 'Successful' : 'Failed';
  }
}

/** 3.9.0: what one return code of the step before says — the exception the call gives that code — or null. */
function returnCodeWords(setter: Setter, code: string): string | null {
  const exception = setter.kind === 'call' ? setter.exceptions?.get(code) : undefined;
  return exception ? exceptionWords(exception) : null;
}

/* --- rendering -------------------------------------------------------- */

interface Env {
  ctx: PlainContext;
  line?: number;
  short: boolean;
  /**
   * The wording of a business rule (`ruleConditionText`), not of a label: no
   * length limit, a compound condition as a list, and `sy-subrc` named after
   * the step that set it even where a label would say only "Failed".
   */
  rule?: boolean;
}

/**
 * What a fixed value of an SAP standard field means (`FIELD_VALUE_TERMS_EN`):
 * `ps_item-shkzg` and `'H'` → "credit". Null for any field or value not listed.
 */
function valueMeaning(left: string, value: string, ctx: PlainContext): string | null {
  const lower = cleanIdentifier(left);
  const selection = ctx.selections.get(lower);
  const field = selection?.ref ? (selection.ref.split('-').pop() ?? '') : stemOf(lower);
  const key = field.toLowerCase();
  const customerValues = ctx.customer ? own(ctx.customer.values, key) : undefined;
  const customerValue = customerValues ? own(customerValues, value.trim().toUpperCase()) : undefined;
  if (customerValue) {
    ctx.customerUsed?.set(`${key.toUpperCase()} = ${value.trim().toUpperCase()}`, customerValue);
    return customerValue;
  }
  const values = own(FIELD_VALUE_TERMS_EN, key) ?? (ctx.reads310 ? own(SAP_FIELD_VALUES, key) : undefined);
  const listed = values ? (own(values, value.trim().toUpperCase()) ?? null) : null;
  if (listed || !ctx.words) return listed;
  const parts = lower.split(/->|=>|-|~/).filter(Boolean);
  const owner = parts.length > 1 ? parts[parts.length - 2] : '';
  const typed = parts.length === 1 ? /^([\w/]+)-([\w]+)$/.exec(ctx.types.get(lower) ?? '') : null;
  const table = typed?.[1] ?? selection?.ref?.split('-')[0] ?? ctx.types.get(owner) ?? owner.replace(IDENTIFIER_PREFIX, '');
  return valueWords(typed?.[2] ?? key, value, table) ?? null;
}

/** `ls_ref-kunnr` → "reference": the structure a component belongs to, in words; null for a plain variable. */
function ownerWord(operand: string, ctx?: PlainContext): string | null {
  const parts = cleanIdentifier(operand).split(/->|=>|-|~/).filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[parts.length - 2];
  // A FORM parameter's `ps_`/`pt_`/`pv_` is a prefix too, here: `ps_item` is "item".
  const stem = owner.replace(IDENTIFIER_PREFIX, '').replace(/^p[stvo]_/, '') || owner;
  if (ctx?.words) {
    const table = libraryTable(ctx.sources?.get(owner) ?? ctx.types.get(owner) ?? stem, ctx) ?? libraryTable(stem, ctx);
    const said = table?.singular ?? wordsOfVariable(owner, 'item', ctx.words.wide);
    return said ? lcFirst(said) : null;
  }
  return lcFirst(humaniseStem(stem));
}

/** `sy-subrc` in a business rule: what the step before it did, in a sentence. */
function ruleSubrcPhrase(setter: Setter, success: boolean, ctx?: PlainContext): string {
  switch (setter.kind) {
    case 'sap-error': return success ? 'SAP reported an error' : 'SAP reported no error';
    case 'select': {
      if (tableTermOf(setter.table, ctx, true)) return subrcPhrase(setter, success, false, ctx);
      return success ? 'The previous read found an entry' : 'The previous read found nothing';
    }
    case 'read-table':
      if (ctx?.words && setter.table) return subrcPhrase(setter, success, false, ctx);
      return success ? 'The previous read found an entry' : 'The previous read found nothing';
    case 'authority':
      if (ctx?.words && setter.object && authorizationWords(setter.object)) return subrcPhrase(setter, success, false, ctx); return success ? 'The authorization check passed' : 'The authorization check failed';
    case 'call':
      if (ctx?.words) return subrcPhrase(setter, success, false, ctx);
      return success ? 'The previous call succeeded' : 'The previous call failed';
    case 'open': return success ? 'The file was opened' : 'The file could not be opened';
    case 'dataset': return success ? 'A line of the file was read' : 'The end of the file was reached';
    case 'write':
      if (ctx?.words && setter.table) return subrcPhrase(setter, success, false, ctx);
      return success ? 'The previous database change succeeded' : 'The previous database change failed';
    case 'loop': return success ? 'The previous loop found entries' : 'The previous loop found no entries';
    case 'assign': return success ? 'The assignment succeeded' : 'The assignment failed';
    case 'find': return success ? 'The search found a match' : 'The search found nothing';
    default: return success ? 'The previous step succeeded' : 'The previous step failed';
  }
}

interface AtomText {
  /** Normalised left operand — two atoms on the same field share it. */
  key: string;
  subject: string;
  /** The whole phrase, sentence case. */
  full: string;
  /** The predicate without the subject, lower case: "above 180", "missing". */
  pred: string;
  /** The predicate as an arm of a several-armed decision on one field. */
  arm: string;
  /** For a comparison with a literal: the literal alone. */
  value?: string;
  /** Question form when it is not `full + '?'`. */
  question?: string;
  /** True when the question's "Yes" is the branch where the condition is false. */
  inverted?: boolean;
  /** For merging "A and B selected": the predicate shared by subjects. */
  sharedPred?: string;
}

const TRUE_VALUES = new Set(['abap_true', "'x'", '`x`']);
const FALSE_VALUES = new Set(['abap_false', 'space', "''", "' '", '``', '` `']);

function isParticiple(identifier: string, ctx?: PlainContext): boolean {
  const words = humaniseStem(stemOf(identifier), ctx).toLowerCase();
  if (/ed$/.test(words) || STATE_WORDS.has(words)) return true;
  // 3.1.0: a name that ends in a state ("batch input session open") reads as that state.
  return !!ctx?.reads310 && / /.test(words) && STATE_WORDS.has(words.split(' ').pop() ?? '');
}

/**
 * 3.1.0 (owner decision 06.11.2026): the SAP field an operand reads when the glossary every engine reads has no word
 * for it — a dictionary field (`is_mat-profl`, "dangerous goods profile") or a field code the engine cannot word at all
 * (`ls_x-zzflag`). Its upper-case code, or null. A selection field, a system field and an internal table are not one.
 */
function unstatedFieldOf(operand: string, ctx: PlainContext): string | null {
  if (!ctx.reads310) return null;
  const lower = cleanIdentifier(operand);
  if (!/^[\w/<>~-]+$/.test(lower) || lower.startsWith('sy-') || ctx.selections.has(lower)) return null;
  const parts = lower.split(/->|=>|-|~/).filter(Boolean);
  const field = parts.length > 1 ? parts[parts.length - 1] : /^[\w/]+-([\w]+)$/.exec(ctx.types.get(lower) ?? '')?.[1];
  if (!field || own(FIELD_TERMS_EN, field)) return null;
  return isDictionaryField(field, ctx) || isFieldCode(field) ? field.toUpperCase() : null;
}

/** The note an unknown check carries (owner decision 06.11.2026), with the fields it reads. */
export function unstatedCheckNote(fields: readonly string[]): string {
  const list = [...new Set(fields)];
  return list.length ? `The code does not say what this check means (field${list.length > 1 ? 's' : ''} ${list.join(', ')}).` : '';
}

/**
 * 3.1.0: the fields of a condition whose meaning the code does not state — a field tested for being set or empty, or
 * compared with a value SAP does not define for every system. A comparison with a value of a fixed SAP domain
 * ("Overall status C (completely processed)") says what it means and is not listed.
 */
function unstatedFieldsOf(condition: string, ctx: PlainContext): string[] {
  if (!ctx.reads310) return [];
  const parsed = parseCondition(condition);
  if (!parsed) return [];
  const out: string[] = [];
  const walk = (c: Cond) => {
    if (c.k !== 'cmp') {
      c.parts.forEach(walk);
      return;
    }
    for (const side of [c.left, c.right]) {
      const code = side ? unstatedFieldOf(side, ctx) : null;
      if (!code) continue;
      const literal = /^['`]/.test(c.right.trim()) ? unquote(c.right) : null;
      if (side === c.left && literal !== null && valueMeaning(c.left, literal, ctx)) continue;
      out.push(code);
    }
  };
  walk(parsed);
  return out;
}

function valueText(operand: string, env: Env): { text: string; literal: boolean } {
  const raw = operand.trim();
  if (env.ctx.words && /^['`]/.test(raw)) return { text: literalWords(unquote(raw), env.ctx), literal: true };
  if (/^['`]/.test(raw)) return { text: unquote(raw), literal: true };
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return { text: raw, literal: true };
  const lower = cleanIdentifier(raw);
  const constant = env.ctx.constants.get(lower);
  if (env.ctx.words && constant !== undefined && /^\s*-?\d+(?:[.,]\d+)?\s*$/.test(constant) && constant.length <= 12) {
    const limit = limitWords(lower, readableDate(constant.trim(), env.ctx.types.get(lower)), env.ctx.words);
    return { text: limit.name && !env.short ? (isThing(limit.name) ? `the ${limit.name} (${limit.value})` : `${limit.value} (${limit.name})`) : limit.value, literal: true };
  }
  if (constant !== undefined && constant.trim() && constant.length <= 12) return { text: constant, literal: true };
  if (lower === 'sy-datum') return { text: 'today', literal: true };
  return { text: lcFirst(humaniseOperand(raw, env.ctx, env.short)), literal: false };
}

/** 3.9.0: a literal as a reader takes it — a date as a date, a name the code compares with (`'GV_FINAL'`) in words. */
function literalWords(text: string, ctx: PlainContext): string {
  if (/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/i.test(text)) {
    const words = wordsOfVariable(text, 'field', ctx.words?.wide);
    if (words) return lcFirst(words);
    ctx.words?.trace.unknown.add(text.toUpperCase());
    return 'a value the code does not explain';
  }
  return readableDate(text);
}

/** 3.9.0: ABAP's own functions in front of a field: `strlen( x )`, `abs( x )`. */
const BUILTIN_WORDS: Readonly<Record<string, string>> = Object.freeze({
  strlen: 'length of ', numofchar: 'length of ', abs: 'absolute ', trunc: 'whole part of ', frac: 'decimal part of ', round: 'rounded ', floor: 'rounded-down ',
  ceil: 'rounded-up ', to_upper: '', to_lower: '', condense: '', sign: 'sign of ', boolc: '', xsdbool: '',
});

/** 3.9.0: the part of a date its first or middle digits are — `lv_date(4)` is its year. */
function datePart(field: string, offset: number, length: number): string | null {
  if (!/\bdate\b|^today$/i.test(field)) return null;
  return ({ '0:4': 'Year', '0:6': 'Year and month', '4:2': 'Month', '6:2': 'Day', '4:4': 'Month and day' } as Record<string, string>)[`${offset}:${length}`] ?? null;
}

/** An operand that may be arithmetic or a call, as words. */
function humaniseOperand(operand: string, ctx: PlainContext, short = false): string {
  // 3.9.0: `lv_x+4(4)` arrives here split at the plus and the bracket.
  const text = ctx.words ? operand.trim().replace(/\s*\+\s*(\d+)\s*\(\s*(\d+)\s*\)/, '+$1($2)').replace(/^([\w<>~/-]+)\s*\(\s*(\d+)\s*\)$/, '$1($2)') : operand.trim();
  // Offset and length — `gs_konv-kschl(1)`, `lv_text+2(3)` — are a part of
  // the field, not a call.
  const part = /^([\w<>~/-]+?)(?:\+(\d+))?\((\d+)\)$/.exec(text);
  if (part) {
    const field = lcFirst(fieldWord(part[1], ctx, short));
    const offset = Number(part[2] ?? 0);
    const length = Number(part[3]);
    const date = ctx.words ? datePart(field, offset, length) : null;
    if (date) return field === 'today' ? `${date} today` : `${date} of ${field}`;
    if (offset === 0) return length === 1 ? `First character of ${field}` : `First ${length} characters of ${field}`;
    return length === 1
      ? `Character ${offset + 1} of ${field}`
      : `Characters ${offset + 1} to ${offset + length} of ${field}`;
  }
  const builtin = ctx.words ? /^(\w+)\(\s*([\w<>~-]+)\s*\)$/.exec(text) : null;
  const builtinWords = builtin ? own(BUILTIN_WORDS, builtin[1].toLowerCase()) : undefined;
  if (builtin && builtinWords !== undefined) return sentenceCase(`${builtinWords}${lcFirst(fieldWord(builtin[2], ctx, short))}`);
  if (/\(/.test(text)) {
    const fn = /^([\w~>=-]+)\(/.exec(text)?.[1] ?? '';
    if (/^line_exists$/i.test(fn)) return 'Entry exists';
    if (/^lines$/i.test(fn)) {
      const inner = /\(\s*([\w<>\-[\]]+)\s*\)/.exec(text)?.[1];
      return inner ? `Number of ${ctx.words ? itemsOf(inner, ctx).replace(/ \([^()]*\)$/, '') : itemsOf(inner, ctx)}` : 'Number of entries';
    }
    const name = fn.split(/->|=>/).pop() ?? fn;
    // 3.1.0 (AB-15a): a getter is the value it gets — `get_status( )` is the status, not "Get status".
    const got = ctx.reads310 ? /^get_?(\w+)$/i.exec(name.split('~').pop() ?? name)?.[1] : undefined;
    if (got) return humaniseOperand(got, ctx, short);
    const called = routineWords(name, false, ctx);
    if (called === UNKNOWN_STEP) return UNKNOWN_VALUE;
    return called || 'Result';
  }
  if (ctx.words && /^-\s*1\s*\*\s+\S+$/.test(text)) return `Minus the ${lcFirst(humaniseOperand(text.replace(/^-\s*1\s*\*\s+/, ''), ctx, short))}`;
  // `sy-datum-60`: a calculation a reader above has joined, not a system field of that name.
  const tokens = (ctx.words ? text.replace(/^(sy-(?:datum|uzeit|datlo|timlo))([-+])(?=[\w<])/i, '$1 $2 ') : text).split(/\s+/);
  if (tokens.length === 1) return fieldWord(text, ctx, short);
  return sentenceCase(tokens.map((t, i) => {
    const upper = t.toUpperCase();
    if (upper === 'MOD') return 'modulo';
    if (upper === 'DIV') return 'divided by';
    if (ARITHMETIC.has(upper)) return t;
    const word = fieldWord(t, ctx, short);
    return i === 0 ? word : lcFirst(word);
  }).join(' '));
}

/** `60 <= lv_pct` read from the field's side: `lv_pct >= 60`. */
const MIRRORED: Readonly<Record<string, string>> = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=', '<>': '<>' };
const isLiteral = (operand: string): boolean => /^(?:['`]|[+-]?\d+(?:\.\d+)?$)/.test(operand.trim());

function atomText(c: Extract<Cond, { k: 'cmp' }>, env: Env): AtomText {
  if (env.ctx.words && MIRRORED[c.op] && isLiteral(c.left) && !isLiteral(c.right)) c = { ...c, left: c.right, op: MIRRORED[c.op] as typeof c.op, right: c.left };
  const left = c.left.trim();
  const leftLower = cleanIdentifier(left);
  const key = leftLower;

  // sy-subrc: what the statement before it did.
  if (leftLower === 'sy-subrc') {
    const right = cleanIdentifier(c.right);
    let success: boolean | null = null;
    if (right === '0') {
      if (c.op === '=') success = true;
      else if (c.op === '<>' || c.op === '>') success = false;
    } else if (/^\d+$/.test(right) && (c.op === '=' || c.op === '>=')) {
      success = false;
    }
    const coded = env.ctx.words && c.op === '=' && right !== '0' ? returnCodeWords(setterBefore(env.ctx, env.line), right) : null;
    if (coded) return { key, subject: coded, full: coded, pred: lcFirst(coded), arm: coded };
    if (success !== null) {
      const setter = setterBefore(env.ctx, env.line);
      const phrase = env.rule ? ruleSubrcPhrase(setter, success, env.ctx) : subrcPhrase(setter, success, env.short, env.ctx);
      const question = setter.kind === 'sap-error' && success && !env.rule ? 'Did SAP report an error?' : undefined;
      return { key, subject: phrase, full: phrase, pred: lcFirst(phrase), arm: phrase, ...(question ? { question } : {}) };
    }
    const value = cleanIdentifier(c.right);
    if (env.ctx.words && c.op === '<>') {
      const failed = returnCodeWords(setterBefore(env.ctx, env.line), value);
      if (failed) return { key, subject: failed, full: `Not ${lcFirst(failed)}`, pred: `not ${lcFirst(failed)}`, arm: `Not ${lcFirst(failed)}` };
    }
    const code = env.ctx.words ? 'Result of the previous step' : env.rule ? 'Return code of the previous step' : 'Return code';
    const phrase = c.op === '=' ? `${code} ${value}` : `${code} ${opWords(c.op, value)}`;
    return { key, subject: 'Return code', full: phrase, pred: lcFirst(phrase), arm: phrase };
  }

  // 3.1.0: the result check of a BAPI — whether SAP returned an error — said as that, not as a field test.
  const sapError = sapErrorCheck(c, env.ctx);
  if (sapError !== null) {
    const phrase = sapError ? 'SAP reported an error' : (env.rule ? 'SAP reported no error' : 'No error from SAP');
    const key2 = 'sap-error';
    return { key: key2, subject: phrase, full: phrase, pred: lcFirst(phrase), arm: phrase, ...(sapError && !env.rule ? { question: 'Did SAP report an error?' } : {}) };
  }

  // `x MOD n = 0`
  const mod = /^(.+?)\s+MOD\s+(\d+)$/i.exec(left);
  if (mod && c.op === '=' && cleanIdentifier(c.right) === '0') {
    const subject = humaniseOperand(mod[1], env.ctx, env.short);
    const pred = `multiple of ${mod[2]}`;
    return { key, subject, full: `${subject} ${pred}`, pred, arm: sentenceCase(pred) };
  }

  // 3.9.0: the first characters of a field compared with a value: "Inspection type starts with 04".
  const start = env.ctx.words && (c.op === '=' || c.op === '<>') && /^['`]/.test(c.right.trim()) ? /^([\w<>~/-]+)\((\d+)\)$/.exec(left) : null;
  if (start) {
    const field = fieldWord(start[1], env.ctx, env.short);
    if (!datePart(field, 0, Number(start[2]))) {
      const pred = `${c.op === '=' ? 'starts' : 'does not start'} with ${unquote(c.right)}`;
      return { key, subject: field, full: `${field} ${pred}`, pred, arm: sentenceCase(pred) };
    }
  }
  // 3.9.0: `IF 1 = 2` — two fixed numbers, a branch kept for the where-used list: it asks nothing of the case.
  if (env.ctx.words && (c.op === '=' || c.op === '<>') && /^\d+$/.test(left) && /^\d+$/.test(c.right.trim())) {
    const holds = (Number(left) === Number(c.right)) === (c.op === '=');
    const full = holds ? 'Always the case' : 'Never the case';
    return { key, subject: full, full, pred: holds ? 'always' : 'never', arm: full };
  }
  // 3.9.0: a constant asked for (`c_active = 'X'`) is a switch the code fixes: its name, not its value.
  let subject = env.ctx.words && env.ctx.constants.has(leftLower) ? variableWordsOrUnknown(leftLower, env.ctx.words) : humaniseOperand(left, env.ctx, env.short);
  const rightLower = cleanIdentifier(c.right);
  const table = isInternalTable(left, env.ctx);
  const selection = isSelectionField(left, env.ctx);

  // Flags: `= abap_true`, `= 'X'`, `= abap_false`, `= space`.
  let flag: boolean | null = null;
  if ((c.op === '=' || c.op === '<>') && c.right) {
    const raw = c.right.trim().toLowerCase();
    if (TRUE_VALUES.has(raw) || TRUE_VALUES.has(rightLower)) flag = c.op === '=';
    else if (FALSE_VALUES.has(raw) || FALSE_VALUES.has(rightLower)) flag = c.op !== '=';
    // 3.9.0: a constant that holds 'X' or a blank is the flag it stands for.
    const held = env.ctx.words && flag === null ? env.ctx.constants.get(rightLower) : undefined;
    if (held !== undefined && held.toUpperCase() === 'X') flag = c.op === '=';
    else if (held !== undefined && !held.trim()) flag = c.op !== '=';
  }
  if (flag !== null && subject === UNKNOWN_VALUE) subject = UNKNOWN_FLAG;
  // 3.9.0: `is_relevant( … ) = abap_true` asks "Relevant?", not "Is relevant set?".
  const asks = env.ctx.words && flag !== null ? /^Is ([a-z].*)$/.exec(subject)?.[1] : undefined;
  if (asks) {
    const full = flag ? sentenceCase(asks) : `Not ${asks}`;
    return { key, subject: sentenceCase(asks), full, pred: flag ? 'met' : 'not met', arm: full };
  }
  // 3.9.0: `check_lot_size( … ) = abap_true` — what a check answers; whether yes is good only the called method knows.
  if (env.ctx.words && flag !== null && /\(/.test(left) && /^(?:Check|Validate|Verify|Test) [a-z]/.test(subject)) {
    const pred = `says ${flag ? 'yes' : 'no'}`;
    return { key, subject, full: `“${subject}” ${pred}`, pred, arm: flag ? 'Yes' : 'No' };
  }
  if (flag !== null) {
    const participle = !selection && isParticiple(left, env.ctx);
    const setWord = selection ? 'selected' : 'set';
    if (flag) {
      const full = participle ? subject : `${subject} ${setWord}`;
      return { key, subject, full, pred: setWord, arm: sentenceCase(setWord), sharedPred: setWord };
    }
    const notWord = `not ${setWord}`;
    const full = participle ? `Not ${lcFirst(subject)}` : `${subject} ${notWord}`;
    return { key, subject, full, pred: notWord, arm: sentenceCase(notWord), sharedPred: notWord };
  }

  if (c.op === 'initial' || c.op === 'notinitial') {
    const empty = c.op === 'initial';
    if (table) {
      const items = itemsOf(left, env.ctx);
      return {
        key,
        subject: sentenceCase(items),
        full: empty ? `No ${items}` : `${sentenceCase(items)} present`,
        pred: empty ? 'empty' : 'present',
        arm: empty ? 'Empty' : 'Present',
        question: `Any ${items}?`,
        inverted: empty,
      };
    }
    // 3.1.0 (owner decision 06.11.2026): an SAP field is set or not set — "Dangerous goods profile set?", never
    // "Field PROFL given?". "Given" stays for what someone entered.
    if (!env.rule && !selection && unstatedFieldOf(left, env.ctx)) {
      return {
        key,
        subject,
        full: empty ? `${subject} not set` : `${subject} set`,
        pred: empty ? 'not set' : 'set',
        arm: empty ? 'Not set' : 'Set',
        question: `${subject} set?`,
        inverted: empty,
        sharedPred: empty ? 'not set' : 'set',
      };
    }
    if (env.rule) {
      // In a rule's list "is empty"/"is filled" reads where "No …" would not.
      const pred = empty ? 'is empty' : 'is filled';
      return { key, subject, full: `${subject} ${pred}`, pred, arm: sentenceCase(pred), sharedPred: pred };
    }
    return {
      key,
      subject,
      full: empty ? (/^unexplained/i.test(subject) || (env.ctx.words && !/ /.test(subject) && !isThing(subject) && !libraryFieldTerm(stemOf(leftLower))) ? `${subject} not set` : `No ${lcFirst(subject)}`) : `${subject} given`,
      pred: empty ? 'missing' : 'given',
      arm: empty ? 'Missing' : 'Given',
      question: `${subject} given?`,
      inverted: empty,
      sharedPred: empty ? 'missing' : 'given',
    };
  }

  if (c.op === 'bound' || c.op === 'notbound') {
    const pred = c.op === 'bound' ? 'available' : 'not available';
    return { key, subject, full: `${subject} ${pred}`, pred, arm: sentenceCase(pred), sharedPred: pred };
  }

  if (c.op === 'truthy' || c.op === 'falsy') {
    const yes = c.op === 'truthy';
    if (/^line_exists\(/i.test(left)) {
      // 3.1.0: what is looked up, in the list it is looked up in — "Sales order in the list?", not "Entry exists?".
      const table = env.ctx.reads310 ? /^line_exists\(\s*([\w<>/-]+)\s*\[/i.exec(left)?.[1] : undefined;
      // 3.9.0: with one fixed key, what is looked for: "Status I0002 found".
      const looked = env.ctx.words ? /\[\s*(\w+)\s*=\s*('[^']*')\s*\]\s*\)$/.exec(left) : null;
      if (looked && !/^(?:type|msgty|table_line)$/i.test(looked[1])) {
        const sought = atomText({ k: 'cmp', left: looked[1], op: '=', right: looked[2] }, env).full;
        const phrase = `${sought} ${yes ? '' : 'not '}found`;
        return { key: `${key}${looked[2]}`, subject: phrase, full: phrase, pred: lcFirst(phrase), arm: phrase, question: `${sought} found?`, inverted: !yes };
      }
      if (table) {
        const item = sentenceCase(itemOf(table, env.ctx));
        const phrase = yes ? `${item} in the list` : `${item} not in the list`;
        return { key, subject: phrase, full: phrase, pred: lcFirst(phrase), arm: phrase, question: `${item} in the list?`, inverted: !yes };
      }
      const phrase = yes ? 'Entry exists' : 'No entry exists';
      return { key, subject: phrase, full: phrase, pred: lcFirst(phrase), arm: phrase };
    }
    const full = yes ? subject : `Not ${lcFirst(subject)}`;
    return { key, subject, full, pred: yes ? 'true' : 'not true', arm: full };
  }

  if (c.op === 'in' || c.op === 'notin') {
    const pred = c.op === 'in' ? 'in selection' : 'not in selection';
    return { key, subject, full: `${subject} ${pred}`, pred, arm: sentenceCase(pred), sharedPred: pred };
  }

  if (c.op === 'between' || c.op === 'notbetween') {
    const low = valueText(c.right, env).text;
    const high = valueText(c.right2 ?? '', env).text;
    const pred = `${c.op === 'between' ? '' : 'not '}between ${low} and ${high}`;
    return { key, subject, full: `${subject} ${pred}`, pred, arm: sentenceCase(pred) };
  }

  const value = valueText(c.right, env);
  // A fixed value SAP defines for the field ('H' of the debit/credit
  // indicator) carries its meaning; the value itself stays beside it.
  // A label too long for it drops the meaning before it drops the condition.
  const meaning = value.literal && (env.rule || !env.short) && /^['`]/.test(c.right.trim())
    ? valueMeaning(left, value.text, env.ctx)
    : null;
  if (env.ctx.words && value.literal && (c.op === '=' || c.op === '<>')) {
    // 3.9.0: the meaning leads and the code follows — "Document type supplier invoice (KR)" — and a label too long for
    // both keeps the meaning. A constant's own name or comment gives it where SAP defines none.
    const right = cleanIdentifier(c.right);
    const constant = env.ctx.constants.get(right);
    const raw = constant ?? unquote(c.right.trim());
    // 3.9.1: `gc_eur` VALUE 'EUR' says its value twice, not what the value means.
    const itself = env.ctx.reads391 && right.replace(/^[a-z]{1,2}_/, '') === raw.trim().toLowerCase();
    const said = valueMeaning(left, raw, env.ctx) ?? (!itself && constant !== undefined && !/^\s*-?\d+[.,]?\d*\s*$/.test(constant) ? constantMeaning(right, subject, env.ctx.words) : null);
    if (said) value.text = env.short && !env.rule ? said : `${said} (${raw})`;
  } else if (meaning) value.text = `${value.text} (${meaning})`;
  if (c.op === '=' && value.literal) {
    if (value.text === '0') {
      return { key, subject, full: `${subject} zero`, pred: 'zero', arm: 'Zero' };
    }
    return { key, subject, full: `${subject} ${value.text}`, pred: value.text, arm: value.text, value: value.text };
  }
  if (c.op === '<>' && value.literal) {
    const pred = value.text === '0' ? 'not zero' : `not ${value.text}`;
    return { key, subject, full: `${subject} ${pred}`, pred, arm: sentenceCase(pred), value: value.text };
  }
  // The same field on both sides — `ls_ref-kunnr <> ps_item-kunnr` — is
  // told apart by the structures that hold it, not read as "customer number
  // differs from customer number".
  if (!value.literal && value.text.toLowerCase() === subject.toLowerCase()) {
    const ownerLeft = ownerWord(left, env.ctx);
    const ownerRight = ownerWord(c.right, env.ctx);
    // 3.1.0: where the owners do not fit a label, the two values are said to differ — or to be the same.
    if (env.ctx.reads310 && env.short && !env.rule && (c.op === '<>' || c.op === '=')) {
      const many = sentenceCase(pluralOf(lcFirst(subject)));
      const phrase = c.op === '<>' ? `${many} differ` : `Same ${lcFirst(subject)}`;
      return { key, subject: phrase, full: phrase, pred: lcFirst(phrase), arm: phrase };
    }
    if (ownerLeft && ownerRight && ownerLeft !== ownerRight) {
      const pred = opWords(c.op, `that of the ${ownerRight}`, false);
      const named = `${subject} of the ${ownerLeft}`;
      return { key, subject: named, full: `${named} ${pred}`, pred, arm: sentenceCase(pred) };
    }
  }
  // 3.9.0: two values nothing but their variables tells apart are not said as one value above itself.
  if (env.ctx.words && !value.literal && value.text.toLowerCase() === subject.toLowerCase()) value.text = 'the compared value';
  // "Growth below the growth (-10.00)": a limit's name that only repeats the field says nothing.
  const named = env.ctx.words ? /^the (.+) \(([^()]+)\)$/.exec(value.text) : null;
  if (named && named[1].split(' ').every((w) => subject.toLowerCase().split(' ').includes(w))) value.text = named[2];
  // 3.9.0: "quantity above quantity - confirmed quantity" — the other side works with the same field: said as calculated.
  if (env.ctx.words && !value.literal && /[+*/]| - /.test(value.text) && value.text.toLowerCase().includes(subject.toLowerCase())) value.text = 'the calculated value';
  const pred = env.short && (c.op === 'CP' || c.op === 'NP') && value.literal
    ? `${c.op === 'NP' ? 'not ' : ''}${value.text}`
    : env.ctx.reads391 && value.literal && c.op === 'CP' ? patternPredicate(value.text)
      : env.ctx.reads391 && value.literal && c.op === 'NP' ? patternPredicateNot(value.text)
        : opWords(c.op, value.text, value.literal);
  return { key, subject, full: `${subject} ${pred}`, pred, arm: sentenceCase(pred) };
}

/**
 * A `CP` pattern as a predicate, from 3.9.1: "starts with Z9", "is any one character followed by 1234". `*` stands for
 * any text, `+` for one character, `#` takes the next character as it is.
 */
export function patternPredicate(pattern: string): string {
  const parts: Array<{ any?: true; one?: number; text?: string }> = [];
  for (const m of pattern.matchAll(/#([\s\S])|([\s\S])/g)) {
    const last = parts[parts.length - 1];
    if (m[2] === '*') { if (!last?.any) parts.push({ any: true }); }
    else if (m[2] === '+') { if (last?.one) last.one += 1; else parts.push({ one: 1 }); }
    else if (last?.text !== undefined) last.text += m[1] ?? m[2];
    else parts.push({ text: m[1] ?? m[2] });
  }
  const [a, b, c] = parts;
  if (parts.length === 1 && a.text !== undefined) return `is ${a.text}`;
  if (parts.length === 2 && a.text !== undefined && b.any) return `starts with ${a.text}`;
  if (parts.length === 2 && a.any && b.text !== undefined) return `ends with ${b.text}`;
  if (parts.length === 3 && a.any && b.text !== undefined && c.any) return `contains ${b.text}`;
  return `is ${parts.map((p) => p.text ?? (p.any ? 'any text' : p.one === 1 ? 'any one character' : `any ${p.one} characters`)).join(' followed by ')}`;
}

/** The same for `NP`: "does not start with Z9", "is not any one character followed by 1234". */
export function patternPredicateNot(pattern: string): string {
  const said = patternPredicate(pattern);
  return said.startsWith('is ') ? `is not ${said.slice(3)}` : `does not ${said.replace(/^(\w+?)s /, '$1 ')}`;
}

function opWords(op: CmpOp, value: string, literal = true): string {
  switch (op) {
    case '=': return literal ? value : `equals ${value}`;
    case '<>': return literal ? `not ${value}` : `differs from ${value}`;
    case '>': return `above ${value}`;
    case '<': return value === '0' ? 'negative' : `below ${value}`;
    case '>=': return `at least ${value}`;
    case '<=': return `at most ${value}`;
    case 'CP': return `matches ${value}`;
    case 'NP': return `does not match ${value}`;
    case 'CS': return `contains ${value}`;
    case 'NS': return `does not contain ${value}`;
    // `CO '0123456789'` is the ABAP idiom for "digits only"; any other set is
    // named as the characters it lists.
    case 'CO': return literal && isDigitSet(value) ? 'contains only digits' : `only contains ${value}`;
    case 'CN': return literal && isDigitSet(value) ? 'contains non-digits' : `contains characters other than ${value}`;
    case 'CA': return `contains any of ${value}`;
    case 'NA': return `contains none of ${value}`;
    default: return value;
  }
}

/** The ten digits and nothing else, in any order. A set with a blank allows blanks too and is not "digits". */
function isDigitSet(value: string): boolean {
  return /^\d{10}$/.test(value) && new Set(value).size === 10;
}

function joinList(items: string[], joiner: string): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${joiner} ${items[items.length - 1]}`;
}

interface Rendered {
  full: string;
  question: string;
  inverted: boolean;
}

function render(c: Cond, env: Env): Rendered {
  if (c.k === 'cmp') {
    const atom = atomText(c, env);
    return { full: atom.full, question: atom.question ?? `${atom.full}?`, inverted: atom.inverted === true };
  }
  const joiner = c.k === 'and' ? 'and' : 'or';
  const flat: Cond[] = [];
  for (const part of c.parts) {
    if (part.k === c.k) flat.push(...part.parts);
    else flat.push(part);
  }
  const atoms = flat.every((p) => p.k === 'cmp')
    ? flat.map((p) => atomText(p as Extract<Cond, { k: 'cmp' }>, env))
    : null;
  // 3.1.0: parts that say the same thing are said once — `line_exists( … type = 'E' ) OR line_exists( … type = 'A' )`
  // is one question whether SAP reported an error, not "Entry exists or entry exists".
  if (env.ctx.reads310 && atoms && atoms.length > 1 && atoms.every((a) => a.full === atoms[0].full)) {
    return { full: atoms[0].full, question: atoms[0].question ?? `${atoms[0].full}?`, inverted: atoms[0].inverted === true };
  }
  let full: string | null = null;
  if (atoms && atoms.length > 1) {
    const sameKey = atoms.every((a) => a.key === atoms[0].key) && atoms[0].key !== 'sy-subrc';
    if (sameKey) {
      const subject = atoms[0].subject;
      const flatCmp = flat as Extract<Cond, { k: 'cmp' }>[];
      const range = env.ctx.reads310 && flatCmp.length === 2 ? rangeOf(flatCmp, joiner, env) : null;
      if (range) {
        full = `${subject} ${range}`;
      } else if (joiner === 'or' && flatCmp.every((p) => p.op === '=') && atoms.every((a) => a.value !== undefined)) {
        full = `${subject} ${joinList(atoms.map((a) => a.value ?? ''), 'or')}`;
      } else if (joiner === 'and' && flatCmp.every((p) => p.op === '<>') && atoms.every((a) => a.value !== undefined)) {
        full = `${subject} not ${joinList(atoms.map((a) => a.value ?? ''), 'or')}`;
      } else {
        full = `${subject} ${atoms.map((a) => a.pred).join(` ${joiner} `)}`;
      }
    } else if (atoms.every((a) => a.sharedPred && a.sharedPred === atoms[0].sharedPred)) {
      const subjects = atoms.map((a, i) => (i === 0 ? a.subject : lcFirst(a.subject)));
      full = `${joinList(subjects, joiner)} ${atoms[0].sharedPred}`;
    }
  }
  if (full === null && env.rule) full = ruleList(flat, joiner, env);
  if (full === null) {
    const parts = flat.map((p) => render(p, env).full);
    full = parts.map((p, i) => (i === 0 ? p : lcFirst(p))).join(` ${joiner} `);
  }
  return { full, question: `${full}?`, inverted: false };
}

/**
 * 3.1.0: two bounds on one field as one range — `x < a OR x > b` is "outside a to b", `x >= a AND x <= b` is "between
 * a and b". Exactly what the code compares; null for anything else.
 */
function rangeOf(parts: ReadonlyArray<Extract<Cond, { k: 'cmp' }>>, joiner: 'and' | 'or', env: Env): string | null {
  const low = (op: CmpOp) => op === '<' || op === '<=';
  const high = (op: CmpOp) => op === '>' || op === '>=';
  const [a, b] = parts;
  const lowPart = low(a.op) ? a : low(b.op) ? b : null;
  const highPart = high(a.op) ? a : high(b.op) ? b : null;
  if (!lowPart || !highPart || lowPart === highPart) return null;
  // Only where the words keep each endpoint as the code has it: "between" includes both, "outside" excludes both.
  // `x > 5 AND x < 10` or `x <= 5 OR x >= 10` keeps its operators instead.
  if (joiner === 'and' ? lowPart.op !== '<=' || highPart.op !== '>=' : lowPart.op !== '<' || highPart.op !== '>') return null;
  const lo = valueText(lowPart.right, env).text;
  const hi = valueText(highPart.right, env).text;
  // Only bounds known to be in order: `x < 100 OR x > 10` is no range "outside 100 to 10", and a field's value is unknown.
  const number = (v: string) => (/^-?\d+(?:\.\d+)?$/.test(v.trim()) ? Number(v) : null);
  const [l, h] = [number(lo), number(hi)];
  if (l === null || h === null || (joiner === 'or' ? l > h : h > l)) return null;
  if (joiner === 'or') return `outside ${lo} to ${hi}`;
  return `between ${hi} and ${lo}`;
}

/**
 * The parts of a compound condition as one readable list, for a business rule:
 * "A, b and c". A part on the same field as the one before it keeps only its
 * predicate ("invoice reference given and not V"); a group inside the list is
 * marked as one ("either … or …", "both … and …").
 */
function ruleList(flat: Cond[], joiner: 'and' | 'or', env: Env): string {
  const items: string[] = [];
  let previousKey: string | null = null;
  for (const part of flat) {
    if (part.k === 'cmp') {
      const atom = atomText(part, env);
      const same = previousKey !== null && atom.key === previousKey && atom.key !== 'sy-subrc';
      items.push(same ? atom.pred : items.length === 0 ? atom.full : lcFirst(atom.full));
      previousKey = atom.key;
      continue;
    }
    const inner = lcFirst(render(part, env).full);
    items.push(`${part.k === 'or' ? 'either' : 'both'} ${inner}`);
    previousKey = null;
  }
  return sentenceCase(joinList(items, joiner));
}

/** A business rule's title is a line, not a label: longer than `MAX_LABEL`, still one line. */
export const MAX_RULE_TITLE = 80;

/** The wording of a business rule's condition (`ruleConditionText`). */
export interface RuleConditionText {
  /** A short name for the rule: the whole condition when it fits a line, else its first part and how many follow. */
  title: string;
  /** The whole condition in words, or null when it could not be read. */
  full: string | null;
}

/** Said in place of a condition the engine cannot read — in words, never as the code. */
export const UNREAD_CONDITION = 'A condition the engine could not put into words';

/**
 * A business rule's condition in words — deterministic, no model. Unlike a
 * process-map label it has no length limit: every part of a compound
 * condition is named, AND and OR as a list. `line` is the line of the
 * condition, so `sy-subrc` is named after the statement that set it.
 *
 * `ps_item-shkzg = 'H' AND ps_item-rebzg IS NOT INITIAL AND ps_item-rebzg <> 'V'`
 * → "Debit/credit indicator H (credit), invoice reference given and not V".
 */
export function ruleConditionText(condition: string, ctx?: PlainContext, line?: number): RuleConditionText {
  try {
    const c = contextOf(ctx);
    if (c.words) condition = tightSubstrings(condition);
    const parsed = parseCondition(condition);
    if (!parsed) return { title: UNREAD_CONDITION, full: null };
    const full = sentenceCase(render(parsed, { ctx: c, line, short: false, rule: true }).full);
    if (full.length <= MAX_RULE_TITLE) return { title: full, full };
    const short = sentenceCase(render(parsed, { ctx: c, line, short: true, rule: true }).full);
    if (short.length <= MAX_RULE_TITLE) return { title: short, full };
    return { title: gistOf(parsed, { ctx: c, line, short: true, rule: true }) ?? fit(short, MAX_RULE_TITLE), full };
  } catch {
    return { title: UNREAD_CONDITION, full: null };
  }
}

/** "Invoice reference contains non-digits, or 2 more conditions" — a compound condition too long for a title. */
function gistOf(c: Cond, env: Env): string | null {
  if (c.k === 'cmp') return null;
  const flat: Cond[] = [];
  for (const part of c.parts) {
    if (part.k === c.k) flat.push(...part.parts);
    else flat.push(part);
  }
  const first = sentenceCase(render(flat[0], env).full);
  const more = flat.length - 1;
  const gist = `${first}, ${c.k} ${more} more condition${more === 1 ? '' : 's'}`;
  return gist.length <= MAX_RULE_TITLE ? gist : null;
}

/** The condition humanised token by token — the fallback for what does not parse. */
function literalRendering(condition: string, ctx: PlainContext): string {
  const text = stripCondition(condition);
  const words = tokenize(text).map((t) => {
    const upper = t.toUpperCase();
    if (/^['`]/.test(t)) return unquote(t);
    if (LOGICAL.has(upper)) return upper.toLowerCase();
    const op = COMPARE[upper];
    if (op) return opWords(op, '').trim() || t;
    if (upper === 'IS') return 'is';
    if (upper === 'OF') return 'of';
    if (upper === 'INITIAL') return 'empty';
    if (t === '(' || t === ')') return '';
    if (ctx.words && /[a-z]/i.test(t) && /[(<_-]/.test(t)) return lcFirst(humaniseOperand(t.replace(/\($/, ''), ctx));
    if (/^[\w<>[\]@~-]+$/.test(t) && /[a-z]/i.test(t)) return lcFirst(humaniseField(t, ctx));
    return t;
  }).filter(Boolean);
  return sentenceCase(words.join(' '));
}

export interface PlainQuestion {
  question: string;
  yes: string;
  no: string;
  /** The label for the branch where the ABAP condition is TRUE. */
  trueBranch: string;
  /** The label for the branch where the ABAP condition is FALSE. */
  falseBranch: string;
}

const NEUTRAL_QUESTION: PlainQuestion = Object.freeze({
  question: 'Condition met?',
  yes: 'Yes',
  no: 'No',
  trueBranch: 'Yes',
  falseBranch: 'No',
});

/**
 * A condition as a yes/no question. `s_vkorg[] IS INITIAL` → "Sales
 * organization given?" with the TRUE branch labelled "No". `line` is the line
 * of the decision in the source; with it, `sy-subrc` is read off the
 * statement that set it.
 */
export function conditionToQuestion(condition: string, ctx?: PlainContext, line?: number): PlainQuestion {
  try {
    const c = contextOf(ctx);
    if (c.words) condition = tightSubstrings(condition);
    const parsed = parseCondition(condition);
    if (parsed) {
      for (const short of [false, true]) {
        const r = render(parsed, { ctx: c, line, short });
        if (r.question.length <= MAX_LABEL) {
          const asked = c.reads310 ? positiveQuestion(parsed, r, { ctx: c, line, short }) : r;
          // `asked.inverted` says the question's Yes is where the condition it renders is false; after a turn the
          // rendered condition is the negation, so the branch where the ABAP condition is TRUE swaps once more.
          const turned = asked !== r;
          const yesWhenTrue = turned ? asked.inverted : !asked.inverted;
          return {
            question: asked.question,
            yes: 'Yes',
            no: 'No',
            trueBranch: yesWhenTrue ? 'Yes' : 'No',
            falseBranch: yesWhenTrue ? 'No' : 'Yes',
          };
        }
      }
      // 3.1.0: a compound condition too long for a label is said by its first part and how many follow — never as
      // the empty "Condition met?". The whole condition stays in the element's detail and in the IT view.
      if (c.reads310) {
        const gist = gistQuestion(parsed, { ctx: c, line, short: true });
        if (gist) return { question: gist, yes: 'Yes', no: 'No', trueBranch: 'Yes', falseBranch: 'No' };
        const about = c.words ? subjectsOf(parsed, { ctx: c, line, short: true }) : null;
        if (about) return { ...NEUTRAL_QUESTION, question: `Rule on ${about} met?` };
      }
      if (c.reads391) {
        const r = render(parsed, { ctx: c, line, short: true });
        const question = r.question.replace(/unexplained field of the .+?(?= (?:at (?:most|least)|above|below|equals|differs|given|set|starts|contains|only|not|[A-Z0-9]))/gi, (m) => `${m[0]}nexplained value`);
        if (question.length <= MAX_LABEL) return { question, yes: 'Yes', no: 'No', trueBranch: r.inverted ? 'No' : 'Yes', falseBranch: r.inverted ? 'Yes' : 'No' };
      }
    }
    const literal = literalRendering(condition, c);
    if (literal && literal.length <= 40) return { ...NEUTRAL_QUESTION, question: `${literal}?` };
    return { ...NEUTRAL_QUESTION };
  } catch {
    return { ...NEUTRAL_QUESTION };
  }
}

/** Words that make a question negative: "Not authorized?", "No entries?", "Test run not selected?". */
function negativeWords(text: string): number {
  return (text.match(/\b(?:not|no|nothing|none|never)\b/gi) ?? []).length;
}

/**
 * 3.1.0 (owner decision E1): a decision point asks the positive way round. "Not authorized?" becomes
 * "Authorized?" — the condition's negation, rendered — when that reads with fewer negative words and still fits a
 * label; the branches are swapped by the caller, so each still goes where the code sends it.
 */
function positiveQuestion(parsed: Cond, r: Rendered, env: Env): Rendered {
  const before = negativeWords(r.question);
  if (before === 0) return r;
  const turned = render(negate(parsed), env);
  if (turned.question.length > MAX_LABEL) return r;
  return negativeWords(turned.question) < before ? turned : r;
}

/**
 * 3.9.0: what a reader above split into tokens, joined again as the source writes it — `gv_line ( 1 )`, `sy-datum + 4 ( 4 )`,
 * `abs ( lv_sum )`, `lt_stat [ … ]` — and a calculation compared with loses its outer brackets (`< ( -1 * lv_tol )`).
 */
function tightSubstrings(condition: string): string {
  return condition
    .replace(/([\w>])(?:\s*\+\s*(\d+))?\s*\(\s*(\d+)\s*\)/g, (_, end: string, offset: string | undefined, length: string) => `${end}${offset ? `+${offset}` : ''}(${length})`)
    .replace(/([\w~>-]*\w)\s+([([])(?=\s)/g, (all, name: string, open: string) => (LOGICAL.has(name.toUpperCase()) || COMPARE[name.toUpperCase()] || /^(?:IN|IS|BETWEEN|\d+)$/i.test(name) ? all : `${name}${open}`))
    .replace(/((?:[<>=]|\b(?:EQ|NE|LT|LE|GT|GE))\s+)\(\s+((?:(?!\b(?:AND|OR|NOT|EQ|NE|LT|LE|GT|GE|IS|IN)\b)[-\w~.+*/ ])+?)\s+\)/gi, '$1$2');
}

/**
 * 3.9.0: what a condition too long for a label is about — "supplier, currency and amount". Names every subject it
 * tests, or says how many more there are; null when not even one fits.
 */
function subjectsOf(parsed: Cond, env: Env, room = 32): string | null {
  const names: string[] = [];
  const walk = (c: Cond) => {
    if (c.k !== 'cmp') return c.parts.forEach(walk);
    const subject = lcFirst(atomText(c, env).subject);
    if (!names.includes(subject)) names.push(subject);
  };
  walk(parsed);
  const known = names.filter((n) => !/unexplained/i.test(n));
  if (!known.length) return null;
  const all = joinList(known, 'and');
  if (known.length === names.length && all.length <= room) return all;
  for (let k = Math.min(known.length, 3); k >= 1; k--) {
    const more = names.length - k;
    const said = `${known.slice(0, k).join(', ')} and ${more} more`;
    if (more > 0 && said.length <= room) return said;
  }
  return known[0].length <= room && names.length === 1 ? known[0] : null;
}

/** 3.1.0: "Nothing found, or 1 more condition?" — a compound condition by its first part, for a label. */
function gistQuestion(parsed: Cond, env: Env): string | null {
  if (parsed.k === 'cmp') return null;
  const flat: Cond[] = [];
  for (const part of parsed.parts) {
    if (part.k === parsed.k) flat.push(...part.parts);
    else flat.push(part);
  }
  const first = sentenceCase(render(flat[0], env).full);
  const more = flat.length - 1;
  const question = `${first}, ${parsed.k} ${more} more condition${more === 1 ? '' : 's'}?`;
  if (question.length <= MAX_LABEL) return question;
  // 3.9.0: the first part that fits, in fewer words, before the condition is named only by what it is about.
  const shorter = env.ctx.words ? shortGist(flat, parsed.k, env, MAX_LABEL - 1) : null;
  return shorter && `${shorter}?`;
}

/** "System failure, or 1 more" — the first part of a compound condition that fits, and how many stand beside it. */
function shortGist(flat: readonly Cond[], joiner: string, env: Env, room: number): string | null {
  for (const part of flat) {
    const said = `${sentenceCase(render(part, env).full)}, ${joiner} ${flat.length - 1} more`;
    if (said.length <= room && !/unexplained/i.test(said)) return said;
  }
  return null;
}

/**
 * A condition as a predicate phrase, sentence case, no question mark:
 * "Currency not EUR", "Days negative", "Download selected".
 */
export function conditionToPhrase(condition: string, ctx?: PlainContext, line?: number): string {
  try {
    const c = contextOf(ctx);
    if (c.words) condition = tightSubstrings(condition);
    const parsed = parseCondition(condition);
    if (parsed) {
      for (const short of [false, true]) {
        const r = render(parsed, { ctx: c, line, short });
        if (r.full.length <= MAX_LABEL) return r.full;
      }
      const gist = c.words ? gistOf(parsed, { ctx: c, line, short: true }) : null;
      if (gist && gist.length <= MAX_LABEL && !/unexplained/i.test(gist)) return gist;
      const shorter = c.words && parsed.k !== 'cmp' ? shortGist(parsed.parts, parsed.k, { ctx: c, line, short: true }, MAX_LABEL) : null;
      if (shorter) return shorter;
      const about = c.words ? subjectsOf(parsed, { ctx: c, line, short: true }) : null;
      if (about) return /^NOT\b/i.test(stripCondition(condition)) ? `Rule on ${about} not met` : `Rule on ${about} met`;
    }
    const literal = literalRendering(condition, c);
    if (literal && literal.length <= 40) return literal;
    return 'Condition met';
  } catch {
    return 'Condition met';
  }
}

/** One arm of a several-armed decision on one field: "Above 180", "BLOCKED". */
function armText(condition: string, env: Env): { key: string; arm: string } | null {
  const parsed = parseCondition(condition);
  if (!parsed || parsed.k !== 'cmp') return null;
  const atom = atomText(parsed, env);
  if (atom.key === 'sy-subrc') return null;
  return { key: atom.key, arm: atom.arm };
}

/**
 * A rule in one sentence. `{ constant: { name: 'c_doc_type', value: 'NB' } }` →
 * "Only document type NB is processed"; `{ condition: "gs_eban-waers <> 'EUR'" }`
 * → "Currency other than EUR".
 */
export function ruleToSentence(
  input: { condition?: string; constant?: { name: string; value: string }; field?: string },
  ctx?: PlainContext,
): string {
  try {
    const c = contextOf(ctx);
    if (input.constant) {
      const subject = humaniseStem(stemOf(input.constant.name), c);
      const value = unquote(input.constant.value);
      return fit(`Only ${lcFirst(subject)} ${value} is processed`);
    }
    if (input.condition) {
      const parsed = parseCondition(input.condition);
      if (parsed && parsed.k === 'cmp' && parsed.op === '<>' && !/^sy-subrc$/i.test(parsed.left.trim())) {
        const value = valueText(parsed.right, { ctx: c, short: false });
        if (value.literal && !FALSE_VALUES.has(parsed.right.trim().toLowerCase())
          && !TRUE_VALUES.has(parsed.right.trim().toLowerCase())) {
          return fit(`${humaniseOperand(parsed.left, c)} other than ${value.text}`);
        }
      }
      return conditionToPhrase(input.condition, c);
    }
    if (input.field) return fit(humaniseField(input.field, c));
    return '';
  } catch {
    return '';
  }
}

/* ------------------------------------------------------------------ *
 * Steps and events
 * ------------------------------------------------------------------ */

function detailString(node: SkeletonNode, key: string): string {
  const value = node.detail?.[key];
  return typeof value === 'string' ? value : '';
}

function isMultiInstance(node: SkeletonNode): boolean {
  return node.kind === 'loop' && node.detail?.multiInstance === true;
}

function isDecision(node: SkeletonNode): boolean {
  return node.kind === 'gateway' || (node.kind === 'loop' && !isMultiInstance(node));
}

function isCallSite(node: SkeletonNode): boolean {
  return Boolean(node.expandsTo) || node.detail?.collapsedFrom !== undefined || Array.isArray(node.detail?.effects);
}

function eventName(label: string): string {
  const upper = label.trim().toUpperCase().replace(/\s+/g, ' ');
  const keys = Object.keys(EVENT_TERMS_EN).sort((a, b) => b.length - a.length);
  const hit = keys.find((k) => upper === k || upper.startsWith(`${k} `));
  if (hit) return EVENT_TERMS_EN[hit];
  return sentenceCase(upper.toLowerCase().replace(/-/g, ' '));
}

/**
 * What a function module does, for a business reader (owner, 11.10.2026).
 *
 * A listed module says its business name (`plain-glossary.ts`). A module
 * family SAP names by what it does says that and no more: every `REUSE_ALV_*`
 * builds or shows an ALV list, every `ENQUEUE_*`/`DEQUEUE_*` sets or releases a
 * lock, `F4IF_*` offers input help. A `BAPI_*` drops the word "BAPI" — it names
 * the interface, not the work. Anything else is its humanised name, never a
 * meaning the name does not carry; the module name stays the technical name.
 */
function functionName(name: string, dynamic: boolean, ctx?: PlainContext): string {
  if (dynamic) return 'Run a step chosen at runtime';
  const upper = name.trim().toUpperCase();
  const bare = upper.replace(/^\/[^/]+\//, '');
  const known = own(FUNCTION_TERMS_EN, upper) ?? own(FUNCTION_TERMS_EN, bare)
    ?? (ctx?.reads310 ? own(SAP_FUNCTIONS, upper) ?? own(SAP_FUNCTIONS, bare) : undefined);
  if (known) ctx?.words?.trace.origins.add('library');
  if (known) return known;
  if (ctx?.words) return functionWords(upper, ctx.words);
  // 3.1.0 (H5): the application log (`BAL_*`) is the run's log, by what the module family does.
  if (ctx?.reads310 && /^BAL_/.test(bare)) {
    if (/^BAL_DSP_/.test(bare)) return 'Show the run log';
    if (/^BAL_DB_(?:LOAD|SEARCH)|_READ$|_GET/.test(bare)) return 'Read the run log';
    return 'Write the run log';
  }
  if (/^REUSE_ALV_/.test(bare)) return /DISPLAY/.test(bare) ? 'Show the result list' : 'Prepare the result list';
  if (/^ENQUEUE_/.test(bare)) return 'Lock data for editing';
  if (/^DEQUEUE_/.test(bare)) return 'Release the lock';
  if (/^F4IF_/.test(bare)) return 'Offer input help';
  if (/^BAPI_./.test(bare)) return humaniseRoutine(bare.slice(5), ctx) || upper;
  return humaniseRoutine(upper.replace(/^[ZY]_/, ''), ctx) || upper;
}

/**
 * Does a run of list output go to the printer? It does when `NEW-PAGE PRINT ON`
 * stands inside its lines, or when one of its other statements comes while the
 * last `NEW-PAGE PRINT ON|OFF` before it, in source order, switched printing
 * on — a `WRITE` in a loop after `NEW-PAGE PRINT ON` prints too, and a lone
 * `NEW-PAGE PRINT OFF` prints nothing.
 */
function printsList(node: SkeletonNode, ctx: PlainContext): boolean {
  const from = node.anchor?.lineStart;
  if (!from) return false;
  const to = Math.max(from, node.anchor?.lineEnd ?? from);
  let printing = false;
  for (const s of ctx.statements) {
    if (s.line > to) break;
    const mode = /^NEW-PAGE\b[\s\S]*\bPRINT\s+(ON|OFF)\b/i.exec(s.text);
    const on: boolean = mode ?mode[1].toUpperCase() === 'ON' : printing;
    if (s.line >= from && on) return true;
    if (mode) printing = on;
  }
  return false;
}

/** 3.9.1: how `step-detail.ts` words what it finds in a statement. A part nothing explains is left out. */
function detailWords(ctx: PlainContext): DetailWords {
  const words = ctx.words as SourceWords;
  const known = (text: string | null): string | null => (text && !/unexplained/i.test(text) ? text : null);
  const numeric = (identifier: string): boolean => {
    const name = cleanIdentifier(identifier);
    if (/^(?:i|int4|int8|p|n|f|decfloat\d*|sy-(?:tabix|dbcnt|index|tfill)|syst-tabix)$/.test(ctx.types.get(name) ?? '')) return true;
    const counted = new RegExp(String.raw`^(?:ADD\s+\S+\s+TO\s+${name}$|${name}\s*=\s*${name}\s*\+)`, 'i');
    return /^\w+$/.test(name) && ctx.statements.some((s) => counted.test(s.text));
  };
  // A part that is left out leaves nothing in the label: a name met on the way is no name the step leaves unexplained.
  const quietly = (say: () => string | null): string | null => {
    const unknown = new Set(words.trace.unknown);
    const said = say();
    if (!said) for (const name of words.trace.unknown) if (!unknown.has(name)) words.trace.unknown.delete(name);
    return said;
  };
  return {
    field: (identifier) => quietly(() => {
      if (/^(?:abap_|sy-|syst-)/i.test(identifier)) return null;
      const said = known(variableWords(identifier, words));
      if (ctx.reads392 && said && /^(?:zero|one|first|last|all)$/i.test(said)) return null;
      return said && !/^(?:number|value|text|result|line|counter|indicator|total|count|record|field|data|type|valid)$|(?:^| )(?:to|from|by|for|of|in)$/i.test(said) ? said : null;
    }),
    item: (identifier) => quietly(() => knownItemOf(identifier, ctx)),
    items: (identifier) => quietly(() => {
      const said = itemsOf(identifier, ctx);
      // What a file is made of is no business object: "Read bins", "Save CSVs" (`lt_bin`, `gt_csv`).
      return /^(?:entries|lines|rows|records|results|outputs|lists|tables|texts|strings|files|contents|bins|binaries|csvs?|xmls?|jsons?|data|messages from SAP)$/i.test(said) ? null : said;
    }),
    text: (literal) => phraseOfText(literal, words.wide),
    value: (operand) => (/^['`]/.test(operand) ? unquote(operand) : ctx.constants.get(cleanIdentifier(operand)) ?? null),
    numeric,
  };
}

/** 3.9.1: a called function module with what its call fixes, or null. */
function functionDetail(node: SkeletonNode, name: string, ctx: PlainContext): string | null {
  const statement = statementOf(ctx, node);
  if (!ctx.reads391 || !ctx.words || !statement || !/^CALL\s+FUNCTION\b/i.test(statement.text)) return null;
  const wide = ctx.words.wide;
  return callDetail(node.label, name, statement.text, statement.line, ctx.statements, detailWords(ctx), MAX_LABEL, {
    transaction: (code) => own(TRANSACTION_TERMS_EN, code) ?? own(SAP_TRANSACTIONS, code) ?? transactionWords(code) ?? null,
    movement: (type) => valueWords('bwart', type) ?? null,
    infotype: (type) => (/^\d{4}$/.test(type) ? libraryTableTerm(`pa${type}`, wide)?.plural ?? null : null),
  });
}

/** 3.9.1: a table nothing explains, by what is read from it or written to it; null leaves the neutral words. */
function unknownTableDetail(node: SkeletonNode, verb: string, ctx: PlainContext): string | null {
  const text = statementOf(ctx, node)?.text ?? '';
  if (!ctx.reads391 || !ctx.words) return null;
  const words = detailWords(ctx);
  if (verb === 'Read') {
    const into = /\bINTO\s+(?:CORRESPONDING\s+FIELDS\s+OF\s+)?@?([\w<>]+)(?=\s|$)/i.exec(text)?.[1];
    const target = into && !/^table$/i.test(into) ? knownItemOf(into, ctx) : null;
    if (target && isBusinessItem(target)) return readDetail(text, words, MAX_LABEL) ?? `Read ${target}`;
    // `SELECT *`: the fields the program uses of the row, beside the keys it reads by.
    const row = into && !/^table$/i.test(into) ? into : /\bINTO\s+TABLE\b/i.test(text) ? null : node.label;
    const used = row ? usedFields(row, ctx, whereColumns(text), words) : [];
    return readDetail(text, words, MAX_LABEL) ?? (used.length ? firstFitting([`Read ${joinList(used.slice(0, 2), 'and')}`, `Read ${used[0]}`]) : null);
  }
  const source = writtenFrom(text);
  const item = source ? knownItemOf(source, ctx) : null;
  if (item && isBusinessItem(item)) return `${verb} ${item}`;
  const set = updatedFields(text, words);
  if (!set.length) {
    const used = usedFields(source ?? node.label, ctx, [], words);
    return used.length > 1 ? firstFitting([`${verb} entry: ${joinList(used.slice(0, 3), 'and')}`, `${verb} entry: ${joinList(used.slice(0, 2), 'and')}`, `${verb} entry: ${used[0]}`]) : null;
  }
  const fields = set;
  return fields.length ? firstFitting([`${verb} ${joinList(fields.slice(0, 2).map(lcFirst), 'and')}`, `${verb} ${lcFirst(fields[0])}`]) : null;
}

/** The explained fields of a row, in the order the program names them (`ls_tol-limit`), without those it is read by. */
function usedFields(row: string, ctx: PlainContext, keys: readonly string[], words: DetailWords): string[] {
  const field = new RegExp(String.raw`(?:^|[^\w-])${row.replace(/[^\w<>/]/g, '')}-(\w+)`, 'gi');
  const names = ctx.statements.filter((s) => !/^(?:DATA|TYPES|TABLES|WRITE)\b/i.test(s.text)).flatMap((s) => [...s.text.matchAll(field)].map((m) => m[1].toLowerCase()));
  return [...new Set([...new Set(names)].filter((n) => !keys.includes(n)).flatMap((n) => words.field(n) ?? []).map(lcFirst))];
}

/** A structure's name that says what one row is, not only that it is one. */
const isBusinessItem = (item: string): boolean =>
  !/^(?:entry|record|line|item|data|result|output|table|list|header|structure|work area|old|new|value|key|text|message from SAP|parameters?|settings?)$/i.test(item);

/** 3.9.0: a table nothing explains. `/ABC/` is a registered namespace, SAP's, a partner's or the company's: not said. */
export function unknownTableWords(table: string): string {
  if (table.startsWith('/')) return 'further data';
  return /^[zy]/i.test(table) ? 'company-specific data' : 'further SAP data';
}

/** From 3.9.4 a step on a business object (`READ|MODIFY ENTITIES`) carries it in its detail (`process-skeleton.ts`): its words, else null. */
function entityStep(node: SkeletonNode): string | null {
  const d = node.detail;
  if (typeof d?.businessObject !== 'string') return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return entityStepName({ op: node.kind === 'read' ? 'read' : 'modify', object: d.businessObject || null, operations: list(d.entityOperations), actions: list(d.entityActions) });
}

function readName(node: SkeletonNode, ctx?: PlainContext): string {
  const entity = entityStep(node);
  if (entity) return entity;
  const tables = Array.isArray(node.detail?.tables) ? (node.detail?.tables as string[]) : [node.label];
  const single = node.detail?.single === true;
  const first = tableTermOf(tables[0] ?? '', ctx, true);
  if (!first && ctx?.words) return unknownTableDetail(node, 'Read', ctx) ?? `Read ${unknownTableWords(tables[0] ?? node.label)}`;
  if (!first) return `Read ${tables[0] ?? node.label}`;
  const word = (term: PlainTerm) => lcFirst(single ? term.singular : term.plural);
  const category = ctx?.reads392 && tables.length === 1 ? documentCategoryOf(statementOf(ctx, node)?.text ?? '', ctx.constants) : null;
  if (category) return `Read ${word(category)}`;
  // 3.1.0 (H5): a customer table said in the words of its own name keeps its code beside them.
  if (tables.length === 1 && isCustomTableWord(tables[0], ctx)) {
    return firstFitting([`Read ${word(first)} (${tables[0].toUpperCase()})`, `Read ${word(first)}`]);
  }
  if (tables.length === 1) return `Read ${word(first)}`;
  const second = tableTermOf(tables[1] ?? '', ctx, true);
  if (tables.length === 2 && second) {
    const both = `Read ${word(first)} and ${word(second)}`;
    if (both.length <= 40) return both;
  }
  return `Read ${word(first)} and related data`;
}

/** 3.9.0: what an `UPDATE … SET` of one of SAP's own switches does (`FIELD_SWITCHES`), when the code fixes its value. */
function switchedByUpdate(text: string, table: string, ctx: PlainContext): string | null {
  const set = /\bSET\s+([\s\S]+?)(?:\s+WHERE\b[\s\S]*)?$/i.exec(text)?.[1] ?? '';
  for (const m of set.matchAll(/([\w]+)\s*=\s*('[^']*'|[@\w<>-]+)/g)) {
    const activity = fieldSwitchOf(table, m[1]);
    const name = cleanIdentifier(m[2]);
    const value = /^'/.test(m[2]) ? unquote(m[2]) : FALSE_VALUES.has(name) ? '' : TRUE_VALUES.has(name) ? 'X' : ctx.constants.get(name);
    // A value only the run knows may set the block or lift it: the step keeps its neutral words.
    if (!activity || value === undefined) continue;
    ctx.words?.trace.origins.add('library');
    return value.trim() && !/^0+$/.test(value.trim()) ? activity.set : activity.cleared;
  }
  return null;
}

function writeName(node: SkeletonNode, ctx: PlainContext): string {
  const entity = entityStep(node);
  if (entity) return entity;
  const operation = detailString(node, 'operation').toUpperCase();
  const verb = ({ INSERT: 'Create', UPDATE: 'Update', MODIFY: 'Save', DELETE: 'Delete' } as Record<string, string>)[operation]
    ?? 'Save';
  const target = node.label;
  if (isInternalTable(target, ctx) || /^(?:GT|LT|IT|ET|CT|MT)_/i.test(target)) {
    if (ctx.words) return `Update the list of ${itemsOf(target, ctx)}`;
    return `Update ${lcFirst(humaniseStem(stemOf(target), ctx))} list`;
  }
  // 3.9.0: `UPDATE knb1 SET zahls = 'A'` blocks the supplier's payment; what the field switches says more than "Update".
  const switched = ctx.words && operation === 'UPDATE' ? switchedByUpdate(statementOf(ctx, node)?.text ?? '', target, ctx) : null;
  if (switched) return switched;
  const term = tableTermOf(target, ctx, true);
  if (term && isCustomTableWord(target, ctx)) return firstFitting([`${verb} ${lcFirst(term.singular)} (${target.toUpperCase()})`, `${verb} ${lcFirst(term.singular)}`]);
  // 3.9.1: an update of a named object also says which of its fields it changes.
  if (term && ctx.reads391 && operation === 'UPDATE') {
    const fields = updatedFields(statementOf(ctx, node)?.text ?? '', detailWords(ctx)).map(lcFirst);
    const said = `${verb} ${lcFirst(term.singular)}`;
    if (fields.length) return firstFitting([`${said}: ${joinList(fields.slice(0, 2), 'and')}`, `${said}: ${fields[0]}`, said]);
  }
  if (term) return `${verb} ${lcFirst(term.singular)}`;
  if (ctx.words) return unknownTableDetail(node, verb, ctx) ?? `${verb} ${unknownTableWords(target)}`;
  return `${verb} entry in ${target.toUpperCase()}`;
}

/**
 * 3.1.0 (AB-15a): the name of a call of a routine. Before 3.1.0, and for every call that is not one of the cases
 * below, the routine's name in words. From 3.1.0:
 *
 *   - **a routine that moves the program's status** (`lib/abap/state-machine.ts`) says the move beside its name:
 *     "Approve (Submitted → Approved)" — the from-values only where the code demands them;
 *   - **a method of an interface** is named by its own name, without the interface (`LIF_STORE~SAVE` → "Save");
 *   - **a constructor drawn as a phase** prepares the run ("Prepare the run"), never "Constructor".
 *
 * A technical method folded onto one step is named by that step in `plainLabels`, which holds the skeleton.
 */
function callSiteName(node: SkeletonNode, c: PlainContext): string {
  const plain = humaniseRoutine(node.label, c);
  if (!c.reads310) return plain;
  const method = node.detail?.method === true || /^method:/i.test(node.expandsTo ?? '');
  const own = method ? ownMethodName(node.label) : node.label;
  const words = method && (interfaceOfMethod(node.label) || own !== node.label) ? humaniseRoutine(own, c) || plain : plain;
  const routine = /^(?:method|form|function):(.+)$/i.exec(node.expandsTo ?? '')?.[1];
  const moves = routine && c.stateMachine ? transitionsIn(c.stateMachine(), routine) : [];
  if (moves.length) return transitionName(words, moves, c.stateMachine?.() ?? null);
  const list = c.words ? listClassStep(node, own, c) : null;
  if (list) return list;
  // A constructor prepares the object the run works with; its class name is the developer's, not the business's.
  if (method && isConstructorName(node.label)) return 'Prepare the run';
  // Round 2: an interface method named by one word says what it does where the call shows it — a store's
  // `commit`/`persist` saves the changes; an English noun whose result the call assigns (`ls_claim = lo_vault->claim(
  // … )`) is read: "Get claim". A name the vocabulary translated (German) keeps its words.
  if (method && interfaceOfMethod(node.label) && /^[a-z]+$/i.test(own) && !/\(/.test(words)) {
    if (SAVE_METHODS.test(own)) return 'Save the changes';
    const text = statementOf(c, node)?.text ?? '';
    const assigned = new RegExp(String.raw`^(?:DATA\(\s*)?[\w/<>~-]+\s*\)?\s*=\s*(?:NEW\s+)?(?:[\w/]+(?:->|=>))*${own.replace(/[^\w]/g, '')}\(`, 'i').test(text);
    if (assigned && !ONE_WORD_VERBS.has(own.toLowerCase()) && !/(?:ize|ise|ate|ify)$/i.test(own)) return `Get ${lcFirst(words)}`;
  }
  return words;
}

/** 3.9.0: the list classes of the standard — `cl_salv_table=>factory( … )`, `go_alv->display( )` on a reference to one. */
function listClassStep(node: SkeletonNode, method: string, c: PlainContext): string | null {
  if (!/^(?:factory|display)$/i.test(method)) return null;
  const holder = /(\w+)\s*(?:->|=>)\s*(?:factory|display)\b/i.exec(`${node.label} ${statementOf(c, node)?.text ?? ''}`)?.[1] ?? '';
  if (!/^cl_salv/i.test(holder) && !/^cl_(?:salv|gui_alv)/i.test(c.types.get(holder.toLowerCase()) ?? '')) return null;
  return /^factory$/i.test(method) ? 'Prepare the result list' : 'Show the result list';
}

/** A store's method that writes everything it was given at once (round 2 of AB-15a): said as "Save the changes". */
const SAVE_METHODS = /^(?:commit|persist|flush|save_all)$/i;

/** One-word method names that already are a verb — never "Get …" (round 2 of AB-15a). */
const ONE_WORD_VERBS = new Set((
  'add apply approve assign authorize book build calculate call cancel change check clear close collect commit compute '
  + 'convert copy count create decide delete determine dispatch display do execute exists filter find flush generate get '
  + 'grant handle has init insert is load lock log main map merge modify move normalize normalise notify open parse patch '
  + 'persist post prepare print process read refresh register reject release remove render reset require run save select '
  + 'send set show sort start store submit test transfer unlock update validate verify write'
).split(' '));

/**
 * A status value in words (`stateWords`), in English where the value is German the vocabulary can translate
 * ("ABGELEHNT" → "Rejected"); German it cannot translate stays the code it is — never a German word in an English label.
 */
function stateSaid(value: string, constant: string | null): string {
  const words = value.replace(/_/g, ' ').trim().toLowerCase();
  if (/^[a-zäöüß ]{3,}$/.test(words)) {
    const english = translateGermanText(words, FIELD_SOURCES_310)?.english;
    if (english) return sentenceCase(english);
    if (hasGermanWord(words, FIELD_SOURCES_310) || germanUntranslated(words)) return value.toUpperCase();
  }
  return stateWords(value, constant);
}

/** "Approve (Submitted → Approved)", "Decide (Pending → Approved or Rejected)", "Start (to Draft)". */
function transitionName(words: string, moves: readonly StateTransition[], machine: StateMachine | null): string {
  const say = (value: string) => {
    const known = machine?.states.find((s) => s.value === value);
    return stateSaid(value, known?.constant ?? null);
  };
  const to = [...new Set(moves.map((m) => m.to))];
  const from = [...new Set(moves.flatMap((m) => m.from))].filter((v) => !to.includes(v) || to.length > 1);
  const target = to.length <= 2 ? to.map(say).join(' or ') : `${to.length} statuses`;
  const move = from.length && from.length <= 2 ? `${from.map(say).join(' or ')} → ${target}` : `to ${target}`;
  return `${words} (${move})`;
}

/**
 * A command in words, as the verb of its step: `SUBMIT` → "Submit", `gc_cmd_release` → "Release", a German command the
 * vocabulary can translate in English; a code (`'01'`) stays the code ("Command '01'").
 */
function commandSaid(value: string, constant: string | null): string {
  const v = value.trim();
  if (/^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß_ ]{2,}$/.test(v)) return stateSaid(v, null);
  if (constant) {
    const stem = (constant.split(/=>|-/).pop() ?? constant)
      .replace(/^(?:g|l|m|s)?c_/i, '')
      .replace(/^(?:co|c)_/i, '')
      .replace(/^(?:cmd|command|action|act|fcode|ucomm|okcode|fc)_/i, '');
    if (/^[a-z][a-z_]{2,}$/i.test(stem)) return stateSaid(stem.toUpperCase(), null);
  }
  return `Command '${v}'`;
}

/** The steps of a command workflow (`WorkflowLabels`), or null. */
function workflowLabelsOf(machine: StateMachine | null, ctx: PlainContext): WorkflowLabels | null {
  const flow = machine?.workflow;
  if (!machine || !flow) return null;
  const steps = [...flow.arms, ...flow.checks].map((arm: CommandArm): WorkflowStep => {
    const verbs = arm.values.map((v, k) => commandSaid(v, arm.constants[k] ?? null));
    // A command that is a code (`'A'`) is no verb: the step says the move itself — "Set status (Approval → Rejected)".
    const said = !verbs.some((v) => v.startsWith('Command '));
    const words = !said ? `Set ${machine.field}`
      : verbs.length <= 2 ? verbs.map((w, k) => (k ? lcFirst(w) : w)).join(' or ') : `${verbs[0]} or ${verbs.length - 1} more`;
    const opener = statementAt(ctx, arm.line)?.text ?? `WHEN ${arm.values.join(' OR ')}`;
    return {
      // An arm that moves nothing holds the checks its command must pass first.
      name: arm.transitions.length ? transitionName(words, arm.transitions, machine) : `Checks for ${lcFirst(words)}`,
      technicalName: opener.replace(/\.$/, ''),
      line: arm.line,
      decision: arm.decision,
      lineStart: arm.lineStart,
      lineEnd: arm.lineEnd,
      moves: arm.transitions.map((t) => t.line),
      said,
      when: [...arm.values.map((v) => `'${v}'`), ...arm.constants.filter((c): c is string => !!c)],
    };
  });
  return { routine: flow.routine, steps, driver: machine.driver };
}

/** The kinds a status setter's call can be drawn as. */
const STEP_KINDS_FOR_MOVES = new Set<string>(['call-opaque', 'task', 'write', 'send-task', 'service-task', 'sub-process', 'call-activity']);

/** 3.9.1: what a run of list output shows (`printedDetail`), or null. */
function listDetail(node: SkeletonNode, ctx: PlainContext): string | null {
  const from = node.anchor?.lineStart;
  if (!ctx.reads391 || !ctx.words || !from) return null;
  const to = Math.max(from, node.anchor?.lineEnd ?? from);
  const said = printedDetail(ctx.statements.filter((s) => s.line >= from && s.line <= to), /TOP-OF-PAGE/i.test(node.region), detailWords(ctx), MAX_LABEL);
  return said && printsList(node, ctx) ? said.replace(/^(?:Show|List) /, 'Print ') : said;
}

/** Readable name for a step, a sub-process, a loop or an event. */
export function stepName(node: SkeletonNode, ctx?: PlainContext): string {
  try {
    const c = contextOf(ctx);
    const line = node.anchor?.lineStart;
    // 3.1.0 (AB-15a): the call of a status setter (`set_status( gc_approved )`) is the move it makes.
    if (c.reads310 && c.stateMachine && STEP_KINDS_FOR_MOVES.has(node.kind)) {
      const machine = c.stateMachine?.();
      const move = machine?.transitions.find((t) => t.line === line);
      if (machine && move && /\(/.test(statementOf(c, node)?.text ?? '')) {
        return fit(`Set ${machine.field} to ${stateSaid(move.to, move.toConstant)}`);
      }
    }
    switch (node.kind) {
      case 'start': {
        if (node.detail?.subProcess === true) return 'Start';
        const origin = detailString(node, 'origin');
        if (origin && origin !== 'event' && origin !== 'implicit') return 'Start';
        // A report with `PARAMETERS`/`SELECT-OPTIONS` runs on what someone
        // entered on its selection screen: the start says so (owner, 11.10.2026).
        if (/^START-OF-SELECTION$/i.test(node.label.trim()) && c.selections.size > 0) {
          return 'Run starts with the entered selection';
        }
        return fit(eventName(node.label));
      }
      case 'end':
        // Engine 3.5.0: `LEAVE PROGRAM` ends the whole run (`detail.leaveProgram`), the words an older engine gave its
        // error end.
        if (node.detail?.leaveProgram === true) return 'Program ends';
        return node.detail?.early === true ? 'Ends early' : 'Done';
      case 'end-error':
        return outcomeName(node, null, c);
      case 'parallel-gateway':
        return '';
      case 'gateway':
        return gatewayQuestion(node, c);
      case 'error-boundary':
        return boundaryName(node, c);
      default:
        break;
    }
    if (node.kind === 'loop') {
      if (isMultiInstance(node)) return fit(`For each ${itemOf(node.label, c)}`);
      return loopQuestion(node, c);
    }
    if (c.reads391 && (isCallSite(node) || node.kind === 'call-opaque')) {
      const call = statementOf(c, node);
      const entry = call ? screenEntryDetail(call.text, call.line, c.statements) : null;
      if (entry) return entry;
    }
    if (isCallSite(node)) return fit(callSiteName(node, c));
    switch (node.kind) {
      case 'read':
        return fit(readName(node, c));
      case 'write':
        return fit(writeName(node, c));
      case 'service-task':
      case 'send-task': {
        const name = functionName(node.label, node.detail?.dynamic === true, c);
        return fit(functionDetail(node, name, c) ?? name);
      }
      case 'user-task': {
        if (detailString(node, 'message')) {
          // 3.9.1: the message says what it is about, where its own text can be read in full.
          const shown = c.reads391 && c.words ? messageAt(c, line) : undefined;
          const said = shown?.text ?? shown?.withText;
          const about = said && c.words ? phraseOfText(said, c.words.wide) : null;
          return about ? firstFitting([`Show message: ${lcFirst(about)}`, 'Show message']) : 'Show message';
        }
        // `CALL SCREEN 9000`: a person enters data on a screen of the program.
        if (/^\d+$/.test(node.label) || /^CALL\s+SCREEN\b/i.test(statementOf(c, node)?.text ?? '')) {
          return fit(`Enter data on screen ${node.label.toUpperCase()}`);
        }
        return fit(functionName(node.label, node.detail?.dynamic === true, c));
      }
      case 'output': {
        const target = detailString(node, 'target');
        const label = node.label.toUpperCase();
        // What goes to the printer is printed, whatever the list says: "Print totals: …".
        if (target === 'list') return printsList(node, c) ? listDetail(node, c)?.replace(/^(?:Show|List)\b/, 'Print') ?? 'Print the list' : listDetail(node, c) ?? 'Show the result list';
        if (target === 'file') {
          // `… DATASET`: a file on the application server, not on the user's PC.
          if (label === 'OPEN') {
            const way = c.reads391 ? /\bFOR\s+(INPUT|OUTPUT|APPENDING)\b/i.exec(statementOf(c, node)?.text ?? '')?.[1]?.toUpperCase() : undefined;
            return way === 'INPUT' ? 'Open a file on the server to read it' : way ? 'Open a file on the server to write it' : 'Open a file on the server';
          }
          if (label === 'CLOSE') return 'Close the file on the server';
          if (label === 'READ') return 'Read a file on the server';
          if (label === 'DELETE') return 'Delete a file on the server';
          return 'Write a file on the server';
        }
        const name = functionName(node.label, node.detail?.dynamic === true, c);
        return fit(functionDetail(node, name, c) ?? name);
      }
      case 'transaction': {
        if (node.detail?.dynamic === true) return 'Run a transaction chosen at runtime';
        const code = node.label.toUpperCase();
        const known = own(TRANSACTION_TERMS_EN, code) ?? (c.reads310 ? own(SAP_TRANSACTIONS, code) : undefined) ?? (c.words ? transactionWords(code) : undefined);
        if (c.words && !known) {
          c.words.trace.origins.add('unknown');
          c.words.trace.unknown.add(code);
          const other = /^[ZY]/.test(code) ? 'a company-specific transaction' : 'another SAP transaction';
          return node.detail?.batchInput === true ? `Simulated entry in ${other}` : `Run ${other}`;
        }
        // `CALL TRANSACTION … USING`: the program types into the transaction's
        // screens itself — batch input, a simulated entry.
        if (node.detail?.batchInput === true) {
          return firstFitting(known
            ? [`${known} (${code}) by simulated entry`, `${known} by simulated entry`, `${known} (${code})`]
            : [`Simulated entry in transaction ${code}`]);
        }
        return fit(known ? firstFitting([`${known} (${code})`, known]) : `Run transaction ${code}`);
      }
      case 'call-activity': {
        const text = statementOf(c, node)?.text ?? '';
        if (/^LEAVE\s+TO\s+TRANSACTION\b/i.test(text) || node.detail?.returns === false && !/^SUBMIT\b/i.test(text)) {
          const known = own(TRANSACTION_TERMS_EN, node.label.toUpperCase()) ?? (c.reads310 ? own(SAP_TRANSACTIONS, node.label.toUpperCase()) : undefined)
            ?? (c.words ? transactionWords(node.label) : undefined);
          if (c.words && !known) {
            c.words.trace.unknown.add(node.label.toUpperCase());
            return 'Go to another transaction';
          }
          return fit(known ? `Go to: ${lcFirst(known)}` : `Go to transaction ${node.label.toUpperCase()}`);
        }
        // `SUBMIT`: another report runs — printed when it goes to the spool,
        // in the background when it goes to a job.
        if (node.detail?.dynamic === true) return 'Start a report chosen at runtime';
        // 3.9.0: one implementation of an interface's method, not a report.
        if (c.words && /=>|~/.test(node.label)) return callSiteName({ ...node, detail: { ...node.detail, method: true } }, c);
        if (c.words) {
          const said = reportWords(node.label, c.words);
          if (!said) c.words.trace.unknown.add(node.label.toUpperCase());
          const print = /\bTO\s+SAP-SPOOL\b/i.test(text);
          const what = said ? `the report “${said}”` : 'another report';
          return firstFitting([`${print ? 'Print' : 'Start'} ${what}${node.detail?.viaJob === true ? ' in the background' : ''}`, `${print ? 'Print' : 'Start'} ${what}`, `Start: ${lcFirst(said ?? 'another report')}`]);
        }
        const report = node.label.toUpperCase();
        if (/\bTO\s+SAP-SPOOL\b/i.test(text)) return firstFitting([`Print the report ${report}`]);
        if (node.detail?.viaJob === true) {
          return firstFitting([`Start the report ${report} in the background`, `Start the report ${report}`]);
        }
        return fit(`Start the report ${report}`);
      }
      case 'task': {
        // A change to an internal table (`MODIFY gt_stock FROM gs_stock`) is
        // labelled with the table's name by the skeleton; as a routine name it
        // read "Gt stock" in the Business view. It is a change to the program's
        // own working list, and the label says so — never a write to SAP data.
        // 3.1.0: a row the engine draws as the yes of an arm that draws nothing else (`collectStep`) goes into the
        // program's result: said so, by what the row is where the code says it, else as "the row".
        if (c.reads310 && node.detail?.internalTable === true && node.detail?.collects === true) {
          const known = knownItemOf(node.label, c);
          return fit(known ? `Put the ${known} in the result list` : 'Put the row in the result list');
        }
        if (node.detail?.internalTable === true) {
          const item = itemOf(node.label, c);
          const op = detailString(node, 'operation').toUpperCase();
          if (op === 'DELETE') return fit(`Remove the ${item} from the list`);
          if (op === 'INSERT' || op === 'APPEND') return fit(`Add the ${item} to the list`);
          return fit(`Update the ${item} in the list`);
        }
        // 3.1.0: the steps the engine draws for an arm that would otherwise draw nothing (`process-skeleton.ts`).
        if (c.reads310 && node.detail?.flagStep === true) return fit(flagStepName(node, c));
        if (c.reads310 && node.detail?.helperCall === true) {
          const said = programTextOf(node, c);
          if (said) return firstFitting([`Note: ${lcFirst(said)}`, `Note: ${lcFirst(shortText(said, 5))}`]);
          // A log helper without a sentence of its own: what it does, not its name ("Add log").
          if (/(?:^|[_:])(?:log|logs|protokoll|applog)(?:[_:]|$)/i.test(String(node.detail?.routine ?? node.label))) return 'Note in the run log';
        }
        return fit(humaniseRoutine(node.label, c) || 'Step');
      }
      case 'call-opaque': {
        if (/^PERFORM$/i.test(node.label)) return 'Call routine';
        const name = node.label.replace(/\(.*$/, '').split(/->|=>/).pop() ?? node.label;
        const list = c.words ? listClassStep(node, name, c) : null;
        if (list) return list;
        return fit(humaniseRoutine(name, c) || 'Call');
      }
      default:
        return fit(humaniseRoutine(node.label, c) || 'Step');
    }
  } catch {
    return fit(humaniseRoutine(node?.label ?? '') || 'Step');
  }
}

/**
 * 3.1.0: the program's own sentence an engine step carries (`detail.programTexts`, written next to the step in the
 * same arm) in English where every word is known, as written otherwise — '' when there is none or it is German the
 * engine cannot put into English (the element's detail keeps the statement).
 */
function programTextOf(node: SkeletonNode, ctx?: PlainContext): string {
  const sources = sourcesOf(FIELD_SOURCES_310, FIELD_SOURCES_310, ctx);
  const texts = Array.isArray(node.detail?.programTexts) ? (node.detail?.programTexts as unknown[]).filter((t): t is string => typeof t === 'string') : [];
  for (const t of texts) {
    if (!t.trim()) continue;
    const english = translateGermanText(t, sources)?.english;
    // German the engine cannot put into English stays out of the label (owner decision E2); the detail keeps it.
    if (!english && (germanUntranslated(t) || hasGermanWord(t, sources))) continue;
    return (english ?? t).replace(/\s+/g, ' ').trim().replace(/[.:;,]+$/, '');
  }
  return '';
}

/**
 * 3.1.0: a flag step — an arm that only sets a field a later decision reads (`gv_approved = abap_true`). Its own
 * sentence first ("Approved without limit check (central warehouse)"); else what it sets: "Mark as approved",
 * "Set emergency", "Result status: no quote", "Set status to C (completely processed)". Never the assignment as code.
 */
function flagStepName(node: SkeletonNode, ctx: PlainContext): string {
  const m = /^([\w/<>~-]+(?:->[\w]+)?)\s*=\s*(.+?)\.?$/.exec(node.label.trim());
  const said = programTextOf(node, ctx);
  if (!m) return said ? sentenceCase(said) : humaniseRoutine(node.label, ctx) || 'Step';
  const [, field, rawValue] = m;
  const value = rawValue.trim();
  const subject = humaniseField(field, ctx);
  const literal = /^['`]/.test(value) ? unquote(value) : null;
  // The program's sentence is the value set into the field itself: the field and the sentence.
  if (said && literal !== null && englishText(literal).replace(/[.:;,]+$/, '').trim() === said) return firstFitting([`${subject}: ${lcFirst(said)}`, sentenceCase(said)]);
  if (said) return sentenceCase(said);
  // 3.1.0 (AB-15a): a move of the program's status workflow says the state in words ("Set status to Declined").
  const move = ctx.stateMachine?.()?.transitions.find((t) => t.line === node.anchor?.lineStart);
  if (move) return `Set ${lcFirst(subject)} to ${stateSaid(move.to, move.toConstant)}`;
  const lower = value.toLowerCase();
  const participle = isParticiple(field, ctx);
  if (TRUE_VALUES.has(lower)) return participle ? `Mark as ${lcFirst(subject)}` : `Set ${lcFirst(subject)}`;
  if (FALSE_VALUES.has(lower)) return participle ? `Mark as not ${lcFirst(subject)}` : `Clear ${lcFirst(subject)}`;
  // 3.9.1: a German sentence nobody can read here stays out of the label; the element's detail keeps it.
  if (ctx.reads391 && literal && /\s/.test(literal.trim()) && germanUntranslated(literal, ctx)) return `Set ${lcFirst(subject)}`;
  const shown = literal ?? (/^-?\d+(?:\.\d+)?$/.test(value) ? value : (ctx.constants.get(value.toLowerCase()) ?? humaniseField(value, ctx)));
  const meaning = literal !== null ? valueMeaning(field, literal, ctx) : null;
  return firstFitting([`Set ${lcFirst(subject)} to ${shown}${meaning ? ` (${meaning})` : ''}`, `Set ${lcFirst(subject)} to ${shown}`]);
}

function boundaryName(node: SkeletonNode, ctx: PlainContext): string {
  const attached = node.detail?.attachedTo;
  if (attached === '') return 'Error caught';
  const line = node.anchor?.lineStart;
  if (node.detail?.foldedGateway === true) {
    let condition = detailString(node, 'condition');
    if (!condition) {
      // The skeleton folds the failure arm into the boundary and writes its
      // condition only when the source wrote one on that arm. Without it the
      // failure arm is the ELSE (or the way past) of the IF on this line.
      const text = constructAt(ctx, line, /^IF\b/i)?.text ?? '';
      if (/^IF\s/i.test(text)) condition = `NOT ( ${stripCondition(text)} )`;
    }
    if (condition) return fit(conditionToPhrase(condition, ctx, line));
  }
  return 'On error';
}

function gatewayQuestion(node: SkeletonNode, ctx: PlainContext): string {
  const line = node.anchor?.lineStart;
  if (node.detail?.branchKind === 'case') return fit(`${humaniseOperand(node.label, ctx)}?`);
  const condition = detailString(node, 'condition') || stripCondition(node.label);
  return conditionToQuestion(condition, ctx, line).question;
}

function loopQuestion(node: SkeletonNode, ctx: PlainContext): string {
  const over = detailString(node, 'over');
  if (over) return fit(`More ${itemsOf(over, ctx)}?`);
  const text = statementOf(ctx, node)?.text ?? '';
  if (/^WHILE\s/i.test(text)) {
    // A loop's ways out are "Next" and "Done", whatever the question says: 3.1.0 asks a negative question the positive
    // way round (E1), which would turn "Count not zero?" into "Count zero?" beside a "Next" that runs while it is not.
    // A loop keeps the condition the way the code states it.
    const q = conditionToQuestion(text, ctx, node.anchor?.lineStart);
    return ctx.reads310 && q.trueBranch !== 'Yes' ? fit(`${conditionToPhrase(text, ctx, node.anchor?.lineStart)}?`) : q.question;
  }
  if (/^LOOP\s+AT\s+([\w<>-]+)/i.test(text)) {
    return fit(`More ${itemsOf(/^LOOP\s+AT\s+([\w<>-]+)/i.exec(text)?.[1] ?? '', ctx)}?`);
  }
  if (ctx.reads391 && /^DO\b/i.test(text)) {
    // 3.9.1: what a `DO` goes through — the lines of a file, a number of times.
    const at = node.anchor?.lineStart ?? 0;
    const next = ctx.statements.filter((s) => s.line > at).slice(0, 3);
    if (next.some((s) => /^READ\s+DATASET\b/i.test(s.text))) return 'More lines in the file?';
    const times = /^DO\s+(\S+)\s+TIMES$/i.exec(text)?.[1];
    if (times && /^\d+$/.test(times)) return `Repeated ${times} times?`;
    const said = times && ctx.words ? variableWords(times, ctx.words) : null;
    if (said) return fit(`${said} reached?`);
  }
  return 'Repeat?';
}

interface MessageInfo {
  text?: string;
  id?: string;
  withText?: string;
  raised?: string;
  leaveProgram?: boolean;
}

/** A German message text in English, when every word of it is known; else as written. */
function englishText(text: string): string {
  return translateGermanText(text, FIELD_SOURCES)?.english ?? text;
}

/**
 * The program's own words on a `MESSAGE` at a line — its literal text or its `WITH` text — for the naming stage's
 * facts (3.1.0, `lib/naming-facts.ts`). Empty when the line holds no message with a literal.
 */
export function messageWordsAt(ctx: PlainContext, line: number | undefined): string[] {
  const m = messageAt(ctx, line);
  return [m.text, m.withText].filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
}

/** German at a glance: an umlaut, or one of the words no English text carries. */
const GERMAN_HINT = /[äöüßÄÖÜ]|\b(?:nicht|kein|keine|keinen|keiner|f(?:ue|ü)r|der|die|das|ist|sind|nur|und|oder|bitte|vorhanden|gefunden|fehlt|wurde|wurden|werden|mit|zum|zur|bei|auf|ung(?:ue|ü)ltig|fehler|konnte|nicht)\b/i;

/** 3.1.0: a text in German the engine cannot put into English word for word. */
function germanUntranslated(text: string, ctx?: PlainContext): boolean {
  if (ctx?.reads391 && ctx.words && !GERMAN_HINT.test(text)) {
    // 3.9.1: "Sperrfrist Handel 31 Tage" carries no small word that gives it away; the vocabulary knows its nouns.
    return hasGermanWord(text, germanSources(ctx.words.wide ?? false)) && phraseOfText(text, ctx.words.wide) === null;
  }
  return GERMAN_HINT.test(text) && translateGermanText(text, FIELD_SOURCES) === null;
}

/** 3.9.1: a message with its texts in English where the whole vocabulary reads them; an untranslated one stays as written. */
function inEnglish(message: MessageInfo, ctx: PlainContext): MessageInfo {
  if (!ctx.reads391 || !ctx.words) return message;
  const wide = ctx.words.wide;
  const say = (text: string | undefined) => (text && (GERMAN_HINT.test(text) || hasGermanWord(text, germanSources(wide ?? false))) ? phraseOfText(text, wide) ?? text : text);
  return { ...message, text: say(message.text), withText: say(message.withText) };
}

function messageAt(ctx: PlainContext, line: number | undefined): MessageInfo {
  const text = constructAt(ctx, line, /^(?:MESSAGE|RAISE|LEAVE\s+PROGRAM)\b/i)?.text ?? '';
  if (/^LEAVE\s+PROGRAM\b/i.test(text)) return { leaveProgram: true };
  const raised = /^RAISE\s+(?:EXCEPTION\s+TYPE\s+)?([\w/]+)/i.exec(text)?.[1];
  if (raised) return { raised };
  if (!/^MESSAGE\b/i.test(text)) return {};
  const literal = /^MESSAGE\s+('(?:[^']|'')*'|`[^`]*`)/i.exec(text)?.[1];
  if (literal) return { text: unquote(literal) };
  const info: MessageInfo = {};
  const short = /^MESSAGE\s+([AEIWSX])(\d{3})\b/i.exec(text);
  if (short) info.id = `${short[1]}${short[2]}`.toUpperCase();
  const long = /\bTYPE\s+'([AEIWSX])'.*\bNUMBER\s+'?(\d{3})'?/i.exec(text);
  if (!info.id && long) info.id = `${long[1]}${long[2]}`.toUpperCase();
  const withText = /\bWITH\s+('(?:[^']|'')*'|`[^`]*`)/i.exec(text)?.[1];
  if (withText) info.withText = unquote(withText);
  return info;
}

/** 3.9.1: the words of the exception a stop raises (`RAISE partner_unknown`, `RAISING …`, `textid = zcx=>no_stock`), or null. */
function raisedWords(end: SkeletonNode, ctx: PlainContext): string | null {
  if (!ctx.words) return null;
  const text = (statementOf(ctx, end)?.text ?? '').replace(/'(?:[^']|'')*'/g, "''");
  const name = /\btextid\s*=\s*[\w/]+=>(\w+)/i.exec(text)?.[1] ?? /^RAISE\s+(?!EXCEPTION\b|EVENT\b|SHORTDUMP\b)(\w+)$/i.exec(text)?.[1] ?? /\bRAISING\s+(\w+)$/i.exec(text)?.[1];
  const said = name ? exceptionWords(name) : null;
  return said && !/unexplained|^(?:error|exception|general|failed|others|application error|internal error|error message|error with message|not found|no data)$/i.test(said) ? lcFirst(said) : null;
}

/**
 * The name of an end event. A normal end is "Done"; an early end says why it
 * ends, from the branch that leads to it ("Stopped: no orders", "Rejected: no
 * material"); an error end reads its `MESSAGE` ("Stop: no sales organization
 * (E001)").
 *
 * `options.rejected` is set by `plainLabels` when the path to the end passes a
 * routine named `REJECT…` — "Rejected" is said only then.
 */
export function outcomeName(
  end: SkeletonNode,
  leadingCondition: { condition: string; truth: boolean } | null,
  ctx?: PlainContext,
  options?: { rejected?: boolean; line?: number },
): string {
  try {
    const c = contextOf(ctx);
    const phraseOf = (short: boolean): string => {
      if (!leadingCondition) return '';
      const cond = leadingCondition.truth ? leadingCondition.condition : `NOT ( ${stripCondition(leadingCondition.condition)} )`;
      const parsed = parseCondition(cond);
      if (parsed) {
        const r = render(parsed, { ctx: c, line: options?.line, short });
        if (r.full.length <= MAX_LABEL) return r.full;
      }
      return conditionToPhrase(cond, c, options?.line);
    };
    /** 3.9.0: the first part of the condition that fits, and how many stand beside it: "status locked, or 2 more". */
    const gistWithin = (room: number): string | null => {
      const parsed = leadingCondition ? parseCondition(leadingCondition.truth ? leadingCondition.condition : `NOT ( ${stripCondition(leadingCondition.condition)} )`) : null;
      return parsed && parsed.k !== 'cmp' ? shortGist(parsed.parts, parsed.k, { ctx: c, line: options?.line, short: true }, room) : null;
    };
    if (end.kind === 'end-error') {
      const message = inEnglish(messageAt(c, end.anchor?.lineStart), c);
      // 3.1.0 (owner decision E2): a German text the engine cannot put into English stays out of the label; the
      // element's detail keeps it word for word (`PlainLabels.technical`).
      const germanText = c.reads310 && !!message.text && germanUntranslated(message.text, c);
      if (message.text && !germanText) return fit(`Stop: ${lcFirst(shortText(englishText(message.text)))}`);
      if (message.leaveProgram) return 'Program ends';
      const id = c.words ? '' : message.id ?? (/^[AEIWSX]\d{3}$/i.test(end.label) ? end.label.toUpperCase() : '');
      // 3.1.0: the program's own words on the message (`MESSAGE e002 WITH 'No authorization for purchasing group'`)
      // say why it stops better than a reading of the condition before it.
      if (c.reads310 && message.withText && !germanUntranslated(message.withText, c) && /\s/.test(message.withText.trim())
        // 3.9.0: "Maximum amount is" goes on with a value the text does not hold: the condition says more.
        && !(c.words && /\b(?:is|are|of|for|than|to|in|at|by|from|with|ist|von|bis|für|mit)\s*:?$/i.test(message.withText.trim()))) {
        const said = lcFirst(englishText(message.withText).replace(/\s+/g, ' ').trim().replace(/[.:;,]+$/, ''));
        return firstFitting([
          `Stop: ${said}${id ? ` (${id})` : ''}`,
          `Stop: ${said}`,
          `Stop: ${lcFirst(shortText(said, 5))}${id ? ` (${id})` : ''}`,
        ]);
      }
      // 3.9.1: a condition that says little is said by the exception the program raises: "Stop: partner unknown".
      const named = c.reads391 ? raisedWords(end, c) : null;
      if (named && (VAGUE_CONDITION.test(phraseOf(true)) || /^$|^nothing found|^type\b|^condition met/i.test(phraseOf(true)))) return fit(`Stop: ${named}`);
      for (const short of [false, true]) {
        const phrase = phraseOf(short);
        if (!phrase || phrase === 'Condition met') continue;
        const withId = `Stop: ${lcFirst(phrase)}${id ? ` (${id})` : ''}`;
        if (withId.length <= MAX_LABEL) return withId;
        const without = `Stop: ${lcFirst(phrase)}`;
        if (without.length <= MAX_LABEL) return without;
      }
      const gist = c.words ? gistWithin(MAX_LABEL - 6) : null;
      if (gist) return `Stop: ${lcFirst(gist)}`;
      if (message.withText) {
        // 3.1.0: a German WITH text the engine cannot put into English stays out of the label here too.
        if (c.reads310 && germanUntranslated(message.withText, c)) return id ? `Stop with a message in German (${id})` : 'Stop with a message in German';
        return fit(`Stop: ${lcFirst(shortText(englishText(message.withText), 5))}${id ? ` (${id})` : ''}`);
      }
      if (message.raised && c.words) {
        const said = exceptionWords(message.raised.replace(/^(?:[ZY]?CX|LCX)_/i, ''));
        return said && !/^(?:error|exception|general|static check|root|dynamic check|no check)$/i.test(said) ? fit(`Stop with an error: ${lcFirst(said)}`) : 'Stop with an error';
      }
      if (message.raised) return fit(`Stop: ${lcFirst(humaniseRoutine(message.raised.replace(/^[ZY]?CX_/i, '')))}`);
      if (germanText) return id ? `Stop with a message in German (${id})` : 'Stop with a message in German';
      if (c.words && message.raised === undefined && end.label && /^L?CX_|^[ZY]CX_/i.test(end.label)) return 'Stop with an error';
      if (c.words) return message.id || /^[AEIWSX]\d{3}$/i.test(end.label) ? 'Stop with an error message' : 'Stop with an error';
      if (id) return c.reads310 ? `Stop with an error message (${id})` : `Error ${id}`;
      return 'Stop: error';
    }
    if (end.detail?.early === true) {
      for (const short of [false, true]) {
        const phrase = phraseOf(short);
        if (!phrase || phrase === 'Condition met') continue;
        // 3.9.0: the way goes on elsewhere (`RETURN`, `LEAVE SCREEN`): "Stopped: authorized" read as a refusal.
        const label = `${options?.rejected ? 'Rejected' : c.words ? 'Ends early' : 'Stopped'}: ${lcFirst(phrase)}`;
        if (label.length <= MAX_LABEL) return label;
      }
      const gist = c.words ? gistWithin(MAX_LABEL - 12) : null;
      if (gist) return `${options?.rejected ? 'Rejected' : 'Ends early'}: ${lcFirst(gist)}`;
      return options?.rejected ? 'Rejected' : 'Ends early';
    }
    return 'Done';
  } catch {
    return end?.kind === 'end-error' ? 'Stop: error' : 'Done';
  }
}

/* ------------------------------------------------------------------ *
 * The whole skeleton
 * ------------------------------------------------------------------ */

export interface PlainLabels {
  nodes: Map<string, string>;
  /**
   * 3.9.1: the name of a step without what tells it apart from another of the same name ("Request approval" for "Request
   * approval (manager)"), for a sentence that says itself where the step stands. The label itself for every other step.
   */
  shared?(nodeId: string): string;
  /** Label of a flow; '' when none. Works for edges that are not in `skeleton.edges`. */
  flow(edge: SkeletonEdge): string;
  /** The exact technical text the label was made from (for tooltips/documentation). */
  technical(nodeId: string): string;
  /**
   * The SAP technique a step's business label no longer names, in the
   * statement's own words — `CALL SCREEN 9000`, `CALL TRANSACTION 'ME21N'
   * USING … (batch input)`, `CALL FUNCTION 'GUI_UPLOAD'`. For the element's
   * documentation, under the label (owner, 11.10.2026). '' when the step has
   * no such technique — the documentation then keeps the technical name.
   */
  technique(nodeId: string): string;
  /**
   * 3.1.0: what a reader should know beside the label, in the engine's words — for an unknown check "The code does
   * not say what this check means (field PROFL)." (owner decision 06.11.2026). '' when there is nothing to add, and
   * always '' for an older engine.
   */
  detail?(nodeId: string): string;
  /**
   * 3.1.0 (H4, owner decision E2): the author's comment at the element's statement — or, for a routine, above its
   * definition — word for word, for the documentation under the tag "Author's comment". Never the label. Null without
   * one, and always null for an older engine.
   */
  comment?(nodeId: string): AuthorComment | null;
  /** 3.9.0: the weakest evidence the label's words rest on (`resolver.ts`); null for an older engine. */
  evidence?(nodeId: string): WordOrigin | null;
  /**
   * The customer texts this node's label was built from, by their codes (`WERKS`, `ZZSTATUS = A`), recorded where the
   * word was used (since 3.5.0). A surface that marks a sentence built from labels credits
   * only these (`customerTextProvenance`, `used`), so a one-word customer text is not credited to a longer phrase the
   * engine took from elsewhere. Empty without customer texts or an older engine.
   */
  customerUses?(nodeId: string): string[];
  /** 3.9.0: a data store by the business language library, with its table ("Dunning run data (MAHNV)"); null for an older engine and an unknown table. */
  store?(table: string): string | null;
  /**
   * 3.1.0 (H9): a lane's name for a business reader — an authorization check by what it protects, with its object
   * ("Authorization for purchase requisitions by purchasing group (M_BANF_EKG)"). '' keeps the skeleton's name; always
   * '' for an older engine.
   */
  lane?(lane: { kind: string; name: string }): string;
  /**
   * 3.1.0 (AB-15a, round 2): the status workflow one routine runs as a decision over a command
   * (`StateMachine.workflow`) — each arm that moves the status named as the move ("Approve (Submitted → Approved)"),
   * with its lines — and the program's run when it is only a demo driver of it. Null without one, and always null for
   * an older engine. The business map (`lib/bpmn/model.ts`, `readsObjects`) draws the arms as the steps.
   */
  workflow?: WorkflowLabels | null;
}

/** One step of a command workflow on the business map: an arm of the decision, named as the move it makes. */
export interface WorkflowStep {
  /** "Approve (Submitted → Approved)". */
  name: string;
  /** The arm's opener as the code writes it (`WHEN 'APPROVE'`). */
  technicalName: string;
  /** The arm's opener (`WHEN`, `IF`, `ELSEIF`) and the decision it belongs to (`CASE`, `IF`). */
  line: number;
  decision: number;
  lineStart: number;
  lineEnd: number;
  /** The lines of the moves in the arm; empty for an arm of checks only ("Checks for grant"). */
  moves: number[];
  /** True when the command is said in words ("Approve"); false for a code (`'A'`), where the step says the move only. */
  said: boolean;
  /** How the code can write the arm's values on a decision's arm: the literal (`'APPROVE'`) or the constant's name. */
  when: string[];
}

export interface WorkflowLabels {
  /** The routine that runs the workflow, `CLASS=>METHOD` upper case. */
  routine: string;
  steps: WorkflowStep[];
  driver: ScenarioDriver | null;
}

function normalise(condition: string): string {
  return stripCondition(condition).replace(/\s*\(\s*/g, ' ( ').replace(/\s*\)\s*/g, ' ) ').replace(/\s+/g, ' ').trim()
    .toLowerCase();
}

/** "Which case applies?" — from 3.9.0 with what the cases look at: "Which case by country and tax number?". */
function caseQuestion(conditions: readonly string[], env: Env): string {
  if (env.ctx.words) {
    const parsed = conditions.map((c) => parseCondition(tightSubstrings(c)));
    if (parsed.every((p): p is Cond => p !== null)) {
      const about = subjectsOf({ k: 'or', parts: parsed }, { ...env, short: true });
      // What a case looks at is a thing, not an outcome ("nothing found").
      if (about && !/\b(?:found|failed|missing|succeeded)\b/i.test(about)) return `Which case by ${about}?`;
    }
  }
  return 'Which case applies?';
}

interface DecisionPlan {
  question: string;
  arm(edge: SkeletonEdge): string;
}

function technicalOf(node: SkeletonNode): string {
  if (typeof node.detail?.businessObject === 'string') return entityStatementName(node.kind === 'read' ? 'read' : 'modify', node.detail.businessObject);
  if (node.kind === 'read' && !isCallSite(node)) {
    const tables = Array.isArray(node.detail?.tables) ? (node.detail?.tables as string[]) : [node.label];
    return `SELECT ${tables.join(', ')}`;
  }
  if (node.kind === 'write' && !isCallSite(node) && detailString(node, 'operation')) {
    return `${detailString(node, 'operation')} ${node.label}`;
  }
  if (isMultiInstance(node)) return `LOOP AT ${node.label}`;
  if (node.kind === 'end' && node.detail?.early === true) {
    return `${detailString(node, 'routine') || node.container || ''} (${detailString(node, 'exit') || node.label})`.trim();
  }
  if (node.kind === 'error-boundary' && detailString(node, 'condition')) {
    return `${node.label}: ${detailString(node, 'condition')}`;
  }
  return node.label;
}

/** 3.9.0: the weakest evidence in a label's words: the unknown before a comment, a name, a value, the library, a text. */
function weakestOrigin(label: string, trace: WordTrace): WordOrigin {
  if (/\bunexplained\b|does not (?:describe|explain)|company-specific|further SAP data|standard SAP step/i.test(label)) return 'unknown';
  for (const origin of ['comment', 'name', 'value', 'library'] as const) if (trace.origins.has(origin)) return origin;
  return 'text';
}

/** 3.9.0: what stands beside a label built from a comment or from a name nothing explains. */
function unexplainedNotes(trace: WordTrace): string {
  const names = [...trace.unknown];
  const comments = [...trace.comments].map(([name, c]) => `${name} is named after the author’s comment in line ${c.line}: “${c.text}”.`);
  return [names.length ? `Neither the code nor SAP’s standard explains ${joinList(names, 'and')}.` : '', ...comments].filter(Boolean).join(' ');
}

/** See `PlainLabels.technique`. Only tokens of the statement and the SAP name of its technique; '' without one. */
function techniqueOf(node: SkeletonNode, ctx: PlainContext): string {
  const text = statementOf(ctx, node)?.text ?? '';
  const name = node.label.toUpperCase();
  const fm = /^CALL\s+FUNCTION\b/i.test(text);
  switch (node.kind) {
    case 'service-task':
    case 'send-task':
    case 'user-task':
    case 'output': {
      if (fm && !isCallSite(node)) {
        const how = [
          typeof node.detail?.destination === 'string' ? `DESTINATION ${node.detail.destination} (remote call)` : '',
          node.detail?.inUpdateTask === true ? 'IN UPDATE TASK (runs when the changes are saved)' : '',
          node.detail?.startingNewTask === true ? 'STARTING NEW TASK (runs in parallel)' : '',
        ].filter(Boolean).join(' ');
        const family = /^REUSE_ALV_/.test(name) ? ' (ALV list)' : /^BAPI_/.test(name) ? ' (BAPI)' : '';
        return `CALL FUNCTION '${name}'${family}${how ? ` ${how}` : ''}`;
      }
      if (node.kind === 'user-task' && /^CALL\s+SCREEN\b/i.test(text)) return `CALL SCREEN ${name} (dynpro)`;
      if (node.kind === 'output' && detailString(node, 'target') === 'list') {
        return `${name} (list output${printsList(node, ctx) ? ' to the spool' : ''})`;
      }
      if (node.kind === 'output' && detailString(node, 'target') === 'file') return `${name} DATASET (application server file)`;
      return '';
    }
    case 'transaction':
      if (isCallSite(node)) return '';
      return `CALL TRANSACTION '${name}'${node.detail?.batchInput === true ? ' USING … (batch input)' : ''}`;
    case 'call-activity':
      if (/^SUBMIT\b/i.test(text)) {
        return `SUBMIT ${name}${node.detail?.returns === true ? ' AND RETURN' : ''}${node.detail?.viaJob === true ? ' VIA JOB' : ''}${/\bTO\s+SAP-SPOOL\b/i.test(text) ? ' TO SAP-SPOOL' : ''}`;
      }
      if (/^LEAVE\s+TO\s+TRANSACTION\b/i.test(text)) return `LEAVE TO TRANSACTION '${name}'`;
      return '';
    case 'start':
      if (/^START-OF-SELECTION$/i.test(node.label.trim()) && ctx.selections.size > 0) {
        return 'START-OF-SELECTION (after the selection screen)';
      }
      return '';
    default:
      return '';
  }
}

/**
 * Every node of a skeleton gets a plain-language label (a parallel gateway
 * gets none, by BPMN convention), and every flow out of a decision gets the
 * name of its branch.
 */
export function plainLabels(skeleton: ProcessSkeleton, source?: string, options: PlainOptions = {}): PlainLabels {
  const ctx = plainContext(source ?? '', options);
  const nodes = new Map<string, string>();
  const technical = new Map<string, string>();
  const technique = new Map<string, string>();
  const details = new Map<string, string>();
  /** 3.9.0: what each label rests on (`PlainLabels.evidence`); a decision's words are read before its label is set. */
  const evidence = new Map<string, WordOrigin>();
  const traces = new Map<string, WordTrace>();
  const clearTrace = () => {
    const t = ctx.words?.trace;
    if (!t) return;
    t.origins.clear();
    t.unknown.clear();
    t.comments.clear();
  };
  /** 3.5.0: the customer-text codes each label was built from (`PlainLabels.customerUses`). */
  const customerUses = new Map<string, string[]>();
  const comments = new Map<string, AuthorComment>();
  const commentReader = ctx.reads310 ? authorCommentsOf(source ?? '') : null;
  const byId = new Map<string, SkeletonNode>();
  const outs = new Map<string, SkeletonEdge[]>();
  const ins = new Map<string, SkeletonEdge[]>();
  const plans = new Map<string, DecisionPlan>();

  const skeletonNodes = Array.isArray(skeleton?.nodes) ? skeleton.nodes : [];
  const skeletonEdges = Array.isArray(skeleton?.edges) ? skeleton.edges : [];
  for (const node of skeletonNodes) byId.set(node.id, node);
  for (const edge of skeletonEdges) {
    if (!outs.has(edge.from)) outs.set(edge.from, []);
    outs.get(edge.from)?.push(edge);
    if (!ins.has(edge.to)) ins.set(edge.to, []);
    ins.get(edge.to)?.push(edge);
  }

  const lineOf = (node: SkeletonNode | undefined) => node?.anchor?.lineStart;
  const inRegion = new Map<string, SkeletonNode[]>();
  for (const node of skeletonNodes) inRegion.set(node.region, [...(inRegion.get(node.region) ?? []), node]);
  /**
   * 3.1.0 (AB-15a): the step a collapsed call of a technical or an interface method stands for — the skeleton's
   * `collapsedFrom`, followed through further collapsed calls to the statement. Null for every other node.
   */
  const foldedStepOf = (node: SkeletonNode): SkeletonNode | null => {
    const method = node.detail?.method === true;
    if (!method || node.collapsed !== true || !(isTechnicalMethodName(node.label) || interfaceOfMethod(node.label))) return null;
    // A constructor is the set-up of the run whatever it reads (`callSiteName`): "Prepare the run".
    if (isConstructorName(node.label)) return null;
    // A status setter's call is the move it makes (`stepName`), not what the setter does besides.
    if (ctx.stateMachine?.()?.transitions.some((t) => t.line === node.anchor?.lineStart)) return null;
    let step: SkeletonNode | undefined = node;
    for (let depth = 0; step?.collapsed === true && step.expandsTo && depth < 10; depth++) {
      const from = detailString(step, 'collapsedFrom');
      const kind: SkeletonNode['kind'] = step.kind;
      step = (inRegion.get(step.expandsTo) ?? []).find((n) => n.kind === kind && n.label === from);
    }
    // Only a statement names it; a further routine call keeps the method's own name ("Process", not "Check").
    return step && step !== node && !isCallSite(step) ? step : null;
  };
  const phrase = (condition: string, node: SkeletonNode | undefined) =>
    fit(conditionToPhrase(condition, ctx, lineOf(node)));

  const conditionsOf = (node: SkeletonNode): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const edge of outs.get(node.id) ?? []) {
      if (edge.kind === 'boundary' || !edge.condition) continue;
      const key = normalise(edge.condition);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(edge.condition);
    }
    return out;
  };

  /** The first nodes of a cycle loop's body: those from which a loop-back returns to it. */
  const bodyTargets = (loop: SkeletonNode): Set<string> => {
    const result = new Set<string>();
    for (const edge of outs.get(loop.id) ?? []) {
      const seen = new Set<string>([loop.id]);
      const queue = [edge.to];
      let back = false;
      while (queue.length && !back && seen.size < 2000) {
        const id = queue.shift() as string;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const next of outs.get(id) ?? []) {
          if (next.to === loop.id) {
            if (next.kind === 'loop-back') back = true;
            continue;
          }
          queue.push(next.to);
        }
      }
      if (back || edge.to === loop.id) result.add(edge.to);
    }
    return result;
  };

  const planFor = (node: SkeletonNode): DecisionPlan => {
    const line = lineOf(node);
    const env: Env = { ctx, line, short: false };
    if (node.kind === 'loop') {
      const body = bodyTargets(node);
      return {
        question: loopQuestion(node, ctx),
        arm: (edge) => {
          if (body.has(edge.to)) return 'Next';
          if (edge.condition) return phrase(edge.condition, node);
          return 'Done';
        },
      };
    }
    if (node.detail?.branchKind === 'case') {
      // 3.1.0: `CASE sy-subrc` asks how the step before it ended, and its arms say so ("Found", "Return code 4").
      if (ctx.reads310 && cleanIdentifier(node.label) === 'sy-subrc') {
        const setter = setterBefore(ctx, line);
        return {
          question: 'How did the previous step end?',
          arm: (edge) => {
            if (!edge.condition) return 'Other';
            const values = splitCaseValues(edge.condition).map((v) => unquote(v));
            if (values.length === 1 && values[0] === '0') return fit(subrcPhrase(setter, true, false, ctx));
            if (ctx.words) {
              const said = values.map((v) => returnCodeWords(setter, v));
              if (said.every((w): w is string => w !== null)) return fit(joinList(said.map((w, i) => (i ? lcFirst(w) : w)), 'or'));
              if (!values.includes('0') && !(outs.get(node.id) ?? []).some((e) => e.condition && e !== edge && !splitCaseValues(e.condition).includes('0'))) return fit(subrcPhrase(setter, false, false, ctx));
              return fit(`Result code ${joinList(values, 'or')}`);
            }
            return fit(`Return code ${joinList(values, 'or')}`);
          },
        };
      }
      const subject = humaniseOperand(node.label, ctx);
      const command = subject === 'User command';
      return {
        question: fit(`${subject}?`),
        arm: (edge) => {
          if (!edge.condition) return 'Other';
          const values = splitCaseValues(edge.condition).map((v) => {
            if (!/^['`]/.test(v) && !/^-?\d+$/.test(v)) return humaniseField(v, ctx);
            // A function code stays the identifier it is; a standard one also says what it does.
            const code = unquote(v);
            const standard = command ? STANDARD_FUNCTION_CODES[code.toUpperCase()] : undefined;
            if (standard) return `${standard} (${code})`;
            return command ? code : humaniseLiteralValue(v);
          });
          return fit(joinList(values, 'or'));
        },
      };
    }
    if (detailString(node, 'source') === 'CHECK') {
      const condition = detailString(node, 'condition') || stripCondition(node.label);
      const q = conditionToQuestion(condition, ctx, line);
      const yes = normalise(condition);
      const no = normalise(`NOT ( ${condition} )`);
      return {
        question: q.question,
        arm: (edge) => {
          const key = normalise(edge.condition);
          if (key === yes) return q.trueBranch;
          if (!key || key === no) return q.falseBranch;
          return phrase(edge.condition, node);
        },
      };
    }
    const conditions = conditionsOf(node);
    if (conditions.length <= 1) {
      const condition = conditions[0] ?? stripCondition(node.label);
      const q = conditionToQuestion(condition, ctx, line);
      const yes = normalise(condition);
      const no = normalise(`NOT ( ${condition} )`);
      return {
        question: q.question,
        arm: (edge) => {
          const key = normalise(edge.condition);
          if (key === yes) return q.trueBranch;
          if (!key || key === no) return q.falseBranch;
          return phrase(edge.condition, node);
        },
      };
    }
    // Several arms (an ELSEIF chain): one question on the field they all test,
    // or the neutral "Which case applies?".
    const arms = conditions.map((condition) => armText(condition, env));
    const sameField = arms.every((a) => a && a.key === arms[0]?.key);
    const known = new Map<string, string>();
    conditions.forEach((condition, i) => {
      known.set(normalise(condition), sameField ? fit(arms[i]?.arm ?? '') : phrase(condition, node));
    });
    const firstLeft = parseCondition(conditions[0]);
    const subject = sameField && firstLeft?.k === 'cmp' ? humaniseOperand(firstLeft.left, ctx) : '';
    // 3.1.0: two cases on different subjects are asked by name — "Error set or test run not selected?" — where that
    // fits a label; "Which case applies?" only where it does not.
    const named = !sameField && ctx.reads310 && conditions.length === 2
      ? `${known.get(normalise(conditions[0]))} or ${lcFirst(known.get(normalise(conditions[1])) ?? '')}?`
      : '';
    return {
      question: sameField && subject ? fit(`${subject}?`) : named && named.length <= MAX_LABEL && !/…/.test(named) ? named : caseQuestion(conditions, env),
      arm: (edge) => {
        if (!edge.condition) return 'Otherwise';
        return known.get(normalise(edge.condition)) ?? phrase(edge.condition, node);
      },
    };
  };

  /** 3.1.0 (H5b): the customer texts each decision's question was built from, kept until its label is set. */
  const planCustomer = new Map<string, Array<[string, string]>>();
  for (const node of skeletonNodes) {
    if (isDecision(node)) {
      ctx.customerUsed?.clear();
      clearTrace();
      try {
        plans.set(node.id, planFor(node));
      } catch {
        plans.set(node.id, { question: 'Condition met?', arm: (edge) => (edge.condition ? 'Yes' : 'No') });
      }
      if (ctx.customerUsed?.size) planCustomer.set(node.id, [...ctx.customerUsed]);
      if (ctx.words) traces.set(node.id, { origins: new Set(ctx.words.trace.origins), unknown: new Set(ctx.words.trace.unknown), comments: new Map(ctx.words.trace.comments) });
    }
  }

  /** Walks back from an end to the branch that leads to it. */
  const leadingOf = (end: SkeletonNode) => {
    let current = end.id;
    let rejected = false;
    const seen = new Set<string>([end.id]);
    for (let step = 0; step < 50; step++) {
      const preds = (ins.get(current) ?? []).filter((e) => e.kind !== 'boundary');
      if (preds.length !== 1) return { lead: null, rejected, line: undefined };
      const edge = preds[0];
      const from = byId.get(edge.from);
      if (!from) break;
      if (isDecision(from) || from.kind === 'error-boundary') {
        const line = lineOf(from);
        if (from.kind === 'loop') return { lead: null, rejected, line };
        // 3.9.0: an arm of a CASE names the field it asks for: "Stopped: service KU", not "Stopped: KU".
        const asked = ctx.words && from.detail?.branchKind === 'case' ? /^CASE\s+([\w<>~-]+)$/i.exec(statementOf(ctx, from)?.text ?? '')?.[1] : undefined;
        if (edge.condition && asked && /^'[^']*'(?:\s+OR\s+'[^']*')*$/i.test(edge.condition)) {
          return { lead: { condition: edge.condition.split(/\s+OR\s+/i).map((v) => `${asked} = ${v}`).join(' OR '), truth: true }, rejected, line };
        }
        if (edge.condition) return { lead: { condition: edge.condition, truth: true }, rejected, line };
        if (from.kind === 'gateway' && from.detail?.branchKind !== 'case') {
          const conditions = detailString(from, 'source') === 'CHECK'
            ? [detailString(from, 'condition') || stripCondition(from.label)]
            : conditionsOf(from);
          if (conditions.length === 1) return { lead: { condition: conditions[0], truth: false }, rejected, line };
        }
        return { lead: null, rejected, line };
      }
      const names = `${from.label} ${detailString(from, 'collapsedFrom')}`;
      if (/(?:^|\s)REJECT/i.test(names)) rejected = true;
      if (seen.has(from.id)) break;
      seen.add(from.id);
      current = from.id;
    }
    return { lead: null, rejected, line: undefined };
  };

  for (const node of skeletonNodes) {
    let label: string;
    ctx.customerUsed?.clear();
    clearTrace();
    try {
      if (isDecision(node)) {
        label = plans.get(node.id)?.question ?? 'Condition met?';
        // 3.9.1 only: a check neither its names nor SAP explain is named by the author's comment on it, where that reads as
        // a name. From 3.9.2 a comment never enters a label (owner decision E2); it stands beside it, marked as a comment.
        if (ctx.reads391 && !ctx.reads392 && ctx.words && node.kind === 'gateway' && /^(?:Condition met|Which case applies|Unexplained (?:value|indicator)[^,]*)\?$/.test(label)) {
          const stmt = statementOf(ctx, node);
          const comment = stmt ? commentReader?.at(stmt.line, stmt.endLine) : null;
          const said = comment ? phraseOfComment(comment.text, ctx.words.wide) : null;
          if (said && said.length <= 40 && !/unexplained/i.test(said)) label = `Check: ${lcFirst(said)}`;
        }
        for (const [code, text] of planCustomer.get(node.id) ?? []) ctx.customerUsed?.set(code, text);
      } else if (node.kind === 'end-error' || (node.kind === 'end' && node.detail?.early === true)) {
        const { lead, rejected, line } = leadingOf(node);
        label = outcomeName(node, lead, ctx, { rejected, line });
      } else {
        // 3.1.0 (AB-15a): a technical method, or an interface method, that the skeleton folded onto the one thing it
        // does is named by that thing — "Read change request", "Show the result list" — not "Lif store~row".
        const step = ctx.reads310 ? foldedStepOf(node) : null;
        const said = step ? stepName(step, ctx) : '';
        // A getter keeps its own words where its read could only be said as a table's code ("Get tolerance", not
        // "Read ZPP_TOL"): the code is no better a name than the developer's.
        label = said && !(/^get_/i.test(ownMethodName(node.label)) && /^Read [A-Z0-9_/]+$/.test(said)) ? said : stepName(node, ctx);
      }
    } catch {
      label = humaniseRoutine(node.label) || 'Step';
    }
    if (!label && node.kind !== 'parallel-gateway') label = humaniseRoutine(node.label) || 'Step';
    nodes.set(node.id, node.kind === 'parallel-gateway' ? '' : fit(label));
    // 3.1.0: a stop whose German text stays out of the label keeps it, word for word, in its detail.
    const stopMessage = ctx.reads310 && node.kind === 'end-error' ? messageAt(ctx, lineOf(node)) : undefined;
    const germanText = stopMessage?.text ?? (stopMessage && !stopMessage.raised ? stopMessage.withText : undefined);
    const german = germanText && germanUntranslated(germanText, ctx) ? statementOf(ctx, node)?.text : undefined;
    technical.set(node.id, german ?? technicalOf(node));
    try {
      technique.set(node.id, techniqueOf(node, ctx));
    } catch {
      technique.set(node.id, '');
    }
    // 3.1.0 (H5b): the customer's own words the label was built from, each marked as theirs.
    const usedCustomer = ctx.customerUsed && node.kind !== 'parallel-gateway' ? [...ctx.customerUsed] : [];
    // 3.1.0 (H4): the author's comment at the statement, or above the routine the element opens.
    if (commentReader && !/^(?:parallel-gateway|start|end)$/.test(node.kind)) {
      try {
        const stmt = statementOf(ctx, node);
        let comment = stmt ? commentReader.at(stmt.line, stmt.endLine) : null;
        const routine = /^(?:form|method):(.+)$/i.exec(node.expandsTo ?? '')?.[1];
        if (!comment && routine) {
          const name = routine.split(/=>|~|\./).pop()?.toLowerCase() ?? '';
          const def = ctx.statements.find((s) => new RegExp(`^(?:FORM|METHOD)\\s+${name.replace(/[^\w/]/g, '')}\\b`, 'i').test(s.text));
          if (def) comment = commentReader.at(def.line, def.line);
        }
        if (comment) comments.set(node.id, comment);
      } catch { /* no comment */ }
    }
    // 3.1.0: an unknown check says so beside its label (owner decision 06.11.2026).
    if (ctx.reads310 && node.kind === 'gateway' && node.detail?.branchKind !== 'case') {
      try {
        const conditions = detailString(node, 'source') === 'CHECK'
          ? [detailString(node, 'condition') || stripCondition(node.label)]
          : conditionsOf(node);
        const note = unstatedCheckNote((conditions.length ? conditions : [stripCondition(node.label)]).flatMap((c) => unstatedFieldsOf(c, ctx)));
        if (note) details.set(node.id, note);
      } catch { /* no note */ }
    }
    if (ctx.words && node.kind !== 'parallel-gateway') {
      const trace = traces.get(node.id) ?? ctx.words.trace;
      evidence.set(node.id, weakestOrigin(nodes.get(node.id) ?? '', trace));
      const notes = unexplainedNotes(trace);
      if (notes) details.set(node.id, [details.get(node.id), notes].filter(Boolean).join(' '));
    }
    if (usedCustomer.length) customerUses.set(node.id, usedCustomer.map(([code]) => code));
    if (usedCustomer.length) {
      const said = `${CUSTOMER_TEXT_LABEL}: ${usedCustomer.map(([code, text]) => `${code} “${text}”`).join('; ')}.`;
      details.set(node.id, [details.get(node.id), said].filter(Boolean).join(' '));
    }
  }

  /** Which routine a region's nodes belong to, by the step that opens it. */
  const openers = new Map<string, SkeletonNode>();
  for (const n of skeletonNodes) if (n.expandsTo && !openers.has(n.expandsTo)) openers.set(n.expandsTo, n);
  const bareName = (n: SkeletonNode | undefined): string => (n ? (nodes.get(n.id) ?? '').replace(/ \([^()]+\)(?=\??$)/, '').replace(/\?$/, '') : '');
  /** The part of the program a node stands in, as the map calls it; a loop's rows stand in the routine around it. */
  const partOf = (n: SkeletonNode): string | null => {
    let at = openers.get(n.region);
    for (let depth = 0; at && depth < 5 && (at.kind === 'loop' || GENERIC_PART.test(bareName(at))); depth++) at = openers.get(at.region);
    return at && at.kind !== 'loop' ? bareName(at) : null;
  };

  // 3.9.5: a step nothing explains is named by what it does, from the inside out: a routine is named after the ones it calls.
  if (ctx.reads395 && ctx.words) {
    const stepsOf = (region: string): ContentStep[] => (inRegion.get(region) ?? []).map((n) => ({
      kind: n.kind, name: nodes.get(n.id) ?? '', opens: n.expandsTo ?? null, parallel: n.detail?.startingNewTask === true,
    }));
    for (const node of skeletonNodes) {
      if (nodes.get(node.id) !== UNKNOWN_STEP) continue;
      try {
        const said = (node.expandsTo ? nameOfContent(node.expandsTo, stepsOf, MAX_LABEL) : null) ?? nameOfCall(node, ctx);
        if (!said) continue;
        nodes.set(node.id, said);
        evidence.set(node.id, 'name');
      } catch { /* the name stays as it is */ }
    }
    // A switch nobody explains is asked by what it switches on, where that is the one step behind its yes.
    for (const node of skeletonNodes) {
      const asked = /^Unexplained indicator (selected|set)\?$/.exec(nodes.get(node.id) ?? '')?.[1];
      if (!asked || node.kind !== 'gateway') continue;
      const yes = (outs.get(node.id) ?? []).filter((e) => plans.get(node.id)?.arm(e) === 'Yes');
      const step = yes.length === 1 ? byId.get(yes[0].to) : undefined;
      if (!step || (ins.get(step.id) ?? []).length !== 1 || !/task$|^(?:write|read|output|sub-process|call-activity|transaction)$/.test(step.kind)) continue;
      const name = bareName(step);
      const said = `${asked === 'selected' ? 'Option selected' : 'Indicator set'}: ${lcFirst(name)}?`;
      if (isWeakName(name) || !saysWork(name) || /^Set |:/i.test(name) || said.length > MAX_LABEL + ORIGINAL_NOTE_ROOM) continue;
      nodes.set(node.id, said);
      evidence.set(node.id, 'name');
    }
  }

  // 3.9.2: what a step or a decision is about, where its name says only how it is worked out (`step-context.ts`).
  if (ctx.reads392 && ctx.words) {
    const wide = ctx.words.wide;
    /** Inside a name a phrase starts small, a weekday does not. */
    const inside = (phrase: string): string => (/^(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(phrase) ? phrase : lcFirst(phrase));
    const added = new Map<string, string>();
    for (const node of skeletonNodes) {
      try {
        const label = nodes.get(node.id) ?? '';
        if (/^(?:start|end|end-error|parallel-gateway|error-boundary)$/.test(node.kind) || !label || / \([^()]+\)\??$/.test(label)) continue;
        const stmt = statementOf(ctx, node);
        const room = Math.min(40, MAX_LABEL + ORIGINAL_NOTE_ROOM - label.length - 3);
        let addition: string | null = null;
        if (node.kind === 'gateway' && stmt && /^IF\b/i.test(stmt.text) && conditionsOf(node).length <= 1) {
          const texts = textsOfArm(ctx.statements, ctx.statements.indexOf(stmt));
          const reason = texts.map((t) => additionFor(label, phraseOfText(t, wide), room - 6)).find((t) => t);
          // A question asked the positive way round has the reason on its other side.
          const turned = conditionToQuestion(stmt.text, ctx, stmt.line).trueBranch !== 'Yes';
          if (reason) { addition = turned ? `else: ${inside(reason)}` : reason; }
        }
        if (!addition) continue;
        added.set(node.id, addition);
        nodes.set(node.id, withAddition(label, inside(addition)));
      } catch { /* the name stays as it is */ }
    }
    // A stop its message does not explain is said by the check that leads to it.
    for (const node of skeletonNodes) {
      if (node.kind !== 'end-error' || !isWeakName((nodes.get(node.id) ?? '').replace(/^Stop(?: with)?:? ?/, ''))) continue;
      const from = byId.get((ins.get(node.id) ?? []).filter((e) => e.kind !== 'boundary')[0]?.from ?? '');
      const label = nodes.get(node.id) ?? '';
      const addition = from && !/ \([^()]+\)$/.test(label) ? additionFor(label, added.get(from.id)?.replace(/^else: /, ''), MAX_LABEL + ORIGINAL_NOTE_ROOM - label.length - 3) : null;
      if (addition) nodes.set(node.id, withAddition(label, inside(addition)));
    }
  }

  // 3.9.1: steps that share a name are told apart by what differs between them (`tell-apart.ts`).
  const sharedNames = new Map<string, string>();
  if (ctx.reads391 && ctx.words) {
    try {
      const named = skeletonNodes.filter((n) => !/^(?:start|end|gateway|parallel-gateway)$/.test(n.kind));
      const names = new Map<string, number>();
      for (const n of named) names.set(nodes.get(n.id) ?? '', (names.get(nodes.get(n.id) ?? '') ?? 0) + 1);
      const shared = named.filter((n) => (names.get(nodes.get(n.id) ?? '') ?? 0) > 1);
      const told = tellApart(shared.map((n) => ({ id: n.id, name: nodes.get(n.id) ?? '', traits: traitsOf(n, ctx, {
        arm: () => {
          const { lead, line } = leadingOf(n);
          if (!lead) return null;
          return conditionToPhrase(lead.truth ? lead.condition : `NOT ( ${lead.condition} )`, ctx, line);
        },
        part: () => partOf(n),
        attached: () => bareName((ins.get(n.id) ?? []).filter((e) => e.kind === 'boundary').map((e) => byId.get(e.from))[0]),
      }) })), ORIGINAL_NOTE_ROOM - 3);
      for (const [id, name] of told) {
        sharedNames.set(id, nodes.get(id) ?? '');
        nodes.set(id, name);
      }
    } catch { /* the names stay as they are */ }
  }

  return {
    nodes,
    shared: (nodeId) => sharedNames.get(nodeId) ?? nodes.get(nodeId) ?? '',
    flow(edge: SkeletonEdge): string {
      try {
        if (!edge || edge.kind === 'boundary') return '';
        const from = byId.get(edge.from);
        if (from && isDecision(from)) return fit(plans.get(from.id)?.arm(edge) ?? '');
        if (from?.kind === 'error-boundary') return '';
        if (!edge.condition) return '';
        // A condition on a flow out of a step (a folded run switch, the
        // survivor of a folded `IF sy-subrc`, a synthetic bypass): its
        // `sy-subrc` is the one the step itself sets.
        const own = from ? statementOf(ctx, from) : undefined;
        const after = own ? own.endLine + 1 : lineOf(from);
        return fit(conditionToPhrase(edge.condition, ctx, after));
      } catch {
        return '';
      }
    },
    technical(nodeId: string): string {
      return technical.get(nodeId) ?? '';
    },
    technique(nodeId: string): string {
      return technique.get(nodeId) ?? '';
    },
    detail(nodeId: string): string {
      return details.get(nodeId) ?? '';
    },
    customerUses(nodeId: string): string[] {
      return customerUses.get(nodeId) ?? [];
    },
    store(table: string): string | null {
      const term = ctx.words ? tableTermOf(table, ctx, true) : null;
      return term ? `${term.singular} (${table})` : null;
    },
    evidence(nodeId: string): WordOrigin | null {
      return evidence.get(nodeId) ?? null;
    },
    comment(nodeId: string): AuthorComment | null {
      return comments.get(nodeId) ?? null;
    },
    lane(lane: { kind: string; name: string }): string {
      if (!ctx.reads310 || lane.kind !== 'authority') return '';
      const token = lane.name.trim().toUpperCase();
      const word = own(SAP_AUTHORIZATION_OBJECTS, token) ?? (ctx.words ? authorizationWords(token) : undefined);
      if (ctx.words) return word ? `Authorization for ${lcFirst(word)}` : UNKNOWN_AUTHORIZATION;
      return word ? `Authorization for ${lcFirst(word)} (${token})` : '';
    },
    workflow: ctx.reads310 && ctx.stateMachine ? workflowLabelsOf(ctx.stateMachine(), ctx) : null,
  };
}

/**
 * 3.9.5: a call whose routine is not in the program, or draws no step of its own, is named by what the call statement
 * shows: the value it works out, a class or a method chosen at runtime, or the other program it goes to.
 */
function nameOfCall(node: SkeletonNode, ctx: PlainContext): string | null {
  const text = statementOf(ctx, node)?.text ?? '';
  if (/^CREATE\s+OBJECT\b[\s\S]*\bTYPE\s*\(/i.test(text) || /(?:->|=>)\s*\(\s*[\w<>-]+\s*\)/.test(text)) return 'Run program logic chosen at runtime';
  const result = /^([\w<>]+(?:-\w+)*)\s*=\s*[\w<>~/]+(?:\(|->|=>)/.exec(text)?.[1]
    ?? /^PERFORM\b[\s\S]*\bCHANGING\s+([\w<>]+(?:-\w+)*)$/i.exec(text)?.[1];
  if (result) {
    const said = humaniseField(result, ctx);
    if (!/unexplained|…/i.test(said) && !isWeakName(said)) return firstFitting([`Work out ${lcFirst(said)}`]);
  }
  const program = /^PERFORM\s+[\w/]+\s*\(\s*([\w/]+)\s*\)|^PERFORM\s+[\w/]+\s+IN\s+PROGRAM\s+([\w/]+)/i.exec(text);
  const other = program?.[1] ?? program?.[2];
  // A namespace says that a name is registered, not that it is SAP's: a partner's or the company's own looks the same.
  if (other?.includes('/')) return 'Run a routine of another program';
  if (other) return /^(?:SAPM?[ZY]|[ZY]|SAPL[ZY])/i.test(other) ? 'Run a routine of another company program' : 'Run a routine of a standard SAP program';
  if (node.label.startsWith('/')) return 'Run a routine of a class outside this program';
  return /^CL_/i.test(node.label) ? 'Run a routine of a standard SAP class' : null;
}

/** Names of a part of the program that say nothing about what it does. */
const GENERIC_PART = /^(?:$|Run a |Condition|Post$|Check$|Calculate$|Save$|Process$|Print$|Show$|Main$|Start$|Execute$|Step$|Single check$)/i;
/** A condition that is only said to be one. */
const VAGUE_CONDITION = /unexplained|…|\bcondition|\bmore\b|^rule on|^which case|^other$|^not found$|^found$/i;

/** 3.9.1: what is particular about a step that shares its name with another one, best first (`tell-apart.ts`). */
function traitsOf(node: SkeletonNode, ctx: PlainContext, around: { arm(): string | null; part(): string | null; attached(): string | null }): (string | null)[] {
  const words = detailWords(ctx);
  const text = statementOf(ctx, node)?.text ?? '';
  const listedFields = (columns: string[]): string | null => {
    const said = [...new Set(columns.flatMap((c) => words.field(c) ?? []).map(lcFirst))];
    if (!said.length) return null;
    const two = `by ${joinList(said.slice(0, 2), 'and')}`;
    return two.length <= ORIGINAL_NOTE_ROOM - 3 ? two : `by ${said[0]}`;
  };
  // The lines of one simulated entry are one step of the map, which draws steps of the same name as one.
  if (screenEntryDetail(text, node.anchor?.lineStart ?? 0, ctx.statements)) return [];
  const attempt = (find: () => string | null): string | null => { try { return find() || null; } catch { return null; } };
  const arm = attempt(around.arm);
  return [
    attempt(() => argumentDetail(text, words)),
    node.kind === 'end-error' ? attempt(() => raisedWords(node, ctx)) : null,
    node.kind === 'error-boundary' ? attempt(around.attached)?.replace(/^\w/, (c) => c.toLowerCase()) ?? null : null,
    attempt(() => listedFields(whereColumns(text))),
    arm && !VAGUE_CONDITION.test(arm) ? lcFirst(arm) : null,
    attempt(() => { const part = around.part(); return part ? lcFirst(part) : null; }),
  ];
}

/** Function codes of the SAP GUI and ALV standard that a user-command branch tests. */
const STANDARD_FUNCTION_CODES: Readonly<Record<string, string>> = Object.freeze({
  '&IC1': 'Double-click',
  '&F03': 'Back',
  '&F15': 'Exit',
  '&F12': 'Cancel',
  '&DATA_SAVE': 'Save',
});

function splitCaseValues(condition: string): string[] {
  return splitOutside(stripCondition(condition).replace(/\s+OR\s+/gi, ','), ',');
}
