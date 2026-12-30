/**
 * What the solution design says against what the generated RAP package holds — "design says X, package delivers Y".
 *
 * The design is model text, the package is written by the engine; both travel in one ZIP. Before 3.9.0 a design that
 * promised audit fields, a business event or a posting through a released API stood beside a package without them, and
 * nothing said so. This module holds a fixed list of promises (`PROMISES`) and the design's artifact list against the
 * package's own files, and returns each difference with the sentence of the design it comes from.
 *
 * It reads words, so it is a check of the listed points and no more: `GAP_POINTS` names them wherever the result is
 * shown, and "no difference" is always said of these points only. A sentence that says a thing is absent ("no draft
 * handling") promises nothing. The options the design compares and its roadmap are not read: they describe other
 * targets and later steps, not this package.
 *
 * Pure: no React, no Firestore, no model.
 */

import { postCheckDesign } from './design-post-checks';
import { cleanAndParseJSON } from './design-response';
import { rapOpenDecisionsIn } from './transformation/rap-decisions';
import { rapSaverUnwired } from './transformation/rap-save';

export interface DesignPackageGap {
  key: string;
  /** What the design says, in its own words where it is a sentence. */
  design: string;
  /** What the package delivers instead. */
  delivered: string;
}

export interface DesignPackageReading {
  gaps: DesignPackageGap[];
}

interface PackageFile {
  path: string;
  content: string;
}

/** The points compared, in words, for the line under the list. */
export const GAP_POINTS =
  'the objects the design lists, audit fields, the fields a run is recorded with, saving through a released API, draft handling, business events, an application job, the application log and communication objects';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Parts of the design that describe other targets or later steps, and its file list (compared as objects). */
const NOT_READ = /^(?:projectStructure|roadmap|.*(?:option|alternative|comparison).*)$/i;

/** Every sentence of the design, in order. */
function sentencesOf(design: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === 'string') {
      for (const s of v.replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?]+(?=\s|$)|\.(?=\S)[^.!?]*)*/g) ?? []) if (s.trim()) out.push(s.trim());
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (isObj(v)) for (const [k, x] of Object.entries(v)) if (!NOT_READ.test(k)) walk(x);
  };
  walk(design);
  return out;
}

/** Said to be absent: the words just before the term, or "is not used/needed" just after it. */
function negated(sentence: string, at: number, length: number): boolean {
  return (
    /\b(?:no|not|without|never|instead of|rather than|neither|nor|lacks?|omits?)\b[^,;:]{0,30}$/i.test(sentence.slice(0, at)) ||
    /^[^,;:]{0,30}\b(?:is|are|was|were)\s+(?:not\b|unnecessary|omitted|out of scope)/i.test(sentence.slice(at + length))
  );
}

/** The first sentence that promises the term, or null. */
function promiseOf(sentences: readonly string[], term: RegExp, beside?: RegExp): string | null {
  for (const s of sentences) {
    const m = term.exec(s);
    if (m && (!beside || beside.test(s)) && !negated(s, m.index, m[0].length)) return s;
  }
  return null;
}

const quoted = (s: string) => `"${s.length > 240 ? `${s.slice(0, 239)}…` : s}"`;
const listed = (names: readonly string[], max = 8) => names.slice(0, max).join(', ') + (names.length > max ? ` and ${names.length - max} more` : '');

/** The four audit fields a RAP record carries, by the names SAP's own examples and the scaffold use. */
const AUDIT_FIELDS: ReadonlyArray<{ word: string; field: RegExp }> = [
  { word: 'created by', field: /^(?:created_?by|erna[mn]e?)$/i },
  { word: 'created at', field: /^(?:created_?(?:at|on)|erdat)$/i },
  { word: 'changed by', field: /^(?:(?:local_)?(?:last_)?changed_?by|aenam)$/i },
  { word: 'changed at', field: /^(?:(?:local_)?last_changed(?:_?(?:at|on))?|changed_?(?:at|on)|aedat)$/i },
];
const AUDIT_ALL = /\baudit(?:ing)?[- ](?:fields?|columns?|data|information|attributes?|trail)\b|\badministrative (?:fields?|data)\b/i;
const AUDIT_ONE = /\b(?:(?:local_)?(?:last_)?changed_(?:by|at|on)|created_(?:by|at|on))\b/gi;

/** What a design says a run is recorded with, and how a field that holds it is named. */
const RECORDED: ReadonlyArray<{ key: string; word: string; term: RegExp; field: RegExp }> = [
  { key: 'status', word: 'status', term: /\bstatus(?:es)?\b/i, field: /stat/i },
  { key: 'key-date', word: 'key date', term: /\bkey[- ]dates?\b/i, field: /dat|dt(?:_|$)|day/i },
  { key: 'test-run', word: 'test run', term: /\btest[- ]?(?:run|mode)s?\b|\bsimulation (?:flag|indicator)\b/i, field: /test|simu/i },
  { key: 'result', word: 'result or message', term: /\b(?:results?|messages?)\b/i, field: /result|mess|msg|status/i },
];
const RECORDING = /\b(?:persist(?:s|ed|ence|ing)?|record(?:s|ed|ing)?|log(?:s|ged|ging)?|table|stor(?:e|es|ed|ing)|saves?|saved)\b/i;

const SAVES_THROUGH_API =
  /\b(?:save_modified|save sequence|saver|(?:un)?managed save|additional save)\b|\b(?:posts?|posted|posting|updates?|updated|changes?|changed|creates?|created|writes?|written)\b[^.;]{0,80}\b(?:released|EML|BAPI|I_\w+TP(?:_\d+)?|APIs?)\b/i;

/** A change of data promised through a released API — a write, never a read, and the API named as one. */
const POSTS_THROUGH_RELEASED_API =
  /\b(?:sav(?:es?|ed|ing)|post(?:s|ed|ing)?|updat(?:es?|ed|ing)|chang(?:es?|ed|ing)|creat(?:es?|ed|ing)|writ(?:es?|ten|ing))\b(?:(?!\b(?:read|not?|without)\b)[^.;]){0,80}\b(?:released\s+(?:[\w-]+\s+){0,3}(?:APIs?|interfaces?|business objects?)|BAPI\w*|I_\w+TP(?:_\d+)?)\b/i;
/** A statement that posts through one: EML on an SAP business object, or a function module of SAP's own that is not named as a read. */
const POSTS_TO_SAP = /\bMODIFY\s+ENTIT(?:Y|IES)\s+(?:OF\s+)?I_\w+|\bCALL\s+FUNCTION\s+'(?![YZ])(?!\w*_(?:GET|READ|EXIST|DISPLAY|CHECK|SELECT|SEARCH|COMMIT|ROLLBACK)\w*')/i;

/** The record table's field names, or null when the package has no table. */
function tableOf(files: readonly PackageFile[]): { name: string; fields: string[] } | null {
  const f = files.find((x) => /\.tabl\.xml$/i.test(x.path));
  if (!f) return null;
  return {
    name: f.path.split('/').pop()!.replace(/\.tabl\.xml$/i, '').toUpperCase(),
    fields: [...f.content.matchAll(/<FIELDNAME>([^<]+)<\/FIELDNAME>/g)].map((m) => m[1].trim()).filter((n) => !n.startsWith('.')),
  };
}

/**
 * The comparison, or null when there is nothing to compare: no design, a CAP design, or no ABAP package.
 * `engineVersion`: the engine of the project's run; it decides what is derived from the source where the files name no object.
 */
export function readDesignAgainstPackage(design: string | null | undefined, files: readonly PackageFile[] | null, code?: string | null, engineVersion?: string | null): DesignPackageReading | null {
  if (typeof design !== 'string' || !design.trim() || !files || !files.some((f) => /\.(?:abap|asddls)$/i.test(f.path))) return null;
  let parsed: unknown;
  try {
    parsed = cleanAndParseJSON(design);
  } catch {
    return null;
  }
  if (!isObj(parsed)) return null;
  const post = postCheckDesign(parsed, code ?? null, files.map((f) => f.path), engineVersion);
  if (post.route !== 'rap') return null;

  const gaps: DesignPackageGap[] = [];
  const sentences = sentencesOf(post.design);
  const src = files.filter((f) => f.path.startsWith('src/'));
  const all = src.map((f) => f.content).join('\n');
  const abap = src.filter((f) => /\.abap$/i.test(f.path)).map((f) => f.content.replace(/^\s*[*"].*$/gm, '')).join('\n');
  const bdef = src.filter((f) => /\.asbdef$/i.test(f.path)).map((f) => f.content.replace(/\/\/.*$/gm, '')).join('\n');
  const table = tableOf(src);

  if (post.beyond.length) {
    gaps.push({
      key: 'objects',
      design: `lists ${listed(post.beyond.map((p) => `\`${p}\``))}`,
      delivered: `none of ${post.beyond.length === 1 ? 'it' : 'these'}: the scaffold does not generate ${post.beyond.length === 1 ? 'this object' : 'these objects'}`,
    });
  }

  const one = promiseOf(sentences, new RegExp(AUDIT_ONE.source, 'i'));
  const audit = promiseOf(sentences, AUDIT_ALL) ?? one;
  if (audit) {
    const named = audit === one ? [...audit.matchAll(AUDIT_ONE)].map((m) => m[0]) : [];
    const wanted = named.length ? AUDIT_FIELDS.filter((a) => named.some((n) => a.field.test(n))) : AUDIT_FIELDS;
    const missing = wanted.filter((a) => !table?.fields.some((f) => a.field.test(f)));
    if (missing.length) {
      gaps.push({
        key: 'audit-fields',
        design: quoted(audit),
        delivered: table ? `the record table ${table.name} without ${missing.map((m) => m.word).join(', ')}` : 'no table: the package keeps no record a run could be audited by',
      });
    }
  }

  for (const r of RECORDED) {
    const said = promiseOf(sentences, r.term, RECORDING);
    if (!said || table?.fields.some((f) => r.field.test(f))) continue;
    gaps.push({
      key: `record-${r.key}`,
      design: quoted(said),
      delivered: table ? `no field of the record table ${table.name} is named for the ${r.word}` : `no table that could hold the ${r.word}`,
    });
  }

  const saves = promiseOf(sentences, SAVES_THROUGH_API);
  const posts = promiseOf(sentences, POSTS_THROUGH_RELEASED_API);
  if (saves || posts) {
    const access = src.filter((f) => /_access\.clas\.abap$/i.test(f.path));
    const open = access.reduce((n, f) => n + (f.content.match(/@cc-open ACCESS:/g)?.length ?? 0), 0);
    const decisions = rapOpenDecisionsIn(access).length;
    if (src.some((f) => rapSaverUnwired(f.content))) {
      gaps.push({ key: 'saving', design: quoted((saves ?? posts)!), delivered: 'a saver that is not wired: SAVE_MODIFIED writes nothing yet' });
    } else if (open > 0) {
      gaps.push({
        key: 'saving',
        design: quoted((saves ?? posts)!),
        delivered:
          `an access layer in which ${open} method${open === 1 ? '' : 's'} still raise${open === 1 ? 's' : ''} until connected`
          + (decisions ? `, ${decisions} of them waiting for a decision because no released API is known (TRACE.md lists them)` : ''),
      });
    } else if (posts && !POSTS_TO_SAP.test(abap)) {
      gaps.push({
        key: 'saving',
        design: quoted(posts),
        delivered: 'no statement that posts through one: no MODIFY ENTITIES on an SAP business object and no call of an SAP function module',
      });
    }
  }

  const simple: ReadonlyArray<{ key: string; term: RegExp; holds: boolean; delivered: string }> = [
    { key: 'draft', term: /\bdraft(?:[- ](?:handling|enabled|tables?|support|capabilit\w+|actions?))\b|\bwith draft\b/i, holds: /\bwith\s+draft\b/i.test(bdef), delivered: 'a business object without draft' },
    { key: 'events', term: /\bbusiness events?\b|\bRAISE ENTITY EVENT\b|\bevent mesh\b/i, holds: /\bevent\s+\w+/i.test(bdef) && /\bRAISE\s+ENTITY\s+EVENT\b/i.test(abap), delivered: 'no business event: no behavior definition declares one' },
    { key: 'job', term: /\bapplication jobs?\b/i, holds: /\bif_apj_\w+/i.test(all), delivered: 'no application job class' },
    { key: 'application-log', term: /\bapplication log(?:s|ging)?\b|\bBALI\b|\bCL_BALI_\w+/i, holds: /\bcl_bali_\w+/i.test(abap), delivered: 'no write to the application log' },
    { key: 'communication', term: /\bcommunication (?:scenarios?|arrangements?|systems?)\b/i, holds: src.some((f) => /\.(?:sco1|sco3|sia\d)\./i.test(f.path)), delivered: 'no communication scenario or outbound service: they are set up in your system' },
  ];
  for (const p of simple) {
    if (p.holds) continue;
    const said = promiseOf(sentences, p.term);
    if (said) gaps.push({ key: p.key, design: quoted(said), delivered: p.delivered });
  }
  return { gaps };
}

/** One difference as a line: "Design says …; package delivers …". */
export const gapLine = (g: DesignPackageGap): string => `Design says: ${g.design} — package delivers: ${g.delivered}.`;

/** The STATUS.md section: every difference, or that none was found in the points compared. */
export function designPackageLines(reading: DesignPackageReading | null | undefined): string[] {
  if (!reading) return [];
  const lines = ['## Design and package', ''];
  if (reading.gaps.length) {
    lines.push('Where the solution design (`docs/solution-design.md`) says something this package does not deliver:', '');
    for (const g of reading.gaps) lines.push(`- ${gapLine(g)}`);
  } else lines.push('No difference was found in the points compared.');
  lines.push('', `Compared by the engine, from the design's words and the package's files: ${GAP_POINTS}. Nothing else in the design was compared.`, '');
  return lines;
}
