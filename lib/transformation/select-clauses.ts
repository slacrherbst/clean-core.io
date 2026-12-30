/**
 * The database fields a SELECT of the original names, whatever the order of its clauses (scaffold version 27).
 *
 * The row type of an SAP table is built from these. Until version 26 the column list was found by a pattern that took
 * the words after `FIELDS`, so `… WHERE x = y INTO CORRESPONDING FIELDS OF TABLE gt_pay` gave the row the columns
 * `of`, `table` and `gt_pay`. Here the statement is cut into its clauses first, and a field is read only from the
 * column list and from the left side of a comparison in WHERE: never from INTO, UP TO, ORDER BY, FOR ALL ENTRIES or
 * a dynamic clause in parentheses.
 *
 * Pure: a statement's text in, names out.
 */

export interface SelectField {
  /** The database field, lower case. */
  field: string;
  /** The table or alias before `~`, lower case; null when the original names none. */
  of: string | null;
  /** The component it is read into: its alias, else the field; null where the original only compares it. */
  into: string | null;
}

export interface SelectClauses {
  /** Table and alias of FROM and JOIN, lower case. A table named at run time is left out. */
  sources: Array<{ table: string; alias: string | null }>;
  fields: SelectField[];
  /** The data object the rows go to, lower case; null for a list of targets or none. */
  target: string | null;
}

/** Where a clause starts. `FIELDS` of `CORRESPONDING FIELDS OF` is none: INTO is matched with its whole head. */
export const CLAUSE =
  /\b(?:(INTO|APPENDING)(?: CORRESPONDING FIELDS OF)?(?: TABLE)?|(UP TO)|(PACKAGE SIZE)|(OFFSET)|(FOR ALL ENTRIES)|(FOR UPDATE)|(ORDER BY)|(GROUP BY)|(HAVING)|(BYPASSING BUFFER)|(CLIENT SPECIFIED)|(USING CLIENT)|(CONNECTION)|(%_HINTS)|(PRIVILEGED ACCESS)|(FIELDS)|(FROM)|(WHERE))(?= |$)/gi;

const WORDS = new Set('and or not is null initial in between like escape exists all any some case when then else end as distinct cast left right substring concat round div mod asc desc on true false select from where'.split(' '));

const blankLiterals = (t: string) => t.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\|/g, "''");

/** `text` with everything between a `( SELECT` and its closing parenthesis cut out; the cut parts on their own. */
function withoutSubqueries(text: string): { text: string; inner: string[] } {
  const inner: string[] = [];
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '(' || !/^\(\s*SELECT\b/i.test(text.slice(i, i + 12))) {
      out += text[i];
      continue;
    }
    let depth = 0;
    let j = i;
    for (; j < text.length; j++) {
      if (text[j] === '(') depth++;
      else if (text[j] === ')' && --depth === 0) break;
    }
    inner.push(text.slice(i + 1, j).trim());
    out += "''";
    i = j;
  }
  return { text: out, inner };
}

/** The items of a column list: split at commas outside parentheses, or, in the old form without commas, at blanks. */
function items(list: string): string[] {
  const commas = /,/.test(list.replace(/\([^()]*\)/g, ''));
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const c of list) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (depth === 0 && (commas ? c === ',' : c === ' ')) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  if (commas) return out;
  // `vbeln AS doc`, `SUM( netwr ) AS total` without commas: the alias belongs to the item before it.
  const joined: string[] = [];
  for (let i = 0; i < out.length; i++) {
    if (/^AS$/i.test(out[i]) && joined.length > 0 && out[i + 1]) joined[joined.length - 1] += ` AS ${out[++i]}`;
    else if (/^\(/.test(out[i]) && joined.length > 0 && /^(?:COUNT|SUM|MIN|MAX|AVG|CAST)$/i.test(joined[joined.length - 1])) joined[joined.length - 1] += out[i];
    else joined.push(out[i]);
  }
  return joined;
}

/** The fields an expression reads: no host variable, literal, function name or number. */
function fieldsIn(expression: string): Array<{ of: string | null; field: string }> {
  const out: Array<{ of: string | null; field: string }> = [];
  for (const m of expression.matchAll(/(^|[\s(,])(?:([\w/]+)~)?([a-z_]\w*)(?![\w~-])(\s*\()?/gi)) {
    if (m[4] || WORDS.has(m[3].toLowerCase())) continue;
    out.push({ of: m[2]?.toLowerCase() ?? null, field: m[3].toLowerCase() });
  }
  return out;
}

/** The clauses of a SELECT, or of `OPEN CURSOR … FOR SELECT`, its subqueries after it; empty for any other statement. */
export function readSelect(text: string): SelectClauses[] {
  const flat = blankLiterals(text).replace(/\s+/g, ' ').trim().replace(/^OPEN CURSOR (?:WITH HOLD )?\S+ FOR /i, '');
  if (!/^SELECT\b/i.test(flat)) return [];
  const { text: outer, inner } = withoutSubqueries(flat.replace(/^SELECT (?:SINGLE )?(?:FOR UPDATE )?(?:DISTINCT )?/i, ''));
  // A clause named at run time: `(gv_where)`, `(lt_fields)` — a name, not a field.
  const body = outer.replace(/(^|\s)\(\s*[\w/<>-]+\s*\)(?=\s|$)/g, "$1''");
  const parts: Record<string, string> = {};
  let at = 0;
  let name = 'LIST';
  for (const m of body.matchAll(CLAUSE)) {
    if ((m.index ?? 0) < at) continue;
    parts[name] = `${parts[name] ?? ''} ${body.slice(at, m.index)}`.trim();
    name = (m.slice(1).find(Boolean) ?? '').toUpperCase().replace('APPENDING', 'INTO');
    at = (m.index ?? 0) + m[0].length;
  }
  parts[name] = `${parts[name] ?? ''} ${body.slice(at)}`.trim();

  const sources = [...` JOIN ${parts.FROM ?? ''}`.matchAll(/\bJOIN \(* ?(\/?[a-z][\w/]*)(?: AS (\w+))?/gi)].map((m) => ({ table: m[1].toLowerCase(), alias: m[2]?.toLowerCase() ?? null }));
  const fields: SelectField[] = [];
  for (const item of items(parts.FIELDS ?? parts.LIST ?? '')) {
    if (item.startsWith('@')) continue;
    const alias = / AS (\w+)$/i.exec(item)?.[1]?.toLowerCase() ?? null;
    const read = fieldsIn(alias ? item.slice(0, item.length - alias.length - 4) : item);
    for (const f of read) fields.push({ ...f, into: read.length === 1 ? alias ?? f.field : null });
  }
  for (const m of (parts.WHERE ?? '').matchAll(/(?:^|[\s(])(?:([\w/]+)~)?([a-z_]\w*)\s*(?:=|<>|<=|>=|<|>|\b(?:EQ|NE|LT|LE|GT|GE|NOT|IN|BETWEEN|LIKE|IS)\b)/gi)) {
    if (!WORDS.has(m[2].toLowerCase())) fields.push({ of: m[1]?.toLowerCase() ?? null, field: m[2].toLowerCase(), into: null });
  }
  const target = /^@?(?:DATA\( ?)?(<?[\w/]+>?)/i.exec(parts.INTO ?? '')?.[1]?.toLowerCase() ?? null;
  return [{ sources, fields, target }, ...inner.flatMap(readSelect)];
}
