import type { AbapStatement } from '../statement-reader';
import type { BlockStructure } from '../block-structure';

/**
 * Engine 3.9.0 (`ENGINE_READS_390_FROM`): how far the map expands macro calls.
 *
 * A macro body is read again at every call, so the work grows with the calls times the body. The map expands macros in
 * source order until this many body statements are read; from the line of the next call on, a macro call is a note that
 * says its body is not drawn. Counted from the source alone, so today's builder and engine 4 stop at the same line.
 * A list report that fills 200 fields of its catalogue through a macro of ten statements reads 2,000.
 */
export const MACRO_STATEMENTS_READ = 20_000;

/** The line from which macro calls are no longer expanded, or null when every call is. */
export function macroExpansionEnds(statements: readonly AbapStatement[], structure: BlockStructure, limit = MACRO_STATEMENTS_READ): number | null {
  const bodies = new Map<string, number>();
  const definitions = structure.blocks.filter((b) => b.kind === 'define');
  if (!definitions.length) return null;
  const inDefinition = new Uint8Array(statements.length + 1);
  for (const block of definitions) {
    const name = /^DEFINE\s+([\w/]+)/i.exec(statements[block.openIndex].text);
    if (name) bodies.set(name[1].toUpperCase(), Math.max(1, block.closeIndex - block.openIndex - 1));
    for (let i = block.openIndex; i <= Math.min(block.closeIndex, statements.length - 1); i++) inDefinition[i] = 1;
  }
  let read = 0;
  for (let i = 0; i < statements.length; i++) {
    const body = inDefinition[i] ? undefined : bodies.get(statements[i].keyword);
    if (body === undefined) continue;
    read += body;
    if (read > limit) return statements[i].lineStart;
  }
  return null;
}
