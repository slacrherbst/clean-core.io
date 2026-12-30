import { processFigure } from '@/lib/process-figure';
import type { ProcessMapModel } from '@/lib/process-map';

/**
 * What the opening screen of Analyze draws (3.9.3, ADR-146): every line of the program, the steps of its process, and
 * which line belongs to which step. Read from the source and the engine's own map, nothing else. A line belongs to
 * the step whose anchor holds it, or to the step that calls the routine it stands in; a line no step reaches belongs
 * to none and simply fades. Pure: no DOM, no I/O.
 */

export interface SceneNode {
  id: string;
  kind: 'task' | 'gateway' | 'event' | 'end';
  label: string;
  /** Box in the map's own coordinates; the painter scales it. */
  x: number;
  y: number;
  w: number;
  h: number;
  line: number;
}

export interface SceneEdge {
  points: Array<{ x: number; y: number }>;
  /** A way out of the process: drawn dashed. */
  quiet: boolean;
}

export interface OpeningScene {
  /** In the map's reading order, the ways out last. */
  nodes: SceneNode[];
  edges: SceneEdge[];
  /** False: the map is too large for one picture, so its first steps stand in a plain grid. */
  mapped: boolean;
  box: { x: number; y: number; width: number; height: number };
  /** Per source line (0-based), the index of its node, or -1. */
  own: number[];
  /** Rules that stand on each node's lines. */
  rules: number[];
  /** Every line of the source as strokes: column, length, and what it is. */
  strokes: Stroke[][];
}

/** 0 a comment, 1 a keyword, 2 a value, 3 anything else. */
export type Stroke = readonly [at: number, length: number, kind: 0 | 1 | 2 | 3];

/** More shapes than this do not fit one picture with readable names. */
export const SCENE_MAX_SHAPES = 20;
/** The steps of the grid that stands in for a larger map. */
export const SCENE_GRID_STEPS = 15;

/** Narrower than this a task's name breaks inside its words. */
const TASK_MIN = 152;

const splitLines = (source: string) => source.split(/\r\n|\r|\n/);

export function strokesOf(source: string): Stroke[][] {
  return splitLines(source).map((text) => {
    const comment = /^\s*["*]/.test(text);
    return [...text.matchAll(/\S+/g)].map((m) => [m.index, m[0].length, comment ? 0 : /^'/.test(m[0]) ? 2 : /^[A-Z][A-Z-]+[.:,]?$/.test(m[0]) ? 1 : 3] as const);
  });
}

/** The routines of the source by name, with their first and last line (1-based). */
function routines(lines: readonly string[]): Map<string, readonly [number, number]> {
  const out = new Map<string, readonly [number, number]>();
  let open: { name: string; from: number } | null = null;
  lines.forEach((l, i) => {
    const m = /^\s*(?:FORM|FUNCTION|METHOD|MODULE)\s+([\w/~]+)/i.exec(l);
    if (m) open = { name: m[1].toUpperCase().split('~').pop()!, from: i + 1 };
    else if (open && /^\s*(?:ENDFORM|ENDFUNCTION|ENDMETHOD|ENDMODULE)\b/i.test(l)) {
      out.set(open.name, [open.from, i + 1]);
      open = null;
    }
  });
  return out;
}

const CALLS = /\bPERFORM\s+([\w/]+)|\bCALL\s+FUNCTION\s+'([\w/]+)'|(?:->|=>)([\w]+)\s*\(|\bCALL\s+METHOD\s+(?:[\w]+(?:->|=>))?([\w]+)/gi;

/** Per line (0-based) the node it belongs to: its anchor's lines first, then the routines called from them. */
export function ownersOf(source: string, anchors: ReadonlyArray<{ lineStart: number; lineEnd: number }>): number[] {
  const lines = splitLines(source);
  const own = new Array<number>(lines.length).fill(-1);
  const named = routines(lines);
  const claim = (from: number, to: number, node: number): number[] => {
    const got: number[] = [];
    for (let n = Math.max(1, from); n <= Math.min(lines.length, to); n += 1) {
      if (own[n - 1] !== -1) continue;
      own[n - 1] = node;
      got.push(n);
    }
    return got;
  };
  const first = anchors.map((a, i) => claim(a.lineStart, a.lineEnd, i));
  anchors.forEach((_, node) => {
    const queue = [...first[node]];
    for (let at = 0; at < queue.length; at += 1) {
      const text = lines[queue[at] - 1];
      if (/^\s*["*]/.test(text)) continue;
      for (const m of text.matchAll(CALLS)) {
        const range = named.get((m[1] ?? m[2] ?? m[3] ?? m[4]).toUpperCase());
        if (range) queue.push(...claim(range[0], range[1], node));
      }
    }
  });
  // What stands before the first step is what the program starts with: its selection and its data.
  if (anchors.length) for (let i = 0; i < lines.length && own[i] === -1; i += 1) own[i] = 0;
  return own;
}

const near = (p: { x: number; y: number }, s: { x: number; y: number; width: number; height: number }) =>
  p.x >= s.x - 4 && p.x <= s.x + s.width + 4 && p.y >= s.y - 4 && p.y <= s.y + s.height + 4;

export function openingScene(source: string, model: ProcessMapModel | null, ruleLines: readonly number[]): OpeningScene | null {
  const figure = model ? processFigure(model) : null;
  if (!model || !figure) return null;
  const at = new Map(figure.shapes.map((s) => [s.id, s]));
  const drawn = model.elements.filter((e) => e.plane === null && e.anchor && at.has(e.id));
  if (drawn.length < 2) return null;
  const mapped = drawn.length <= SCENE_MAX_SHAPES;
  // The ways out last: where the steps stand in a plain grid, an end in the middle would read as the end.
  const out = (e: (typeof drawn)[number]) => at.get(e.id)!.kind === 'end' || at.get(e.id)!.kind === 'early-end';
  const ordered = [...drawn.filter((e) => !out(e)), ...drawn.filter(out)];
  const picked = mapped ? ordered : ordered.slice(0, SCENE_GRID_STEPS);
  const nodes = picked.map((e): SceneNode => {
    const s = at.get(e.id)!;
    return {
      id: e.id,
      kind: s.kind === 'task' ? 'task' : s.kind === 'gateway' ? 'gateway' : s.kind === 'end' || s.kind === 'early-end' ? 'end' : 'event',
      label: e.plainName ?? e.technicalName,
      x: s.x,
      y: s.y,
      w: s.width,
      h: s.height,
      line: e.anchor!.lineStart,
    };
  });
  // Narrow tasks are widened for their names; the arrows that end on their sides move with them.
  const grown = new Map<SceneNode, number>();
  if (mapped)
    for (const n of nodes) {
      if (n.kind !== 'task' || n.w >= TASK_MIN) continue;
      const by = (TASK_MIN - n.w) / 2;
      if (nodes.some((o) => o !== n && o.y < n.y + n.h && o.y + o.h > n.y && o.x < n.x + n.w + by + 12 && o.x + o.w > n.x - by - 12)) continue;
      grown.set(n, by);
    }
  const shift = (p: { x: number; y: number }) => {
    for (const [n, by] of grown) {
      if (p.y <= n.y || p.y >= n.y + n.h) continue;
      if (Math.abs(p.x - n.x) < 2) return { x: p.x - by, y: p.y };
      if (Math.abs(p.x - n.x - n.w) < 2) return { x: p.x + by, y: p.y };
    }
    return p;
  };
  const own = ownersOf(source, picked.map((e) => e.anchor!));
  const rules = nodes.map(() => 0);
  for (const line of ruleLines) {
    const node = own[line - 1];
    if (node !== undefined && node >= 0) rules[node] += 1;
  }
  const gates = figure.shapes.filter((s) => s.kind === 'gateway');
  const ends = figure.shapes.filter((s) => s.kind === 'end' || s.kind === 'early-end');
  const edges = mapped
    ? figure.edges.map((e): SceneEdge => ({ points: e.points.map((p, i) => (i === 0 || i === e.points.length - 1 ? shift(p) : p)), quiet: gates.some((g) => near(e.points[0], g)) && ends.some((s) => near(e.points[e.points.length - 1], s)) }))
    : [];
  for (const [n, by] of grown) {
    n.x -= by;
    n.w = TASK_MIN;
  }
  const box = nodes.reduce(
    (b, n) => ({ x0: Math.min(b.x0, n.x), y0: Math.min(b.y0, n.y), x1: Math.max(b.x1, n.x + n.w), y1: Math.max(b.y1, n.y + n.h) }),
    { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity },
  );
  return {
    nodes,
    edges,
    mapped,
    box: { x: box.x0 - 14, y: box.y0 - 30, width: box.x1 - box.x0 + 28, height: box.y1 - box.y0 + 62 },
    own,
    rules,
    strokes: strokesOf(source),
  };
}
