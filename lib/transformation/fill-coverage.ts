/**
 * What a body leaves out of its ABAP (release 3.9.3).
 *
 * A generation reported "complete" while a body held two IFs and left out the calculation, the ASSERT and the call
 * before them. Now the engine reads from the original, per fill unit, the points a body has to carry - calculations,
 * values the program reads later, calls of its own routines, ASSERT, decisions, messages, changes of its tables, calls
 * named at run time - and compares them with the written body. What is neither there nor marked fails the unit: it goes
 * back with the lines named, and when it is still missing the package is partial and says which lines.
 *
 * It compares names and constructs, not meaning: a body that names everything can still be wrong. It is written to
 * accept another way of writing the same thing; the marker takes the rest:
 *
 *     " @cc-decision L120 <question>     for every point
 *     " @cc-omitted L120 <reason>        for a message, a decision, a value or a table change the target does not need
 *
 * Not compared: what the checklist (`unit-checklist.ts`), the frame or the engine's guards already carry, list and
 * screen output, and the lines of a rule the owner dropped.
 *
 * Pure: statements in, points and gaps out.
 */

import { readStatements, type AbapStatement } from '../abap/statement-reader';
import type { BlockStructure } from '../abap/block-structure';
import type { CheckCount, CheckFailure } from './orchestrator';
import type { ChecklistItem, OriginalPoint } from './types';

const LITERAL = /'(?:[^']|'')*'|`(?:[^`]|``)*`/g;
const TEMPLATE = /\|(?:[^|\\]|\\.)*\|/g;
const blank = (t: string) => t.replace(TEMPLATE, (m) => ` ${[...m.matchAll(/\{([^}]*)\}/g)].map((x) => x[1]).join(' ')} `).replace(LITERAL, "''");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const last = (n: string) => n.toLowerCase().replace(/\[\]?.*$/, '').split(/->|=>|-|~/).pop()!.replace(/[<>]/g, '');
const base = (n: string) => n.toLowerCase().replace(/^me->/, '').split(/->|=>|-|\[/)[0].replace(/[<>]/g, '');

const WORDS = new Set(
  'and or not eq ne gt ge lt le co cn ca na cs ns cp np in is initial bound assigned supplied between div mod if elseif else check while case when others then type ref to into from where value values cond switch new corresponding for let base of lines line table reduce init next until abs round floor ceil sign trunc frac conv exact cast xsdbool boolc boolx abap_true abap_false space strlen optional default using key index transporting no fields data final field-symbol loop at read modify insert append delete sort move with assigning reference result by ascending descending adjacent duplicates comparing initial occurs exporting importing changing receiving exceptions call method perform assert condition'.split(' '),
);
const NAMES = /(?<![\w'])(<?[a-z_][\w/]*>?(?:\[[^\]]*\])?(?:(?:->|=>|-|~)<?[\w/]+>?)*)(?!\w|\s*\()/gi;
/** The names a piece of code reads, by their last part; no key words, no system fields. */
function namesIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of blank(text).matchAll(NAMES)) {
    if (/^(?:sy|syst|screen)-/i.test(m[1]) || WORDS.has(m[1].toLowerCase()) || /^\d/.test(m[1])) continue;
    out.add(last(m[1]));
  }
  return [...out].filter((n) => n && !WORDS.has(n));
}
const literalsIn = (text: string) => [...new Set([...text.matchAll(LITERAL)].map((m) => m[0].slice(1, -1)).filter((l) => l.trim() !== ''))];

/** Structures of the dialog and of batch input: the target has none. */
const NOT_CARRIED_TARGET = /fcat|fieldcat|layout|variant|_alv|^bdc|bdcdata|^(?:program|dynpro|dynbegin|fnam|fval)$|^(?:screen|sy|syst)$|okcode|ok_code|ucomm|titlebar|pfstatus/i;
const OUTPUT = /^(?:WRITE|ULINE|SKIP|FORMAT|NEW-LINE|NEW-PAGE|POSITION|HIDE|TOP-OF-PAGE|END-OF-PAGE|SET|LEAVE|COMMIT|ROLLBACK|CLEAR|REFRESH|FREE|DATA|CONSTANTS|STATICS|TYPES|FIELD-SYMBOLS|FORM|ENDFORM|METHOD|ENDMETHOD|TRY|ENDTRY|CATCH|CLEANUP|ENDIF|ELSE|ENDLOOP|ENDCASE|ENDDO|ENDWHILE|ENDSELECT|EXIT|CONTINUE|RETURN|STOP|BREAK-POINT|INCLUDE|PARAMETERS|SELECT-OPTIONS|SELECTION-SCREEN|START-OF-SELECTION|INITIALIZATION|END-OF-SELECTION|AT|ENDAT|DO|LOOP|WHILE|UNASSIGN|DESCRIBE)$/i;
/** Any form of a calculation in the new code: one operand of several alone (`sum = price`) is no sum. */
const CALCULATES = /\s(?:[-+*/]|\*\*|DIV|MOD)\s|[-+*/]=|\b(?:sum|reduce|lines|collect|add|subtract|multiply|divide|cond|switch|abs|round|floor|ceil|nmin|nmax)\b/i;
const ARITHMETIC = /\s(?:[-+*/]|\*\*|DIV|MOD)\s/i;
/** How a body may write an operator of the original. A plus has too many forms (a sum, a text, REDUCE) to be asked for. */
const OPERATOR_FORMS = {
  '*': /(?<!\bselect)\s\*\s|\*=|\bmultiply\b/i,
  '/': /\s\/\s|\/=|\bdivide\b|\s(?:div|mod)\s|\bdivision\(/i,
  '-': /\s-\s|-=|\bsubtract\b|[\s(]-(?=[\w'(])/i,
} as const;
const operatorsOf = (value: string, statement?: string, sign?: string): Array<keyof typeof OPERATOR_FORMS> => [
  ...(/\s\*\s/.test(value) || sign === '*=' || /^MULTIPLY$/i.test(statement ?? '') ? ['*' as const] : []),
  ...(/\s\/\s/.test(value) || sign === '/=' || /^DIVIDE$/i.test(statement ?? '') ? ['/' as const] : []),
  ...(/\s-\s/.test(value) || sign === '-=' || /^SUBTRACT$/i.test(statement ?? '') ? ['-' as const] : []),
];
const DYNAMIC = /(?:->|=>)\s*\(|^CALL\s+METHOD\s+\(|^CALL\s+FUNCTION\s+[a-z_<]|^PERFORM\s+\(|^CREATE\s+OBJECT\s+\S+\s+TYPE\s+\(/i;

export interface PointsInput {
  /** The live statements of the unit, in order. */
  statements: readonly AbapStatement[];
  /** Every statement of the program, for "read later". */
  program: readonly AbapStatement[];
  blocks: BlockStructure;
  isLocal: (name: string, line: number) => boolean;
  /** Lines the checklist, the frame or a guard of the engine carries. */
  carried: (line: number) => boolean;
  checklist: readonly ChecklistItem[];
  /** The method a PERFORM or a call of an own method becomes, where it is a unit of its own. */
  methodOf: (routine: string) => string | readonly string[] | null;
  /** Calls through a reference whose class the source does not say. */
  unresolved: readonly number[];
}

/** The points of one unit a body has to carry. */
export function pointsOf(input: PointsInput): OriginalPoint[] {
  const { statements, program, blocks } = input;
  const out: OriginalPoint[] = [];
  const short = (t: string) => { const s = t.replace(/\s+/g, ' ').replace(/"/g, "'").trim(); return s.length > 90 ? `${s.slice(0, 87).trimEnd()}...` : s; };
  const add = (s: AbapStatement, p: Omit<OriginalPoint, 'line' | 'what'>) => out.push({ line: s.lineStart, what: short(s.text), ...p });
  const listed = new Set(input.checklist.map((i) => i.line));
  /** Where a name is read: any statement that names it other than as its target. */
  const readers = new Map<string, AbapStatement[]>();
  const readBy = (name: string): AbapStatement[] => {
    if (!readers.has(name)) {
      const re = new RegExp(`(?<![\\w/])<?${esc(name)}>?(?![\\w/])`, 'i');
      readers.set(name, program.filter((s) => {
        if (/^(?:DATA|TYPES|CONSTANTS|STATICS|FIELD-SYMBOLS|CLEAR|REFRESH|FREE)$/i.test(s.keyword)) return false;
        const t = blank(s.text);
        const target = /^(?:COMPUTE\s+)?[^\s=(]+\s*[-+*/]?=(?![=>])\s*/i.exec(t);
        return re.test(target ? t.slice(target[0].length) : t);
      }));
    }
    return readers.get(name)!;
  };
  const shownOnly = (name: string) => { const r = readBy(name); return r.length > 0 && r.every((s) => /^WRITE$/i.test(s.keyword)); };

  for (const s of statements) {
    // `DATA(x) = …` is the value of a local, not a declaration.
    const inline = /^(?:DATA|FINAL)\(\s*([\w/]+)\s*\)\s*=/i.exec(s.text);
    const text = inline ? s.text.replace(/^[A-Za-z]+\(\s*([\w/]+)\s*\)/, '$1') : s.text;
    const code = blank(text);
    if (DYNAMIC.test(code) && !listed.has(s.lineStart) && !input.carried(s.lineStart)) {
      add(s, { kind: 'dynamic', names: namesIn(code), literals: [] });
      continue;
    }
    if (input.unresolved.includes(s.lineStart)) {
      add(s, { kind: 'dispatch', names: [], literals: [] });
      continue;
    }
    if (!text.trim() || (OUTPUT.test(s.keyword) && !inline)) continue;
    if (/^ASSERT$/i.test(s.keyword)) {
      add(s, { kind: 'assert', names: namesIn(code.replace(/^ASSERT\s+(?:(?:ID|SUBKEY|FIELDS)\s+\S+\s+)*(?:CONDITION\s+)?/i, '')), literals: [] });
      continue;
    }
    if (input.carried(s.lineStart)) continue;
    // A call of a routine that is a method of its own.
    const performed = /^PERFORM\s+([\w/]+)(?!\s*\()/i.exec(text)?.[1];
    const called = [...(performed && !/\bIN\s+PROGRAM\b/i.test(code) ? [performed] : []), ...[...code.matchAll(/(?:->|=>|(?<![\w>~-]))([a-z_][\w/]*(?:~[\w/]+)?)\s*\(/gi)].map((m) => m[1])];
    for (const c of new Set(called)) {
      const method = listed.has(s.lineStart) ? null : input.methodOf(c);
      // Two classes may each have a method of that name: a call of either one carries the point.
      const methods = method === null ? [] : typeof method === 'string' ? [method] : method;
      if (methods.length > 0) add(s, { kind: 'call', names: [], literals: [], method: methods[0], ...(methods.length > 1 ? { methods } : {}) });
    }
    if (performed) continue;
    if (/^MESSAGE$/i.test(s.keyword)) {
      if (!/\bINTO\b/i.test(code)) add(s, { kind: 'message', names: [], literals: literalsIn(text).filter((l) => /[a-z]{3,}\s+\S*[a-z]{2,}/i.test(l)) });
      continue;
    }
    if (/^(?:IF|ELSEIF|CHECK|CASE|WHEN)$/i.test(s.keyword)) {
      if (/^WHEN\s+OTHERS\b/i.test(text) || /^WHEN\s*$/i.test(text)) continue;
      const block = blocks.enclosing[s.index] ?? [];
      const names = namesIn(code.replace(/^(?:IF|ELSEIF|CHECK|CASE|WHEN)\b/i, ''));
      const literals = /^WHEN$/i.test(s.keyword) ? literalsIn(text) : [];
      if (names.length === 0 && literals.length === 0) continue;
      add(s, { kind: 'decision', names, literals, local: names.every((n) => input.isLocal(n, s.lineStart)), depth: block.length });
      continue;
    }
    if (listed.has(s.lineStart)) continue;
    const change = /^(?:APPEND|INSERT|MODIFY|DELETE|SORT|COLLECT)$/i.test(s.keyword)
      ? (/^(?:APPEND|INSERT|COLLECT)\b[\s\S]*?\b(?:INTO(?:\s+TABLE)?|TO)\s+(<?[a-z_][\w/>-]*)/i.exec(code) ?? /^(?:MODIFY|DELETE|SORT)\s+(?:TABLE\s+|ADJACENT\s+DUPLICATES\s+FROM\s+)?(<?[a-z_][\w/>-]*)/i.exec(code))?.[1]
      : undefined;
    if (change) {
      const table = base(change);
      if (table && !NOT_CARRIED_TARGET.test(table) && !input.isLocal(table, s.lineStart)) add(s, { kind: 'table', names: [last(change)], literals: /\bVALUE\b/i.test(code) ? literalsIn(text) : [] });
      continue;
    }
    // A value: `x = …`, `COMPUTE x = …`, `MOVE a TO x`, `ADD 1 TO x`.
    const assign = /^(?:COMPUTE\s+)?((?:me->)?<?[a-z_][^\s=(]*(?:\[[^\]]*\][^\s=]*)?)\s*([-+*/]?=)(?![=>])\s*([\s\S]+)$/i.exec(text);
    const moved = /^MOVE\s+([\s\S]+?)\s+TO\s+(\S+)$/i.exec(text);
    const old = /^(ADD|SUBTRACT)\s+([\s\S]+?)\s+(?:TO|FROM)\s+(\S+)/i.exec(text) ?? /^(MULTIPLY|DIVIDE)\s+(\S+)\s+BY\s+([\s\S]+)$/i.exec(text);
    const target = assign?.[1] ?? moved?.[2] ?? (old ? (/^(?:ADD|SUBTRACT)$/i.test(old[1]) ? old[3] : old[2]) : null);
    if (!target) continue;
    const value = assign?.[3] ?? moved?.[1] ?? old![2];
    const name = last(target);
    if (!name || NOT_CARRIED_TARGET.test(name) || NOT_CARRIED_TARGET.test(base(target))) continue;
    const local = !!inline || input.isLocal(base(target), s.lineStart);
    const calculates = !!old || (!!assign && assign[2] !== '=') || ARITHMETIC.test(` ${blank(value)} `) || /\b(?:COND|SWITCH|REDUCE)\b/i.test(blank(value)) || /^(?:abs|round|floor|ceil)\(/i.test(value);
    if (shownOnly(name)) continue;
    if (calculates) add(s, { kind: 'calculation', target: name, names: namesIn(value).filter((n) => n !== name && (local || !input.isLocal(n, s.lineStart))), literals: /\b(?:COND|SWITCH)\b/i.test(blank(value)) ? literalsIn(value) : [], local, operators: operatorsOf(blank(value), old?.[1], assign?.[2]) });
    else if (!local) add(s, { kind: 'value', target: name, names: namesIn(value), literals: literalsIn(value) });
  }
  // An IF around nothing but output or the end of the transaction asks nothing of the body.
  return out.filter((p) => {
    if (p.kind !== 'decision') return true;
    const at = statements.findIndex((s) => s.lineStart === p.line && short(s.text) === p.what);
    const s = statements[at];
    if (!s || !/^(?:IF|CASE)$/i.test(s.keyword)) return true;
    const inside = statements.slice(at + 1).filter((x) => (blocks.enclosing[x.index] ?? []).some((b) => b.openIndex === s.index));
    if (inside.length === 0) return true;
    return inside.some((x) => /^(?:RETURN|EXIT|CONTINUE|STOP|CHECK|CLEAR|LOOP|DO|WHILE)$/i.test(x.keyword) || listed.has(x.lineStart) || (!OUTPUT.test(x.keyword) && !input.carried(x.lineStart) && !/^(?:IF|ELSEIF|CASE|WHEN)$/i.test(x.keyword) && out.some((q) => q.line === x.lineStart)));
  });
}

const MARK = /^\s*"\s*@cc-(decision|omitted)\s+(.+)$/i;
/** The places a body marks, with a reason of three words or more. */
function marksIn(body: string): Array<{ decision: boolean; from: number; to: number }> {
  return body.split('\n').flatMap((l) => {
    const m = MARK.exec(l);
    if (!m || (m[2].replace(/\bL\d+\b/gi, ' ').match(/[a-z]{2,}/gi) ?? []).length < 3) return [];
    return [...m[2].matchAll(/\bL(\d+)(?:\s*(?:-|–|to)\s*L?(\d+))?\b/gi)].map((x) => ({ decision: /^decision$/i.test(m[1]), from: Number(x[1]), to: Number(x[2] ?? x[1]) }));
  });
}

/** The points of the original the body neither carries nor marks. */
export function missingPoints(body: string, points: readonly OriginalPoint[]): OriginalPoint[] {
  if (points.length === 0) return [];
  const statements = readStatements(body).filter((s) => s.text.trim() !== '');
  const marks = marksIn(body);
  const code = statements.map((s) => blank(s.text).toLowerCase());
  const all = code.join('\n');
  const names = (n: string, text = all) => new RegExp(`(?<![\\w/])${esc(n)}(?![\\w/])`, 'i').test(text);
  const conditional = statements.flatMap((s, i) => (/^(?:IF|ELSEIF|CHECK|CASE|WHEN|WHILE|ASSERT|LOOP)$/i.test(s.keyword) || /\b(?:COND|SWITCH|FILTER|WHERE|WHEN|xsdbool|line_exists)\b/i.test(code[i]) ? [code[i]] : []));
  const asks = conditional.join('\n');
  const writes = statements.map((s, i) => (/^(?:IF|ELSEIF|CHECK|WHEN|WHILE|CASE|ASSERT|LOOP)$/i.test(s.keyword) ? code[i].replace(/(?<![\w/])[\w/<>-]+\s*=(?![=>])/g, ' ') : code[i]));
  const written = (n: string) => {
    // A structure filled field by field is written too: `rs_result-code = 'CREATED'`. `lcl_x=>do( )` writes nothing.
    const set = new RegExp(`(?<![\\w/])<?${esc(n)}>?(?:\\[[^\\]]*\\])?(?:-[\\w-]+)?\\s*(?:[-+*/]|&&)?=(?![=>])|\\b(?:into|to|changing|receiving|importing|assigning|append)\\b[^.]*(?<![\\w/])<?${esc(n)}>?(?![\\w/])|\\bdata\\(\\s*${esc(n)}\\s*\\)`, 'i');
    return writes.some((t) => set.test(t));
  };
  const texts = statements.flatMap((s) => [...(s.text.match(LITERAL) ?? []), ...(s.text.match(TEMPLATE) ?? [])]).join('\n').toLowerCase();
  const literal = (l: string) => body.includes(`'${l}'`) || body.includes(`\`${l}\``) || (l.trim().length >= 4 && texts.includes(l.toLowerCase())) || (/^-?[\d.]+$/.test(l) && new RegExp(`(?<![\\w.])${esc(l)}(?![\\w.])`).test(all)) || (/^X$/i.test(l) && names('abap_true'));
  // What is set, not what is asked: `IF status = 'E'` does not set the status to 'E'.
  const set = statements.filter((s) => !/^(?:IF|ELSEIF|CHECK|WHEN|WHILE|CASE|ASSERT|LOOP)$/i.test(s.keyword)).map((s) => s.text).join('\n');
  // `CATCH … INTO DATA(lx)` names the exception, it does not use it.
  const used = code.filter((_, i) => !/^CATCH$/i.test(statements[i].keyword)).join('\n');
  const setsLiteral = (l: string) => literal(l) && (!body.includes(`'${l}'`) || set.includes(`'${l}'`) || set.includes(`\`${l}\``));
  // An operand under a new name is a field of a structure or a parameter (`is_item-quantity`, `iv_quantity`); another
  // variable in its place is another calculation.
  const renamedIn = (t: string, p: OriginalPoint) => new Set([...blank(t).matchAll(/(?:-|->|~)([a-z_]\w*)(?![\w(]|-|\s*\()|(?<![\w>~-])(i[vsto]_\w+)(?![\w(]|-)/gi)].map((m) => (m[1] ?? m[2]).toLowerCase()).filter((n) => n !== p.target && !p.names.some((o) => o.toLowerCase() === n)));
  const carries = (p: OriginalPoint): boolean => {
    switch (p.kind) {
      case 'calculation':
        if (p.literals.length > 0 && !p.literals.some(literal)) return false;
        // The same names with another operator are another calculation.
        if (p.operators?.some((o) => !OPERATOR_FORMS[o].test(all))) return false;
        if (p.local && !written(p.target!)) return p.names.length > 0 ? p.names.every((n) => names(n)) : ARITHMETIC.test(all) || /[-+*/]=|\b(?:lines|reduce|add|subtract)\b/i.test(all);
        return (written(p.target!) || (/^r[vetrs]_|^result$/i.test(p.target!) && statements.some((s) => /^RETURN$/i.test(s.keyword) && s.text.trim().length > 6))) && (p.names.length === 0 || p.names.every((n) => names(n)) || writes.some((t) => CALCULATES.test(t) && p.names.some((n) => names(n, t)) && renamedIn(t, p).size === p.names.filter((n) => !names(n, t)).length));
      case 'value':
        // The text or flag it sets has to be there too: another line may write the same field.
        if (written(p.target!)) return p.literals.every(setsLiteral);
        return /\b(?:corresponding|move-corresponding)\b/i.test(all) || (p.names.length + p.literals.length > 0 && p.names.every((n) => names(n, used)) && p.literals.every(setsLiteral));
      case 'call':
        return (p.methods ?? [p.method!]).some((m) => new RegExp(`(?<![\\w>])(?:me->)?${esc(m)}\\s*\\(`, 'i').test(all));
      case 'assert':
        return p.names.length === 0 ? /^(?:assert|raise)\b/im.test(all) : p.names.some((n) => names(n, asks));
      case 'decision':
        if (p.names.length === 0) return p.literals.some(literal);
        return p.names.some((n) => names(n, asks)) && (p.literals.length === 0 || p.literals.some(literal)) ? true : !!p.local && conditional.length > 0;
      case 'message': {
        // Its text, where the source writes it: most of the words, a template may split them.
        const words = p.literals.flatMap((l) => l.toLowerCase().match(/[a-zà-ÿ]{3,}/g) ?? []);
        if (words.length > 0 && words.filter((w) => texts.includes(w)).length * 2 <= words.length) return false;
        return /\bmt_messages\b/i.test(all) || /\braise\s+exception\b/i.test(all) || /^message\b/im.test(all);
      }
      case 'table':
        return p.names.every((n) => names(n)) && p.literals.every(setsLiteral);
      case 'dynamic':
        return (p.names.some((n) => names(n, asks)) && /\braise\s+exception\b/i.test(all)) || new RegExp(`^\\s*RAISE\\s+EXCEPTION\\b[^\\n]*\\bL${p.line}\\b`, 'im').test(body);
      case 'dispatch':
        return false;
    }
  };
  const marked = (p: OriginalPoint) => p.kind !== 'dispatch' && marks.some((m) => p.line >= m.from && p.line <= m.to && (m.decision || p.kind === 'message' || p.kind === 'decision' || p.kind === 'value' || p.kind === 'table'));
  return points.filter((p) => !marked(p) && !carries(p));
}

const KIND: Record<OriginalPoint['kind'], string> = {
  calculation: 'the calculation',
  value: 'the value',
  call: 'the call',
  assert: 'the ASSERT',
  decision: 'the decision',
  message: 'the message',
  table: 'the table change',
  dynamic: 'the call named at run time',
  dispatch: 'which class answers (an open decision, only a person can make it)',
};
/** At most this many points are named; the count is complete. */
const SHOWN = 8;

/** One unit's gap in words, for the repair round and the record. */
export function missingWords(missing: readonly OriginalPoint[]): string {
  const shown = missing.slice(0, SHOWN).map((p) => `L${p.line} ${KIND[p.kind]}: ${p.what}${p.method ? ` -> ${p.method}( )` : ''}`);
  const rest = missing.slice(SHOWN);
  const one = missing.find((p) => p.kind !== 'dispatch');
  const lines = [...new Set(missing.map((p) => `L${p.line}`))];
  return `${lines.slice(0, 30).join(', ')}${lines.length > 30 ? ` and ${lines.length - 30} more lines` : ''} of the ABAP: not in the body and not marked - ${shown.join('; ')}${rest.length > 0 ? `; and ${rest.length} more` : ''}${one ? ` - write each at its place, or ask on a comment line " @cc-decision L${one.line} <question>` : ''}`;
}

/** The comparison of every written body with its ABAP, as the verifier reports it. */
export function compareWithOriginal(regions: Readonly<Record<string, { points?: readonly OriginalPoint[] }>>, bodies: ReadonlyMap<string, string>): { count: CheckCount; failures: CheckFailure[] } {
  const failures: CheckFailure[] = [];
  let total = 0;
  for (const [unitId, body] of bodies) {
    const points = regions[unitId]?.points;
    if (!points?.length) continue;
    total += 1;
    const missing = missingPoints(body, points);
    if (missing.length > 0) failures.push({ unitId, check: 'original', failure: missingWords(missing) });
  }
  return { count: { kind: 'original', total, failed: failures.length, passed: total - failures.length, notRun: 0, scope: 'fills', ms: 0 }, failures };
}
