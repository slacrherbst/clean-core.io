/**
 * What the process builder (`process.ts`) looks up again and again, each answered without walking the source anew: a
 * free node id, a macro's body, a message's type, whether an arm grades by a limit.
 *
 * Pure: imports only `./`.
 */
import type { BlockTree } from './blocks';
import { unitsOf } from './statement-kinds';
import type { Statement } from './statements';

/** Node ids `nd-<prefix><statement>-<slot>`: the first free slot from the one asked for. */
export class NodeIds {
  private readonly used = new Set<string>();
  /** Per statement: every slot below this one is taken. */
  private readonly taken = new Map<number, number>();

  constructor(private readonly prefix: string) {}

  next(statement: number, slot = 0): string {
    const below = this.taken.get(statement) ?? 0;
    const first = slot <= below;
    let at = first ? below : slot;
    let id = `nd-${this.prefix}${statement}-${at}`;
    while (this.used.has(id)) id = `nd-${this.prefix}${statement}-${++at}`;
    this.used.add(id);
    if (first) this.taken.set(statement, at + 1);
    return id;
  }

  /** Give back an id of `statement`: nothing was drawn with it. */
  free(id: string, statement: number): void {
    this.used.delete(id);
    const slot = Number(id.slice(id.lastIndexOf('-') + 1));
    if (slot < (this.taken.get(statement) ?? 0)) this.taken.set(statement, slot);
  }
}

/** The statements of each macro's body (its first definition), or null when the source does not define it. */
export class MacroBodies {
  private readonly bodies = new Map<string, Statement[] | null>();

  constructor(private readonly list: readonly Statement[], private readonly tree: BlockTree) {}

  of(name: string): Statement[] | null {
    let body = this.bodies.get(name);
    if (body === undefined) {
      const block = this.tree.blocks.find((b) => b.kind === 'define' && b.opener !== null && (b.name ?? '').toUpperCase() === name);
      body = !block || block.opener === null ? null : this.list.slice(block.opener + 1, block.closer ?? block.last + 1).filter((x) => x.context === 'macro');
      this.bodies.set(name, body);
    }
    return body;
  }
}

/** The message type of a `MESSAGE` statement (`E`, `S`, …), or null. */
export function messageType(s: Statement): string | null {
  const u = unitsOf(s.tokens);
  const short = /^([AEISWX])\d{3}/.exec(u[1] ?? '');
  if (short) return short[1];
  const ti = u.indexOf('TYPE');
  // Only a literal says the type: `TYPE lv_type` is decided at run time (review F19).
  return ti > 0 && /^'[A-Za-z]'$/.test(u[ti + 1] ?? '') ? u[ti + 1].charAt(1).toUpperCase() : null;
}

/** A test for more or less than a limit (zero is none: it asks whether there is any), and the run's own counters. */
const ORDERS = / (?:<=?|>=?|LT|LE|GT|GE) (?!0 )/;
const COUNTS_THE_RUN = /\bSY-(?:TABIX|INDEX|DBCNT|SUBRC)\b|\b(?:LINES|STRLEN) ?\(/;
/** Counters, positions and tries, by a word of the name's last part: they steer the run and grade no case. */
const STEERS_THE_RUN = /(?:^|_)(?:SUBRC|RC|RETCODE|TABIX|INDEX|IDX|COUNTER|LINES|OFFSET|LOOP|ITER|RETRY|RETRIES|TRIES|ATTEMPTS?|VERSUCHE?|WAIT|TIMEOUT)(?:_|$)/i;
const SETS_KINDS = new Set(['Assignment', 'Move', 'Add', 'Subtract', 'Perform']);

/** Does the condition test how far the run has come (`lv_retry_count > 3`), not a figure of the case? */
export function steersTheRun(condition: string): boolean {
  return condition.split(/\s+/).some((word) => STEERS_THE_RUN.test(word.split(/->|=>|-|~/).pop() ?? ''));
}

/** An `IF` that asks for more or less than a limit and whose arm sets a field or performs a routine (engine 3.9.1). */
export function gradesByLimit(condition: string, arm: readonly Statement[]): boolean {
  return ORDERS.test(` ${condition} `) && !COUNTS_THE_RUN.test(condition) && !steersTheRun(condition) && arm.some((s) => SETS_KINDS.has(s.kind));
}
