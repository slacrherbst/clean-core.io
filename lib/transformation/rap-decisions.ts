/**
 * The access methods of a RAP package behind which no released API is known (scaffold version 26). What replaces the
 * original's effect there is a decision of the customer, not a step a developer looks up — the default access class
 * says so in the method (`@cc-decision`), and TRACE.md and STATUS.md list them.
 *
 * Since version 27 the logic class says it too, for what has no method (a screen, a value of the user's session), and
 * names what is left out on purpose (`@cc-omitted`, unit-checklist.ts).
 *
 * Pure.
 */

export const RAP_DECISION_TAG = '@cc-decision';
/** What the package leaves out on purpose, with the reason: written by the frame, or by a body at the place (scaffold version 27). */
export const RAP_OMITTED_TAG = '@cc-omitted';

/** The open decisions of a package's access layer, one line each, in file order. */
export const rapOpenDecisionsIn = (files: ReadonlyArray<{ path: string; content: string }>): string[] => taggedLines(files, RAP_DECISION_TAG);

/** What a package leaves out on purpose, one line each, in file order. */
export const rapOmissionsIn = (files: ReadonlyArray<{ path: string; content: string }>): string[] => taggedLines(files, RAP_OMITTED_TAG);

function taggedLines(files: ReadonlyArray<{ path: string; content: string }>, tag: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`^\\s*"\\s*${tag} (.+)$`, 'gm');
  for (const f of files) {
    if (!f.path.endsWith('.clas.abap')) continue;
    for (const m of f.content.matchAll(re)) out.push(m[1].trim());
  }
  return out;
}

/** The plain sentence before the list. */
export const RAP_OPEN_DECISIONS_LEAD = 'The original does these things in a way ABAP Cloud does not have, and Clean-Core.io knows no released API for them. Each is marked at its place; what stands behind it is a decision to take';
export const RAP_OMISSIONS_LEAD = 'Not carried over, each with the reason at its place';
