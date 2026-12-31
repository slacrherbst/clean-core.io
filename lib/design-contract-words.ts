/**
 * The architecture contract and the router write for a record: long sentences, dashes between clauses. On the Design
 * page they are read in a table cell. The words stay the engine's; only the punctuation is calmed and the first
 * sentences are taken. The full text stands in the contract's fold. Pure.
 */
import { showAmounts } from './format';
import { sapNamesForDisplay } from './sap-naming';

/** The engine's text without dashes between clauses and without "(s)" plurals, its amounts as every page shows them. */
export function calmText(text: string | null | undefined): string {
  return showAmounts(sapNamesForDisplay(text ?? ''))
    .replace(/\s*—\s*/g, ', ')
    .replace(/(\d+)\s+([\w-]+(?: [\w-]+)?)\(s\)/g, (_, n: string, w: string) => (n === '1' ? `${n} ${w}` : `${n} ${w}s`))
    .replace(/\(s\)/g, 's')
    .trim();
}

/** The first sentences up to about two lines, and whether something was left out. */
export function reasonParts(text: string, max = 190): { short: string; cut: boolean } {
  const calm = calmText(text);
  const sentences = calm.split(/(?<=\.)\s+(?=[A-Z(])/);
  let short = sentences[0] ?? calm;
  let taken = 1;
  for (const s of sentences.slice(1)) {
    if (short.length + s.length + 1 > max) break;
    short += ` ${s}`;
    taken += 1;
  }
  return { short, cut: taken < sentences.length };
}
