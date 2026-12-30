/** Source lines as the kit writes them: `325`, `325-327`, or a pair. Pure. */
export type LineRange = string | number | readonly [number, number] | { lineStart: number; lineEnd?: number | null };

export function lineRangeOf(lines: LineRange | null | undefined): { from: number; to: number } | null {
  if (lines === null || lines === undefined) return null;
  let from: number;
  let to: number;
  if (typeof lines === 'number') [from, to] = [lines, lines];
  else if (typeof lines === 'string') {
    const m = /^L?(\d+)(?:\s*[-–]\s*L?(\d+))?$/.exec(lines.trim());
    if (!m) return null;
    [from, to] = [Number(m[1]), Number(m[2] ?? m[1])];
  } else if ('lineStart' in lines) [from, to] = [lines.lineStart, lines.lineEnd ?? lines.lineStart];
  else [from, to] = [lines[0], lines[1]];
  if (!Number.isInteger(from) || from < 1) return null;
  return { from, to: Number.isInteger(to) && to > from ? to : from };
}

export const lineLabel = (r: { from: number; to: number }) => (r.to > r.from ? `L${r.from}–${r.to}` : `L${r.from}`);

/** The event a chip sends; `SourceDialog` on the same page listens. */
export const SHOW_LINES_EVENT = 'ui393:show-lines';
/** The event an action that needs an account sends on a page without one; `SignInToDo` listens. */
export const SIGN_IN_EVENT = 'ui393:sign-in';

/** Opens the page's `SourceDialog` at these lines, from anywhere on the page. */
export function showLines(lines: LineRange | null | undefined): void {
  const r = lineRangeOf(lines);
  if (r && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SHOW_LINES_EVENT, { detail: r }));
}
