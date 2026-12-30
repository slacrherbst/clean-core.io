import { buildProcessMapModel, isDecisionTag, isEventTag, type ProcessMapModel } from '@/lib/process-map';
import { applyNaming, namingContextOf } from '@/lib/process-naming';
import { countSourceLines } from '@/lib/source-lines';
import { engineVersionOfProject } from '@/lib/run-engine-version';
import { findingsBySeverity, signedAtWords, type OpeningElement, type OpeningFacts, type OpeningRule } from '@/lib/analyze-opening';
import type { BusinessRuleSet } from '@/lib/abap/business-rule-set';
import type { BpmnExport } from '@/lib/bpmn/export';
import { openingScene, type OpeningScene } from '@/lib/analyze-opening-scene';

/**
 * The facts the opening screen says (`lib/analyze-opening.ts`, ADR-146), read from the signed run and the source it
 * signed — and from nothing else: no model text, no invented number. The process is the run's own process model,
 * built the way the map builds it (`hooks/useProcessMap.ts`: the same reading exports, the same mapper) with the
 * engine's names only (`applyNaming(…, null)` — a model's names arrive on the map, never here). The rules are the
 * rule register the text around the map reads (`useAroundTheMap`). The findings and the time are the run's own
 * fields (`evidenceReport`, `auditMetadata.modelCard.analysisTimestamp`); before the run is signed there are none.
 */

/** How many elements of the main path the opening draws — what fits one screen at 1440 px. */
export const PATH_SHOWN = 14;

const STEP_TAGS = new Set([
  'task',
  'serviceTask',
  'sendTask',
  'receiveTask',
  'userTask',
  'manualTask',
  'businessRuleTask',
  'scriptTask',
  'callActivity',
  'subProcess',
]);

/** The first elements of the top plane that carry a line, in the map's own order. */
export function pathOf(model: ProcessMapModel | null, max = PATH_SHOWN): OpeningElement[] {
  if (!model) return [];
  const out: OpeningElement[] = [];
  for (const e of model.elements) {
    if (out.length >= max) break;
    if (e.plane !== null || !e.anchor) continue;
    const shape: OpeningElement['shape'] | null = isDecisionTag(e.tag)
      ? 'decision'
      : isEventTag(e.tag)
        ? /end/i.test(e.tag)
          ? 'end'
          : 'event'
        : STEP_TAGS.has(e.tag)
          ? 'step'
          : null;
    if (!shape) continue;
    out.push({ id: e.id, shape, label: e.plainName ?? e.technicalName, lineStart: e.anchor.lineStart, lineEnd: e.anchor.lineEnd });
  }
  return out;
}

/** The first rules, each on the first line it stands on (at most three). */
export function ruleChipsOf(ruleSet: BusinessRuleSet | null, max = 3): OpeningRule[] {
  if (!ruleSet) return [];
  const out: OpeningRule[] = [];
  for (const rule of ruleSet.rules) {
    if (out.length >= max) break;
    const line = rule.parameters[0]?.lineStart ?? rule.sentences[0]?.anchors[0]?.lineStart ?? null;
    if (typeof line === 'number' && line > 0) out.push({ label: rule.label, line });
  }
  return out;
}

/** A rule in the words the Business view uses for it, with its first line. */
export interface SaidRule {
  title: string;
  line: number;
}

/** A title worth a moment of the replay: short, and about a value rather than about what could not be read. */
const tellable = (r: SaidRule) => r.line > 0 && r.title.length <= 64 && !/unexplained|compared value/i.test(r.title);

/** The three rules the picture points at: the weightiest ones, each on another step where the program has as many. */
export function calledRules(said: readonly SaidRule[], scene: OpeningScene | null, max = 3): OpeningRule[] {
  const good = said.filter(tellable);
  const out: SaidRule[] = [];
  const nodes = new Set<number>();
  for (const r of good) {
    const node = scene?.own[r.line - 1] ?? -1;
    if (node < 0 || nodes.has(node)) continue;
    nodes.add(node);
    out.push(r);
    if (out.length === max) break;
  }
  for (const r of good) if (out.length < max && !out.includes(r) && (scene?.own[r.line - 1] ?? -1) >= 0) out.push(r);
  return out.sort((a, b) => a.line - b.line).map((r) => ({ label: r.title, line: r.line }));
}

/** The places the reading stops at: up to four, spread over the program so each can be read. */
export function readingPlaces(said: readonly SaidRule[], lineCount: number, max = 4): OpeningRule[] {
  const gap = lineCount / (max + 1.5);
  const out: SaidRule[] = [];
  for (const r of said.filter(tellable)) {
    if (out.length === max) break;
    if (out.every((o) => Math.abs(o.line - r.line) >= gap) && r.line <= lineCount) out.push(r);
  }
  return out.sort((a, b) => a.line - b.line).map((r) => ({ label: r.title, line: r.line }));
}

export interface OpeningFactsInput {
  fileName: string;
  /** The run's line count; the source's own when no run is signed yet (after a start). */
  lineCount: number | null;
  model: ProcessMapModel | null;
  ruleSet: BusinessRuleSet | null;
  tables: number | null;
  /** The rules in plain words, weightiest first (`readBusinessView`); without them the rules' own conditions. */
  said?: readonly SaidRule[];
  scene?: OpeningScene | null;
  /** The signed run's `evidenceReport`; undefined before it is signed. */
  evidenceReport?: unknown;
  /** When the run was signed, as recorded. */
  signedAt?: unknown;
  fingerprint?: string | null;
}

export function openingFactsFrom(input: OpeningFactsInput): OpeningFacts {
  const path = pathOf(input.model);
  const chips = ruleChipsOf(input.ruleSet, Infinity);
  const said = input.said ?? chips.map((r) => ({ title: r.label, line: r.line }));
  const ruleChips = input.scene ? calledRules(said, input.scene) : chips.slice(0, 3);
  const program = input.ruleSet?.program || input.fileName.replace(/\.(abap|txt)$/i, '') || input.fileName;
  const decisions = input.model ? input.model.elements.filter((e) => isDecisionTag(e.tag)).length : null;
  const elements = input.model ? input.model.traceability.flowNodes : null;
  return {
    program,
    lines: input.lineCount,
    tables: input.tables,
    elements: elements && elements > 0 ? elements : null,
    decisions: elements && elements > 0 ? decisions : null,
    path,
    rules: input.ruleSet ? input.ruleSet.rules.length : null,
    ruleChips,
    findings: input.evidenceReport === undefined ? null : findingsBySeverity(input.evidenceReport),
    signedAt: signedAtWords(input.signedAt),
    fingerprint: input.fingerprint ?? null,
    places: readingPlaces(said, input.lineCount ?? 0),
  };
}

/** The process model from reading exports, with the engine's names only. */
export function openingModelOf(source: string, exports: { bpmn: BpmnExport; technical: BpmnExport }, fileName: string, engineVersion: string | null): ProcessMapModel {
  const named = applyNaming(namingContextOf(source, { engineVersion }), null);
  return buildProcessMapModel({ bpmn: exports.bpmn, technical: exports.technical, named, fileName });
}

/** What a hydrated project says about its run, read as unknowns (`loadProjectAndHydrate` spreads the run over it). */
export function runFieldsOf(project: object | null): { lineCount: number | null; evidenceReport: unknown; signedAt: unknown; fingerprint: string | null } {
  const p = (project ?? {}) as {
    inputFingerprint?: { lineCount?: unknown; sha256?: unknown };
    auditMetadata?: { inputFingerprint?: { lineCount?: unknown; sha256?: unknown }; modelCard?: { analysisTimestamp?: unknown } };
    evidenceReport?: unknown;
    createdAt?: unknown;
  };
  const lc = p.inputFingerprint?.lineCount ?? p.auditMetadata?.inputFingerprint?.lineCount;
  const sha = p.inputFingerprint?.sha256 ?? p.auditMetadata?.inputFingerprint?.sha256;
  return {
    fingerprint: typeof sha === 'string' && /^[0-9a-f]{64}$/i.test(sha) ? sha.toLowerCase() : null,
    lineCount: typeof lc === 'number' && lc > 0 ? lc : null,
    evidenceReport: p.evidenceReport,
    signedAt: p.auditMetadata?.modelCard?.analysisTimestamp ?? (typeof p.createdAt === 'string' ? p.createdAt : undefined),
  };
}

/** What can be said from the first frame on, before anything is read: the lines are there. */
export function firstFacts(source: string, fileName: string, lineCount: number | null): OpeningFacts {
  return openingFactsFrom({ fileName, lineCount: lineCount ?? countSourceLines(source), model: null, ruleSet: null, tables: null });
}

/**
 * The facts and the picture in the browser: the process and the rules off the page's thread through the reading worker
 * (the map's own requests, so a reading is shared, never done twice), as an engine reads them and nothing more. The
 * run's own fields (findings, time, fingerprint) are laid over them once it is signed.
 */
export async function readOpeningFacts(input: { project: object | null; source: string; fileName: string; processName: string }): Promise<{ facts: OpeningFacts; scene: OpeningScene | null }> {
  const engineVersion = engineVersionOfProject(input.project);
  const { readingExportsOffThread, businessViewOffThread } = await import('@/lib/bpmn/reading-exports-client');
  const [exports, business] = await Promise.all([
    readingExportsOffThread(input.source, {
      processName: input.processName || input.fileName,
      sourceFileName: input.fileName,
      exporterVersion: engineVersion,
    }),
    businessViewOffThread(input.source, engineVersion, null, null).catch(() => null),
  ]);
  const model = openingModelOf(input.source, exports, input.fileName, engineVersion);
  const said = business?.rules.flatMap((r) => (r.lines ? [{ title: r.title, line: r.lines[0] }] : [])) ?? [];
  const scene = openingScene(input.source, model, said.map((r) => r.line));
  return {
    scene,
    facts: openingFactsFrom({
      fileName: input.fileName,
      lineCount: countSourceLines(input.source),
      model,
      ruleSet: business?.reading.ruleSet ?? null,
      tables: business?.reading.tables.size ?? null,
      said,
      scene,
    }),
  };
}
