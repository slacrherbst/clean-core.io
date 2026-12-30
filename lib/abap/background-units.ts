import type { SourceRange } from './statement-reader';

/**
 * Where a background unit of bgRFC runs (engine 6b, 3.9.4). `CALL FUNCTION … IN BACKGROUND UNIT u` names no destination:
 * the unit was created from one, and only an **outbound** destination leaves this system. Read from the declared type of
 * the unit, or from the statement that creates it; a unit the source does not place (a parameter typed on the general
 * interface, one name used for both directions) is not said to leave the system. Pure.
 */
export interface OutboundCall extends SourceRange {
  /** The function module, upper case; null where it is chosen at run time. */
  module: string | null;
  /** The RFC destination the source writes, upper case; null where only the direction is known. */
  destination: string | null;
}

const UNIT = /\bIN\s+BACKGROUND\s+UNIT\s+([\w<>~-]+)/i;
const TYPED = /([\w<>~-]+)\s+TYPE\s+REF\s+TO\s+IF_(?:BGRFC_DESTINATION|[TQ]RFC_UNIT)_(OUTBOUND|INBOUND)\b/gi;
const INTO = /^(?:(?:DATA|FINAL)\s*\(\s*([\w-]+)\s*\)|([\w<>~-]+))\s*=\s*([\s\S]*)$/i;
const DESTINATION = /\bCL_BGRFC_DESTINATION_(OUTBOUND|INBOUND)\s*=>\s*CREATE\s*\(\s*(?:I_DEST_NAME\s*=\s*)?(\S+)/i;
const CREATED = /^([\w<>~-]+?)\s*->\s*CREATE_[TQ]RFC_UNIT/i;

export function outboundUnitCalls(statements: ReadonlyArray<SourceRange & { text: string; keyword: string }>): OutboundCall[] {
  const calls = statements.filter((s) => s.keyword === 'CALL' && /^CALL\s+FUNCTION\b/i.test(s.text) && UNIT.test(s.text));
  if (!calls.length) return [];
  /** Per name: the destinations it was created with; null for one the source does not write. */
  const out = new Map<string, Set<string | null>>();
  const inbound = new Set<string>();
  const add = (name: string, dest: string | null) => (out.get(name) ?? out.set(name, new Set()).get(name)!).add(dest);
  const created: Array<{ unit: string; from: string }> = [];
  for (const { text } of statements) {
    if (!/BGRFC|RFC_UNIT/i.test(text)) continue;
    for (const m of text.matchAll(TYPED)) {
      if (m[2].toUpperCase() === 'INBOUND') inbound.add(m[1].toUpperCase());
      else add(m[1].toUpperCase(), null);
    }
    const into = INTO.exec(text);
    if (!into) continue;
    const name = (into[1] ?? into[2]).toUpperCase();
    const dest = DESTINATION.exec(into[3]);
    if (dest?.[1].toUpperCase() === 'INBOUND') inbound.add(name);
    else if (dest) add(name, /^['`]([^'`]+)['`]/.exec(dest[2])?.[1].trim().toUpperCase() ?? null);
    else {
      const from = CREATED.exec(into[3])?.[1].toUpperCase();
      if (from) created.push({ unit: name, from });
    }
  }
  for (const c of created) {
    if (inbound.has(c.from)) inbound.add(c.unit);
    for (const d of out.get(c.from) ?? []) add(c.unit, d);
  }
  return calls.flatMap((s) => {
    const unit = UNIT.exec(s.text)![1].toUpperCase();
    const where = out.get(unit);
    if (!where || inbound.has(unit)) return [];
    const names = [...where].filter((d): d is string => d !== null);
    const called = /^CALL\s+FUNCTION\s+['`]([^'`]+)['`]/i.exec(s.text)?.[1].toUpperCase() ?? null;
    return [{ module: called, destination: names.length === 1 ? names[0] : null, lineStart: s.lineStart, lineEnd: s.lineEnd }];
  });
}
