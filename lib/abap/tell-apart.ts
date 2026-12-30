/**
 * Names that several steps of one program share are told apart (engine 3.9.1) by what differs between the steps: what
 * a call is made with, which rows are read, on which condition the step is reached, which part of the program it stands
 * in. The addition stands in parentheses behind the name — "Set error (hourly rate too high)". A step the code gives
 * no difference for keeps the shared name: no number is ever added, a number would only pretend a difference.
 *
 * Pure, no imports: `plain-language.ts` finds the differences and words them, this module chooses among them.
 */
export interface NamedStep {
  id: string;
  name: string;
  /** What is particular about the step, by kind and in the order of preference; null where the code says nothing. */
  traits: readonly (string | null)[];
}

/** The addition is the note `fit()` allows beside a name, never more. */
const plainOf = (text: string): string => text.replace(/\s+/g, ' ').trim();
const bare = (name: string): string => name.replace(/ \([^()]+\)$/, '');
const key = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const saysAlready = (name: string, trait: string): boolean => {
  const words = new Set(key(name).split(' '));
  return key(trait).split(' ').every((w) => words.has(w));
};

/** The new names, by step; a step that keeps its name is not in the answer. */
export function tellApart(steps: readonly NamedStep[], room: number): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set(steps.map((s) => s.name));
  const groups = new Map<string, NamedStep[]>();
  for (const s of steps) groups.set(s.name, [...(groups.get(s.name) ?? []), s]);
  for (const group of groups.values()) {
    let open = group.length > 1 ? group : [];
    const kinds = Math.max(0, ...open.map((s) => s.traits.length));
    // Each round takes the kind that tells most of the steps apart; what is left goes on with the kinds that remain.
    const left = new Set(Array.from({ length: kinds }, (_, i) => i));
    while (open.length > 1 && left.size) {
      let best: { kind: number; names: Map<string, string>; single: number } | null = null;
      for (const kind of left) {
        const names = new Map<string, string>();
        for (const s of open) {
          const trait = plainOf(s.traits[kind] ?? '');
          if (trait && trait.length <= room && !/[()…]/.test(trait) && !saysAlready(s.name, trait)) names.set(s.id, `${bare(s.name)} (${trait})`);
        }
        const count = new Map<string, number>();
        for (const n of names.values()) count.set(n, (count.get(n) ?? 0) + 1);
        const single = [...names.values()].filter((n) => count.get(n) === 1 && !taken.has(n)).length;
        if (single > 0 && (!best || single > best.single)) best = { kind, names, single };
      }
      if (!best) break;
      const { names, kind } = best;
      const count = new Map<string, number>();
      for (const n of names.values()) count.set(n, (count.get(n) ?? 0) + 1);
      const done = new Set<string>();
      for (const [id, name] of names) {
        if (count.get(name) !== 1 || taken.has(name)) continue;
        out.set(id, name);
        taken.add(name);
        done.add(id);
      }
      left.delete(kind);
      open = open.filter((s) => !done.has(s.id));
    }
  }
  return out;
}
