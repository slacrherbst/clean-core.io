import { expressionTexts, OPEN, textsAt } from '../engine4/texts';
import { valueContext, type ValueContext } from '../engine4/values';
import { parsedSourceOf } from './statement-reader';

/**
 * What a name chosen at run time can be, read from the source — from engine 3.9.0 (`ENGINE_READS_390_FROM`, ADR-151).
 *
 * `FROM (lv_from)`, the SQL text of an ADBC call, `CALL FUNCTION lv_fm`, `DESTINATION lv_dest`: before, only a constant
 * and a literal written right there closed such a name. Engine 4 reads which writes reach the statement
 * (`lib/engine4/values.ts`) and which text they build (`lib/engine4/texts.ts`); this adapter puts the question by line.
 *
 * Pure.
 */
export { OPEN };

export interface ClosedNames {
  /** The texts `name` can hold on `line`; `OPEN` stands for what the source does not say. */
  textsOf(name: string, line: number): readonly string[];
  /** The SQL text `object->execute_…( )` on `line` runs: the argument of the `prepare_statement` before it. */
  preparedFor(object: string, line: number): readonly string[];
}

export function closedNames(source: string): ClosedNames {
  const parsed = parsedSourceOf(source);
  const list = parsed.statements;
  let context: ValueContext | null = null;
  const ctx = () => (context ??= valueContext(list, parsed.tree));
  let startingAt: Map<number, number> | null = null;
  const at = (line: number): number => {
    if (!startingAt) {
      startingAt = new Map();
      for (let i = list.length - 1; i >= 0; i--) startingAt.set(list[i].start.row, i);
    }
    const starting = startingAt.get(line);
    return starting !== undefined ? starting : list.findIndex((s) => s.start.row <= line && line <= s.end.row);
  };
  return {
    textsOf: (name, line) => {
      const i = at(line);
      return i < 0 ? [OPEN] : textsAt(ctx(), name.toUpperCase(), i);
    },
    preparedFor: (object, line) => {
      const i = at(line);
      for (let k = i - 1; k >= 0 && ctx().unitOf[k] === ctx().unitOf[i]; k--) {
        const t = list[k].tokens;
        const call = t.findIndex((x) => /^PREPARE_STATEMENT$/i.test(x.text));
        if (call < 0 || t[0].text.toUpperCase() !== object.toUpperCase() || t[1]?.text !== '=') continue;
        const close = t.length - 1 - [...t].reverse().findIndex((x) => x.text === ')');
        const from = t[call + 2]?.text.toUpperCase() === 'STATEMENT' && t[call + 3]?.text === '=' ? call + 4 : call + 2;
        return expressionTexts(ctx(), t, from, close, k);
      }
      return [OPEN];
    },
  };
}
