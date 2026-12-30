/**
 * One access method per distinct database statement of the original, with its condition (RAP, scaffold version 28).
 *
 * Until version 27 a table had one `read_<table>( CHANGING ct_rows )`, whatever the original selected from it. The
 * condition was gone: a body read the whole table and filtered afterwards, or took the first row of an unfiltered
 * table for a `SELECT SINGLE … WHERE belnr = gs_pay-belnr`. Here each SELECT is read as what it asks for:
 *
 *   - the values of its condition are the method's parameters: one value (`iv_belnr`), a range (`it_belnr` for `IN`),
 *     the driver table of FOR ALL ENTRIES (`it_keys`), the text of a condition built at run time (`iv_where`), the row
 *     limit (`iv_max_rows`). Literals stay in the quoted statement; `mandt = sy-mandt` is the client ABAP Cloud adds;
 *   - its shape is the result: rows (`ct_rows`), one row and whether there was one (`cs_row`, `cv_found`), a count
 *     (`cv_count`);
 *   - the statement itself is quoted, so whoever connects a released API sees the exact condition.
 *
 * `UPDATE … SET … WHERE` and `DELETE FROM … WHERE` are read the same way: the values set (`iv_set_xblnr`) and the
 * condition, never a read of all rows and a write of whole rows. Two statements that differ only in the names of the
 * values they hand over are one method.
 *
 * Pure: a statement's text in, what it asks for out.
 */

import { maskLiterals } from '../abap/statement-reader';
import { CLAUSE } from './select-clauses';

/** One value a statement hands over: the parameter, and the operand as the original writes it. */
export interface QueryPair {
  section: 'exporting' | 'tables' | 'changing';
  formal: string;
  actual: string;
  /** Set where the engine knows the type from the clause, not from the operand. */
  phrase?: string;
  /** The column whose whole value this is: set by `SET x = :v`, or asked for by `WHERE x = :v`. */
  column?: string;
}

export type QueryShape = 'rows' | 'row' | 'count' | 'change' | 'delete';

export interface AccessQuery {
  shape: QueryShape;
  /** The database tables, upper case, the first one first; those of a subquery too. */
  tables: string[];
  /** How many of them the statement itself joins: the method is named after those. */
  joined: number;
  /** What the method is named after, besides the table: the columns of the condition, lower case. */
  columns: string[];
  /** The statement as the original writes it, on one line, without its target. */
  statement: string;
  /** Two statements with the same key are one method. */
  key: string;
  pairs: QueryPair[];
  /** The table of FOR ALL ENTRIES. */
  driver: string | null;
  /** Clauses whose text is built at run time: `WHERE`, `SET`, … */
  dynamic: string[];
  /** The data object the rows go to, and whether the original fills it by column name. */
  target: string | null;
  /** Every data object of `INTO (a, b)`, or the one of `INTO a`. */
  targets: string[];
  /** The columns read, where the list names only columns; empty for `*`, expressions and lists built at run time. */
  fields: string[];
  corresponding: boolean;
  appending: boolean;
  /** The rows come through `OPEN CURSOR`, or one by one up to ENDSELECT. */
  cursor?: boolean;
  loop?: boolean;
  /** One aggregate and no GROUP BY: the row is one value. */
  value?: boolean;
}

/** Whitespace outside literals collapsed. */
function flatten(text: string): string {
  const masked = maskLiterals(text);
  let out = '';
  let open: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const c = masked[i];
    if (open ? c === open : c === "'" || c === '`' || c === '|') open = open ? null : c;
    if (open || !/\s/.test(text[i])) out += text[i];
    else if (!out.endsWith(' ')) out += ' ';
  }
  return out.trim();
}

/** `masked` with every `( SELECT … )` emptied to `(  )`, and the inner statements' ranges. */
function cutSubqueries(masked: string): { outer: string; inner: Array<[number, number]> } {
  let outer = masked;
  const inner: Array<[number, number]> = [];
  for (let i = 0; i < masked.length; i++) {
    if (masked[i] !== '(' || !/^\(\s*SELECT\b/i.test(masked.slice(i, i + 12))) continue;
    let depth = 0;
    let j = i;
    for (; j < masked.length; j++) {
      if (masked[j] === '(') depth++;
      else if (masked[j] === ')' && --depth === 0) break;
    }
    inner.push([i + 1, j]);
    outer = `${outer.slice(0, i)}(${' '.repeat(Math.max(0, j - 1 - i))})${outer.slice(j + 1)}`;
    i = j;
  }
  return { outer, inner };
}

interface Clause {
  name: string;
  /** From the keyword. */
  start: number;
  /** From behind the keyword. */
  from: number;
  to: number;
}

function clausesOf(masked: string, first: { name: string; from: number }): Clause[] {
  const out: Clause[] = [{ name: first.name, start: first.from, from: first.from, to: masked.length }];
  for (const m of masked.matchAll(CLAUSE)) {
    const at = m.index ?? 0;
    if (at < out[out.length - 1].from) continue;
    out[out.length - 1].to = at;
    out.push({ name: (m.slice(1).find(Boolean) ?? '').toUpperCase(), start: at, from: at + m[0].length, to: masked.length });
  }
  return out;
}

const OPERAND = /^@?(?:<[\w/]+>|[\w/]+)(?:(?:->|=>|-)[\w/]+|\[\])*/;
const LITERAL = /^(?:'(?:[^']|'')*'|`(?:[^`]|``)*`|-?\d+(?:\.\d+)?|(?:abap_true|abap_false|space)(?![\w-]))/i;
const COMPARISON = /(?:(?:[\w/]+~)?([a-z_]\w*)|\))\s*(<>|><|<=|>=|=<|=>|=|<|>|\b(?:EQ|NE|LT|LE|GT|GE|(?:NOT )?LIKE|(?:NOT )?IN|(?:NOT )?BETWEEN)\b)\s*/gi;

/** A name a METHODS parameter can carry. */
const formalOf = (prefix: string, column: string, suffix = '') => `${prefix}_${column.toLowerCase().replace(/[^a-z0-9_]+/g, '_')}`.slice(0, 30 - suffix.length).replace(/_+$/, '') + suffix;

interface Reading {
  pairs: QueryPair[];
  columns: string[];
  /** Host operands by position in the text, for the key. */
  marks: Array<{ start: number; end: number; formal: string }>;
}

/** Whether the statement escapes its host variables: then a bare name on the right side is a column. */
const strict = (masked: string) => /(?:^|[\s(,])@[\w(</]/.test(masked);

function addHost(r: Reading, section: QueryPair['section'], base: string, actual: string, start: number, phrase?: string, column?: string): void {
  const clean = actual.replace(/^@/, '').trim();
  const same = r.pairs.find((p) => p.actual.toLowerCase() === clean.toLowerCase() && p.formal.replace(/_\d+$/, '') === base);
  let formal = same?.formal ?? base;
  if (!same) {
    for (let i = 2; r.pairs.some((p) => p.formal === formal); i++) formal = `${base.slice(0, 27)}_${i}`;
    r.pairs.push({ section, formal, actual: clean, ...(phrase ? { phrase } : {}), ...(column ? { column } : {}) });
  }
  r.marks.push({ start, end: start + actual.length, formal });
}

/** The balanced `( … )` that opens at `at`: its end, exclusive. */
function closing(masked: string, at: number): number {
  let depth = 0;
  for (let i = at; i < masked.length; i++) {
    if (masked[i] === '(') depth++;
    else if (masked[i] === ')' && --depth === 0) return i + 1;
  }
  return masked.length;
}

/** The host operand at `at`, or null for a literal, a column or anything else. */
function hostAt(text: string, masked: string, at: number, escaped: boolean): { text: string; end: number } | { text: null; end: number } {
  const rest = text.slice(at);
  const literal = LITERAL.exec(rest);
  if (literal) return { text: null, end: at + literal[0].length };
  if (/^@\(/.test(rest)) {
    const end = closing(masked, at + 1);
    return { text: text.slice(at, end), end };
  }
  const m = OPERAND.exec(rest);
  if (!m) return { text: null, end: at };
  const end = at + m[0].length;
  if (text[end] === '~' || text[end] === '(' || (escaped && !m[0].startsWith('@'))) return { text: null, end };
  return { text: m[0], end };
}

/** The values one condition compares its columns with. */
function readCondition(text: string, masked: string, from: number, to: number, escaped: boolean, driver: string | null, r: Reading, join: boolean): void {
  const part = masked.slice(from, to);
  for (const m of part.matchAll(COMPARISON)) {
    const column = (m[1] ?? 'value').toLowerCase();
    if (/^(?:and|or|not|on|where|when|then|else)$/.test(column)) continue;
    const op = m[2].toUpperCase();
    let at = from + (m.index ?? 0) + m[0].length;
    const host = (prefix: 'iv' | 'it', suffix = '', equal = false) => {
      while (text[at] === ' ' || text[at] === ',') at++;
      const h = hostAt(text, masked, at, escaped);
      if (h.text !== null) {
        const name = h.text.replace(/^@/, '').toLowerCase();
        const client = /^(?:mandt|client)$/.test(column) && name === 'sy-mandt';
        if (client || (driver && name.split('-')[0] === driver)) r.marks.push({ start: at, end: h.end, formal: client ? 'sy_mandt' : `keys_${name.split('-').slice(1).join('_')}` });
        else addHost(r, prefix === 'it' ? 'tables' : 'exporting', formalOf(prefix, column, suffix), text.slice(at, h.end), at, undefined, equal && column !== 'value' ? column : undefined);
      }
      at = h.end;
    };
    if (/^(?:mandt|client)$/.test(column) === false && column !== 'value' && !r.columns.includes(column) && !join) r.columns.push(column);
    if (/BETWEEN$/.test(op)) {
      host('iv', '_from');
      const and = /^\s*AND\s+/i.exec(masked.slice(at));
      if (and) {
        at += and[0].length;
        host('iv', '_to');
      }
    } else if (/IN$/.test(op)) {
      if (masked[at] !== '(') {
        if (/\S/.test(masked[at] ?? '')) host('it');
        continue;
      }
      const end = closing(masked, at);
      // `( SELECT … )`: emptied by cutSubqueries and read on its own.
      if (masked.slice(at + 1, end - 1).trim() === '') continue;
      at++;
      while (at < end - 1) {
        const before = at;
        host('iv');
        while (at < end - 1 && /[\s,]/.test(text[at])) at++;
        if (at === before) break;
      }
    } else host('iv', /^(?:>|>=|=>|GT|GE)$/.test(op) ? '_from' : /^(?:<|<=|=<|LT|LE)$/.test(op) ? '_to' : '', /^(?:=|EQ)$/.test(op));
  }
}

/** Every escaped operand of a part the condition reader does not cover: `@p_x AS flag` in a column list. */
function readEscaped(text: string, masked: string, from: number, to: number, r: Reading): void {
  for (const m of masked.slice(from, to).matchAll(/@(?=[\w</(])/g)) {
    const at = from + (m.index ?? 0);
    if (r.marks.some((x) => at >= x.start && at < x.end)) continue;
    const h = hostAt(text, masked, at, true);
    if (h.text && !LITERAL.test(h.text.slice(1))) addHost(r, 'exporting', 'iv_value', text.slice(at, h.end), at);
  }
}

/** A clause that is only a name in parentheses: `(gv_where)`. Its text is a parameter. */
function dynamicPart(text: string, c: Clause): { name: string; start: number; end: number } | null {
  const m = /^(\s*\(\s*)(@?[\w/<>-]+)(\s*\))/.exec(text.slice(c.from, c.to));
  return m ? { name: m[2], start: c.from + m[1].length, end: c.from + m[1].length + m[2].length } : null;
}

const DYNAMIC: Readonly<Record<string, string>> = { LIST: 'iv_fields', FIELDS: 'iv_fields', WHERE: 'iv_where', 'GROUP BY': 'iv_group_by', HAVING: 'iv_having', 'ORDER BY': 'iv_order_by', SET: 'iv_set' };

function finish(text: string, r: Reading, dropped: Array<[number, number]>): { statement: string; key: string } {
  const cut = (t: string, parts: Array<{ start: number; end: number; by: string }>) => {
    let out = t;
    for (const p of [...parts].sort((a, b) => b.start - a.start)) out = out.slice(0, p.start) + p.by + out.slice(p.end);
    return out.replace(/\s+/g, ' ').trim();
  };
  const gone = dropped.map(([start, end]) => ({ start, end, by: ' ' }));
  const statement = cut(text, gone);
  const key = cut(text, [...gone, ...r.marks.filter((m) => !dropped.some(([a, b]) => m.start >= a && m.end <= b)).map((m) => ({ start: m.start, end: m.end, by: `:${m.formal}` }))]);
  return { statement, key: key.toUpperCase().replace(/[@,]/g, ' ').replace(/\s+/g, ' ') };
}

const tablesIn = (text: string, masked: string, from: number, to: number, resolve: (name: string) => string | null): string[] | null => {
  const out: string[] = [];
  const part = ` JOIN ${masked.slice(from, to)}`;
  for (const m of part.matchAll(/\bJOIN\s+[( ]*?(?:\(\s*@?([\w/<>-]+)\s*\)|(\/?[a-z][\w/]*))/gi)) {
    const table = m[2] ?? resolve(m[1]);
    if (!table) return null;
    out.push(table.toUpperCase());
  }
  return out;
};

/**
 * What a SELECT (or `OPEN CURSOR … FOR SELECT`) asks for; null for any other statement. `loop`: it has an ENDSELECT;
 * `resolve`: the table behind a name in parentheses, null where the source does not close it — then `tables` is empty
 * and the caller names the method.
 */
export function readQuery(original: string, options: { loop?: boolean; resolve?: (name: string) => string | null } = {}): AccessQuery | null {
  const whole = flatten(original);
  const cursor = /^OPEN CURSOR (?:WITH HOLD )?\S+ FOR /i.exec(whole);
  const text = cursor ? whole.slice(cursor[0].length) : whole;
  const head = /^SELECT (?:(SINGLE) )?(?:FOR UPDATE )?(?:DISTINCT )?/i.exec(text);
  if (!head) return null;
  const masked = maskLiterals(text);
  const { outer, inner } = cutSubqueries(masked);
  const escaped = strict(masked);
  const clauses = clausesOf(outer, { name: 'LIST', from: head[0].length });
  const of = (name: string) => clauses.filter((c) => c.name === name);
  const r: Reading = { pairs: [], columns: [], marks: [] };
  const resolve = options.resolve ?? (() => null);
  const from = of('FROM')[0];
  if (!from) return null;
  const tables = tablesIn(text, outer, from.from, from.to, resolve);

  const entries = of('FOR ALL ENTRIES')[0];
  const driver = entries ? /^\s*IN\s+@?([\w/<>]+)/i.exec(text.slice(entries.from, entries.to))?.[1].toLowerCase() ?? null : null;
  if (entries && driver) {
    r.pairs.push({ section: 'tables', formal: 'it_keys', actual: driver });
    const at = text.toLowerCase().indexOf(driver, entries.from);
    r.marks.push({ start: at, end: at + driver.length, formal: 'it_keys' });
  }
  const dynamic: string[] = [];
  for (const c of clauses) {
    const formal = DYNAMIC[c.name];
    const d = formal ? dynamicPart(text, c) : null;
    if (d) {
      dynamic.push(c.name === 'LIST' || c.name === 'FIELDS' ? 'the column list' : c.name);
      addHost(r, 'exporting', formal, text.slice(d.start, d.end), d.start, c.name === 'WHERE' ? undefined : 'TYPE any');
    }
  }
  readCondition(text, outer, from.from, from.to, escaped, driver, r, true);
  for (const c of [...of('WHERE'), ...of('HAVING')]) readCondition(text, outer, c.from, c.to, escaped, driver, r, false);
  const innerTables: string[] = [];
  for (const [a, b] of inner) {
    const sub = clausesOf(masked.slice(0, b), { name: 'LIST', from: a + 6 });
    for (const c of sub.filter((x) => x.name === 'FROM')) innerTables.push(...(tablesIn(text, masked, c.from, c.to, resolve) ?? []));
    const keep = [...r.columns];
    for (const c of sub.filter((x) => x.name === 'WHERE')) readCondition(text, masked, c.from, c.to, escaped, driver, r, false);
    r.columns = keep;
  }
  for (const c of clauses) if (/^(?:LIST|FIELDS|FROM|WHERE|HAVING|GROUP BY)$/.test(c.name)) readEscaped(text, masked, c.from, c.to, r);

  // The row limit: a number stays in the statement, a variable is a parameter.
  const limit = of('UP TO')[0];
  const upTo = limit ? text.slice(limit.from, limit.to).replace(/\s+ROWS\b.*$/i, '').trim() : null;
  if (limit && upTo && !/^\d+$/.test(upTo)) addHost(r, 'exporting', 'iv_max_rows', upTo, text.indexOf(upTo, limit.from), 'TYPE i');
  const offset = of('OFFSET')[0];
  const skip = offset ? text.slice(offset.from, offset.to).trim() : null;
  if (offset && skip && !/^\d+$/.test(skip)) addHost(r, 'exporting', 'iv_offset', skip, text.indexOf(skip, offset.from), 'TYPE i');

  const into = of('INTO')[0] ?? of('APPENDING')[0];
  const intoHead = into ? text.slice(into.start, into.from) : '';
  const target = into ? /^\s*@?(?:(?:DATA|FINAL)\( ?)?(<?[\w/]+>?(?:-[\w/]+)*)/i.exec(text.slice(into.from, into.to))?.[1].toLowerCase() ?? null : null;
  const tuple = into ? /^\s*@?\(([^()]*)\)/.exec(text.slice(into.from, into.to))?.[1] : undefined;
  const targets = tuple ? tuple.split(',').map((t) => t.trim().replace(/^@/, '').toLowerCase()).filter(Boolean) : target ? [target] : [];
  const list = (of('FIELDS')[0] ?? clauses[0]);
  const columnList = outer.slice(list.from, list.to).trim();
  const names = columnList.split(/[\s,]+/).filter(Boolean);
  const fields = names.every((n) => /^(?:\w+~)?[a-z_]\w*$/i.test(n) && !/^(?:AS|CASE)$/i.test(n)) ? names.map((n) => n.replace(/^\w+~/, '').toLowerCase()) : [];
  const grouped = of('GROUP BY').length > 0;
  const aggregates = /^(?:(?:COUNT|SUM|MIN|MAX|AVG)\([^()]*\)(?: AS \w+)?[\s,]*)+$/i.test(columnList);
  const shape: QueryShape =
    !grouped && /^COUNT\([^()]*\)(?: AS \w+)?$/i.test(columnList)
      ? 'count'
      : head[1] || (aggregates && !grouped)
        ? 'row'
        : cursor || /\bTABLE$/i.test(intoHead)
          ? 'rows'
          : upTo === '1' || !options.loop
            ? 'row'
            : 'rows';
  const { statement, key } = finish(text, r, [...clauses.filter((c) => /^(?:INTO|APPENDING|PACKAGE SIZE)$/.test(c.name)).map((c): [number, number] => [c.start, c.to])]);
  return {
    shape,
    tables: tables === null ? [] : [...new Set([...tables, ...innerTables])],
    joined: new Set(tables ?? []).size,
    columns: r.columns,
    statement,
    key: `${shape}:${key}`,
    pairs: r.pairs,
    driver,
    dynamic,
    target,
    targets,
    fields,
    corresponding: /\bCORRESPONDING\b/i.test(intoHead),
    appending: /^APPENDING/i.test(intoHead),
    ...(cursor ? { cursor: true } : {}),
    ...(options.loop ? { loop: true } : {}),
    ...(aggregates && !grouped && /^\w+\([^()]*\)(?: AS \w+)?$/i.test(columnList) ? { value: true } : {}),
  };
}

/** What `UPDATE … SET … [WHERE …]` or `DELETE FROM … [WHERE …]` changes; null for a write of whole rows. */
export function readChange(original: string, options: { resolve?: (name: string) => string | null } = {}): AccessQuery | null {
  const text = flatten(original);
  const masked = maskLiterals(text);
  const m = /^(?:(UPDATE)|DELETE FROM) (?:\( ?@?([\w/<>-]+) ?\)|(\/?[a-z][\w/]*))(?: (?:CLIENT SPECIFIED|USING CLIENT \S+))?(?= |$)/i.exec(masked);
  if (!m) return null;
  const table = m[3] ?? options.resolve?.(m[2]) ?? null;
  if (!table) return null;
  const tail = m[0].length;
  const set = /^ SET /i.exec(masked.slice(tail));
  if (m[1] && !set) return null; // UPDATE t FROM ls, FROM TABLE lt
  if (!m[1] && /^ FROM\b/i.test(masked.slice(tail))) return null;
  const where = /\bWHERE /i.exec(masked.slice(tail));
  const whereAt = where ? tail + where.index : masked.length;
  const escaped = strict(masked);
  const r: Reading = { pairs: [], columns: [], marks: [] };
  const dynamic: string[] = [];
  const dynamicAt = (name: string, from: number, to: number) => {
    const d = dynamicPart(text, { name, start: from, from, to });
    if (!d) return false;
    dynamic.push(name);
    addHost(r, 'exporting', DYNAMIC[name], text.slice(d.start, d.end), d.start, name === 'WHERE' ? undefined : 'TYPE any');
    return true;
  };
  if (set) {
    const from = tail + set[0].length;
    if (!dynamicAt('SET', from, whereAt)) {
      // `a = x b = y` or `a = @x, b = b + @y`: each assignment up to the next one.
      const starts = [...masked.slice(from, whereAt).matchAll(/(?:^|[\s,])([a-z_]\w*)\s*=\s*/gi)];
      starts.forEach((s, i) => {
        const valueAt = from + (s.index ?? 0) + s[0].length;
        const end = i + 1 < starts.length ? from + (starts[i + 1].index ?? 0) : whereAt;
        const column = s[1].toLowerCase();
        const value = text.slice(valueAt, end);
        if (LITERAL.test(value) && !/[+*/-]/.test(value.replace(LITERAL, ''))) return;
        const words = [...masked.slice(valueAt, end).matchAll(/@\(|@?(?:<[\w/]+>|[a-z_/][\w/]*)(?:(?:->|=>|-)[\w/]+)*/gi)];
        for (const w of words) {
          const at = valueAt + (w.index ?? 0);
          if (r.marks.some((x) => at < x.end && at >= x.start)) continue;
          const h = hostAt(text, masked, at, escaped);
          // `cnt = cnt + 1`: the column itself is no value handed over.
          if (h.text === null || h.text.toLowerCase() === column || /^(?:DIV|MOD)$/i.test(h.text)) continue;
          addHost(r, 'exporting', formalOf('iv_set', column), text.slice(at, h.end), at, undefined, value.trim().replace(/,$/, '').trim() === text.slice(at, h.end) ? column : undefined);
        }
      });
    }
  }
  if (where && !dynamicAt('WHERE', whereAt + 6, text.length)) readCondition(text, masked, whereAt + 6, text.length, escaped, null, r, false);
  const { statement, key } = finish(text, r, []);
  return { shape: m[1] ? 'change' : 'delete', tables: [table.toUpperCase()], joined: 1, columns: r.columns, statement, key: `${m[1] ? 'change' : 'delete'}:${key}`, pairs: r.pairs, driver: null, dynamic, target: null, targets: [], fields: [], corresponding: false, appending: false };
}

const VERB: Readonly<Record<QueryShape, string>> = { rows: 'read', row: 'read', count: 'count', change: 'update', delete: 'delete' };
const plain = (name: string) => name.toLowerCase().replace(/^\/([^/]+)\//, '$1_').replace(/[^a-z0-9_]/g, '_');

/** The method's names in order of preference: `read_bseg_by_belnr`, then with what tells it from another on the same key. */
export function queryNames(q: AccessQuery): string[] {
  const verb = VERB[q.shape];
  const cut = (n: string) => n.slice(0, 30).replace(/_+$/, '');
  const table = q.tables.slice(0, Math.min(2, Math.max(1, q.joined))).map(plain).join('_');
  const keyed = (head: string, word: string, columns: readonly string[]) => {
    let n = head;
    for (const [i, c] of columns.entries()) {
      const next = `${n}${i === 0 ? `_${word}_` : '_'}${c}`;
      if (next.length > 30) break;
      n = next;
    }
    return cut(n);
  };
  if (q.driver) return [cut(`${verb}_${table}_for_${plain(q.driver)}`), keyed(`${verb}_${table}_for`, 'keys', q.columns)];
  if (q.dynamic.includes('WHERE')) return [cut(`${verb}_${table}_by_condition`)];
  const kind = q.shape === 'row' ? 'row' : q.shape === 'rows' ? 'list' : null;
  return [keyed(`${verb}_${table}`, 'by', q.columns), ...(kind ? [keyed(`${verb}_${table}_${kind}`, 'by', q.columns)] : [])];
}
