import { readBlocks } from './abap/block-structure';
import { deriveBusinessRules, type BusinessRule } from './abap/business-rule-set';
import { readCallGraphFrom } from './abap/call-graph';
import { engineReads390Apply } from './abap/engine-reads-390-gate';
import { engineReads391Apply } from './abap/engine-reads-391-gate';
import { engineReads392Apply } from './abap/engine-reads-392-gate';
import { engineReads393Apply } from './abap/engine-reads-393-gate';
import { engineReads395Apply } from './abap/engine-reads-395-gate';
import { readOriginalContract } from './abap/original-contract';
import { readReachability, unreachedInRoutine } from './abap/reachability';
import { readStatements } from './abap/statement-reader';
import { deriveEngineCases, engineCaseOf, type EngineCaseDerivation, type EngineTestCase } from './testing-engine-cases';
import { materialRules } from './testing-rule-trace';
import { routinesNotCarried, type RoutineFacts } from './transformation/routine-scope';
import { APP_VERSION } from './version';

/**
 * Which stored engine cases the engine can still show it wrote.
 *
 * `testCases` is client-writable (`firestore.rules`, the project update
 * allowlist), so `origin: 'engine'` on a stored case is a marker anybody with
 * write access can set. What the browser cannot forge is the derivation: the
 * engine cases are a pure function of the signed source
 * (`deriveEngineCases(source, deriveBusinessRules(source).rules)`). A stored
 * case counts as engine-derived only when the same id comes out of that
 * derivation with the same data; the export then ships the recomputed case,
 * never the stored one. Everything else is named as unverified.
 *
 * The same derivation gives the cases the caps left out. The count is only
 * said when it belongs to the cases on record: every stored engine case
 * reproduced, and the test phase not stale. Otherwise the reason is said.
 *
 * `VerifiedEngineCase` is the only input `engineCasesFile` and `planEngineRun`
 * take: a type no other module can produce
 * without a cast, because its brand is a symbol declared here and never
 * exported. `tests/qa-56bd195-harness.spec.ts` holds every other file to
 * having no such cast.
 */

declare const VERIFIED_ENGINE_CASE: unique symbol;

/** An engine case recomputed from the signed source — produced by `engineCaseProvenance` alone. */
export type VerifiedEngineCase = EngineTestCase & { readonly [VERIFIED_ENGINE_CASE]: true };

export interface EngineCaseProvenance {
  /** The recomputed cases whose stored twin matches, by id, in stored order; each id once. */
  verified: VerifiedEngineCase[];
  /**
   * Ids stored as engine cases that the derivation from the signed source does
   * not reproduce — and ids stored more than once: one
   * derivation yields each id once, so a second copy is not its output.
   */
  unverified: string[];
  /** How many stored engine entries are not verified — every copy of a duplicated id counted. */
  unverifiedEntries: number;
  /** Ids stored more than once, with how often: `[id, copies]`, in stored order. */
  duplicates: Array<[string, number]>;
  /** Cases past the caps for the source the stored cases were derived from; null when that cannot be shown. */
  notCovered: { precision: number; guard: number } | null;
  /** Why `notCovered` is null, in words; null when it is not. */
  notCoveredReason: string | null;
}

/** Why no engine case asks a check of this routine, in words: the lines and what the reading found. */
const LEFT_OUT: Readonly<Record<'unreachable' | 'fixture', string>> = {
  unreachable: 'is reached by no call of the original, so the rebuild does not carry it',
  fixture: 'builds demo data of the original, so the rebuild does not carry it',
};

/**
 * The engine cases of a source for one engine version — the one derivation the testing stage, the package and the
 * check of stored cases share. From 3.9.0 on it reads which routines the rebuild carries (`routinesNotCarried`, the
 * plan's own reading) and adds the cases of rules and failing calls; an older engine's cases stay as they were.
 */
export function deriveEngineCasesFor(source: string, rules: readonly BusinessRule[], engineVersion: string | null): EngineCaseDerivation {
  return engineReads390Apply(engineVersion) ? casesOfCarriedCode(source, rules, readRoutineFacts(source, engineVersion), engineVersion) : deriveEngineCases(source, rules);
}

/** The same derivation from facts already read (`readEngineFacts`), for the engine they were read for. */
export function engineCasesOfFacts(facts: RoutineFacts & { ruleSet: { rules: readonly BusinessRule[] }; engineVersion?: string | null }): EngineCaseDerivation {
  return engineReads390Apply(facts.engineVersion) ? casesOfCarriedCode(facts.source, facts.ruleSet.rules, facts, facts.engineVersion ?? null) : deriveEngineCases(facts.source, facts.ruleSet.rules);
}

function casesOfCarriedCode(source: string, rules: readonly BusinessRule[], facts: RoutineFacts, engineVersion: string | null): EngineCaseDerivation {
  const notCarried = routinesNotCarried(facts).map((r) => ({
    lineStart: r.lineStart,
    lineEnd: r.lineEnd,
    why: `FORM ${r.routine} (L${r.lineStart}–L${r.lineEnd}) ${LEFT_OUT[r.reason]}`,
  }));
  // Inside a routine that is carried: the code behind a constant condition or after a statement that always leaves.
  for (const r of readReachability(source.replace(/\r\n?/g, '\n')).ranges) {
    const why = unreachedInRoutine(r.why);
    if (why) notCarried.push({ lineStart: r.lineStart, lineEnd: r.lineEnd, why: `L${r.lineStart}–L${r.lineEnd} ${why}, so the rebuild does not carry it` });
  }
  return deriveEngineCases(source, rules, { notCarried, ...(engineReads391Apply(engineVersion) ? { filters: true } : {}), ...(engineReads392Apply(engineVersion) ? { resultChecksFirst: true } : {}), ...(engineReads393Apply(engineVersion) ? { expressions: true } : {}), ...(engineReads395Apply(engineVersion) ? { results: true } : {}) });
}

function readRoutineFacts(source: string, engineVersion: string | null): RoutineFacts {
  const text = source.replace(/\r\n?/g, '\n');
  const statements = readStatements(text);
  const blocks = readBlocks(statements);
  return { source: text, statements, blocks, graph: readCallGraphFrom(statements, blocks), contract: readOriginalContract(text), material: materialRules(deriveBusinessRules(text, engineVersion)) };
}

/** JSON with the keys of every object sorted — Firestore does not keep map key order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * The engine cases of a signed source, or null when there is none or it cannot be read. `engineVersion` is the
 * engine of the run that signed it — the rules are read with that engine's demo switches (3.0.20), as the
 * generation that stored the cases read them.
 */
export function deriveEngineCasesOf(signedSource: string | null, engineVersion: string | null = APP_VERSION): EngineCaseDerivation | null {
  if (!signedSource) return null;
  try {
    return deriveEngineCasesFor(signedSource, deriveBusinessRules(signedSource, engineVersion).rules, engineVersion);
  } catch {
    return null;
  }
}

export function engineCaseProvenance(
  stored: ReadonlyArray<Record<string, unknown>>,
  derivation: EngineCaseDerivation | null,
  testsStale = false,
): EngineCaseProvenance {
  const derived = new Map((derivation?.cases ?? []).map((c) => [c.id, c]));
  const verified: VerifiedEngineCase[] = [];
  const unverified: string[] = [];
  let unverifiedEntries = 0;
  // How often each id is stored as an engine case: a duplicated id is no output of one derivation.
  const copies = new Map<string, number>();
  for (const tc of stored) {
    if (engineCaseOf(tc)) copies.set(String(tc.id ?? ''), (copies.get(String(tc.id ?? '')) ?? 0) + 1);
  }
  for (const tc of stored) {
    const data = engineCaseOf(tc);
    if (!data) continue;
    const id = String(tc.id ?? '');
    if ((copies.get(id) ?? 0) > 1) {
      unverifiedEntries++;
      if (!unverified.includes(id)) unverified.push(id);
      continue;
    }
    const twin = derived.get(id);
    const twinData = twin ? engineCaseOf(twin as unknown as Record<string, unknown>) : null;
    if (twin && twinData && canonical(twinData) === canonical(data)) verified.push(twin as VerifiedEngineCase);
    else {
      unverifiedEntries++;
      unverified.push(id);
    }
  }
  const duplicates = [...copies.entries()].filter(([, n]) => n > 1);
  let notCovered: EngineCaseProvenance['notCovered'] = null;
  let notCoveredReason: string | null = null;
  if (testsStale) notCoveredReason = 'the scenarios on record were built for a previous source';
  else if (!derivation) notCoveredReason = 'there is no signed source to count them from';
  else if (unverified.length > 0) notCoveredReason = 'the engine cases on record do not match the signed source';
  else notCovered = derivation.notCovered;
  return { verified, unverified, unverifiedEntries, duplicates, notCovered, notCoveredReason };
}

/** "Engine cases past the caps: not counted — the scenarios on record were built for a previous source." */
export function engineCasesNotCountedSentence(reason: string): string {
  return `Engine cases past the caps: not counted — ${reason}.`;
}
