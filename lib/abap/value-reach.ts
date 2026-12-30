import type { AbapStatement } from './statement-reader';

/**
 * Where a value goes that a statement puts into a field — from engine 3.9.0 (ADR-151). "The program writes X into what
 * it creates or changes" is only said where the source shows it: the field the value is put into is handed, directly or
 * through other fields of the source, to a statement that changes data or to a call.
 *
 * Read over whole statements and without their order: a field counts as carrying the value once any statement gives it
 * to it. A component stays a component: with `ls_head-bsart = c`, `ls_head` and `ls_head-bsart` carry it,
 * `ls_head-ekorg` does not. The parameters of a FORM are followed in both directions.
 *
 * Pure.
 */

interface Carrier {
  base: string;
  /** The component of the base that carries the value; null for the whole field. */
  part: string | null;
}

const NAME = /(?<![\w\-~>/'`])(?:<[\w/]+>|[A-Za-z_/][\w/]*)(?:-[\w/]+)*/g;
const FIELD = '(?:<[\\w/]+>|[\\w/]+)(?:-[\\w/]+)*';
const withoutLiterals = (text: string) => text.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`/g, "''");

const carrierOf = (path: string): Carrier => {
  const at = path.indexOf('-');
  return at < 0 ? { base: path.toUpperCase(), part: null } : { base: path.slice(0, at).toUpperCase(), part: path.slice(at + 1).toUpperCase() };
};
const keyOf = (c: Carrier) => `${c.base}-${c.part ?? ''}`;

/** What `text` hands over of `c`: the whole field (with the component that carries the value), the value itself, or nothing. */
function given(text: string, c: Carrier): { part: string | null } | null {
  for (const m of text.matchAll(NAME)) {
    const named = carrierOf(m[0]);
    if (named.base !== c.base) continue;
    if (named.part === null) return { part: c.part };
    if (c.part === null || named.part === c.part) return { part: null };
  }
  return null;
}

/** The field a transfer fills, with the component the value then stands in. */
const filled = (path: string, part: string | null): Carrier => {
  const target = carrierOf(path);
  return part === null || target.part !== null ? target : { base: target.base, part };
};

const strip = (name: string) => name.replace(/^@?(?:FINAL|DATA|FIELD-SYMBOL)\(\s*|\)$|^VALUE\(/gi, '');

/** The names of a `USING … CHANGING … TABLES …` list, in the order the call and the FORM match them. */
function parameterNames(text: string, definition: boolean): string[] {
  const out: string[] = [];
  for (const kind of ['TABLES', 'USING', 'CHANGING']) {
    const list = new RegExp(`\\b${kind}\\b(.*?)(?=\\b(?:TABLES|USING|CHANGING|RAISING|IF\\s+FOUND)\\b|$)`, 'i').exec(text)?.[1] ?? '';
    const names = definition
      ? list.replace(/\b(?:TYPE|LIKE|STRUCTURE)\s+(?:(?:STANDARD|SORTED|HASHED|INDEX|ANY)\s+)?(?:TABLE(?:\s+OF)?\s+)?(?:REF\s+TO\s+)?[\w/~=>-]*/gi, ' ').replace(/VALUE\(\s*([\w/]+)\s*\)/gi, '$1')
      : list;
    out.push(...names.split(/[\s.]+/).filter(Boolean).map((n) => `${kind}:${n}`));
  }
  return out;
}

const CALL = /^CALL\s+(?:FUNCTION|METHOD|BADI|TRANSACTION)\b|^SUBMIT\b|^TRANSFER\b|^EXPORT\b|^MODIFY\s+ENTIT|(?:->|=>)[\w~]+\(/i;
/** What a call gives back is not what it is given. */
const GIVES_BACK = /\b(?:IMPORTING|RECEIVING|EXCEPTIONS)\b.*?(?=\b(?:EXPORTING|TABLES|CHANGING|EXCEPTIONS)\b|$)/gi;

/**
 * Whether the value `name` that the statement `from` puts into a field demonstrably reaches a statement that changes
 * data (`changes`: the lines the readers name as writes) or a parameter of a call.
 */
export function reachesAChange(statements: readonly AbapStatement[], from: AbapStatement, name: string, changes: ReadonlySet<number>): boolean {
  const texts = statements.map((s) => withoutLiterals(s.text).replace(/\.$/, '').replace(/\s+/g, ' ').trim());
  const forms = new Map<string, string[]>();
  for (const t of texts) {
    const form = /^FORM\s+([\w/]+)(.*)$/i.exec(t);
    if (form) forms.set(form[1].toUpperCase(), parameterNames(form[2], true));
  }
  const seen = new Set<string>();
  const queue: Carrier[] = [];
  const add = (c: Carrier) => {
    if (!c.base || seen.has(keyOf(c))) return;
    seen.add(keyOf(c));
    queue.push(c);
  };

  /** What one statement does with a carried value: true when it changes data or calls with it. */
  const pass = (s: AbapStatement, t: string, c: Carrier): boolean => {
    const word = /^[\w-]+/.exec(t)?.[0].toUpperCase() ?? '';
    if (/^(?:DATA|CONSTANTS|STATICS|TYPES|TABLES|CLASS-DATA|FORM|METHODS|IF|ELSEIF|CHECK|CASE|WHEN|WHILE|SELECT|CLEAR|REFRESH|FREE|SORT)$/.test(word) && !/^DATA\(/i.test(t)) return false;
    if (changes.has(s.lineStart) && /^(?:INSERT|UPDATE|MODIFY)$/.test(word)) {
      const where = t.search(/\sWHERE\s/i);
      return given(where < 0 ? t : t.slice(0, where), c) !== null;
    }
    if (word === 'PERFORM') {
      const call = /^PERFORM\s+([\w/]+)(.*)$/i.exec(t);
      const formal = call ? forms.get(call[1].toUpperCase()) : undefined;
      if (!call || !formal) return false;
      parameterNames(call[2], false).forEach((actual, i) => {
        const held = given(actual.slice(actual.indexOf(':') + 1), c);
        if (held && formal[i]) add(filled(formal[i].slice(formal[i].indexOf(':') + 1), held.part));
        // What the FORM gives back in a TABLES or CHANGING parameter stands in the caller's field.
        if (formal[i] && !formal[i].startsWith('USING:') && carrierOf(formal[i].slice(formal[i].indexOf(':') + 1)).base === c.base) add(filled(actual.slice(actual.indexOf(':') + 1), c.part));
      });
      return false;
    }
    if (CALL.test(t)) {
      const call = t.replace(GIVES_BACK, ' ');
      if (given(/^\S+\s*\??=\s/.test(call) ? call.slice(call.indexOf('=') + 1) : call, c)) return true;
    }
    const link = (source: string, target: string) => {
      const held = given(source, c);
      if (held) add(filled(strip(target), held.part));
    };
    const bothWays = (table: string, symbol: string) => {
      link(table, symbol);
      if (/</.test(symbol)) link(strip(symbol), table);
    };
    let m: RegExpExecArray | null;
    if ((m = new RegExp(`^(@?(?:DATA|FINAL)\\(\\s*[\\w/]+\\s*\\)|${FIELD}(?:\\+\\S+)?)\\s*(?:\\?|\\+|&&)?=\\s(.*)$`, 'i').exec(t))) link(m[2], m[1]);
    else if ((m = new RegExp(`^(?:MOVE(?:-CORRESPONDING)?|ASSIGN|WRITE)\\s+(\\S+)\\s+TO\\s+(\\S+)`, 'i').exec(t))) (word === 'ASSIGN' ? bothWays : link)(m[1], m[2]);
    else if ((m = /^(?:LOOP AT|READ TABLE|APPEND INITIAL LINE TO)\s+(\S+)\s.*?\b(?:INTO|ASSIGNING)\s+(\S+)/i.exec(t))) bothWays(m[1], m[2]);
    else if ((m = /^(?:APPEND|INSERT|COLLECT)\s+(.+?)\s+(?:TO|INTO)\s+(?:TABLE\s+)?(\S+)/i.exec(t))) link(m[1], m[2]);
    else if ((m = /^MODIFY\s+(?:TABLE\s+)?(\S+)\s+FROM\s+(\S+)/i.exec(t))) link(m[2], m[1]);
    // A table with a header line: the line and the table have one name.
    else if ((m = /^(?:CONCATENATE|SPLIT|REPLACE)\s+(.+?)\s+INTO\s+(\S+)/i.exec(t))) link(m[1], m[2]);
    return false;
  };

  const start = statements.indexOf(from);
  if (start < 0) return false;
  if (pass(from, texts[start], { base: name.toUpperCase(), part: null })) return true;
  for (let i = 0; i < queue.length; i++) {
    for (let k = 0; k < statements.length; k++) if (pass(statements[k], texts[k], queue[i])) return true;
  }
  return false;
}
