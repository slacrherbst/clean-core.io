/**
 * Is the generated package complete, and if not, which units fail — owner decision for 3.9.0: a package whose
 * checks still fail when the repair budget is used up is delivered, not blocked, and says so first. The line stands at
 * the top of README.md and in the ZIP's name, and the steps to the test client name the blockers before the import.
 *
 * A unit fails when its body is written and a check still fails, when it is a stub, when the model left it empty, or
 * when the server's activation or type check finds an error inside its own method. An error outside every unit (the
 * engine's frame) is counted apart, never as a unit.
 *
 * Pure.
 */

import type { GenerationRecord } from './transformation/generation-record';

export interface GenerationBlocker {
  /** The unit, or null for errors outside every unit. */
  unitId: string | null;
  /** What it is, in words. */
  title: string;
  why: string;
}

export interface IncompleteGeneration {
  failing: number;
  units: number;
  /** "Incomplete generation - 2 of 7 units failing" */
  line: string;
  /** What stands in the way of activation or a build first, then the rest. */
  blockers: GenerationBlocker[];
}

type Files = ReadonlyArray<{ path: string; content: string }>;

/** Unit ids by `file|function`, from the package's own trace. */
function unitsByFunction(files: Files): Map<string, string> {
  const out = new Map<string, string>();
  const trace = files.find((f) => f.path === 'traceability.json');
  if (!trace) return out;
  try {
    const t = JSON.parse(trace.content) as { units?: Array<{ unitId?: unknown; fn?: unknown; file?: unknown }> };
    for (const u of Array.isArray(t.units) ? t.units : []) {
      if (typeof u.unitId === 'string' && typeof u.fn === 'string' && typeof u.file === 'string') out.set(`${u.file}|${u.fn.toLowerCase()}`, u.unitId);
    }
  } catch {
    // A trace that cannot be read names no unit; the error is then counted outside the units.
  }
  return out;
}

/** The method or function a line of a file stands in, lower case. */
function functionAt(content: string, line: number): string | null {
  const lines = content.split('\n');
  for (let i = Math.min(line, lines.length) - 1; i >= 0; i--) {
    const l = lines[i];
    const m = /^\s*METHOD\s+([\w/]+)\s*\./i.exec(l) ?? /^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)/.exec(l);
    if (m) return m[1].toLowerCase();
    if (i < line - 1 && /^(?:\s*ENDMETHOD\b|\})/i.test(l)) return null;
  }
  return null;
}

export function incompleteGenerationOf(g: GenerationRecord | null | undefined, files: Files): IncompleteGeneration | null {
  const e = g?.engine;
  if (!g || g.path !== 'engine-led' || !e) return null;
  const units = unitsByFunction(files);
  const titles = new Map([...e.failing, ...e.notWritten, ...(e.empty ?? [])].map((u) => [u.unitId, u.title]));
  const gate: GenerationBlocker[] = [];
  const rest: GenerationBlocker[] = [];
  const seen = new Set<string>();
  let outside = 0;
  const errors: Array<{ path: string; line: number; message: string }> = [
    ...(g.activation && !g.activation.activatable ? g.activation.findings.filter((f) => f.kind === 'parser' || f.kind === 'syntax') : []),
    ...(g.typeCheck && !g.typeCheck.runnable ? g.typeCheck.findings : []),
  ];
  for (const f of errors) {
    const content = files.find((x) => x.path === f.path)?.content;
    const fn = content ? functionAt(content, f.line) : null;
    const id = fn ? units.get(`${f.path}|${fn}`) ?? null : null;
    if (!id) outside += 1;
    else if (!seen.has(id)) {
      seen.add(id);
      gate.push({ unitId: id, title: titles.get(id) ?? fn!, why: `${f.path}:${f.line} — ${f.message.replace(/\s+/g, ' ')}` });
    }
  }
  const add = (unitId: string, title: string, why: string) => {
    if (seen.has(unitId)) return;
    seen.add(unitId);
    rest.push({ unitId, title, why });
  };
  for (const u of e.failing) add(u.unitId, u.title, `written, a check still fails: ${u.failure}`);
  for (const u of e.notWritten) add(u.unitId, u.title, `not written: ${u.reason}`);
  for (const u of e.empty ?? []) add(u.unitId, u.title, 'left empty by the model');
  // Errors the record counts but does not place (its list is cut) stand outside the units too.
  const gateFails = (g.activation && !g.activation.activatable) || (g.typeCheck && !g.typeCheck.runnable) || false;
  if (gateFails && outside === 0 && gate.length === 0) outside = 1;
  if (outside > 0) gate.push({ unitId: null, title: 'Code outside the units', why: `the server's check finds errors there${g.activation ? ' (checks/abaplint.md lists them)' : ' (STATUS.md lists them)'}` });
  if (gate.length + rest.length === 0) return null;
  const line = seen.size > 0
    ? `Incomplete generation - ${seen.size} of ${e.units} units failing`
    : `Incomplete generation - 0 of ${e.units} units failing, errors in the code around them`;
  return { failing: seen.size, units: e.units, line, blockers: [...gate, ...rest] };
}

/** "Order_check_DeliveryPackage.zip", or with the incomplete generation in the name. */
export function deliveryZipName(projectName: string, incomplete: Pick<IncompleteGeneration, 'failing' | 'units'> | null): string {
  const base = `${projectName.replace(/\s+/g, '_')}_DeliveryPackage`;
  return incomplete ? `${base}_INCOMPLETE_${incomplete.failing}_of_${incomplete.units}_units_failing.zip` : `${base}.zip`;
}

/** A blocker as one line. */
export const blockerLine = (b: GenerationBlocker): string => `${b.unitId ? `${b.unitId} ${b.title}` : b.title} — ${b.why}`.replace(/\s+/g, ' ');
