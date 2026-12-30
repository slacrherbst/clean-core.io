import { readCallGraph, type CallGraphReport } from './call-graph';
import { closedNames, OPEN } from './closed-names';
import { engineReads390Apply } from './engine-reads-390-gate';
import { engineReads394Apply } from './engine-reads-394-gate';
import { engineReads391Apply } from './engine-reads-391-gate';
import { nativeSchemas, sourceForEngine } from './input-hygiene';
import { readReachability } from './reachability';
import { withParsedSource } from './statement-reader';
import { readTableDependencies, type TableDependencyReport } from './table-dependencies';

/**
 * What a run reads, changes and calls, for every surface that says it in words — the data coupling, the summary, the
 * documentation, the requirements, the charts. From engine 3.9.0 (`ENGINE_READS_390_FROM`, ADR-151) these are the
 * readers the findings and the process map use: without the schemas of native SQL, without the code no run reaches
 * (`reachability.ts`), and with the names the source closes. Before, each surface read the source as it stood, and the
 * documentation listed a write the score had left out. A run of an older engine keeps that reading.
 *
 * Pure.
 */

/** From 3.9.0 only: keep what no run reaches, for a reader that marks it itself. */
export interface RunReadingOptions {
  unreachedToo?: boolean;
}

/** Whether a run of the engine `engineVersion` comes to a line: from 3.9.0 the shared reading, before `earlier`. */
export function reachedLineOf(source: string, engineVersion: string | null | undefined, earlier: (line: number) => boolean): (line: number) => boolean {
  if (!engineReads390Apply(engineVersion)) return earlier;
  const { at } = readReachability(sourceForEngine(source, engineVersion ?? null));
  return (line) => at(line) === null;
}

/** The table accesses a run of `source` makes, as the engine of the run reads them. */
export function tablesOfRun(source: string, engineVersion: string | null | undefined, options: RunReadingOptions = {}): TableDependencyReport {
  if (!engineReads390Apply(engineVersion)) return readTableDependencies(source);
  const clean = sourceForEngine(source, engineVersion ?? null);
  return withParsedSource(() => {
    const read = readTableDependencies(clean, { ...TABLE_READINGS_390, schemas: nativeSchemas(source), reads391: engineReads391Apply(engineVersion) });
    const { at } = readReachability(clean);
    const reached = <T extends { line: number; snippet: string }>(items: T[]) => options.unreachedToo ? items : items.filter((d) => at(d.line, d.snippet) === null);
    return { dependencies: reached(read.dependencies), unresolved: reached(read.unresolved), adbc: reached(read.adbc) };
  });
}

/** The options of `readTableDependencies` for engine 3.9.0. */
export const TABLE_READINGS_390 = {
  multiLineTemplates: true, scopedConstants: true, databaseWriteForms: true, declaringDefinition: true, builtNames: true,
} as const;

/** The calls a run of `source` makes, and the FORMs no run reaches, as the engine of the run reads them. */
export function callsOfRun(source: string, engineVersion: string | null | undefined, options: RunReadingOptions = {}): CallGraphReport {
  if (!engineReads390Apply(engineVersion)) return readCallGraph(source);
  const clean = sourceForEngine(source, engineVersion ?? null);
  return withParsedSource(() => {
    const read = readCallGraph(clean, { programRead: true, reads391: engineReads391Apply(engineVersion), reads394: engineReads394Apply(engineVersion) });
    const reach = readReachability(clean);
    const names = closedNames(clean);
    const reached = <T extends { lineStart: number; text?: string }>(items: T[]) => options.unreachedToo ? items : items.filter((c) => reach.at(c.lineStart, c.text) === null);
    const closed = (name: string | undefined, line: number): string | null => {
      const texts = name && /^[A-Za-z_][\w/-]*$/.test(name) ? names.textsOf(name, line) : [];
      return texts.length === 1 && !texts[0].includes(OPEN) ? texts[0].trim() : null;
    };
    const written = new Set(readTableDependencies(clean, { ...TABLE_READINGS_390, reads391: engineReads391Apply(engineVersion) }).dependencies.filter((d) => d.access === 'write').map((d) => `${d.table}@${d.line}`));
    // With an include missing nothing is called dead; that no call stands in this source is still said, as before.
    const unreached: Array<{ name: string; lineStart: number; lineEnd: number }> = reach.includeMissing
      ? read.forms.filter((f) => read.unreachable.includes(f.name))
      : reach.routines.filter((r) => r.kind === 'form');
    return {
      ...read,
      performs: reached(read.performs),
      functionModules: reached(read.functionModules).map((f) => {
        const word = f.dynamic ? /^CALL\s+FUNCTION\s+([\w/-]+)/i.exec(f.text)?.[1] : undefined;
        const name = closed(word, f.lineStart);
        const destination = f.destination && !/\bDESTINATION\s+['`]/i.test(f.text) ? closed(f.destination, f.lineStart) : null;
        return {
          ...f,
          ...(name ? { name, dynamic: false, bapi: /^(?:\/\w+\/)?BAPI_/.test(name) } : {}),
          ...(destination ? { destination } : {}),
        };
      }),
      transactions: reached(read.transactions),
      submits: reached(read.submits),
      authorityChecks: reached(read.authorityChecks),
      databaseWrites: reached(read.databaseWrites).filter((w) => written.has(`${w.table}@${w.lineStart}`)),
      edges: reached(read.edges),
      callbacks: reached(read.callbacks),
      unreachable: unreached.map((r) => r.name.toUpperCase()),
      unreachableLines: unreached.reduce((sum, r) => sum + r.lineEnd - r.lineStart + 1, 0),
      reachabilityCertain: true,
    };
  });
}
