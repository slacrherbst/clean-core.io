import { callsOfRun, tablesOfRun } from './run-reading';
import { sourceForEngine } from './input-hygiene';
import { readStatements } from './statement-reader';

/**
 * "Could SAP standard already do this?" - from what the engine read of a program to the functions of SAP S/4HANA that are
 * known for the same task (release 3.9.2, `engineReads392Apply`).
 *
 * What it says and what it never says. It names a function SAP has for a task the code shows, the lines that show the
 * task, how sure the match is and what the customer has to check. It never says that the standard fits, covers or
 * replaces the program: the code does not show how the company works. Where nothing in the library matches well enough it
 * says so (`outcome: 'none'`).
 *
 * How a match comes about. The library (`lib/standard-library.ts`) holds, per function, the words of its task in English
 * and German and the SAP tables, fields, functions and transactions behind it, each with a weight: how much it tells one
 * task from another. A table of materials stands in half of all programs and tells nothing; a table of maintenance plans
 * tells almost everything. A function is shown only when two kinds of signs agree: what the program calls itself in its
 * words, and what it does with SAP data. One kind alone is never enough, however strong.
 *
 * Precision before coverage: a wrong name costs a department a workshop, a missing one costs nothing it had before.
 *
 * Pure. The library is a parameter, so no client bundle grows by importing this file.
 */

/** One function of the library, as `scripts/standard-library/build.mjs` writes it. */
export interface StandardFunction {
  id: string;
  /** The business area, `order-to-cash`. */
  area: string;
  /** The need in the words of a department. */
  task: string;
  /** What the standard function does, in one or two sentences. */
  does: string;
  /** Its usual English name. */
  name: string;
  /** Where it is reached or set. */
  where: string;
  editions: 'private' | 'public' | 'both' | 'unclear';
  /** What custom programs often do beyond it. */
  gaps: string[];
  /** What the customer answers in the own system or workshop. */
  check: string[];
  /** Where it is known from: open data of SAP (with a link) or the structure of the standard. */
  sources: Array<{ label: string; ref: string; url: string | null }>;
  /** Signs with their weight, 1 (weak) to 9 (tells almost everything). */
  signs: { words: SignList; tables: SignList; fields: SignList; functions: SignList; transactions: SignList };
}

/** `[sign, weight]`. */
export type SignList = ReadonlyArray<readonly [string, number]>;

/** Where a text of the program stands; a title says more about the task than a comment further down. */
export type TextPlace = 'title' | 'name' | 'message' | 'comment' | 'step';

export interface StandardFacts {
  texts: Array<{ text: string; line: number; place: TextPlace }>;
  tables: Array<{ name: string; line: number; access: 'read' | 'write' }>;
  /** `TABLE-FIELD`. */
  fields: Array<{ name: string; line: number }>;
  functions: Array<{ name: string; line: number }>;
  transactions: Array<{ name: string; line: number; called: boolean }>;
}

export type MatchStrength = 'strong' | 'likely';

export interface StandardSign {
  kind: 'words' | 'table' | 'field' | 'function' | 'transaction';
  /** The sign as the program writes it. */
  text: string;
  /** Up to three lines, ascending. */
  lines: number[];
}

export interface StandardMatch {
  id: string;
  area: string;
  task: string;
  name: string;
  does: string;
  where: string;
  editions: StandardFunction['editions'];
  strength: MatchStrength;
  /** The sentence for a reader. */
  sentence: string;
  signs: StandardSign[];
  check: string[];
  gaps: string[];
  sources: StandardFunction['sources'];
}

/** The small typed answer a screen and the delivery package show. */
export interface StandardAnswer {
  outcome: 'known' | 'none';
  /** One sentence, always shown. */
  sentence: string;
  matches: StandardMatch[];
  /** How many functions the library holds, so "none" can be read for what it is. */
  librarySize: number;
}

/** What the answer rests on, shown next to it. */
export const STANDARD_ANSWER_LIMIT =
  'Read from the code only. Whether the standard function fits, is licensed and is set up in your system has to be checked by you.';

export const STANDARD_NONE_SENTENCE =
  'No SAP standard function in our library matches this program well enough to name it. That does not mean that SAP has none.';

/** The most functions named for one program. */
export const MAX_STANDARD_MATCHES = 3;

/* ------------------------------------------------------------------ facts */

const COMMENTED_CODE = /^\s*(?:SELECT|IF|ENDIF|ELSE|ELSEIF|LOOP|READ|MODIFY|UPDATE|INSERT|DELETE|CALL|PERFORM|DATA|CLEAR|MOVE|APPEND|WRITE|CHECK|EXIT|CASE|WHEN|AND|OR|WHERE|FROM|INTO|TABLES|INCLUDE)\b.*(?:[.,=]|\bFROM\b|\bINTO\b)\s*$/i;
/** The head of a source: its first comments that are not entries of a change log, near its first line. */
const HEAD_COMMENTS = 8;
const HEAD_LAST_LINE = 40;
const CHANGE_LOG = /\b(?:19|20)\d{2}\b|\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b|\b(?:chang|modif|ge(?:ä|ae)ndert|transport|ticket|author|autor)/i;

const NOT_DONE = /^(?:no|not|never|kein\w*|nicht|ohne|without)\b|\b(?:haben|has|have|hat)\s+(?:keine?n?|no)\b/i;
/** The interface the function builder writes above a module: names, no words of the author. */
const INTERFACE_LINE = /^(?:(?:value|reference)\(|(?:IMPORTING|EXPORTING|CHANGING|TABLES|EXCEPTIONS)\b|lokale schnittstelle|local interface|[A-Z][A-Z0-9_]+(?:\s+(?:STRUCTURE|TYPE|LIKE)\b.*)?$)/i;

function commentOf(raw: string): string | null {
  if (raw.startsWith('*')) return raw.slice(1);
  let quote: string | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === "'" || ch === '`') quote = ch;
    else if (ch === '"') return raw.slice(i + 1);
  }
  return null;
}

/**
 * The signs a program shows, read once: its own words with their place, and the tables, fields, calls and transactions a
 * run reaches. `steps` are the names the process map gives, where the caller has them.
 */
export function readStandardFacts(source: string, engineVersion: string | null | undefined, steps: ReadonlyArray<{ text: string; line: number }> = []): StandardFacts {
  const clean = sourceForEngine(source, engineVersion ?? null);
  const texts: StandardFacts['texts'] = steps.map((s) => ({ ...s, place: 'step' as const }));
  let head = 0;
  source.split(/\r?\n/).forEach((raw, i) => {
    const said = commentOf(raw)?.replace(/^[-*&=#|+\s"]+|[-*&=#|+\s]+$/g, '');
    if (!said || !/[A-Za-z]{3}/.test(said) || COMMENTED_CODE.test(said)) return;
    // "No checks for returns and credit memos" says what the program leaves out.
    if (NOT_DONE.test(said) || INTERFACE_LINE.test(said)) return;
    const inHead = head < HEAD_COMMENTS && i < HEAD_LAST_LINE && !CHANGE_LOG.test(said);
    if (inHead) head += 1;
    texts.push({ text: said, line: i + 1, place: inHead ? 'title' : 'comment' });
  });

  const fields: StandardFacts['fields'] = [];
  const statements = readStatements(clean);
  const tableReport = tablesOfRun(source, engineVersion);
  const tablesAt = new Map<number, Set<string>>();
  const tables: StandardFacts['tables'] = [];
  for (const d of tableReport.dependencies) {
    if (d.possibleTargetOf || d.access === 'reference') continue;
    tables.push({ name: d.table.toUpperCase(), line: d.line, access: d.access === 'write' ? 'write' : 'read' });
    tablesAt.set(d.line, (tablesAt.get(d.line) ?? new Set()).add(d.table.toUpperCase()));
  }
  let named = false;
  for (const s of statements) {
    const text = s.text;
    const unit = /^(REPORT|PROGRAM|FUNCTION-POOL|FUNCTION|CLASS|FORM|METHOD|MODULE)\s+([\w/~]+)/i.exec(text);
    if (unit) {
      const first = !named && !/^(FORM|METHOD|MODULE)$/i.test(unit[1]);
      if (first) named = true;
      texts.push({ text: unit[2].replace(/[_/~]+/g, ' '), line: s.lineStart, place: first ? 'title' : 'name' });
    }
    for (const lit of text.matchAll(/'((?:[^']|'')*)'|`([^`]*)`|\|([^|]*)\|/g)) {
      const said = (lit[1] ?? lit[2] ?? lit[3] ?? '').trim();
      if (/[A-Za-zÄÖÜäöüß]{4}/.test(said) && !/^[A-Z0-9_/]+$/.test(said)) texts.push({ text: said, line: s.lineStart, place: 'message' });
    }
    const bare = text.replace(/'(?:[^']|'')*'/g, "''");
    for (const f of bare.matchAll(/([A-Za-z_<][\w>]*)-([A-Za-z]\w{2,})/g)) {
      const owner = f[1].toUpperCase().replace(/^<?(?:[GLWIES]?[STVWAEIC]{1,2}|WA|IS|I|E|X|Y)_/, '').replace(/>$/, '');
      fields.push({ name: `${owner}-${f[2].toUpperCase()}`, line: s.lineStart });
    }
    const here = tablesAt.get(s.lineStart);
    if (here && /^(SELECT|UPDATE|INSERT|MODIFY|DELETE|OPEN|WITH)\b/i.test(text)) {
      for (const w of new Set([...bare.matchAll(/\b([A-Za-z]\w{2,})\b/g)].map((m) => m[1].toUpperCase()))) {
        for (const t of here) if (t !== w) fields.push({ name: `${t}-${w}`, line: s.lineStart });
      }
    }
  }

  const calls = callsOfRun(source, engineVersion);
  const functions = calls.functionModules.filter((f) => f.name && !f.dynamic).map((f) => ({ name: f.name!.toUpperCase(), line: f.lineStart }));
  const transactions: StandardFacts['transactions'] = calls.transactions.filter((t) => t.code && !t.dynamic).map((t) => ({ name: t.code!.toUpperCase(), line: t.lineStart, called: true }));
  // A transaction the author names: "instead of MRBR, because ...".
  for (const t of texts) {
    if (t.place !== 'title' && t.place !== 'comment') continue;
    for (const m of t.text.matchAll(/(?<![\w/])([A-Z]{1,4}\d{0,3}[A-Z]{0,2}\d?[A-Z]?)(?![\w/])/g)) if (/\d/.test(m[1]) || m[1].length === 4) transactions.push({ name: m[1], line: t.line, called: false });
  }
  return { texts, tables, fields, functions, transactions };
}

/* ------------------------------------------------------------------ words */

const FOLD: Readonly<Record<string, string>> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', é: 'e', è: 'e', à: 'a', ç: 'c' };

/** Lower case, umlauts written out, everything else a blank. */
export function wordsOf(text: string): string[] {
  return text.toLowerCase().replace(/[äöüßéèàç]/g, (c) => FOLD[c]).split(/[^a-z0-9]+/).filter(Boolean);
}

/** The part of a word its endings leave: `invoices` and `invoice`, `Mahnungen` and `Mahnung`. */
function stem(word: string): string {
  if (word.length < 6) return word;
  return word.replace(/(?:ungen|ung)$/, 'ung').replace(/(?:ies|y)$/, '').replace(/(?:ens|en|es|er|em|ing|ed|e|s|n)$/, '');
}

interface PreparedText {
  words: string[];
  line: number;
  place: TextPlace;
}

/** A text that says a sign, with the words of the program that say it. */
type Said = PreparedText & { by: string[] };

/**
 * Finds the texts that say a sign. A word of the program is a word of the sign when both have the same stem; a long
 * German word may also stand inside a compound (`Mahnlauf` in `Kundenmahnlauf`). Several words have to stand near each
 * other. Every word of the program is compared once.
 */
function reader(texts: readonly PreparedText[]): (wanted: readonly string[]) => Said[] {
  const textsOf = new Map<string, Set<number>>();
  texts.forEach((t, i) => t.words.forEach((w) => textsOf.set(w, (textsOf.get(w) ?? new Set()).add(i))));
  const byStem = new Map<string, string[]>();
  for (const w of textsOf.keys()) byStem.set(stem(w), [...(byStem.get(stem(w)) ?? []), w]);
  const long = [...textsOf.keys()].filter((w) => w.length > 7);
  const known = new Map<string, Set<string>>();
  const saidAs = (wanted: string): Set<string> => {
    const held = known.get(wanted);
    if (held) return held;
    const w = stem(wanted);
    const found = new Set<string>();
    if (wanted.length < 5) for (const s of [wanted, `${wanted}s`]) { if (textsOf.has(s)) found.add(s); }
    else for (const s of byStem.get(w) ?? []) found.add(s);
    if (wanted.length >= 7) for (const s of long) if (s.length > wanted.length && s.includes(w)) found.add(s);
    known.set(wanted, found);
    return found;
  };
  return (wanted) => {
    const forms = wanted.map(saidAs);
    if (forms.some((f) => !f.size)) return [];
    const candidates = new Set([...forms[0]].flatMap((w) => [...textsOf.get(w)!]));
    return [...candidates].sort((a, b) => a - b).map((i) => texts[i]).flatMap((t) => {
      const near = (i: number) => t.words.slice(i, i + (wanted.length === 1 ? 1 : wanted.length + 2));
      const at = t.words.findIndex((w, i) => forms.some((f) => f.has(w)) && forms.every((f) => near(i).some((x) => f.has(x))));
      return at < 0 ? [] : [{ ...t, by: near(at).filter((w) => forms.some((f) => f.has(w))) }];
    });
  };
}

/* ---------------------------------------------------------------- scoring */

const PLACE: Readonly<Record<TextPlace, number>> = { title: 1, step: 0.7, name: 0.6, message: 0.5, comment: 0.45 };

export interface ScoredFunction {
  entry: StandardFunction;
  words: number;
  objects: number;
  score: number;
  /** Different words of the program in its head that say the task. */
  inTitle: number;
  signs: Array<StandardSign & { value: number }>;
}

/** Best first, then the rest at falling value: ten weak signs do not make a strong one. */
function gathered(values: number[]): number {
  return values.sort((a, b) => b - a).slice(0, 4).reduce((sum, v, i) => sum + v / (i + 1), 0);
}

/** Every function of the library with the signs the program shows for it, best first. */
export function scoreStandardFunctions(facts: StandardFacts, library: readonly StandardFunction[]): ScoredFunction[] {
  const texts: PreparedText[] = facts.texts.map((t) => ({ line: t.line, place: t.place, words: wordsOf(t.text) }));
  const said = reader(texts);
  const indexOf = <T extends { name: string; line: number }>(items: readonly T[]) => {
    const map = new Map<string, T[]>();
    for (const i of items) map.set(i.name, [...(map.get(i.name) ?? []), i]);
    return map;
  };
  const tables = indexOf(facts.tables);
  const fields = indexOf(facts.fields);
  const byField = indexOf(facts.fields.map((f) => ({ ...f, name: f.name.slice(f.name.indexOf('-') + 1) })));
  const functions = indexOf(facts.functions);
  // `ME59` and `ME59N` are the same task in its old and its new screen.
  const code = (c: string) => c.replace(/(\d)N$/, '$1');
  const transactions = indexOf(facts.transactions.map((t) => ({ ...t, name: code(t.name) })));
  const linesOf = (items: ReadonlyArray<{ line: number }>) => [...new Set(items.map((i) => i.line))].sort((a, b) => a - b).slice(0, 3);

  const out: ScoredFunction[] = [];
  for (const entry of library) {
    const signs: ScoredFunction['signs'] = [];
    // One word of the program counts once, for the sign it says best: "tariff" is no second sign after "tariff number".
    const spoken = entry.signs.words.flatMap(([phrase, weight]) => {
      const hits = said(wordsOf(phrase));
      if (!hits.length) return [];
      const best = Math.max(...hits.map((h) => PLACE[h.place])) + (hits.length > 2 ? 0.15 : 0);
      return [{ phrase, hits, value: weight * best, tells: weight >= 6 }];
    }).sort((x, y) => y.value - x.value);
    const used = new Set<string>();
    let inTitle = 0;
    for (const s of spoken) {
      const fresh = s.hits.filter((h) => h.by.some((w) => !used.has(stem(w).slice(0, 7))));
      if (!fresh.length) continue;
      const inHead = fresh.filter((h) => h.place === 'title');
      if (s.tells && inHead.length) inTitle += new Set(inHead[0].by.map(stem)).size;
      for (const h of s.hits) for (const w of h.by) used.add(stem(w).slice(0, 7));
      signs.push({ kind: 'words', text: s.phrase, lines: linesOf(s.hits), value: s.value });
    }
    for (const [name, weight] of entry.signs.tables) {
      const hits = tables.get(name);
      if (hits) signs.push({ kind: 'table', text: name, lines: linesOf(hits), value: weight * (hits.some((h) => h.access === 'write') ? 1 : 0.8) });
    }
    for (const [name, weight] of entry.signs.fields) {
      const exact = fields.get(name);
      const hits = exact ?? byField.get(name.slice(name.indexOf('-') + 1));
      if (hits) signs.push({ kind: 'field', text: name, lines: linesOf(hits), value: weight * (exact ? 1 : 0.5) });
    }
    for (const [name, weight] of entry.signs.functions) {
      const hits = functions.get(name);
      if (hits) signs.push({ kind: 'function', text: name, lines: linesOf(hits), value: weight });
    }
    for (const [name, weight] of entry.signs.transactions) {
      const hits = transactions.get(code(name));
      if (hits) signs.push({ kind: 'transaction', text: name, lines: linesOf(hits), value: weight * (hits.some((h) => h.called) ? 1 : 0.8) });
    }
    if (!signs.length) continue;
    const words = gathered(signs.filter((s) => s.kind === 'words').map((s) => s.value));
    const objects = gathered(signs.filter((s) => s.kind !== 'words').map((s) => s.value));
    out.push({ entry, words, objects, score: words + objects, inTitle, signs: signs.sort((a, b) => b.value - a.value) });
  }
  return out.sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
}

/* ----------------------------------------------------------------- answer */

/** Why a function is shown, or null: two kinds of signs that agree, or two different words of its head. */
function strengthOf(s: ScoredFunction): MatchStrength | null {
  if (s.inTitle > 0 && s.objects >= 7 && s.score >= 17) return 'strong';
  if (s.inTitle > 0 && s.objects >= 4 && s.score >= 12) return 'likely';
  if (s.inTitle > 1 && s.words >= 11) return 'likely';
  if (s.words >= 3 && s.objects >= 14 && s.score >= 19) return 'likely';
  return null;
}

/** The answer for one program: at most {@link MAX_STANDARD_MATCHES} functions, or openly none. */
export function matchStandard(facts: StandardFacts, library: readonly StandardFunction[]): StandardAnswer {
  const scored = scoreStandardFunctions(facts, library);
  const matches: StandardMatch[] = [];
  const said = new Set<string>();
  let top = 0;
  for (const s of scored) {
    if (matches.length === MAX_STANDARD_MATCHES) break;
    const strength = strengthOf(s);
    if (!strength) continue;
    top ||= s.score;
    if (s.score < top * 0.65) break;
    // A second function for the same words is a neighbour of the first, not another task.
    const words = s.signs.filter((g) => g.kind === 'words').map((g) => g.text);
    if (matches.length && !words.some((w) => !said.has(w))) continue;
    words.forEach((w) => said.add(w));
    const { id, area, task, name, does, where, editions, check, gaps, sources } = s.entry;
    matches.push({
      id, area, task, name, does, where, editions, strength, check, gaps, sources,
      sentence: `SAP has a standard function for this: ${name}. Whether it fits you has to be checked.`,
      signs: s.signs.slice(0, 5).map(({ kind, text, lines }) => ({ kind, text, lines })),
    });
  }
  return {
    outcome: matches.length ? 'known' : 'none',
    sentence: matches.length
      ? `SAP has ${matches.length === 1 ? 'a standard function' : `${matches.length} standard functions`} for what this program does. Whether ${matches.length === 1 ? 'it fits' : 'they fit'} you has to be checked.`
      : STANDARD_NONE_SENTENCE,
    matches,
    librarySize: library.length,
  };
}
