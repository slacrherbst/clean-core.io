/**
 * What the process builder (`process.ts`) looks up again and again, each answered without walking the source anew: a
 * free node id, a macro's body.
 *
 * Pure: imports only `./`.
 */
import type { BlockTree } from './blocks';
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
