/**
 * What a reader must know before opening a file of the delivery package (3.9.0; external test of three packages): who
 * wrote which part, how much of the code is written, and what the activation check read. README.md and STATUS.md say it
 * with the words of this module, so the two cannot differ.
 *
 * Pure.
 */

import type { AnalysisModelFacts, BundleEntry, DeliveryFacts, PackageAiGeneration } from './delivery-package';
import { providerLabelOfReceiptId } from './model-providers';
import type { AbapActivation } from './transformation/check-words';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ------------------------------------------------------------ who wrote what */

export interface AuthorshipRow {
  part: string;
  writtenBy: string;
  /** Provider and model as recorded, "not recorded", or "—" where no model wrote anything. */
  model: string;
}

const NOT_RECORDED = 'Provider and model not recorded';

function modelWords(s: { provider: string | null; model: string | null; keyOwner: string | null } | null | undefined): string {
  if (!s?.provider || !s.model) return NOT_RECORDED;
  return `${providerLabelOfReceiptId(s.provider)} · ${s.model}${s.keyOwner ? ` · ${s.keyOwner === 'own' ? "the account's own key" : 'the platform key'}` : ''}`;
}

function narrativeRow(m: AnalysisModelFacts | null | undefined): AuthorshipRow {
  const part = 'Analysis: summary text';
  if (!m || m.participation === null) return { part, writtenBy: 'Not recorded', model: NOT_RECORDED };
  if (m.participation === 'none') return { part, writtenBy: 'None written: no language model took part in the signed analysis', model: '—' };
  return {
    part,
    writtenBy: 'Language model',
    model: m.participation === 'narrative-attested' ? modelWords({ provider: m.provider, model: m.modelId, keyOwner: m.byokUsed ? 'own' : 'platform' }) : NOT_RECORDED,
  };
}

/** One row per part of the package, the parts it does not hold left out. `ai` is the manifest's `aiGeneration`. */
export function authorshipRows(facts: DeliveryFacts, ai: PackageAiGeneration | null, entries: readonly BundleEntry[]): AuthorshipRow[] {
  const by = (source: string) => ai?.statements.find((s) => s.source === source) ?? null;
  const rows: AuthorshipRow[] = [
    { part: 'Analysis: findings, business rules, score', writtenBy: 'Clean-Core.io engine, from the source', model: '—' },
    narrativeRow(facts.run.model),
  ];
  if (entries.some((e) => /^docs\/process-[\w-]+\.md$/.test(e.path))) {
    const names = by('documentation');
    rows.push({
      part: 'Process documentation',
      writtenBy: !facts.documentationFromEngine
        ? 'Language model'
        : names
          ? 'Clean-Core.io engine; the business names and lanes marked in the file by a language model'
          : 'Clean-Core.io engine; no name or lane by a language model',
      model: names ? modelWords(names) : facts.documentationFromEngine ? '—' : NOT_RECORDED,
    });
  }
  const text = (path: string, part: string, source: string) => {
    if (entries.some((e) => e.path === path)) rows.push({ part, writtenBy: 'Language model', model: modelWords(by(source)) });
  };
  text('docs/business-documentation.md', 'Business documentation (SOP)', 'sop');
  text('docs/solution-design.md', 'Solution design', 'design');
  const code = by('code');
  const generated = facts.generation;
  if (code || generated) {
    const engine = generated?.path === 'engine-led' ? generated.engine : null;
    rows.push({
      part: 'Code',
      writtenBy: engine
        ? `Clean-Core.io engine wrote the frame; a language model wrote ${engine.written} of ${plural(engine.units, 'function body', 'function bodies')}`
        : 'Language model',
      model: code ? modelWords(code) : NOT_RECORDED,
    });
  }
  const tests = by('tests');
  if (tests) rows.push({ part: 'Tests', writtenBy: 'Language model; the cases derived from the original by the Clean-Core.io engine', model: modelWords(tests) });
  else if (facts.tests.scenarios > 0) rows.push({ part: 'Tests', writtenBy: 'Clean-Core.io engine; no test file by a language model is in the package', model: '—' });
  return rows;
}

/** The section both files carry. */
export function whoWroteWhatLines(rows: readonly AuthorshipRow[]): string[] {
  const cell = (s: string) => s.replace(/\|/g, '\\|');
  return [
    '## Who wrote what',
    '',
    '| Part | Written by | Provider and model |',
    '|---|---|---|',
    ...rows.map((r) => `| ${cell(r.part)} | ${cell(r.writtenBy)} | ${cell(r.model)} |`),
    '',
    'Each file a language model wrote or co-wrote says so in its first line, or in `manifest.json` (`aiGeneration`) where its format has no comments.',
    '',
  ];
}

/* ------------------------------------------------- how much of it is written */

/** The short tag for a title: why the generation is not whole, or null when nothing on record says so. */
export function incompleteTag(facts: Pick<DeliveryFacts, 'generation'>): string | null {
  const g = facts.generation;
  const e = g?.engine;
  if (!g || !e) return null;
  if (e.written < e.units) return `incomplete generation - ${e.written} of ${e.units} functions written`;
  if ((g.activation && !g.activation.activatable) || e.status === 'not-activatable') return 'incomplete generation - its own activation check finds errors';
  if ((g.typeCheck && !g.typeCheck.runnable) || e.status === 'not-runnable') return 'incomplete generation - its own type check finds errors';
  if (e.failing.length > 0) return `incomplete generation - ${plural(e.failing.length, 'function fails', 'functions fail')} a check`;
  return null;
}

const AUTHORIZATION = /authori[sz]|authority|permission|berecht/i;

/** The units whose original lines hold an AUTHORITY-CHECK, read from the package's own trace. */
function authorizationUnits(facts: DeliveryFacts, entries: readonly BundleEntry[]): ReadonlySet<string> {
  const lines = facts.source.authorityLines ?? [];
  const trace = entries.find((e) => e.path === 'traceability.json');
  const out = new Set<string>();
  if (!trace || lines.length === 0) return out;
  try {
    const functions = (JSON.parse(trace.content) as { functions?: Array<{ unitId?: unknown; abap?: Array<{ lineStart?: number; lineEnd?: number }> }> }).functions ?? [];
    for (const f of functions) {
      if (typeof f.unitId === 'string' && f.abap?.some((r) => lines.some((l) => l >= (r.lineStart ?? 0) && l <= (r.lineEnd ?? -1)))) out.add(f.unitId);
    }
  } catch {
    // No readable trace: the function's own name decides.
  }
  return out;
}

/** What is written, what is not, and what follows from it. Empty for a package without an engine-led record. */
export function functionLines(facts: DeliveryFacts, entries: readonly BundleEntry[]): string[] {
  const e = facts.generation?.engine;
  if (!e) return [];
  const empty = e.empty ?? [];
  const names = (list: ReadonlyArray<{ unitId: string; title: string }>) => list.map((u) => `${u.title} (${u.unitId})`).join(', ');
  const out = [`**Functions:** ${e.written} of ${e.units} written.`];
  if (e.notWritten.length) out[0] += ` Not written, a stub that stops the run with an error: ${names(e.notWritten)}.`;
  if (empty.length) out[0] += ` Empty, returns without doing anything: ${names(empty)}.`;
  const authority = authorizationUnits(facts, entries);
  const checks = [...e.notWritten, ...empty].filter((u) => authority.has(u.unitId) || AUTHORIZATION.test(u.title));
  if (checks.length) out.push('**The authorization check is not written: do not run this code before it is.**');
  else if (e.notWritten.length + empty.length > 0) out.push('Do not use the result of this code before they are written: what they do in the original is missing here.');
  return out;
}

/* ------------------------------------------------ what the activation check read */

export interface AbaplintCoverage {
  read: number;
  total: number;
  /** Extensions abaplint has no parser for, of the files in the package: `.asbdef`, `.srvdsrv`. */
  noParser: string[];
  unread: string[];
  /** Sources the record does not name because its list of files ends before them: read or not, it does not say. */
  unnamed: string[];
}

const OBJECT_SOURCE = /^src\/.+\.(?:abap|asddls|asddlxs|asdcls|asbdef|srvdsrv|assrvd|assrvb|tabl\.xml|srvb\.xml)$/i;
/** abaplint 2.120.54 parses ABAP and CDS views and reads a table's XML. It has no parser for the other sources. */
const PARSED = /\.(?:abap|asddls|asddlxs|tabl\.xml)$/i;

/** The object sources of an ABAP package against the files the stored check read; null when the record names no file. */
export function abaplintCoverageOf(a: AbapActivation | null | undefined, entries: readonly BundleEntry[]): AbaplintCoverage | null {
  if (!a || a.paths.length === 0) return null;
  const sources = entries.map((e) => e.path).filter((p) => OBJECT_SOURCE.test(p));
  // The record names 100 files at most: beyond that, only a source without a parser is known to be unread,
  // and one it could have read is neither counted as read nor as added later.
  const whole = a.files <= a.paths.length;
  const absent = sources.filter((p) => !a.paths.includes(p));
  const unread = absent.filter((p) => whole || !PARSED.test(p));
  const unnamed = absent.filter((p) => !unread.includes(p));
  const extension = (p: string) => /\.(?:tabl\.xml|srvb\.xml|\w+)$/i.exec(p)?.[0].toLowerCase() ?? p;
  return { read: sources.length - absent.length, total: sources.length, noParser: [...new Set(unread.filter((p) => !PARSED.test(p)).map(extension))].sort(), unread, unnamed };
}

/** The check in one phrase: "abaplint read 13 of 18 source files and found no parser or syntax error in them; …". */
export function abaplintWords(a: AbapActivation, c: AbaplintCoverage): string {
  const errors = a.parserErrors + a.syntaxErrors;
  const found = errors === 0 ? 'found no parser or syntax error in them' : `found ${plural(a.parserErrors, 'parser error')} and ${plural(a.syntaxErrors, 'syntax error')}`;
  const later = c.unread.filter((p) => PARSED.test(p)).length;
  const why = [c.noParser.length ? `no parser for ${c.noParser.join(', ')}` : null, later ? `${plural(later, 'file')} added after the check` : null].filter(Boolean).join('; ');
  const unread = c.unread.length ? `; ${c.unread.length} not read${why ? ` (${why})` : ''}` : '';
  const unnamed = c.unnamed.length ? `; for ${c.unnamed.length} more the record does not say, because it names ${a.paths.length} files at most` : '';
  return `abaplint ${a.abaplint} read ${c.read} of ${c.total} source files and ${found}${unread}${unnamed}`;
}
