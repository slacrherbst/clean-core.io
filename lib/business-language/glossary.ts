import { FIELD_TERMS_EN } from '../abap/plain-glossary';
import { asciiGerman } from '../abap/german-terms';
import { GLOSSARY_ROWS } from './glossary.data';
import { GLOSSARY_PUBLIC_ROWS } from './glossary-public.data';
import type { ProcessAreaId } from './objects';
import { parseRows } from './rows';
import { ENGLISH_NAME_WORDS, ENGLISH_VERBS } from './words';

/**
 * The business glossary: one entry per business term, with everything that leads to it — the other English names people
 * use for it, the German words and abbreviations of customer code (`BANF`, `Einkaufswagen`), its process area and the
 * SAP tables that hold it. Read from engine 3.9.1 (`engineReads391Apply`).
 *
 * One place per term: a German business noun belongs here and nowhere else. The older lists stay beside it for what
 * they are — `german-terms.ts` the German grammar and everyday words, `words.ts` the shortened stems, `objects.ts` the
 * words for a table — and an older engine reads only those. Where one of them already has a word, it is read first and
 * says the same (held by `tests/engine-391-language.spec.ts`).
 *
 * Two files, one entry per term: `glossary.data.ts` is written by hand and wins, `glossary-public.data.ts` holds the terms
 * and word pairs of public sources (THIRD-PARTY-NOTICES.md), imported by script and reviewed.
 *
 * The browser words the map itself and loads this file, so it holds only what a label needs; kind, synonyms and the
 * lookup by any name are in `glossary-full.ts`, which no client component may import (held by the same test).
 */
export type GlossaryArea = ProcessAreaId | 'sourcing' | 'transport' | 'service' | 'tax' | 'foreign-trade' | 'retail' | 'utilities' | 'public-sector';

export interface GlossaryEntry {
  term: string;
  plural: string;
  area: GlossaryArea;
  /** German words and abbreviations, as a reader writes them. */
  german: string[];
  /** Those of `german` with a second meaning: read only in a program of the same area. */
  ambiguous: string[];
}

const AREAS: Readonly<Record<string, GlossaryArea>> = Object.freeze({
  o2c: 'order-to-cash', p2p: 'purchase-to-pay', r2r: 'record-to-report', pp: 'plan-to-produce', hr: 'hire-to-retire', wm: 'warehouse',
  pm: 'maintenance', qm: 'quality', ps: 'project', aa: 'asset', tr: 'treasury', md: 'master-data', x: 'cross',
  src: 'sourcing', tm: 'transport', cs: 'service', tax: 'tax', ft: 'foreign-trade', rt: 'retail', ut: 'utilities', ps1: 'public-sector',
});

/** The area a program shows (`areas.ts` knows eleven) for an area only the glossary tells apart. */
const NEAREST: Partial<Record<GlossaryArea, ProcessAreaId>> = { sourcing: 'purchase-to-pay', transport: 'order-to-cash', service: 'maintenance', retail: 'order-to-cash', tax: 'record-to-report', 'foreign-trade': 'order-to-cash' };

export const cells = (cell: string | undefined): string[] => (cell ?? '').split(';').map((c) => c.trim()).filter(Boolean);

const regularPlural = (term: string): string => (/(?:s|x|ch|sh)$/.test(term) ? `${term}es` : /[^aeiou]y$/.test(term) ? `${term.slice(0, -1)}ies` : `${term}s`);

let entries: readonly GlossaryEntry[] | null = null;

/** Every entry, in the order of the data. */
export function glossaryEntries(): readonly GlossaryEntry[] {
  if (entries) return entries;
  const collected = parseRows(GLOSSARY_PUBLIC_ROWS);
  /** German words the public sources add to a term of our own. */
  const added = new Map<string, string[]>();
  for (const row of collected) if (row[0].startsWith('+')) added.set(row[0].slice(1), [...(added.get(row[0].slice(1)) ?? []), ...cells(row[3])]);
  const own = parseRows(GLOSSARY_ROWS).map(([term, plural, area, , , german]) => [term, plural, area, german]);
  entries = [...own, ...collected.filter((row) => !row[0].startsWith('+'))].map(([term, plural, area, german]) => {
    const words = [...cells(german), ...(added.get(term) ?? [])];
    return {
      term, plural: plural === '=' ? term : plural || regularPlural(term), area: AREAS[area],
      german: words.map((w) => w.replace(/^~/, '')), ambiguous: words.filter((w) => w.startsWith('~')).map((w) => w.slice(1)),
    };
  });
  return entries;
}

interface Index { german: Map<string, GermanHit>; ambiguous: Map<string, GlossaryEntry[]>; words: Set<string> }
export interface GermanHit { entry: GlossaryEntry; german: string }

export const glossaryKey = (word: string): string => asciiGerman(word).replace(/[^a-z0-9]/g, '');

let index: Index | null = null;

function indexed(): Index {
  if (index) return index;
  const next: Index = { german: new Map(), ambiguous: new Map(), words: new Set() };
  for (const entry of glossaryEntries()) {
    for (const word of `${entry.term} ${entry.plural}`.toLowerCase().match(/[a-z]{4,}/g) ?? []) next.words.add(word);
    for (const word of entry.german) {
      const k = glossaryKey(word);
      // A German word that is an English word as well (`bonus`, `rate`) or a field of SAP says nothing by itself.
      if (/\s/.test(word) || ENGLISH_NAME_WORDS.has(k) || ENGLISH_VERBS.has(k) || Object.prototype.hasOwnProperty.call(FIELD_TERMS_EN, k)) continue;
      if (entry.ambiguous.includes(word)) next.ambiguous.set(k, [...(next.ambiguous.get(k) ?? []), entry]);
      else if (!next.german.has(k)) next.german.set(k, { entry, german: word });
    }
  }
  index = next;
  return next;
}

export interface GermanTerm { singular: string; plural: string; german: string; many: boolean }

/** A German business noun as one part of a name, also in its plural: `banf`, `einkaufswagen`, `lohnarten`. */
export function glossaryGerman(word: string): GermanTerm | null {
  const { german } = indexed();
  const k = glossaryKey(word);
  const say = (hit: GermanHit, many: boolean): GermanTerm => ({ singular: hit.entry.term, plural: hit.entry.plural, german: many ? word : hit.german, many });
  const exact = german.get(k);
  if (exact) return say(exact, false);
  for (const ending of ['en', 'n', 'e', 's', 'er']) {
    const hit = k.length > ending.length + 4 && k.endsWith(ending) ? german.get(k.slice(0, -ending.length)) : undefined;
    // "Bestellung", "Bestellungen"; the genitive "Auftrags" is no plural.
    if (hit) return say(hit, ending !== 's');
  }
  return null;
}

/** The glossary as one program reads it; `reads392`: with the vocabulary of engine 3.9.2 behind it. */
export type GermanReader = ((word: string) => GermanTerm | null) & { readonly reads392?: boolean };

/** `glossaryGerman` for a program of a known process area: a word with two meanings is read where one of them is at home. */
export function glossaryGermanIn(area: ProcessAreaId | null | undefined, reads392 = false): GermanReader {
  if (reads392) return Object.assign((word: string) => glossaryGermanIn(area)(word), { reads392 });
  if (!area) return glossaryGerman;
  return (word) => {
    const known = glossaryGerman(word);
    if (known) return known;
    const here = (indexed().ambiguous.get(glossaryKey(word)) ?? []).filter((e) => (NEAREST[e.area] ?? e.area) === area);
    return here.length === 1 ? { singular: here[0].term, plural: here[0].plural, german: word.toUpperCase(), many: false } : null;
  };
}

/** The English words of the terms themselves. */
export function glossaryWords(): ReadonlySet<string> {
  return indexed().words;
}
