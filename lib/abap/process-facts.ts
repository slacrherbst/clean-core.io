import { engineReads380Apply } from './engine-reads-380-gate';
import { engineReads392Apply } from './engine-reads-392-gate';
import { withFromInDeletes } from './delete-without-from';
import { withoutNativeSchemas } from './input-hygiene';
import { readStatements, withParsedSource, type AbapStatement } from './statement-reader';
import { readBlocks, type BlockStructure } from './block-structure';
import { readControlFlowFrom, type ControlFlowReport } from './control-flow';
import { readCallGraphFrom, type CallGraphReport } from './call-graph';

/**
 * Everything roadmap 2.1 and 2.2 read out of one ABAP source, in one call.
 *
 * This is the seam the process skeleton of 2.3 builds on: it needs the branches
 * (gateways), the calls (tasks, call activities, send tasks), the blocks (a
 * `LOOP AT` is a multi-instance marker) and the containers (a subroutine with an
 * effect is a sub-process) — and it needs them to agree with each other, which
 * they only do if they were read from the same statement list. Reading the source
 * twice is how two line numbers for the same `IF` get into one diagram.
 *
 * Deterministic and complete before any model is asked anything: no network, no
 * key, no Gemini. Nothing here goes into the signed run — the run's fields are
 * recorded in `docs/registers/preservation-register.json`, and 2.3 is where the
 * skeleton is wired in.
 */
export interface ProcessFacts {
  /** Statements in source order, each with its own line range. */
  statements: AbapStatement[];
  /** Block nesting and the named regions a line can be attributed to. */
  structure: BlockStructure;
  /** Roadmap 2.1 — IF/ELSEIF/ELSE and CASE/WHEN with condition text and range. */
  control: ControlFlowReport;
  /** Roadmap 2.2 — the FORM/PERFORM graph, the calls, the checks, the writes. */
  calls: CallGraphReport;
}

export function buildProcessFacts(source: string): ProcessFacts {
  // Parse once (3.5.0, ADR-133): one reading of `source` for every reader below.
  const facts = withParsedSource(() => buildProcessFactsRead(source));
  sourceOf.set(facts, source);
  return facts;
}

/**
 * The facts of `source` as the given engine reads them: from 3.8.0 a schema in native SQL is no table
 * (`withoutNativeSchemas`), from 3.9.2 `DELETE dbtab WHERE …` has its FROM (`withFromInDeletes`). For a caller that reads the
 * facts of a signed run; the lines are those of `source`.
 */
export function buildProcessFactsFor(source: string, engineVersion: string | null | undefined): ProcessFacts {
  const native = engineReads380Apply(engineVersion) ? withoutNativeSchemas(source) : source;
  return buildProcessFacts(engineReads392Apply(engineVersion) ? withFromInDeletes(native) : native);
}

/** The text each `ProcessFacts` built here was read from — kept beside it, so the facts' own shape is unchanged. */
const sourceOf = new WeakMap<ProcessFacts, string>();

/**
 * The source `facts` were read from, or undefined for facts not built by `buildProcessFacts`. Engine 3.6.0 draws the
 * process map from the source with engine 4 (`engine-reads-360-gate.ts`), so a caller that hands over facts must hand
 * over facts that know their text.
 */
export function sourceOfFacts(facts: ProcessFacts): string | undefined {
  return sourceOf.get(facts);
}

/** `facts` with another reading of the calls — the copy still knows its text, which every 3.9.0 reading asks for. */
export function factsWithCalls(facts: ProcessFacts, calls: ProcessFacts['calls']): ProcessFacts {
  const next = { ...facts, calls };
  const source = sourceOf.get(facts);
  if (source !== undefined) sourceOf.set(next, source);
  return next;
}

function buildProcessFactsRead(source: string): ProcessFacts {
  const statements = readStatements(source);
  const structure = readBlocks(statements);
  return {
    statements,
    structure,
    control: readControlFlowFrom(statements, structure),
    calls: readCallGraphFrom(statements, structure),
  };
}
