import { cells, glossaryEntries, glossaryKey, type GlossaryEntry } from './glossary';
import { GLOSSARY_NAME_ROWS } from './glossary-names.data';
import { GLOSSARY_ROWS } from './glossary.data';
import { BUSINESS_OBJECTS, BUSINESS_OBJECTS_391 } from './objects';
import { parseRows } from './rows';

export type GlossaryKind = 'object' | 'document' | 'activity' | 'status' | 'role' | 'measure';

/** A glossary entry with all that is known about it. */
export interface FullGlossaryEntry extends GlossaryEntry {
  kind: GlossaryKind;
  /** Other English names of the same thing. */
  synonyms: string[];
  /** SAP tables that hold it: those `objects.ts` calls by this term. */
  tables: string[];
}

let entries: FullGlossaryEntry[] | null = null;
let names: Map<string, FullGlossaryEntry> | null = null;

/** The whole glossary, for a reader or a check. Server and tests only: a label needs no more than `glossary.ts`. */
export function fullGlossary(): readonly FullGlossaryEntry[] {
  if (entries) return entries;
  const said = new Map<string, [string, string]>();
  for (const [term, , , kind, synonyms] of parseRows(GLOSSARY_ROWS)) said.set(term, [kind, synonyms]);
  for (const [term, kind, synonyms] of parseRows(GLOSSARY_NAME_ROWS)) if (!said.has(term)) said.set(term, [kind, synonyms]);
  const tables = new Map<string, string[]>();
  for (const [table, object] of [...Object.entries(BUSINESS_OBJECTS), ...Object.entries(BUSINESS_OBJECTS_391)]) tables.set(object.singular, [...(tables.get(object.singular) ?? []), table]);
  entries = glossaryEntries().map((entry) => ({
    ...entry, kind: (said.get(entry.term)?.[0] ?? 'object') as GlossaryKind, synonyms: cells(said.get(entry.term)?.[1]), tables: tables.get(entry.term) ?? [],
  }));
  return entries;
}

/** The term a word, an abbreviation or a synonym leads to, in English or German: "Einkaufswagen" → shopping cart. */
export function glossaryEntryOf(name: string): FullGlossaryEntry | undefined {
  if (!names) {
    names = new Map();
    for (const entry of fullGlossary()) {
      for (const word of [entry.term, entry.plural, ...entry.synonyms, ...entry.german]) if (!names.has(glossaryKey(word))) names.set(glossaryKey(word), entry);
    }
  }
  return names.get(glossaryKey(name));
}
