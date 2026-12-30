import {
  businessTableTerm, humaniseField, messageWordsAt, ruleConditionText, stepWords, UNKNOWN_STEP, unknownTableWords, type PlainContext,
} from './plain-language';
import { authorizationWords, limitWords, readableDate, reportWords, valueWords, variableWordsOrUnknown } from '../business-language/context-words';
import { isEnglish, isThing, libraryFieldTerm, libraryTableTerm, pluralPhrase, singularPhrase, UNKNOWN_FLAG, UNKNOWN_VALUE, wordsOfVariable } from '../business-language/resolver';
import { ENGINE_READS_390_FROM } from './engine-reads-390-gate';

/**
 * The business statements in business words (engine 3.9.0, `engineReads390Apply`; ADR-151).
 *
 * `business-statement.ts` builds every sentence from the code and puts names where the dictionary of 2.x had no word.
 * This pass replaces those names, and only them: which statement is made, its order, its anchors and its id stay as
 * they were built, and the literal texts of the program stay in quotes, word for word. A name nothing explains is said
 * as not explained; the line anchor leads to it.
 */

/** A name as the sentences write it: `gs_item-rate`, `lif_x~run`, `/ABC/TAB`. */
const ID = String.raw`(?:\/\w+\/)?\w+(?:(?:->|=>|-|~)\w+)*`;

const lc = (text: string): string => (/^(?:[A-Z0-9]{2,}s?|IDocs?|BAdI)\b|^[A-Z][-/]/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
const uc = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** The words of a step in the middle of a sentence. */
const step = (words: string): string => {
  if (words === UNKNOWN_STEP) return 'a step the code does not describe';
  const unnamed = /^Run (a company-specific step|a standard SAP step|a step chosen at runtime)$/.exec(words);
  return unnamed ? unnamed[1] : `the step "${words}"`;
};

/** A list of names "A, B and C", each worded, without saying one twice. */
function eachName(list: string, word: (name: string) => string): string {
  const names = list.split(/,\s*|\s+and\s+/).map((n) => n.trim()).filter(Boolean);
  return joined([...new Set(names.map(word))]);
}

const joined = (parts: string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);

/** What follows a literal without adding to it: the next addition of the statement or its next parameter. */
const NO_OPERAND = /^,?\s*(?:(?:TYPE|DISPLAY|INTO|RAISING|WITH|SEPARATED|COLOR|UNDER|NO-GAP|NO-ZERO|CENTERED|LEFT-JUSTIFIED|RIGHT-JUSTIFIED|HOTSPOT|INTENSIFIED|INVERSE|QUICKINFO|AS|TO|IN|AND|OR|THEN|ELSE|IS|ID|FIELD|EXCEPTIONS|EXPORTING|IMPORTING|TABLES|CHANGING)\b|\w[\w-]*\s*=)/i;

class StatementWords {
  /** Every name of the source that no English sentence contains by itself. */
  private readonly names: Set<string>;
  /** The literals of the source, as written: `'U100'` is a value even where a routine is called the same. */
  private readonly literals: Set<string>;
  /** The literals a value follows in their statement: `MESSAGE w004 WITH 'No exchange rate for' iv_waers`. */
  private readonly continued: Set<string>;

  constructor(private readonly ctx: PlainContext, source: string) {
    const names = new Set<string>();
    const code = source.toLowerCase().replace(/^\*.*$/gm, '').replace(/'[^'\n]*'|`[^`\n]*`/g, ' ').replace(/"[^\n]*/g, '').replace(/<(?=\w)|(?<=\w)>(?!=)/g, '');
    for (const m of code.matchAll(/(?:\/\w+\/)?[a-z_]\w*(?:(?:->|=>|-|~)[a-z_]\w*)*/g)) {
      if (/[_~>/-]|\d/.test(m[0]) || (m[0].length > 3 && !isEnglish(m[0]) && (libraryFieldTerm(m[0]) || libraryTableTerm(m[0])))) names.add(m[0]);
    }
    for (const name of [...(ctx.words?.types.keys() ?? []), ...(ctx.words?.sources.keys() ?? [])]) names.add(name);
    this.names = names;
    this.literals = new Set([...source.matchAll(/'([^'\n]*)'|`([^`\n]*)`/g)].map((m) => m[1] ?? m[2]));
    const uses = ctx.statements.flatMap((s) => [...s.text.matchAll(/(?:'([^']*)'|`([^`]*)`)(?=(.*))/g)]
      .map((m) => ({ text: m[1] ?? m[2], goesOn: (/^WRITE\b/i.test(s.text) ? /^\s*(?:&&|,?\s*[\w<@|])/ : /^\s*(?:&&|[\w<@|])/).test(m[3]) && !NO_OPERAND.test(m[3]) })));
    // A text the source also writes as a complete one is never shown as cut off.
    const complete = new Set(uses.filter((u) => !u.goesOn).map((u) => u.text));
    this.continued = new Set(uses.filter((u) => u.goesOn && !complete.has(u.text)).map((u) => u.text));
  }

  private isTable(name: string): boolean {
    return businessTableTerm(name, { engineVersion: ENGINE_READS_390_FROM }) !== null;
  }

  /** "the difference", "an unexplained value". */
  private noun(name: string): string {
    if (/^sy-datum$/i.test(name)) return 'today';
    if (/^sy-dbcnt$/i.test(name)) return 'the number of rows processed';
    if (/^sy-uname$/i.test(name)) return 'the user';
    // A constant asked for itself (`c_active = 'X'`) is what it is called, not its value.
    const constant = this.ctx.words && this.ctx.constants.has(name.toLowerCase());
    const held = this.ctx.constants.get(name.toLowerCase()) ?? '';
    // A limit is said with what it is: "the tolerance (EUR 100.00)".
    if (constant && this.ctx.words && /^-?\d+[.,]\d+$|^\d{1,5}$/.test(held) && !/^0\d/.test(held)) {
      const limit = limitWords(name, held, this.ctx.words);
      if (limit.name && isThing(limit.name)) return `the ${lc(limit.name)} (${limit.value})`;
    }
    const words = constant ? variableWordsOrUnknown(name, this.ctx.words as NonNullable<PlainContext['words']>) : humaniseField(name, this.ctx);
    if (words === UNKNOWN_VALUE || words === UNKNOWN_FLAG || /^Unexplained/.test(words)) return `an ${lc(words)}`;
    if (/^\d|^[A-Z0-9]{1,4}$/.test(words)) return words;
    // One word of a name that is no thing by itself ("new", "explode") is quoted, so the sentence stays readable.
    if (/^no /i.test(words)) return `the indicator "${lc(words)}"`;
    if (/^[A-Za-z]+$/.test(words) && !isThing(words) && !this.isKnown(name)) {
      return `the ${this.ctx.words?.flags.has(name.toLowerCase()) ? 'indicator' : 'value'} "${lc(words)}"`;
    }
    return `the ${lc(words)}`;
  }

  private isKnown(name: string): boolean {
    const last = name.toLowerCase().split(/->|=>|-|~/).pop() ?? name;
    return libraryFieldTerm(last) !== undefined || libraryFieldTerm(last.replace(/^[a-z]{1,2}_/, '')) !== undefined;
  }

  /** A value beside its field: a constant and a code by what they mean. */
  private value(field: string, value: string): string {
    const bare = value.trim();
    if (!bare) return 'empty';
    const constant = this.ctx.constants.get(bare.toLowerCase());
    const literal = constant ?? bare;
    if (constant === undefined && !this.literals.has(bare) && this.isName(bare)) return this.noun(bare);
    const parts = field.toLowerCase().split('-');
    // A text of the program stays a text, in quotes; a code is read by its field.
    if (/^\s*[\w~]+ (?:IN|EQ|NE|LIKE|BETWEEN|=)\s|~\w+ AS /i.test(literal)) return 'a condition built in the code';
    if (/ |[a-z]{3}/.test(literal)) return `"${literal}"`;
    if (/^[A-Z]\w*_\w+$/.test(literal)) {
      // A state of the program's own in English (`SECONDARY_LOCK`): its words as they stand, never turned round.
      const state = literal.toLowerCase().split('_').filter(Boolean);
      if (!/^[ZY]_?/.test(literal) && state.every((w) => /^\d+$/.test(w) || isEnglish(w))) return `"${uc(state.join(' '))}"`;
      const words = /^[ZY]_?/.test(literal) ? reportWords(literal, this.ctx.words) : wordsOfVariable(literal);
      return words ? `"${words}"` : 'a technical name';
    }
    const said = valueWords(parts[parts.length - 1].replace(/^[a-z]{1,2}_/, ''), literal, parts.length > 1 ? parts[0] : null);
    return said && !said.toLowerCase().includes(literal.toLowerCase()) ? `${literal} (${said})` : said ?? readableDate(literal);
  }

  private isName(token: string): boolean {
    return /^(?:sy|syst)-\w+$/i.test(token) || this.names.has(token.toLowerCase());
  }

  private tables(name: string): string {
    const term = businessTableTerm(name, { engineVersion: ENGINE_READS_390_FROM });
    if (term) return lc(term.plural);
    return unknownTableWords(name);
  }

  /** The entries of an internal table: "open items", or null when its name says nothing. */
  private entries(name: string): string | null {
    const base = name.toLowerCase().split('-')[0];
    const source = this.ctx.words?.sources.get(base) ?? (this.isTable(base) ? base : null);
    const item = wordsOfVariable(base, 'item');
    if (item && !/^(?:table|list|data|result|output|record|line|value|item list|tab|entry|item|raw|next|new|old|out|in|all|temporary|help|work)s?$/i.test(item)) return lc(pluralPhrase(singularPhrase(item)));
    return source && this.isTable(source) ? this.tables(source) : null;
  }

  private rows(name: string): string {
    return this.entries(name) ?? 'entries';
  }

  private routine(name: string): string {
    return step(stepWords(name, this.ctx));
  }

  /** A called name: a function module by what it does, anything else by its name. */
  private called(name: string): string {
    if (/^factory$/i.test(name)) return 'the preparation of the result list';
    const isFunction = /^[A-Z0-9_/]+$/.test(name) && !this.ctx.words?.types.has(name.toLowerCase());
    return step(stepWords(name, this.ctx, isFunction ? 'function' : 'routine'));
  }

  private transaction(code: string): string {
    const words = stepWords(code, this.ctx, 'transaction');
    return words === 'another transaction' ? words : `the transaction "${words}"`;
  }

  private condition(condition: string, line: number | undefined): string | null {
    const { full } = ruleConditionText(condition, this.ctx, line);
    return full ? lc(full) : null;
  }

  /** `sy-subrc` is said by the statement that set it. */
  private result(operator: string, value: string, line: number | undefined): string {
    const said = this.condition(`sy-subrc ${operator} ${value}`, line);
    if (said && !/result|return code|zero|previous step/i.test(said)) return `the result is "${said}"`;
    const succeeded = (operator === '=') === (value === '0');
    return value === '0' ? `the step before it ${succeeded ? 'succeeded' : 'did not succeed'}` : `the step before it ${operator === '=' ? 'reports' : 'does not report'} result ${value}`;
  }

  private authorization(name: string): string {
    const words = authorizationWords(name.toUpperCase());
    // A name of the customer's own range is theirs; any other is one of SAP's this library has no word for.
    return words ? lc(words) : /^[ZY]/i.test(name) ? 'a company-specific object' : 'a further SAP authorization object';
  }

  /** What a routine or method does, as `business-statement.ts` lists it: "reads A and B, calls C and commits with D". */
  private effects(text: string): string {
    const out: Array<{ verb: string; names: string[] }> = [];
    for (const piece of text.split(/, | and /)) {
      const m = /^(changes|creates records in|deletes from|writes to|reads|calls transaction|calls|commits with|raises the event|outputs|shows)\s+(.+)$/.exec(piece);
      if (m) out.push({ verb: m[1], names: [m[2]] });
      else if (out.length) out[out.length - 1].names.push(piece);
      else out.push({ verb: '', names: [piece] });
    }
    const said = out.map(({ verb, names }) => {
      const list = names.join(', ').replace(/ \(in the update task\)/g, '');
      if (verb === 'commits with') return 'saves the changes';
      if (verb === 'calls transaction') return `starts ${this.transaction(names[0])}`;
      if (verb === 'calls') return `runs ${eachName(list, (n) => this.called(n))}`;
      if (verb === 'raises the event') return 'reports an event';
      if (verb === 'outputs') return `shows ${list}`;
      return `${verb} ${eachName(list, (n) => (/^[A-Z0-9_/]{3,}$/.test(n) ? this.tables(n) : n))}`.trim();
    });
    return joined([...new Set(said)]);
  }

  /** One sentence. `line`: the line its condition stands on. */
  sentence(core: string, line: number | undefined): string {
    // The program's own texts stay word for word: taken out first, put back last.
    const kept: string[] = [];
    const keep = (text: string): string => `\u0001${kept.push(text) - 1}\u0001`;
    const said = (words: string): string => keep(words);
    const re = (pattern: string, flags = 'g'): RegExp => new RegExp(pattern.replace(/ID/g, ID), flags);
    const lineOf = (offset: number, all: string): number | undefined => {
      // "Only when A (L12) and B (L20): …" names the line of each outer condition.
      const own = /^Only when\b/.test(all) && offset < all.indexOf('): ') ? /\(L(\d+)\)/.exec(all.slice(offset)) : null;
      return own ? Number(own[1]) : line;
    };
    let text = core
      .replace(/the condition "(.+?)" (holds|does not hold)(?= \(L|[,;:.]| and | or | are | is |$)/g, (_, condition: string, holds: string, offset: number, all: string) => {
        const said = this.condition(condition, lineOf(offset, all));
        const met = holds === 'holds' ? 'is met' : 'is not met';
        return said ? `the rule ${keep(`"${said}"`)} ${met}` : `a rule the engine could not put into words ${met}`;
      })
      .replace(/the return code \(sy-subrc\) is (not )?([\w-]+)/g, (_, not: string | undefined, value: string, offset: number, all: string) => keep(this.result(not ? '<>' : '=', value, lineOf(offset, all))))
      .replace(re(String.raw`\bthe field ('[^']*') is (not )?(ID)`), (_, value: string, not: string | undefined, name: string) => `the field ${name} is ${not ?? ''}${value.slice(1, -1) || 'empty'}`)
      .replace(/^With (?:a )?return code (other than )?([\w-]+)(?=,)/, (_, not: string | undefined, value: string) => `If ${keep(this.result(not ? '<>' : '=', value, line))}`)
      .replace(/"[^"]*"/g, (quoted) => keep(quoted));

    text = text
      // `gv_date+4(4)`: a part of the field.
      .replace(re(String.raw`\b([Tt])he field (ID)\+\d+\(\d+\)?`), (_, t: string, name: string) => `${t === 'T' ? 'A' : 'a'} part of the field ${name}`)
      .replace(re(String.raw`\b(ID)\+\d+\(\d+\)?`), '$1')
      .replace(/^The text (.+) is output\.$/, (_, words: string) => `The text ${said(`"${words}"`)} is shown.`)
      .replace(/^([^".\u0001]+?)\s*:\s* is output\.$/, (_, words: string) => `The text ${said(`"${words}"`)} is shown.`)
      .replace(/^COMMIT WORK persists the change\b/, 'The changes are saved')
      .replace(/^ROLLBACK WORK discards the changes not yet committed\b/, 'The changes not yet saved are undone')
      .replace(/\bthe Native SQL statement\b/g, 'the direct database access')
      .replace(/\b(The|a) message of type X\b(?: (?!is\b)\S+)? is output/g, (_, t: string) => `${t === 'The' ? 'A' : 'a'} message is shown`)
      .replace(/\bthe (?:field |value )?returned by the (?:function module|method)\b/g, 'the value the called step returns')
      .replace(/^COMMIT WORK triggers the update task.*$/, 'Saving the changes starts the steps registered before.')
      .replace(/^A Native SQL block is executed\b/, 'The database is accessed directly')
      .replace(/^The local structure contains the components of the (?:structure|type) (\S+) \(a component include\)/, (_, type: string) => {
        const term = businessTableTerm(type, { engineVersion: ENGINE_READS_390_FROM });
        return `The work area holds every column of ${term ? `the ${lc(term.singular)}` : 'another structure'}`;
      })
      .replace(/ via batch input(?: in (?:the )?mode (?:from )?\S+?)?(?: and updated (?:synchronously|asynchronously|locally))?(?=[ .;,])/g, ' by simulated entry')
      .replace(/(\bthe [\w /-]+ of the [\w /-]+) \([A-Z0-9_]+-[A-Z0-9_]+\)/g, '$1')
      .replace(/^The local child class inherits from the class .*$/, 'A class of the program builds on another class.')
      .replace(/^The report needs the include .*$/, 'The report uses a further part of the source.')
      .replace(/^A field named only at runtime is bound to .*$/, 'A field chosen only at runtime is used.')
      .replace(re(String.raw`^(The local structure|The result) contains (.+)\.$`), (_, what: string, list: string) => `${what.replace('local structure', 'work area')} contains ${said(this.fields(list))}.`)
      .replace(re(String.raw`^[Rr]ecords from (ID) AS \w+ (.*?\bJOIN .*?)(?= with the entered | for the entries |(?: are)? selected|$)`), (_, first: string, joins: string) => said(uc(eachName([first, ...[...joins.matchAll(/\bJOIN ([\w/]+)/gi)].map((m) => m[1])].join(', '), (n) => this.tables(n)))))
      .replace(re(String.raw`^[Rr]ecords from (ID)\b`), (_, name: string) => said(uc(this.tables(name))))
      .replace(re(String.raw`\bthe entered (ID)\b`), (all, name: string) => (this.isName(name) ? `the entered ${said(this.noun(name).replace(/^(?:the|an?) /, ''))}` : all))
      // Messages: the program's own words when the line holds them, never the number.
      .replace(/\bThe ((?:error|warning|information|status|success|termination|exit) message|warning|information|message)(?: (?!is\b)\S+)? is output/g, (_, noun: string) => {
        const words = messageWordsAt(this.ctx, line)[0];
        return `The ${noun}${words ? ` ${keep(`"${words}"`)}` : ''} is shown`;
      })
      .replace(/\bmessage is output\b/g, 'message is shown')
      .replace(re(String.raw`\bThe message text(?: \S+)? is placed in ID; nothing is displayed`), 'A message is prepared; nothing is shown')
      .replace(re(String.raw`\bthe message text is placed in ID`), 'a message is prepared')
      .replace(re(String.raw`\b([Tt])he exception (ID) is raised(?:; the message(?: (?!appears)\S+)? appears only if the caller does not handle the exception)?`), (_, t: string, name: string) => `${t}he step ends with the error ${said(`"${lc(humaniseField(name, this.ctx))}"`)}`)
      // What runs.
      .replace(re(String.raw`; its result is placed in ID`), '')
      .replace(re(String.raw`; it ([^.]+)`), (_, list: string) => `; it ${said(this.effects(list))}`)
      .replace(re(String.raw`\bThe (?:external )?subroutines ([\w/~, ]+?) are called one after another`), (_, list: string) => `One after another, ${said(eachName(list, (n) => this.routine(n)))} run`)
      .replace(/ run, each without parameters/g, ' run')
      .replace(re(String.raw`\b[Tt]he (?:external )?(?:subroutine|method|dialog module|BAdI method) (ID)(?: of ID)? is called`), (_, name: string) => `${said(this.routine(name))} runs`)
      .replace(re(String.raw`\bThe (?:return value|result) of (?:the method )?(ID)(?: of ID)? is placed in ID`), (_, name: string) => `${said(this.called(name))} returns its result`)
      .replace(re(String.raw`\bExactly the function module (ID) assigned before in line (\d+) is called`), (_, name: string, at: string) => `${said(this.called(name))} runs, as chosen in line ${at}`)
      .replace(re(String.raw`\bThe call target is the immutable constant (ID)`), (_, name: string) => `${said(this.called(name))} runs`)
      .replace(re(String.raw`\b[Tt]he function module (ID) is called`), (_, name: string) => `${said(this.called(name))} runs`)
      .replace(re(String.raw`\bThe function module (ID) is registered for the update task`), (_, name: string) => `${said(this.called(name))} runs when the data is saved`)
      .replace(re(String.raw`\bThe function module (ID) is started asynchronously in a separate task`), (_, name: string) => `${said(this.called(name))} runs in parallel`)
      .replace(re(String.raw`\bThe function module (ID) is registered in a background unit and runs( in another system)? after the next COMMIT WORK`), (_, name: string, remote = '') => `${said(this.called(name))} runs in the background${remote} once the data is saved`)
      .replace(re(String.raw`\b(ID) is called in a remote system via (?:the destination(?: from)? )?(\S+?)(?=[.;,])`), (_, name: string) => `${said(this.called(name))} runs in another system`)
      .replace(re(String.raw`\bThe code passes .+? to (ID) and takes its output into ID`), (_, name: string) => `${said(this.called(name))} runs`)
      .replace(re(String.raw`\bThe (?:child )?program (ID) is started`), (_, name: string) => `${said(this.report(name))} is started`)
      .replace(re(String.raw`\bThe program (ID) is scheduled as a step of the background job \S+`), (_, name: string) => `${said(this.report(name))} is scheduled in the background`)
      .replace(re(String.raw`\b[Tt]ransaction (ID) (is triggered|is called|is started|reports an error|runs without errors)`), (_, code: string, what: string) => `${said(this.transaction(code))} ${what.replace('is triggered', 'runs').replace('is called', 'runs')}`)
      .replace(re(String.raw`\bThe kernel call \S+ is executed`), 'A technical SAP call runs')
      .replace(re(String.raw`\bthe lock via ID (cannot be obtained|is set)`), (_, what: string) => (what === 'is set' ? 'the lock is set' : 'the lock cannot be obtained'))
      .replace(re(String.raw`\bthe call of (ID) (fails|succeeds)`), (_, name: string, what: string) => `${said(this.called(name))} ${what}`)
      .replace(re(String.raw`\b[Tt]he authorization for (ID)`), (_, name: string) => `the authorization ${said(`"${this.authorization(name)}"`)}`)
      .replace(re(String.raw`\b([Ww]ith|[Ww]ithout) authorization for (ID)`), (_, w: string, name: string) => `${w} the authorization ${said(`"${this.authorization(name)}"`)}`)
      .replace(re(String.raw`\b(?:the (?:subroutine|method|function module|dialog module) )(ID) is exited at this point`), (_, name: string) => `${said(this.called(name))} ends here`)
      .replace(/\bthe event block [A-Z][A-Z0-9 _-]* is exited at this point/g, 'this part of the program ends here')
      .replace(re(String.raw`\bThe method (ID) returns the value ([^.]*)`), (_, name: string, value: string) => `${said(this.routine(name))} returns ${this.value(name, value)}`)
      .replace(re(String.raw`(^|[,;:] |\band |\botherwise )(ID) is called\b`), (all, before: string, name: string) => (/^(?:it|step)$/i.test(name) ? all : `${before}${said(this.called(name))} runs`))
      .replace(/\bCOMMIT WORK is executed\b/g, 'the changes are saved')
      .replace(/\bROLLBACK WORK is executed\b/g, 'the changes are undone')
      // Lists of entries.
      .replace(re(String.raw`\bEvery row from (ID) is processed one by one`), (_, name: string) => `Every ${said(singularPhrase(this.rows(name)).replace(/^entries$/, 'entry'))} is processed one by one`)
      .replace(/\bEvery row is processed one by one\b/g, 'Every entry is processed one by one')
      .replace(re(String.raw`\bThe rows from (ID)\b`), (_, name: string) => `The ${said(this.rows(name))}`)
      .replace(re(String.raw`\b[Ii]f table (ID) is empty`), (_, name: string) => `If there are no ${said(this.rows(name))}`)
      .replace(re(String.raw`\b[Ii]f table (ID) contains rows`), (_, name: string) => `If there are ${said(this.rows(name))}`)
      .replace(re(String.raw`\bA row is added to (ID)`), (_, name: string) => (this.entries(name) ? `An entry is added to the ${said(this.rows(name))}` : 'An entry is added to a list'))
      .replace(re(String.raw`\bA matching row is searched for in the table (ID)`), (_, name: string) => `A matching entry is looked up in the ${said(this.rows(name))}`)
      .replace(re(String.raw`\ba matching row exists in (ID)`), (_, name: string) => `there is a matching entry in the ${said(this.rows(name))}`)
      .replace(re(String.raw`\bfor the entries from (ID)`), (_, name: string) => `for the ${said(this.rows(name))}`)
      .replace(re(String.raw`\b[Tt]he internal table (ID)`), (_, name: string) => `the ${said(this.rows(name))}`)
      .replace(re(String.raw`\b(record|records|A row|row) (from|in) (ID)\b`), (all, what: string, prep: string, name: string) => (this.isTable(name) || /^[A-Z0-9_/]{3,}$/.test(name) ? `${what} ${prep} the ${said(this.tables(name))}`.replace('the company', 'company').replace('the further', 'further') : all))
      .replace(/\b([Aa]) row\b/g, '$1n entry')
      .replace(/\brow\b/g, 'entry').replace(/\brows\b/g, 'entries')
      .replace(/\bthe loop pass is skipped\b/g, 'the entry is skipped')
      .replace(/\bThe loop pass continues only if\b/g, 'The entry is processed further only if')
      .replace(/, and the loop continues(?: with the next pass)?/g, '')
      .replace(/\bthe loop is exited\b/g, 'no further entries are processed')
      .replace(/\bthe block is exited\b/g, said('the step ends here'))
      // A text of the program written to the list, in a sentence of its own or in a branch.
      .replace(/(^|, | and )((?!The |A |An |the |a |an |it )[^,"\u0001.;]*?[A-Za-z]{2}[^,"\u0001.;]*?)\s*:?\s* is output\b/g, (all, before: string, words: string) => (this.isName(words) ? all : `${before}${said(`"${words}"`)} is shown`))
      .replace(/,\s*[;|.:/-]+(?=,| and )/g, '')
      .replace(/\b(is|are) output\b/g, '$1 shown')
      .replace(/\bis set to ((?!the |an? )[^"\u0001,;]+?)(?=[,;]|\.?$| and (?:the|an?|it|no further|processing)\b| and \u0001)/g, (_, value: string) => `${value === 'X' ? 'is set' : `is set to ${said(this.value('', value))}`}`)
      // Fields and their values.
      .replace(re(String.raw`\bset the field (ID) to (\S+?)(?=[,;.]|$| and )`), (_, name: string, value: string) => `set ${said(this.noun(name))} to ${said(this.value(name, value))}`)
      .replace(re(String.raw`\b([Tt])he field (ID) is set to (X)?(?=[.,;]|$| and )`), (_, t: string, name: string, x: string | undefined) => `${said(this.at(t, this.noun(name)))} is ${x ? 'set' : 'cleared'}`)
      .replace(re(String.raw`\b([Tt])he field (ID) is set to (.+?)(?=[,;] |\.$|\. |$| and )`), (_, t: string, name: string, value: string) => `${said(this.at(t, this.noun(name)))} is set to ${said(this.value(name, value))}`)
      .replace(re(String.raw`\b([Tt])he field (ID) is (not |less than |greater than |at least |at most )?(?!set\b|empty\b|initial\b|not\b|none\b|neither\b|in\b|read\b|changed\b|output\b|placed\b|cleared\b|passed\b|converted\b)(\S+?)(?=[,;:]|\.?$|\. | and | or | \()`),
        (_, t: string, name: string, op: string | undefined, value: string) => {
          const flag = (!op || op === 'not ') && (this.ctx.constants.get(value.toLowerCase()) ?? value) === 'X';
          return `${said(this.at(t, this.noun(name)))} is ${op ?? ''}${flag ? 'set' : said(this.value(name, value))}`;
        })
      .replace(re(String.raw`\b([Tt])he fields? (ID)`), (all, t: string, name: string) => (this.isName(name) || /^[A-Z0-9_]+$/i.test(name) ? said(this.at(t, this.noun(name))) : all))
      .replace(re(String.raw`\bis (not )?in the selection (ID)`), (_, not: string | undefined, name: string) => `is ${not ?? ''}among the entered values for ${said(this.noun(name))}`)
      .replace(re(String.raw`\bThe content of (ID) is converted to (?:upper|lower) case`), (_, name: string) => `${said(uc(this.noun(name)))} is brought into one spelling`)
      .replace(re(String.raw`\bThe GUI status \S+ is set`), 'The buttons of the screen are set')
      .replace(re(String.raw`\b(?:The )?user parameter \S+`), 'the user\'s default value')
      // Whatever name is left.
      .replace(re(String.raw`(?<![\w"/-])(the )?(ID)(?![\w-])`), (all, the: string | undefined, name: string) => {
        if (/^\d/.test(name)) return all;
        if (!this.isName(name)) return all;
        if (this.isTable(name) && !this.ctx.words?.types.has(name.toLowerCase())) return said(`${the ?? ''}${this.tables(name)}`);
        const constant = this.ctx.constants.get(name.toLowerCase());
        if (constant !== undefined) return said(readableDate(constant, this.ctx.types.get(name.toLowerCase())) || 'empty');
        return said(this.noun(name));
      });

    for (let i = kept.length; i >= 0 && text.includes('\u0001'); i -= 1) text = text.replace(/\u0001(\d+)\u0001/g, (_, at: string) => kept[Number(at)]);
    // Two things of the same name compared with each other: say that there are two.
    text = text
      .replace(/\b(the [\w /()-]+?) is not \1(?=[,;:.]| and | or | \()/gi, (_, a: string) => `${a} differs from the other ${a.slice(4)}`)
      .replace(/\b(the [\w /()-]+?) is \1(?=[,;:.]| and | or | \()/gi, (_, a: string) => `${a} is the same as the other ${a.slice(4)}`)
      // A text that goes on with a value it does not hold. One the source writes exactly so, with nothing behind, is whole.
      .replace(/"([^"]*\b(?:than|is|of|for|from|with|at|von|bis|für|mit|ist))"/g, (all, words: string) => (this.literals.has(words) && !this.continued.has(words) ? all : `"${words} …"`))
      .replace(/\breturn code\b/g, 'result');
    return uc(text.replace(/\b([Tt]he) the\b/g, '$1').replace(/\bIf\s+and\b/g, 'If').replace(/\s+([.,;])/g, '$1').replace(/ {2,}/g, ' ').trim())
      .replace(/([.;] )([a-z])/g, (all, stop: string, first: string) => (stop === '. ' ? stop + first.toUpperCase() : all));
  }

  private at(t: string, words: string): string {
    return t === 'T' ? uc(words) : words;
  }

  /** The fields a structure or a result holds. */
  private fields(list: string): string {
    return eachName(list, (name) => {
      const total = /^(SUM|MAX|MIN|AVG|COUNT)\(/i.exec(name)?.[1]?.toUpperCase();
      if (total) return { SUM: 'a total', MAX: 'the highest value', MIN: 'the lowest value', AVG: 'an average', COUNT: 'a number of entries' }[total] ?? name;
      const bare = name.replace(/^the /, '');
      return this.isName(bare) || /^[A-Z0-9_]+$/.test(bare) || (/^[a-z]\w+$/.test(bare) && !isEnglish(bare)) ? this.noun(bare) : name;
    });
  }

  private report(name: string): string {
    const words = reportWords(name, this.ctx.words);
    return words ? `the report "${words}"` : 'another program';
  }
}

/** The sentences of one program in business words; call only with a context of an engine from 3.9.0 (`ctx.words`). */
export function statementWords(ctx: PlainContext, source: string): (core: string, line: number | undefined) => string {
  const words = new StatementWords(ctx, source);
  return (core, line) => words.sentence(core, line);
}
