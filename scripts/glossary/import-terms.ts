/**
 * Writes `lib/business-language/glossary-public.data.ts` and `glossary-names.data.ts` from the collected terms (JSON Lines: term, plural, area, kind,
 * synonyms, german, ambiguous, ambiguousWords, sources):
 *
 *   npx tsx scripts/glossary/import-terms.ts <terms.jsonl>
 *
 * The words of the repository win: a term `glossary.data.ts` has keeps its row, and only German words nothing in the
 * repository reads yet are added to it. Left out are explanations, identifiers, names of several words in German, what
 * `NOT_IMPORTED` lists after review, and a word that would lead to two terms. A word with a second meaning, and every
 * abbreviation of up to three letters, is marked `~`: it is read only in a program of the same process area.
 */
import fs from 'node:fs';
import path from 'node:path';
import { asciiGerman, isListedGerman, translateGermanWords } from '../../lib/abap/german-terms';
import { FIELD_TERMS_EN } from '../../lib/abap/plain-glossary';
import { GLOSSARY_ROWS } from '../../lib/business-language/glossary.data';
import { parseRows } from '../../lib/business-language/rows';
import { ENGLISH_NAME_WORDS, ENGLISH_NAME_WORDS_391, ENGLISH_VERBS, NAME_STEMS, NAME_STEMS_391 } from '../../lib/business-language/words';
import { NOT_IMPORTED, PREFERRED } from './review';

interface Collected { term: string; plural: string; area: string; kind: string; synonyms: string[]; german: string[]; ambiguous?: boolean; ambiguousWords?: string[]; sources: string[] }

const AREA: Readonly<Record<string, string>> = {
  'order-to-cash': 'o2c', 'purchase-to-pay': 'p2p', 'record-to-report': 'r2r', 'plan-to-produce': 'pp', warehouse: 'wm', transport: 'tm',
  'hire-to-retire': 'hr', maintenance: 'pm', service: 'cs', quality: 'qm', project: 'ps', asset: 'aa', treasury: 'tr', tax: 'tax',
  'master-data': 'md', 'foreign-trade': 'ft', retail: 'rt', utilities: 'ut', 'public-sector': 'ps1', cross: 'x',
};
const KIND: Readonly<Record<string, string>> = { figure: 'measure', organisation: 'object' };

const key = (word: string) => asciiGerman(word).replace(/[^a-z0-9]/g, '');
const own = (map: object, k: string) => Object.prototype.hasOwnProperty.call(map, k);
const cells = (cell: string | undefined) => (cell ?? '').split(';').map((c) => c.trim()).filter(Boolean);
const clean = (word: string) => word.replace(/[|;~`\\]/g, ' ').replace(/\s+/g, ' ').trim();

const file = process.argv[2];
if (!file) throw new Error('usage: npx tsx scripts/glossary/import-terms.ts <terms.jsonl>');
const collected = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Collected);

/** Every name of the hand-written glossary, and the term it belongs to. */
const known = new Map<string, string>();
for (const [term, plural, , , synonyms, german] of parseRows(GLOSSARY_ROWS)) {
  for (const name of [term, plural, ...cells(synonyms), ...cells(german).map((g) => g.replace(/^~/, ''))]) if (name && name !== '=') known.set(key(name), term);
}
const said = (k: string): string => {
  const reading = translateGermanWords([k], 'field', { reads310: true });
  return reading && 'english' in reading ? reading.english.toLowerCase() : '';
};
/** Is a German word read already, by the older lists or because it is a word of names? */
const readElsewhere = (k: string, term: string, plural: string) => known.has(k) || own(NAME_STEMS, k) || own(NAME_STEMS_391, k) || own(FIELD_TERMS_EN, k)
  || ENGLISH_NAME_WORDS.has(k) || ENGLISH_NAME_WORDS_391.has(k) || ENGLISH_VERBS.has(k) || isListedGerman(k)
  // A compound of listed words that says the same already ("Kundenstatus").
  || [term, plural].includes(said(k));

const terms = collected.filter((c) => !NOT_IMPORTED.terms.has(c.term));
/** A German word that several collected terms claim leads nowhere, unless each claim is marked as one of several meanings. */
const claims = new Map<string, Set<string>>();
for (const c of terms) for (const g of c.german) claims.set(key(g), (claims.get(key(g)) ?? new Set()).add(c.term));

const rows: string[] = [];
/** Kind and other English names: no label needs them, so they stay out of the file the browser loads. */
const names: string[] = [];
let words = 0;
for (const c of terms) {
  const term = known.get(key(c.term)) ?? clean(c.term);
  const ambiguous = new Set((c.ambiguousWords ?? (c.ambiguous ? c.german : [])).map(key));
  const german = [...new Map(c.german.map(clean).map((g) => [key(g), g])).entries()].flatMap(([k, g]) => {
    if (k.length < 2 || /[\s.+/&()0-9]/.test(g) || NOT_IMPORTED.german.has(k) || readElsewhere(k, c.term, c.plural)) return [];
    const preferred = PREFERRED[k];
    if (preferred && preferred !== c.term) return [];
    const second = ambiguous.has(k) || k.length <= 3;
    if (!preferred && (claims.get(k)?.size ?? 0) > 1 && !second) return [];
    return [second ? `~${g}` : g];
  });
  words += german.length;
  const isKnown = known.has(key(c.term));
  if (isKnown && !german.length) continue;
  const synonyms = isKnown ? [] : c.synonyms.map(clean).filter((s) => !known.has(key(s)) && !collected.some((o) => key(o.term) === key(s)));
  const regular = /(?:s|x|ch|sh)$/.test(term) ? `${term}es` : /[^aeiou]y$/.test(term) ? `${term.slice(0, -1)}ies` : `${term}s`;
  const plural = isKnown || c.plural === regular ? '' : c.plural === c.term ? '=' : clean(c.plural);
  rows.push([isKnown ? `+${term}` : term, plural, AREA[c.area] ?? 'x', german.join('; ')].join('|'));
  if (!isKnown) names.push([term, KIND[c.kind] ?? c.kind, synonyms.join('; ')].join('|'));
}

/** Rows as the text of a template literal: nothing in them ends the literal or is evaluated. */
const literal = (lines: readonly string[]) => lines.join('\n').replace(/[\\`]|\$\{/g, '\\$&');
const write = (name: string, content: string) => fs.writeFileSync(path.join(process.cwd(), 'lib/business-language', name), content);
write('glossary-public.data.ts', `/**
 * Business terms from public sources, written by \`scripts/glossary/import-terms.ts\` — do not edit; what the review left
 * out stands in \`scripts/glossary/review.ts\`. One row per term: \`term | several | area | German words\`, marked as in
 * \`glossary.data.ts\`; a leading \`+\` adds German words to a term that stands there. Only terms and word pairs were
 * taken, no sentence; sources and licences: THIRD-PARTY-NOTICES.md.
 */
export const GLOSSARY_PUBLIC_ROWS = \`
${literal(rows)}
\`;
`);
write('glossary-names.data.ts', `/**
 * Kind and other English names of the terms in \`glossary-public.data.ts\`, written by the same script — do not edit.
 * One row per term: \`term | kind | other English names\`. Read by \`glossary-full.ts\` only; no label needs it.
 */
export const GLOSSARY_NAME_ROWS = \`
${literal(names)}
\`;
`);
console.log(`${collected.length} collected, ${rows.filter((r) => !r.startsWith('+')).length} new terms, ${rows.filter((r) => r.startsWith('+')).length} known terms with new words, ${words} German words`);
