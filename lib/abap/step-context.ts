/**
 * What a step or a decision is about (engine 3.9.2), where its own name says only how it is worked out: "Days below 31?"
 * asks for a number, the message behind it ("Sperrfrist Handel 31 Tage") says why. The addition stands in parentheses:
 * "Days below 31 (waiting period trade 31 days)?".
 *
 * It is taken from the program and nowhere else, best first: a text the program gives for the branch, then the author's
 * comment at the statement. Without either the name stays as it is.
 *
 * Pure, no imports but types: `plain-language.ts` finds the texts in English and sets the label.
 */
export interface ContextStatement { line: number; endLine: number; text: string }

const OPENS = /^(?:IF|CASE|TRY|LOOP|DO|WHILE)\b/i;
const CLOSES = /^END(?:IF|CASE|TRY|LOOP|DO|WHILE)\b/i;

/** Words of a name that say how something is counted, compared or handled, not what it is about. */
const GENERIC = new Set((
  'a an the of to in on at by for from with and or not no is are be set more most than least other others all any each one two new old last first next same '
  + 'above below between equal equals differs differ found given missing selected reached applies which case rule met condition conditions compared value values '
  + 'count counter number total totals sum limit limits maximum minimum difference absolute rest percentage percent ratio rate score result results type types kind '
  + 'indicator flag mark marked code key text texts name line lines entry entries record records row rows list lists table tables data field fields item items header headers '
  + 'field unexplained previous current day days week weeks month months year years hour hours minute minutes second seconds time times date dates today zero error errors '
  + 'message messages successful failed step way level class group status state user mode action start end begin ends early stop stops check checks read reads get gets '
  + 'show shows print prints save saves create creates update updates add adds put write writes open close send mail e-mail fill clear run runs process handle log '
  + 'done processed and calculate determine collect build load prepare further company-specific describe does describes sap settings result columns column page heading '
  + 'x yes true false ok reason free full empty half factor base gap note remark simulation test file files pc server output input screen command info create log'
).split(' '));

const wordsOf = (text: string): string[] => text.toLowerCase().replace(/[^a-zäöüß0-9/-]+/g, ' ').trim().split(' ').filter(Boolean);
/** The words that carry the business meaning of a name. */
export const contentWords = (text: string): string[] => wordsOf(text).filter((w) => !/^[\d.,/-]+$/.test(w) && w.length > 1 && !GENERIC.has(w));

/** Does a name say nothing of what it is about? */
export const isWeakName = (name: string): boolean => contentWords(name.replace(/\([^()]*\)/g, ' ')).length === 0;

/** A field that holds a text for a person. */
const TEXT_FIELD = /(?:^|[-_])(?:text|txt|message|msg|meldung|grund|reason|hinweis|bemerkung|note|remark|fehler|error|errtext|begruendung|info|kommentar|comment)\w*$/i;
/** A sentence and not a code: at least two words, or one long one that is no constant. */
const isSentence = (literal: string): boolean => /[A-Za-zÄÖÜäöüß]{3,}\s+\S*[A-Za-zÄÖÜäöüß]{2,}/.test(literal);

/**
 * The texts a program gives directly in the first arm of a branch — its message, the reason it sets, what it hands to a
 * routine that notes it. Only what stands in the arm itself: a nested branch has its own reason. A text shown in a list
 * is no reason and is not read.
 */
export function textsOfArm(statements: readonly ContextStatement[], branch: number): string[] {
  const out: string[] = [];
  let depth = 0;
  for (let i = branch + 1; i < statements.length && i <= branch + 12; i++) {
    const text = statements[i].text;
    if (depth === 0 && (/^(?:ELSE|ELSEIF|WHEN|CATCH)\b/i.test(text) || CLOSES.test(text))) break;
    if (CLOSES.test(text)) { depth -= 1; continue; }
    if (OPENS.test(text)) { depth += 1; continue; }
    if (depth > 0) continue;
    const set = /^([\w<>/]+(?:-[\w/]+)?)\s*=\s*('(?:[^']|'')*'|`[^`]*`|\|[^{}|]*\|)$/i.exec(text);
    if (set) {
      const literal = set[2].slice(1, -1).replace(/''/g, "'");
      if (isSentence(literal) || (TEXT_FIELD.test(set[1]) && /[a-zäöüß]{4,}/.test(literal))) out.push(literal);
      continue;
    }
    if (/^MESSAGE\b/i.test(text)) {
      const whole = /^MESSAGE\s+('(?:[^']|'')*'|`[^`]*`)/i.exec(text)?.[1];
      const literal = whole ?? /\bWITH\s+('(?:[^']|'')*'|`[^`]*`)/i.exec(text)?.[1];
      // One word of a message put together from pieces ('Land' … 'steht unter Embargo') is not its reason.
      if (literal && (whole || isSentence(literal))) out.push(literal.slice(1, -1).replace(/''/g, "'"));
      continue;
    }
    // A routine or a method that is handed a sentence notes it; a list output and a database change do not.
    if (/^(?:PERFORM|CALL\s+METHOD)\b|^[\w<>~]+(?:->|=>)[\w~]+\(|^[\w~]+\(/i.test(text)) {
      for (const m of text.matchAll(/'((?:[^']|'')*)'|`([^`]*)`/g)) {
        const literal = (m[1] ?? m[2] ?? '').replace(/''/g, "'");
        if (isSentence(literal)) out.push(literal);
      }
    }
  }
  return out;
}

/**
 * Is the comment right above a line a heading of a whole section ("*--- 1. Embargo ---")? It names everything that
 * follows and not the one statement below it.
 */
export function underHeading(lines: readonly string[], line: number): boolean {
  if (/(?:^|\s)"/.test((lines[line - 1] ?? '').replace(/'(?:[^']|'')*'/g, ''))) return false;
  for (let i = line - 2; i >= 0 && /^\*|^\s*"/.test(lines[i]); i--) if (/[-=*#_]{3,}/.test(lines[i])) return true;
  return false;
}

/** The author's comment without the number he gave it: "3. Feiertag" → "Feiertag". */
export const withoutNumbering = (comment: string): string => comment.replace(/^(?:\(?\d+[a-z]?[.):]|[-–•*]+)\s*/i, '').trim();

/** The addition as it may stand behind a name, or null: short, about something, not said already. */
export function additionFor(name: string, phrase: string | null | undefined, room: number): string | null {
  const said = (phrase ?? '').replace(/\s+/g, ' ').trim().replace(/[.:;,!?]+$/, '');
  if (!said || said.length > room || /[()…?]|unexplained|does not describe/i.test(said) || said.split(' ').length > 8) return null;
  // A phrase that ends in the air was cut out of a longer sentence.
  if (/(?:^| )(?:not|of|to|than|the|a|an|and|or|with|for|from|by|in|is|are|per)$/i.test(said)) return null;
  const about = contentWords(said);
  const known = new Set(wordsOf(name));
  return about.length && about.some((w) => !known.has(w) && !known.has(w.replace(/s$/, '')) && !known.has(`${w}s`)) ? said : null;
}

/** A name with its addition: before the question mark of a decision. */
export const withAddition = (name: string, addition: string): string =>
  name.endsWith('?') ? `${name.slice(0, -1)} (${addition})?` : `${name} (${addition})`;
