/**
 * The access methods of a RAP package behind which no released API is known (scaffold version 26). What replaces the
 * original's effect there is a decision of the customer, not a step a developer looks up — the default access class
 * says so in the method (`@cc-decision`), and TRACE.md and STATUS.md list them.
 *
 * Pure.
 */

export const RAP_DECISION_TAG = '@cc-decision';

/** The open decisions of a package's access layer, one line each, in file order. */
export function rapOpenDecisionsIn(files: ReadonlyArray<{ path: string; content: string }>): string[] {
  const out: string[] = [];
  const re = new RegExp(`^\\s*"\\s*${RAP_DECISION_TAG} (.+)$`, 'gm');
  for (const f of files) {
    if (!f.path.endsWith('.clas.abap')) continue;
    for (const m of f.content.matchAll(re)) out.push(m[1].trim());
  }
  return out;
}

/** The plain sentence before the list. */
export const RAP_OPEN_DECISIONS_LEAD = 'The original does these things in a way ABAP Cloud does not have, and Clean-Core.io knows no released API for them. Each has a method in the access layer; what stands behind it is a decision to take';
