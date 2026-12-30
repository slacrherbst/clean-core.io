import { BEATS, PACE, READ_HOLD, readShare } from '@/lib/analyze-opening';
import type { OpeningScene, SceneNode, Stroke } from '@/lib/analyze-opening-scene';

/**
 * Draws the opening screen's picture on a canvas (3.9.3, mockup `start-screen.html`): the program's lines with the
 * reading beam, their flight into the steps of the process, the arrows, the rule counts and the sweep of the
 * signature. The canvas shows nothing the words around it do not say; it is one image to assistive technology.
 */

type Placed = { node: number; tx: number; ty: number; ts: number; delay: number };
type Row = { i: number; line: number; x: number; y: number; tok: readonly Stroke[]; place: Placed | null };
type Box = { cx: number; cy: number; w: number; h: number };

export interface Palette {
  ink: string;
  muted: string;
  faint: string;
  accent: string;
  accentSoft: string;
  line: string;
  surface: string;
  canvas: string;
  arrow: string;
  onAccent: string;
  font: string;
}

const COLS = 78;
/** Rows drawn at most; a longer program shows every second, third … line of itself. */
const MAX_ROWS = 1200;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t: number) => 1 - Math.pow(1 - t, 3);

export class OpeningPainter {
  private g: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private small = false;
  private rows: Row[] = [];
  private colW = 0;
  private scale = 0;
  private rowH = 0;
  private boxes: Box[] = [];
  private edges: Array<{ points: Array<[number, number]>; quiet: boolean }> = [];
  private scene: OpeningScene | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private strokes: Stroke[][],
    private palette: Palette,
  ) {
    this.g = canvas.getContext('2d')!;
  }

  setScene(scene: OpeningScene | null) {
    this.scene = scene;
    this.layout();
  }

  resize(width: number, height: number) {
    const d = Math.min(2, window.devicePixelRatio || 1);
    this.W = width;
    this.H = height;
    this.small = width < 800;
    this.canvas.width = Math.round(width * d);
    this.canvas.height = Math.round(height * d);
    this.g.setTransform(d, 0, 0, d, 0, 0);
    this.layout();
  }

  /** Where a line of the source stands in the picture. */
  lineAt(line: number): { x: number; y: number; w: number } | null {
    if (!this.rows.length) return null;
    const r = this.rows.reduce((best, row) => (Math.abs(row.line - line) < Math.abs(best.line - line) ? row : best));
    return { x: r.x, y: r.y, w: this.colW };
  }

  nodeAt(index: number): Box | null {
    return this.boxes[index] ?? null;
  }

  size() {
    return { width: this.W, height: this.H, small: this.small };
  }

  private layout() {
    const { W, H } = this;
    if (!W || !H) return;
    const total = this.strokes.length;
    const every = Math.max(1, Math.ceil(total / MAX_ROWS));
    const n = Math.ceil(total / every);
    const cols = Math.max(1, Math.min(W < 620 ? 4 : W < 800 ? 6 : 8, Math.ceil(n / 24)));
    const per = Math.ceil(n / cols);
    const gap = this.small ? 10 : 22;
    this.colW = Math.min(300, (W - gap * (cols - 1)) / cols);
    this.rowH = Math.min(14, (H - 12) / per);
    this.scale = this.colW / COLS;
    const left = (W - (this.colW * cols + gap * (cols - 1))) / 2;
    const top = Math.max(6, (H - this.rowH * per) / 2);
    this.rows = Array.from({ length: n }, (_, i) => {
      const c = Math.floor(i / per);
      return { i, line: i * every + 1, x: left + c * (this.colW + gap), y: top + (i % per) * this.rowH, tok: this.strokes[i * every], place: null };
    });
    this.boxes = [];
    this.edges = [];
    const s = this.scene;
    if (!s) return;
    if (s.mapped && !this.small) {
      const k = Math.min(1.1, W / s.box.width, H / s.box.height);
      const ox = (W - s.box.width * k) / 2;
      const oy = (H - s.box.height * k) / 2;
      const X = (x: number) => (x - s.box.x) * k + ox;
      const Y = (y: number) => (y - s.box.y) * k + oy;
      this.boxes = s.nodes.map((b) => ({ cx: X(b.x + b.w / 2), cy: Y(b.y + b.h / 2), w: b.w * k, h: b.h * k }));
      this.edges = s.edges.map((e) => ({ quiet: e.quiet, points: e.points.map((p) => [X(p.x), Y(p.y)] as [number, number]) }));
    } else {
      const count = Math.min(15, s.nodes.length);
      const cs = W < 620 ? 3 : 5;
      const rows = Math.ceil(count / cs);
      const gapX = this.small ? 14 : 34;
      const w = Math.min(190, (W - 6 - gapX * (cs - 1)) / cs);
      const sy = Math.min(H / rows, 170);
      const h = Math.min(cs === 3 ? 58 : this.small ? 76 : 88, sy - 24);
      const x0 = (W - (w * cs + gapX * (cs - 1))) / 2;
      const y0 = (H - sy * rows) / 2;
      this.boxes = s.nodes.slice(0, count).map((_, i) => {
        const row = Math.floor(i / cs);
        const q = i % cs;
        return { cx: x0 + (row % 2 ? cs - 1 - q : q) * (w + gapX) + w / 2, cy: y0 + sy * row + sy / 2, w, h };
      });
      this.edges = this.boxes.slice(1).map((b, i) => ({ quiet: false, points: [[this.boxes[i].cx, this.boxes[i].cy], [b.cx, b.cy]] }));
    }
    const seen = new Map<number, number>();
    const own = this.rows.map((r) => {
      const node = s.own[r.line - 1] ?? -1;
      return node >= 0 && node < this.boxes.length ? node : -1;
    });
    const nth = own.map((node) => {
      const m = (seen.get(node) ?? 0) + 1;
      seen.set(node, m);
      return m;
    });
    const last = Math.max(1, this.boxes.length - 1);
    this.rows.forEach((r, i) => {
      const node = own[i];
      if (node < 0) return;
      const b = this.boxes[node];
      const round = s.nodes[node].kind !== 'task';
      const bw = round ? 8 : b.w * 0.78;
      const bh = round ? 8 : b.h * 0.74;
      const share = nth[i] / seen.get(node)!;
      r.place = { node, tx: b.cx - bw / 2, ty: b.cy - bh / 2 + share * bh, ts: bw / COLS, delay: (node / last) * 0.5 + share * 0.12 };
    });
  }

  private line(tok: readonly Stroke[], x: number, y: number, sc: number, h: number, a: number, lit: boolean) {
    const { g, palette: c } = this;
    for (const [at, len, kind] of tok) {
      if (at > COLS) break;
      g.globalAlpha = a * (lit ? (kind === 0 ? 0.55 : 0.95) : 0.2);
      g.fillStyle = !lit || kind === 0 ? c.faint : kind === 1 ? c.accent : kind === 2 ? c.ink : c.muted;
      g.fillRect(x + at * sc, y, Math.max(0.8, Math.min(len, COLS - at) * sc - 0.5), h);
    }
  }

  private wrap(text: string, width: number): string[] {
    const lines: string[] = [];
    let now = '';
    for (const word of text.split(' ')) {
      const next = now ? `${now} ${word}` : word;
      if (now && this.g.measureText(next).width > width) {
        lines.push(now);
        now = word;
      } else now = next;
    }
    lines.push(now);
    return lines;
  }

  private node(n: SceneNode, b: Box, a: number, hot: boolean, count: number) {
    if (a <= 0) return;
    const { g, palette: c, small } = this;
    const grid = small || !this.scene!.mapped;
    g.save();
    g.globalAlpha = a;
    g.lineWidth = hot ? 2.4 : 1.5;
    g.strokeStyle = hot ? c.accent : c.ink;
    g.fillStyle = hot ? c.accentSoft : c.surface;
    g.translate(b.cx, b.cy);
    g.scale(0.92 + 0.08 * a, 0.92 + 0.08 * a);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (n.kind === 'task') {
      g.beginPath();
      g.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 9);
      if (!hot) {
        g.shadowColor = c.line;
        g.shadowBlur = 14;
        g.shadowOffsetY = 4;
      }
      g.fill();
      g.shadowColor = 'transparent';
      g.stroke();
      g.fillStyle = c.ink;
      let f = grid && small ? 12 : Math.min(15, b.w / 8.6);
      let ls: string[];
      do {
        g.font = `650 ${f}px ${c.font}`;
        ls = this.wrap(n.label, b.w - 12);
        f -= 0.5;
      } while ((ls.length * f * 1.22 > b.h - 10 || ls.some((q) => g.measureText(q).width > b.w - 8)) && f > 8.5);
      ls.forEach((t, i) => g.fillText(t, 0, (i - (ls.length - 1) / 2) * f * 1.24));
    } else {
      const gate = n.kind === 'gateway';
      const r = grid ? (gate ? 17 : 13) : gate ? Math.max(13, b.w * 0.6) : Math.max(9, b.w / 2);
      g.beginPath();
      if (gate) {
        g.moveTo(0, -r);
        g.lineTo(r, 0);
        g.lineTo(0, r);
        g.lineTo(-r, 0);
        g.closePath();
      } else g.arc(0, 0, r, 0, Math.PI * 2);
      if (n.kind === 'end') g.lineWidth = 3;
      g.fill();
      g.stroke();
      if (gate) {
        const q = r * 0.26;
        g.beginPath();
        g.moveTo(-q, -q);
        g.lineTo(q, q);
        g.moveTo(q, -q);
        g.lineTo(-q, q);
        g.stroke();
      }
      if (n.kind !== 'end' || grid) {
        const f = small ? 11 : 12;
        g.font = `600 ${f}px ${c.font}`;
        const ls = this.wrap(n.label, grid ? b.w : gate ? 150 : 100);
        const up = gate && !grid;
        ls.forEach((t, i) => {
          const y = up ? -r - 12 - (ls.length - 1 - i) * (f + 2) : r + 12 + i * (f + 2);
          g.strokeStyle = c.canvas;
          g.lineWidth = 5;
          g.lineJoin = 'round';
          g.strokeText(t, 0, y);
          g.fillStyle = c.muted;
          g.fillText(t, 0, y);
        });
      }
    }
    g.restore();
    if (count > 0) {
      const x = b.cx + (n.kind === 'task' ? b.w / 2 : 14) - (small ? 11 : 5);
      const y = b.cy - (n.kind === 'task' ? b.h / 2 : 14) + 1;
      g.globalAlpha = 1;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.beginPath();
      g.arc(x, y, 14, 0, Math.PI * 2);
      g.fillStyle = c.canvas;
      g.fill();
      g.beginPath();
      g.arc(x, y, 11.5, 0, Math.PI * 2);
      g.fillStyle = c.accent;
      g.fill();
      g.fillStyle = c.onAccent;
      g.font = `700 12px ${c.font}`;
      g.fillText(String(count), x, y + 0.5);
    }
  }

  private edge(points: Array<[number, number]>, quiet: boolean, t: number) {
    if (t <= 0) return;
    const { g, palette: c } = this;
    const seg = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    let left = seg.reduce((a, b) => a + b, 0) * t;
    g.globalAlpha = quiet ? 0.5 : 1;
    g.strokeStyle = c.arrow;
    g.lineWidth = 1.5;
    g.lineJoin = 'round';
    g.setLineDash(quiet ? [4, 4] : []);
    g.beginPath();
    g.moveTo(...points[0]);
    let to = points[0];
    let from = points[0];
    for (let i = 0; i < seg.length && left > 0; i += 1) {
      const u = Math.min(1, left / (seg[i] || 1));
      from = points[i];
      to = [lerp(points[i][0], points[i + 1][0], u), lerp(points[i][1], points[i + 1][1], u)];
      g.lineTo(...to);
      left -= seg[i];
    }
    g.stroke();
    g.setLineDash([]);
    if (t >= 1 && !this.small && this.scene?.mapped) {
      g.save();
      g.translate(...to);
      g.rotate(Math.atan2(to[1] - from[1], to[0] - from[0]));
      g.fillStyle = c.arrow;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-8, -4);
      g.lineTo(-8, 4);
      g.fill();
      g.restore();
    }
  }

  private beam(x: number, y: number, w: number, h: number, across: boolean) {
    const { g, palette: c } = this;
    const gr = across ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, 'transparent');
    gr.addColorStop(1, c.accent);
    g.globalAlpha = 0.18;
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
    g.fillStyle = c.accent;
    if (across) g.fillRect(x + w, y, 1.5, h);
    else g.fillRect(x, y + h, w, 2);
  }

  /** One frame at `clock` ms of the replay. `hot`: the step the picture points at. */
  frame(clock: number, hot: number) {
    const { g, W, H, small } = this;
    if (!W || !this.rows.length) return;
    const t = clock / PACE;
    const flown = this.scene !== null && clock > READ_HOLD;
    const mp = flown ? clamp((t - BEATS.process[0]) / 2300) : 0;
    const fade = flown ? clamp((t - BEATS.process[0] - 100) / 500) : 0;
    const pos = readShare(clock) * this.rows.length;
    g.clearRect(0, 0, W, H);
    if (mp < 1) {
      const done = pos >= this.rows.length;
      if (!done && pos > 0) {
        const cur = this.rows[Math.floor(pos)];
        const top = Math.max(0, cur.y - 70);
        this.beam(cur.x - 6, top, this.colW + 12, cur.y - top, false);
      }
      const h = Math.max(1, Math.min(3, this.rowH * 0.46));
      for (const r of this.rows) {
        const lit = r.i < pos;
        const p = r.place;
        if (!p) {
          this.line(r.tok, r.x, r.y, this.scale, h, 1 - fade, lit);
          continue;
        }
        const u = inOut(clamp((mp - p.delay) / 0.38));
        if (u === 0) {
          this.line(r.tok, r.x, r.y, this.scale, h, 1, lit);
          continue;
        }
        const a = u < 1 ? 1 : 1 - clamp((mp - p.delay - 0.38) / 0.14);
        if (a <= 0) continue;
        const bow = Math.sin(u * Math.PI) * (small ? 14 : 46) * (r.i % 2 ? 1 : -1) * (1 - u);
        this.line(r.tok, lerp(r.x, p.tx, u), lerp(r.y, p.ty, u) + bow, lerp(this.scale, p.ts, u), lerp(h, 1.4, u), a, true);
      }
    }
    const s = this.scene;
    if (flown && s) {
      const et = (t - BEATS.process[0] - 1150) / 1500;
      this.edges.forEach((e, k) => this.edge(e.points, e.quiet, out(clamp((et - (k / this.edges.length) * 0.75) / 0.25))));
      const last = Math.max(1, this.boxes.length - 1);
      const total = s.rules.reduce((a, b) => a + b, 0);
      const counted = Math.floor(clamp((t - BEATS.rules[0] - 100) / (BEATS.rules[1] - BEATS.rules[0] - 500)) * total + 0.001);
      let before = 0;
      this.boxes.forEach((b, k) => {
        const rules = clamp(counted - before, 0, s.rules[k]);
        before += s.rules[k];
        this.node(s.nodes[k], b, clamp((mp - (k / last) * 0.5 - 0.36) / 0.12), k === hot, rules);
      });
      if (t >= BEATS.sign[0] && t < BEATS.sign[1]) {
        const x = lerp(-90, W + 90, inOut(clamp((t - BEATS.sign[0]) / 1100)));
        this.beam(x - 90, 0, 90, H, true);
      }
    }
    g.globalAlpha = 1;
  }
}
