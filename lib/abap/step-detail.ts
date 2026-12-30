/**
 * What a step works on, read out of its own statement (engine 3.9.1): the texts and fields a list prints, the columns a
 * read brings back, the fields a change sets, the subject of a mail, the element of a form, the movement type of a goods
 * movement. `plain-language.ts` words the step; this module only finds what the code says beside the technique, so that
 * "Show the result list" becomes "Show totals: released, rejected" and two reads of one table can be told apart.
 *
 * Nothing is guessed: every part comes from a literal, a field the library knows or a name that is made of known words,
 * and a step whose statement says nothing more keeps its neutral name. Pure, no imports but types.
 */
export interface DetailStatement { line: number; endLine: number; text: string }

/** How the caller words the parts; each returns null where the code explains nothing. */
export interface DetailWords {
  /** A field or a variable: "Personnel number". */
  field(identifier: string): string | null;
  /** One row of an internal table or a structure: "certificate". */
  item(identifier: string): string | null;
  /** Several of them. */
  items(identifier: string): string | null;
  /** A text of the program in English, or null where it cannot be read in full. */
  text(literal: string): string | null;
  /** The value of a literal or a constant. */
  value(operand: string): string | null;
  /** Is the variable a number (a counter, an amount)? */
  numeric(identifier: string): boolean;
}

const lower = (text: string): string => (/^[A-Z][A-Z0-9/]/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
const unique = (list: string[]): string[] => [...new Set(list)];
const unquoted = (literal: string): string => literal.slice(1, -1).replace(/''/g, "'");
const NAME = String.raw`<?[a-z_/][\w/]*>?(?:-[\w/]+)?`;

/** As many parts as fit, joined as a list; '' when not one does. */
function listed(head: string, parts: readonly string[], room: number): string {
  const all = unique(parts.map(lower));
  for (let n = Math.min(all.length, 4); n > 0; n--) {
    const some = all.slice(0, n);
    const joined = n === 1 ? some[0] : `${some.slice(0, -1).join(', ')} and ${some[n - 1]}`;
    if (head.length + joined.length <= room) return `${head}${joined}`;
  }
  return '';
}

interface Printed { literal?: string; name?: string }

/** Options of a `WRITE` that carry an operand of their own, which is not printed. */
const WRITE_OPERAND = /\b(?:UNDER|CURRENCY|UNIT|USING\s+EDIT\s+MASK|ROUND|DECIMALS|EXPONENT|COLOR(?:\s*=)?|INTENSIFIED|INVERSE|HOTSPOT|INPUT|AS)\s+(?:'(?:[^']|'')*'|[\w<>-]+)/gi;
const WRITE_WORD = /\b(?:NO-GAP|NO-ZERO|NO-SIGN|LEFT-JUSTIFIED|RIGHT-JUSTIFIED|CENTERED|ON|OFF|QUICKINFO|NO-GROUPING|DD\/MM\/YYYY|MM\/DD\/YYYY|DD\/MM\/YY|DDMMYY|YYMMDD|AT)\b/gi;

function printed(text: string): Printed[] {
  const body = /^WRITE\b\s*:?\s*([\s\S]*)$/i.exec(text)?.[1];
  if (body === undefined || /\bTO\s+[\w<>-]+/i.test(body.replace(/'(?:[^']|'')*'/g, ''))) return [];
  const out: Printed[] = [];
  for (const token of body.replace(WRITE_OPERAND, ' ').replace(WRITE_WORD, ' ').matchAll(/'(?:[^']|'')*'|`[^`]*`|<?[a-z_][\w]*>?(?:-[\w]+)?|[^\s'`]+/gi)) {
    const t = token[0];
    if (/^['`]/.test(t)) out.push({ literal: unquoted(t) });
    else if (/^<?[a-z_]/i.test(t) && !/^(?:sy|syst|text|sym|icon)-/i.test(t)) out.push({ name: t });
  }
  return out;
}

/** What a run of list output shows, or null. `heading`: the output stands in the page header. */
export function printedDetail(statements: readonly DetailStatement[], heading: boolean, words: DetailWords, room: number): string | null {
  const parts = statements.flatMap((s) => printed(s.text));
  const said = (p: Printed): string | null => {
    const text = p.literal !== undefined ? words.text(p.literal.replace(/[\s:.=]+$/, '').trim()) : null;
    return text && text.replace(/[^A-Za-z]/g, '').length > 2 ? text : null;
  };
  // A text right before a number of the run ("Released:", gv_ok): a total. A text before anything else is a title.
  const totals: string[] = [];
  parts.forEach((p, i) => {
    const next = parts[i + 1]?.name;
    if (p.literal === undefined || !next || next.includes('-') || !words.numeric(next)) return;
    const text = said(p) ?? words.field(next);
    if (text) totals.push(text);
  });
  if (totals.length > 1) return listed('Show totals: ', totals, room) || null;
  if (totals.length === 1) return listed('Show total: ', totals, room) || null;
  const names = parts.flatMap((p) => (p.name ? [p.name] : []));
  const texts = parts.flatMap((p) => said(p) ?? []);
  if (heading) return texts.length ? listed('Show the heading: ', texts, room) || null : null;
  if (!names.length) {
    if (parts.filter((p) => p.literal !== undefined).length > 2) return texts.length ? listed('Show the columns ', texts, room) || null : 'Show the column headings';
    return texts.length ? listed('Show: ', texts.slice(0, 1), room) || null : null;
  }
  // The rows of one table or structure: what one row is, then its fields.
  const owners = new Map<string, number>();
  for (const n of names) if (n.includes('-')) owners.set(n.split('-')[0], (owners.get(n.split('-')[0]) ?? 0) + 1);
  const owner = [...owners].sort((a, b) => b[1] - a[1])[0]?.[0];
  const fields = names.flatMap((n) => words.field(n) ?? []);
  const items = owner ? words.items(owner) : null;
  const title = texts[0];
  if (items) return listed(`List ${lower(items)}: `, title && names.length < 3 ? [title, ...fields] : fields, room) || `List ${lower(items)}`;
  if (title) return listed('Show ', [...texts, ...fields], room) || null;
  return fields.length ? listed('List ', fields, room) || null : null;
}

/** The columns a `SELECT` brings back, by name; `*`, a count and what is no plain column bring none. */
function selectedColumns(text: string): { columns: string[]; aggregate: string | null } {
  const list = /^SELECT\s+(?:SINGLE\s+)?(?:FOR\s+UPDATE\s+)?(?:DISTINCT\s+)?([\s\S]*?)\s+(?:FROM|INTO|APPENDING)\b/i.exec(text)?.[1] ?? '';
  const aggregate = /\b(SUM|MAX|MIN|AVG|COUNT)\s*\(/i.exec(list)?.[1]?.toUpperCase() ?? null;
  if (aggregate) return { columns: [...list.matchAll(/\b(?:SUM|MAX|MIN|AVG)\s*\(\s*(?:DISTINCT\s+)?([\w~]+)\s*\)/gi)].map((m) => m[1].split('~').pop() as string), aggregate };
  if (/[*(]/.test(list)) return { columns: [], aggregate: null };
  return { columns: list.split(/[\s,]+/).filter((c) => /^[\w~/]+$/.test(c) && !/^as$/i.test(c)).map((c) => c.split('~').pop() as string), aggregate: null };
}

/** The columns a statement's `WHERE` fixes, in order: `WHERE kunnr = … AND bukrs = …`. */
export function whereColumns(text: string): string[] {
  const where = /\bWHERE\s+([\s\S]*)$/i.exec(text.replace(/'(?:[^']|'')*'/g, "''"))?.[1] ?? '';
  return unique([...where.matchAll(/(?:^|\b(?:AND|OR|NOT)\s+|\(\s*)(?:\w+~)?([a-z_][\w]*)\s*(?:=|<>|<=|>=|<|>|\b(?:EQ|NE|LE|LT|GE|GT|IN|LIKE|BETWEEN|IS)\b)/gi)].map((m) => m[1].toLowerCase())).filter((c) => c !== 'mandt');
}

const AGGREGATE: Readonly<Record<string, string>> = { SUM: 'total', MAX: 'highest', MIN: 'lowest', AVG: 'average' };

/** What a read of a table nothing names brings back: "Read approval limit", "Read total amount", "… by plant". */
export function readDetail(text: string, words: DetailWords, room: number): string | null {
  const { columns, aggregate } = selectedColumns(text);
  const known = columns.flatMap((c) => words.field(c) ?? []);
  if (aggregate && AGGREGATE[aggregate] && known.length) {
    const word = aggregate === 'MAX' && /\bdate\b/i.test(known[0]) ? 'latest' : aggregate === 'MIN' && /\bdate\b/i.test(known[0]) ? 'earliest' : AGGREGATE[aggregate];
    return listed(`Read ${word} `, known.slice(0, 1), room) || null;
  }
  if (known.length && known.length * 2 >= columns.length) return listed('Read ', known, room) || null;
  return null;
}

/** The fields an `UPDATE … SET` changes. */
export function updatedFields(text: string, words: DetailWords): string[] {
  const set = /^UPDATE\s+[\w/]+\s+SET\s+([\s\S]+?)(?:\s+WHERE\b[\s\S]*)?$/i.exec(text)?.[1] ?? '';
  return [...set.replace(/'(?:[^']|'')*'/g, "''").matchAll(/(?:^|[\s,])([a-z_]\w*)\s*=\s*/gi)].flatMap((m) => words.field(m[1]) ?? []);
}

/** The structure an `INSERT`/`MODIFY`/`UPDATE … FROM` writes, or null. */
export const writtenFrom = (text: string): string | null =>
  /\bFROM\s+(?:TABLE\s+)?@?([\w<>]+)/i.exec(text)?.[1] ?? /^INSERT\s+INTO\s+[\w/]+\s+VALUES\s+@?([\w<>]+)/i.exec(text)?.[1] ?? null;

const parameterOf = (text: string, name: string): string | null => new RegExp(String.raw`\b${name}\s*=\s*('(?:[^']|'')*'|[\w<>-]+)`, 'i').exec(text)?.[1] ?? null;

/** The value a field was last given before a line, looking back no further than the routine's start. */
function lastValue(statements: readonly DetailStatement[], before: number, field: RegExp, words: DetailWords): string | null {
  for (let i = statements.length - 1; i >= 0; i--) {
    const s = statements[i];
    if (s.line >= before) continue;
    if (/^(?:FORM|METHOD|FUNCTION|MODULE|START-OF-SELECTION|END-OF-SELECTION)\b/i.test(s.text)) return null;
    const m = field.exec(s.text);
    if (m) return words.value(m[1]);
  }
  return null;
}

/**
 * What a called function module works on, by what its call and the lines before it fix. `name` is the plain wording of
 * the module; the answer is the whole label, or null.
 */
export function callDetail(
  module: string, name: string, text: string, line: number, statements: readonly DetailStatement[], words: DetailWords, room: number,
  meaning: { transaction(code: string): string | null; movement(type: string): string | null; infotype(type: string): string | null },
): string | null {
  const upper = module.toUpperCase();
  const said = (value: string | null | undefined) => (value ? words.text(value) : null);
  const literal = (parameter: string): string | null => { const p = parameterOf(text, parameter); return p ? words.value(p) : null; };
  if (/^SO_(?:NEW_DOCUMENT|DOCUMENT|OBJECT)/.test(upper)) {
    const subject = said(lastValue(statements, line, /-obj_(?:descr|des)\s*=\s*('(?:[^']|'')*'|[\w-]+)$/i, words) ?? undefined);
    return subject ? listed('Send mail: ', [subject], room) || null : null;
  }
  if (/^WRITE_FORM|^(?:OPEN|START)_FORM$/.test(upper)) {
    const element = literal('ELEMENT') ?? literal('FORM');
    const what = element ? words.text(element.replace(/[_-]+/g, ' ').toLowerCase()) ?? words.field(element) : null;
    const window = literal('WINDOW');
    const where = what ?? (window ? words.text(window.replace(/[_-]+/g, ' ').toLowerCase()) ?? words.field(window) : null);
    return where ? listed(`${name}: `, [where], room) || null : null;
  }
  if (/^BAPI_GOODSMVT_CREATE$|^MB_CREATE_GOODS_MOVEMENT$/.test(upper)) {
    const type = lastValue(statements, line, /(?:-|\b)(?:move_type|bwart)\s*=\s*('(?:[^']|'')*'|[\w-]+)$/i, words);
    const what = type ? meaning.movement(type) : null;
    return what ? listed('Post goods movement: ', [what], room) || null : null;
  }
  if (/^(?:HR_INFOTYPE_OPERATION|HR_READ_INFOTYPE)$/.test(upper)) {
    const type = literal('INFTY');
    const what = type ? meaning.infotype(type) : null;
    return what ? `${/READ/.test(upper) ? 'Read' : 'Maintain'} ${lower(what)}` : null;
  }
  if (upper === 'BDC_INSERT') {
    const code = literal('TCODE');
    const what = code ? meaning.transaction(code) : null;
    return what ? listed('Add to the input session: ', [what], room) || null : null;
  }
  if (/^(?:GUI|WS)_(?:UPLOAD|DOWNLOAD)$|^ALSM_EXCEL_TO_INTERNAL_TABLE$/.test(upper)) {
    const table = new RegExp(String.raw`\b(?:DATA_TAB|INTERN)\s*=\s*(${NAME})`, 'i').exec(text)?.[1];
    const items = table ? words.items(table) : null;
    if (!items) return null;
    return /DOWNLOAD/.test(upper) ? `Save ${lower(items)} to a file on the PC` : `Read ${lower(items)} from a file on the PC`;
  }
  return null;
}

/** What a person keeps on the screens of SAP's own dialog programs, by general knowledge of the transactions. */
const SCREEN_OF: Readonly<Record<string, string>> = {
  SAPMV45A: 'sales order', SAPMV50A: 'delivery', SAPMV60A: 'billing document', SAPMF05A: 'accounting document', SAPLF040: 'accounting document',
  SAPMF02D: 'customer', SAPMF02K: 'supplier', SAPLMGMM: 'material', SAPMM06E: 'purchase order', SAPMM06B: 'purchase requisition', SAPMM07M: 'goods movement',
  SAPMM07R: 'reservation', SAPLCOKO: 'production order', SAPLCOKO1: 'production order', SAPLCSDI: 'bill of material', SAPLCPDI: 'routing', SAPLIQS0: 'notification',
  SAPLCOIH: 'maintenance order', SAPMIEQ0: 'equipment', SAPMV13A: 'price condition', SAPMP50A: 'personnel master data', SAPLAIST: 'fixed asset', SAPMQEEA: 'inspection result',
  SAPLKMA1: 'cost center', SAPMKAUF: 'internal order', SAPLGL_ACCOUNT_MASTER_MAINTAIN: 'G/L account', SAPML03T: 'transfer order',
};

const literalsOf = (text: string): string[] => [...text.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].trim());
/** A field of a screen as a simulated entry names it, or the key pressed on it. */
const SCREEN_FIELD = /^(?:BDC_OKCODE|[A-Z][A-Z0-9_]{2,}-[A-Z][A-Z0-9_]+(?:\(\d+\))?)$/;
const helperOf = (text: string): string | undefined => /^(?:PERFORM\s*:?\s*)?(\w+)\s+USING\b/i.exec(text)?.[1]?.toLowerCase();
const openedScreen = (text: string): string | undefined => {
  const literals = literalsOf(text);
  return literals.some((l) => /^\d{3,4}$/.test(l)) ? literals.find((l) => /^SAP(?:M|L)[A-Z0-9_]+$/i.test(l))?.toUpperCase() : undefined;
};

/**
 * One line of a simulated entry — `PERFORM dynpro USING ' ' 'BKPF-BLDAT' g_date` — by the screen it fills in: "Fill in the
 * screen of the sales order". The helper is known by one of its calls opening a screen; every line of one screen has the
 * same name, so the map draws them as one step. A second helper that fills in the fields is known by the screen field it
 * is given (`'BKPF-BLDAT'`, `'BDC_OKCODE'`). Null for every other statement.
 */
export function screenEntryDetail(text: string, line: number, statements: readonly DetailStatement[]): string | null {
  const helper = helperOf(text);
  if (!helper) return null;
  const opened = statements.filter((s) => helperOf(s.text) && openedScreen(s.text));
  const fills = statements.some((s) => helperOf(s.text) === helper && literalsOf(s.text).some((l) => SCREEN_FIELD.test(l)));
  if (!fills && !opened.some((s) => helperOf(s.text) === helper)) return null;
  const before = opened.filter((s) => s.line <= line).pop();
  const kept = before ? SCREEN_OF[openedScreen(before.text) ?? ''] : undefined;
  return kept ? `Fill in the screen of the ${kept}` : 'Fill in the next screen';
}

/** What tells one call of a routine from another: a text or a field it is called with. */
export function argumentDetail(text: string, words: DetailWords): string | null {
  const args = /^PERFORM\b[\s\S]*?\b(?:USING|TABLES|CHANGING)\s+([\s\S]+)$/i.exec(text)?.[1] ?? /\(([\s\S]*)\)\s*$/.exec(text)?.[1];
  if (!args) return null;
  const texts: string[] = [];
  const names: string[] = [];
  for (const m of args.matchAll(/'(?:[^']|'')*'|`[^`]*`|<?[a-z_]\w*>?(?:-\w+)?(?:\s*=)?/gi)) {
    if (/^['`]/.test(m[0])) {
      const said = words.text(unquoted(m[0]).trim());
      if (said && said.replace(/[^A-Za-z]/g, '').length > 3) texts.push(said);
    } else if (!/=$|^(?:USING|CHANGING|TABLES|EXPORTING|IMPORTING|space|value)$/i.test(m[0])) {
      const said = words.field(m[0]);
      if (said) names.push(said);
    }
  }
  const best = texts.sort((a, b) => b.length - a.length)[0] ?? names[0];
  return best ? lower(best) : null;
}
