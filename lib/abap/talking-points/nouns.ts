/**
 * The grammar of the words the points are built from. A field name gives a word such as "expiry date", "hours",
 * "frozen" or "valid from"; a sentence needs to know whether that is a thing, several things, or no noun at all.
 * One place for all points, so that no sentence has to care. Pure: no imports.
 */

/** Words that only describe another word. */
const DESCRIBES = new Set((
  'absent active actual adjacent allowed bad best big binding blocked brief broken bulky correct daily dead dirty done dry due duplicate empty excess expired external extra fair false final free fresh frozen full general global '
  + 'good green gross half heavy hidden high hourly inactive inbound initial inner internal joint large late legacy legal local long lost low lower main manual monthly multiple negative net normal obligatory open optional outbound outer over '
  + 'overdue own partial positive private public raw ready real red regional separate serial short similar single slow small sold special specific standard stolen superior top trailing true under unknown upcoming upper urgent valid '
  + 'weak weekly withdrawn wrong yearly yellow young leading starting between immediately again back out off new old next previous current last first other only current planned built paid held kept sent set shown taken'
).split(' '));
/** Things a program does, left over from the name of a switch or a routine. */
const DEED = new Set('assign append appending alter assigning activate calculate changing choose clear compare comparing decide define delete deleting determine exclude expand explode expect exporting find get importing include initialize invalidate keep leave modify multiply normalise perform prepare publish raising re-map read reject remember replace returning save select send simulate submit subtract transporting translate valuate write'.split(' '));
/** Ends in a sound of a describing word and is a thing all the same. */
const THING = /^(?:bed|deed|feed|need|seed|shed|speed|(?:\w*)table|payables?|receivables?|variable|cable|traffic|logic|topic|metric|fabric|graphic|characteristic|archive|drive|incentive|objective|initiative|executive|representative|alternative|additive|motive|relative|assembly|supply|family|reply|anomaly|fly)$/;
const AFTER = /(?: (?:from|to|on|in|by|at|of|for|per|with|a|x))+$/;
const NOT_SEVERAL = /(?:^|[ -])(?:gas|bias|canvas|atlas|series|lens|always|less)$/i;
/** Named without an article and without a plural: "data", "overtime". */
const AMOUNTLESS = /(?:^|[ -])(?:data|information|equipment|stock|inventory|freight|cash|money|overtime|turnover|revenue|interest|fuel|diesel|heat|pay|litigation|maintenance|postage|scrap|waste|consumption|labour|labor|staff|personnel|insurance|support|feedback|evidence|progress|goodwill|safety|quality|master|assignment of cost)$/i;

const describes = (x: string): boolean => !THING.test(x) && (DESCRIBES.has(x) || DEED.has(x) || /(?:[^e]ed|able|ible|ous|ful|ive|ly)$/.test(x));

/**
 * The word as a noun, or null where it is none: "expiry date", "postal code from" → "postal code",
 * "payment planned" → "planned payment", "frozen" → null.
 */
export function nounOf(said: string): string | null {
  if (/^valid from$/i.test(said)) return 'start date';
  if (/^valid (?:to|until)$/i.test(said)) return 'end date';
  if (/^(?:from|to|per|by|at|on|in|of|for|with|without) /i.test(said)) return null;
  const text = said.replace(AFTER, '');
  const words = text.split(' ');
  const last = words[words.length - 1].toLowerCase();
  if (/\)$/.test(last) || !describes(last)) return text;
  const before = words.slice(0, -1).join(' ');
  return before && /(?:[^e]ed|sold|sent|paid)$/.test(last) && !THING.test(last) && words.slice(0, -1).every((x) => !describes(x.toLowerCase())) ? `${last} ${before}` : null;
}

/** "hours", "payment terms". */
export const several = (noun: string): boolean => /(?:[^sui]s|ies)$/.test(noun) && !NOT_SEVERAL.test(noun);
/** Nouns that take no article: several things, or something nobody counts. */
export const bare = (noun: string): boolean => several(noun) || AMOUNTLESS.test(noun);

/** Is the word spoken with a vowel first: "an hour", "an SAP document", "a unit", "a European"? */
export function vowelFirst(word: string): boolean {
  if (/^IDoc/.test(word)) return true;
  if (/^[A-Z]{2,}s?\b/.test(word) && !/[AEIOU]/.test(word.slice(1, 3))) return /^[AEFHILMNORSX]/.test(word);
  return /^(?:[aeiou]|hour|honest|heir|SAP\b)/i.test(word) && !/^(?:uni(?![nm])|us(?:e|a|u)|util|eu|one\b|once\b|ubiq)/i.test(word);
}

/** "a price", "an hour", "hours", "data". */
export const some = (noun: string): string => (bare(noun) ? noun : `${vowelFirst(noun) ? 'an' : 'a'} ${noun}`);

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inWords = (n: number): string => NUMBERS[n] ?? String(n);
