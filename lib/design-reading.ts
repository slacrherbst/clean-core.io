/**
 * What the Design screens of 3.9.3 are drawn from, read once from the source (DESIGN.md §2.13): the steps
 * with what each touches, the parts of the new solution, the objects with the method that takes each one over, the
 * decisions an architect has to take, and what could not be read.
 *
 * Everything here is put together from readings the product already has: the process description, the findings with
 * their catalog successors, the architecture contract, the access layer and the RAP names of the package scaffold, the
 * requirement sets, the coverage report. No engine reading changes, nothing is stored, no model is called.
 *
 * Heavy (it reads the source): the product imports it on demand (`hooks/useDesignReading.ts`), the demo runs it on the
 * server (`lib/demo-design.ts`). The words the pages say on top of it are in `lib/design-view.ts`, which is light.
 */
import type { ArchitectureContract } from './architecture-contract';
import type { ItFindingRow } from './it-findings';
import type { ProcessDocument } from './process-document';
import { stepRef, type PdStep } from './process-document';
import { stepName } from './process-document-outline';
import { buildProcessDocument } from './process-document-build';
import { buildProcessMapModel } from './process-map';
import { buildReadingExports } from './bpmn/export';
import { applyNaming, namingContextOf } from './process-naming';
import { designObjects, type ObjectLevel } from './design-views';
import { rapDeliveredFromSource, rapDesignNames, type RapVariant } from './design-post-checks';
import { readStatements } from './abap/statement-reader';
import { readBlocks } from './abap/block-structure';
import { readCallGraphFrom } from './abap/call-graph';
import { programNameOf } from './abap/callback-registrations';
import { gapsOfRun } from './abap/gaps-of-run';
import { accessPointsOf } from './transformation/access-layer';
import { readExternalEffects, unreachedRanges } from './transformation/external-effects';
import { buildNfrSet } from './non-functional-requirements';
import { buildRequirementSet } from './functional-requirements';

export interface Lines {
  lineStart: number;
  lineEnd: number;
}

/** One step of today's process, with the SAP objects its lines use. */
export interface DesignStep {
  id: string;
  ref: string;
  name: string;
  today: string;
  /** Early ends inside the step. */
  stops: number;
  lines: Lines[];
  /** The step's lines with those of every routine it calls: where a rule or an object belongs to it. */
  within: Lines[];
  reads: string[];
  writes: string[];
  /** Objects of the step that SAP names no successor for. */
  open: string[];
  /** SAP tables the step writes directly. */
  direct: string[];
  /** How many of its objects have a named released successor. */
  named: number;
  /** Lines of the step where the program saves for good. */
  commits: number[];
}

export interface DesignObjectRow {
  name: string;
  level: ObjectLevel;
  uses: string;
  lines: number[];
  successor: string | null;
  /** The engine's word for how sure the successor is (`successorSource`). */
  confidence?: string | null;
  /** The method of the access class that would take it over, as the scaffold names it; null where it needs none. */
  method: string | null;
  own: boolean;
}

export type DecisionKind = 'write' | 'screen' | 'call' | 'class' | 'read' | 'file';

export interface DesignOpenDecision {
  object: string;
  level: ObjectLevel;
  kind: DecisionKind;
  lines: number[];
  successor: string | null;
}

export interface DesignUnread {
  what: string;
  why: string;
  line: number;
  missing: boolean;
}

export interface DesignCode {
  /** The statement as the source writes it, shortened. */
  text: string;
  line: number;
}

export interface DesignReading {
  /** The program's own name (`Z_MM_PO_APPROVAL`), or null. */
  program: string | null;
  lineCount: number;
  routines: number;
  route: 'rap' | 'cap' | null;
  /** Names of the planned RAP objects; null on the CAP route or where the source gave none. */
  rap: { variant: RapVariant; root: string; projection: string; behaviorPool: string; table: string; logic: string; accessClass: string | null; accessMethods: number; binding: string | null; entity: string; query: string; job: string | null } | null;
  screen: boolean;
  /** Where the input is asked for, and where the result list is written. */
  inputs: Lines[];
  list: Lines[];
  steps: DesignStep[];
  objects: DesignObjectRow[];
  byLevel: Record<ObjectLevel, number>;
  decisions: DesignOpenDecision[];
  unread: DesignUnread[];
  save: { commits: DesignCode[]; calls: string[] };
  lock: { first: DesignCode | null; taken: boolean };
  authority: { checks: DesignCode[]; objects: string[]; at: number[] };
  messages: { first: DesignCode | null; stop: number; warn: number; lines: number[] };
  nfr: Array<{ key: string; label: string; items: Array<{ text: string; lines: Lines[]; open: boolean; owner: string | null }> }>;
  functional: { total: number; must: number; open: number } | null;
}

export interface DesignReadingInput {
  source: string;
  engineVersion: string | null;
  findings: readonly ItFindingRow[];
  contract: ArchitectureContract | null;
  /** The process description, where the caller has it already. */
  document?: ProcessDocument | null;
}

const CUSTOMER = /^(?:Z|Y|\/)/i;
/** What the engine could not look into. A named local call is an object of its own and stands in the object table. */
const UNREAD_GAPS = new Set<string>(['include-not-read', 'dynamic-invocation', 'dynamic-target', 'generated-code', 'macro']);
const quiet = <T,>(read: () => T, otherwise: T): T => {
  try {
    return read();
  } catch {
    return otherwise;
  }
};
const oneLine = (text: string, max = 110) => {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/** The lines of a list of statements: one range for those that stand together, a further one after every gap of more than 30 lines. */
const spanOf = (list: ReadonlyArray<{ lineStart: number; lineEnd: number }>): Lines[] => {
  const out: Lines[] = [];
  for (const { lineStart, lineEnd } of list) {
    const last = out[out.length - 1];
    if (last && lineEnd - last.lineStart <= 30) last.lineEnd = Math.max(last.lineEnd, lineEnd);
    else out.push({ lineStart, lineEnd });
  }
  return out;
};

/** A step's own lines, then the routines it performs, and theirs. */
export function linesWithCalls(graph: Pick<ReturnType<typeof readCallGraphFrom>, 'performs' | 'forms'>, own: readonly Lines[]): Lines[] {
  const out: Lines[] = own.map((a) => ({ lineStart: a.lineStart, lineEnd: a.lineEnd }));
  const seen = new Set<string>();
  for (let i = 0; i < out.length; i += 1) {
    for (const p of graph.performs) {
      if (!p.target || seen.has(p.target) || p.lineStart < out[i].lineStart || p.lineStart > out[i].lineEnd) continue;
      seen.add(p.target);
      const form = graph.forms.find((f) => f.name === p.target);
      if (form) out.push({ lineStart: form.lineStart, lineEnd: form.lineEnd });
    }
  }
  return out;
}

/** What the engine could not look into: code that was not uploaded, and names that exist only while the program runs. */
export function unreadOf(source: string, engineVersion?: string | null): DesignUnread[] {
  // The gaps of this run's own engine, as every other page counts them.
  return quiet(() => gapsOfRun(source, engineVersion).unassessed, [])
    .filter((u) => UNREAD_GAPS.has(u.gap))
    .map((u) => ({ what: oneLine(u.snippet, 60).replace(/\.$/, ''), why: u.why, line: u.line, missing: u.gap === 'include-not-read' }));
}

/** The process description of a source, built as the Documentation tool builds it. */
export function documentOfSource(source: string, engineVersion: string | null): ProcessDocument | null {
  return quiet(() => {
    const { bpmn, technical } = buildReadingExports(source, { processName: programNameOf(readStatements(source)) ?? 'Program', sourceFileName: 'source.abap' });
    const map = buildProcessMapModel({ bpmn, technical, named: applyNaming(namingContextOf(source), null, 'no-key'), fileName: 'source.abap' });
    return buildProcessDocument({ source, map, engineVersion });
  }, null);
}

function kindOf(kinds: readonly string[], name: string): DecisionKind {
  if (kinds.includes('standard-table-write')) return 'write';
  if (kinds.includes('bdc')) return 'screen';
  if (/^GUI_|FRONTEND/i.test(name)) return 'file';
  if (/^(?:CL|IF|CX)_/i.test(name)) return 'class';
  if (kinds.includes('standard-table-read')) return 'read';
  return 'call';
}
/** Creating and changing first, then what is only read: the order an architect settles them in. */
const DECISION_ORDER: readonly DecisionKind[] = ['call', 'write', 'screen', 'class', 'file', 'read'];

export function readDesign({ source: raw, engineVersion, findings, contract, document: given }: DesignReadingInput): DesignReading {
  const source = raw.replace(/\r\n?/g, '\n');
  const statements = readStatements(source);
  const graph = readCallGraphFrom(statements, readBlocks(statements));
  const program = programNameOf(statements);
  const route = contract ? (contract.route.chosen === 'side-by-side-cap' ? 'cap' : 'rap') : null;
  const objects = designObjects(findings);
  const kinds = new Map<string, string[]>();
  for (const f of findings) if (f.objectName) kinds.set(f.objectName.toUpperCase(), [...(kinds.get(f.objectName.toUpperCase()) ?? []), f.kind]);

  /* ---- the access layer, as the package scaffold plans it ---- */
  const points = quiet(() => {
    const effects = readExternalEffects({ statements, graph, source }, { notCarried: unreachedRanges(graph), program });
    return accessPointsOf({ statements, graph }, { customerWrites: true, files: true, effects }).points;
  }, []);
  const methodAt = (name: string, lines: readonly number[]): string | null => {
    const own = points.filter((p) => p.object.toUpperCase() === name || (p.query?.tables ?? []).some((t) => t.toUpperCase() === name));
    const hits = own.length > 0 ? own : points.filter((p) => p.lines.some((l) => lines.includes(l)));
    if (hits.length === 0) return null;
    return hits.length > 1 ? `${hits[0].method}, +${hits.length - 1}` : hits[0].method;
  };

  const delivered = route === 'cap' ? null : rapDeliveredFromSource(source);
  const names = rapDesignNames(program);
  const has = (name: string) => delivered?.objects.some((o) => o.name.toLowerCase() === name.toLowerCase()) ?? false;

  /* ---- what the statements show ---- */
  const at = (s: { text: string; lineStart: number }): DesignCode => ({ text: oneLine(s.text), line: s.lineStart });
  const matching = (re: RegExp) => statements.filter((s) => re.test(s.text.trim()));
  const commits = matching(/^COMMIT\s+WORK\b|^CALL\s+FUNCTION\s+'BAPI_TRANSACTION_COMMIT'/i);
  const checks = matching(/^AUTHORITY-CHECK\b/i);
  const messages = matching(/^MESSAGE\b/i);
  const stops = messages.filter((s) => /^MESSAGE\s+(?:[EAX]\d{3}\b|.*\bTYPE\s+'[EAX]')/i.test(s.text.trim().replace(/\s+/g, ' ')));
  const writes = matching(/^(?:UPDATE|INSERT|MODIFY|DELETE)\s+(?!TABLE\b|LINES\b|ADJACENT\b|LS_|LT_|GT_|GS_|IT_|WA_|<|DATABASE\b|REPORT\b|SCREEN\b)/i).filter((s) =>
    findings.some((f) => /write/.test(f.kind) && f.lineStart >= s.lineStart && f.lineStart <= s.lineEnd),
  );
  const directWrite = writes.find((s) => findings.some((f) => f.kind === 'standard-table-write' && f.lineStart >= s.lineStart && f.lineStart <= s.lineEnd));

  /* ---- the steps ---- */
  const doc = given ?? documentOfSource(source, engineVersion);
  // What a step does today: what it touches, then what it checks, in the words of the process description.
  const lower = (t: string) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  const unread = unreadOf(source, engineVersion);
  // A step the description has no words for is said to be that, never left as an empty cell.
  const nothingSaid = (body: readonly { lineStart: number; lineEnd: number }[]) =>
    unread.some((u) => !u.missing && body.some((a) => a.lineStart <= u.line && u.line <= a.lineEnd)) ? 'Calls something that is chosen while the program runs.' : 'The code names nothing here that we could put into words.';
  const todayOf = (s: PdStep): string => {
    const body = s.anchors.slice(-1);
    const own = (l: readonly { lineStart: number; lineEnd: number }[]) => l.some((x) => body.some((y) => y.lineStart <= x.lineStart && x.lineEnd <= y.lineEnd));
    const checks = [...new Set((doc?.rules ?? []).filter((r) => /^BR-/.test(r.ref) && r.condition && !/^Always/.test(r.condition) && own(r.anchors)).map((r) => lower(r.condition.replace(/\s*\(only inside.*\)$/, ''))))];
    const touches = (s.line ?? '').replace(/;? ?can end early/i, '').replace(/\.$/, '').trim();
    const out = (doc?.outputs ?? []).find((o) => own(o.anchors))?.what.replace(/\.$/, '') ?? '';
    const said = touches || (checks.length === 0 ? out : '');
    return [said ? `${said}.` : '', checks.length > 0 ? `It checks: ${checks.slice(0, 3).join('; ')}${checks.length > 3 ? `, and ${checks.length - 3} more` : ''}.` : ''].filter(Boolean).join(' ') || s.does[0]?.text || nothingSaid(body);
  };
  const steps: DesignStep[] = (doc?.overview.path ?? [])
    .filter((e): e is PdStep => e.kind === 'step')
    .map((s) => {
      const within = linesWithCalls(graph, s.anchors);
      const inside = (line: number) => within.some((a) => a.lineStart <= line && line <= a.lineEnd);
      const touched = objects.rows.filter((o) => o.lines.some(inside));
      return {
        id: s.id,
        ref: stepRef(s),
        name: stepName(s),
        today: todayOf(s),
        stops: (doc?.exceptions ?? []).filter((e) => e.anchors.some((a) => inside(a.lineStart))).length,
        lines: s.anchors.slice(-1).map((a) => ({ lineStart: a.lineStart, lineEnd: a.lineEnd })),
        within,
        reads: (s.touches?.reads ?? []).map((o) => o.plain ?? o.name),
        writes: (s.touches?.writes ?? []).map((o) => o.plain ?? o.name),
        open: touched.filter((o) => o.level !== 'none' && !CUSTOMER.test(o.name) && !o.successor).map((o) => o.name),
        named: touched.filter((o) => o.successor).length,
        commits: commits.filter((c) => inside(c.lineStart)).map((c) => c.lineStart),
        direct: findings.filter((f) => f.kind === 'standard-table-write' && inside(f.lineStart) && f.objectName).map((f) => f.objectName!.toUpperCase()),
      };
    });

  /* ---- decisions: no named successor, and every direct write into an SAP table ---- */
  const decisions: DesignOpenDecision[] = objects.rows
    .filter((o) => !CUSTOMER.test(o.name) && o.level !== 'none' && o.level !== 'A')
    .filter((o) => !/^BAPI_TRANSACTION_/.test(o.name))
    .map((o) => ({ object: o.name, level: o.level, kind: kindOf(kinds.get(o.name) ?? [], o.name), lines: o.lines, successor: o.successor }))
    .filter((d) => !d.successor || d.kind === 'write')
    .map((d) => (d.kind === 'write' ? { ...d, lines: findings.filter((f) => f.kind === 'standard-table-write' && f.objectName?.toUpperCase() === d.object).map((f) => f.lineStart) } : d))
    .sort((a, b) => DECISION_ORDER.indexOf(a.kind) - DECISION_ORDER.indexOf(b.kind) || (a.lines[0] ?? 0) - (b.lines[0] ?? 0));

  const nfr = quiet(() => buildNfrSet({ source, engineVersion }), null);
  const functional = quiet(() => buildRequirementSet({ source, levels: [...findings], engineVersion }).counts, null);

  return {
    program,
    lineCount: source.split('\n').length,
    routines: matching(/^(?:FORM|METHOD)\s/i).length,
    route,
    rap: delivered
      ? {
          variant: delivered.variant ?? 'custom-entity',
          root: names.root,
          projection: names.projection,
          behaviorPool: names.behaviorPool,
          table: names.table,
          logic: names.logic,
          accessClass: has(names.accessClass) ? names.accessClass : null,
          accessMethods: points.length,
          binding: has(names.serviceBinding) ? names.serviceBinding : null,
          entity: names.entity,
          query: names.query,
          job: has(names.job) ? names.job : null,
        }
      : null,
    screen: matching(/^(?:PARAMETERS?|SELECT-OPTIONS)\b|^CALL\s+SCREEN\b/i).length > 0,
    inputs: spanOf(matching(/^(?:PARAMETERS?|SELECT-OPTIONS)\b/i)),
    list: spanOf(matching(/^(?:WRITE|ULINE)\b(?!.*\bTO\b)/i)),
    steps,
    objects: objects.rows.map((o) => ({
      name: o.name,
      level: o.level,
      uses: o.uses.join(', '),
      lines: o.lines,
      successor: o.successor,
      confidence: o.confidence,
      method: methodAt(o.name, o.lines),
      own: CUSTOMER.test(o.name),
    })),
    byLevel: objects.byLevel,
    decisions,
    unread,
    save: { commits: commits.map(at), calls: [...new Set(objects.rows.filter((o) => /^BAPI_/.test(o.name) && !/^BAPI_TRANSACTION_/.test(o.name)).map((o) => o.name))] },
    lock: { first: directWrite ? at(directWrite) : writes[0] ? at(writes[0]) : null, taken: matching(/^CALL\s+FUNCTION\s+'ENQUEUE_/i).length > 0 },
    authority: {
      checks: checks.map(at),
      objects: [...new Set(checks.map((s) => /OBJECT\s+'([^']+)'/i.exec(s.text)?.[1]).filter((o): o is string => !!o))],
      at: checks.map((s) => s.lineStart),
    },
    messages: {
      first: messages.length > 0 ? at(stops[0] ?? messages[0]) : null,
      stop: stops.length,
      warn: messages.length - stops.length,
      lines: messages.map((s) => s.lineStart),
    },
    nfr: nfr
      ? nfr.categories.map((c) => ({
          key: c.category,
          label: c.label,
          items: [
            ...nfr.requirements.filter((r) => r.category === c.category).map((r) => ({ text: r.statement, lines: r.anchors.map((a) => ({ lineStart: a.lineStart, lineEnd: a.lineEnd })), open: false, owner: null })),
            ...nfr.questions.filter((q) => q.category === c.category).map((q) => ({ text: q.question, lines: q.anchors.map((a) => ({ lineStart: a.lineStart, lineEnd: a.lineEnd })), open: true, owner: q.owner === 'business' ? 'Business' : 'IT operations' })),
          ],
        }))
      : [],
    functional: functional ? { total: functional.total, must: functional.must, open: functional.open } : null,
  };
}
