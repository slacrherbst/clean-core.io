import type { TalkingPoint } from '../types';
import { conditionOf, tests } from './conditions';
import { literalOf, programOf, type Line, type Program } from './program';
import { deed, routine, testWords, upper } from './words';

/**
 * A step that is written in the program and that no run reaches.
 *
 * Proof: the reachability reading of engine 3.9.0 (`lib/engine4/reach.ts`) — a condition constants decide, a statement
 * behind one that always leaves, a routine nothing reached calls. It answers nothing where another program may call the
 * routine or where a part of the source is missing.
 */
const TELLING = new Set(['Perform', 'CallFunction', 'CallMethod', 'MethodCall', 'Update', 'Insert', 'Modify', 'Delete', 'Assignment', 'Compute', 'Move', 'CallTransaction', 'Submit', 'Transfer', 'AuthorityCheck', 'Clear', 'Select', 'SelectLoop', 'Write']);

const HOW = {
  gate: 'The condition in front of it can never be true, so every run passes it by.',
  after: 'It stands behind the point where the program has already ended.',
  routine: 'The step is complete, but nothing in the program starts it any more.',
  locked: 'The step is complete, but the only place that would start it is switched off.',
};
const ASK = 'Does anybody still count on this happening?';

export function stepsThatNeverRun(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  const told = new Set<string>();
  const add = (what: string, how: string, at: { from: number; to: number }, proof: number[], weight: 1 | 2) => {
    if (told.has(what)) return;
    told.add(what);
    out.push({
      kind: 'step-never-runs', title: `${what} never ${what.startsWith('A part of the printed') ? 'appears' : 'happens'}`, detail: how, question: ASK,
      lineStart: at.from, lineEnd: at.to, proof: [...new Set(proof)].sort((a, b) => a - b), weight,
    });
  };
  for (const r of p.reach.ranges) {
    if (r.why.kind === 'routine') continue;
    const lines = p.lines.filter((s) => s.row >= r.lineStart && s.endRow <= r.lineEnd && s.units.length > 0);
    // A gate that always holds leaves its other way unused: the work is done, only differently.
    if (r.why.kind === 'gate' && lines.length && p.lines[lines[0].index - 1]?.kind === 'Else') continue;
    // A trace that is switched off is meant to be off.
    if (!lines.some((s) => TELLING.has(s.kind)) || lines.every((s) => /TRACE|DEBUG/.test(s.units.map((x) => x.up).join(' ')) || s.kind === 'EndIf')) continue;
    // A routine called further down in the part does not name what the part does.
    const main = lines.find((s) => TELLING.has(s.kind));
    const what = main?.kind === 'Perform' || !lines.some((s) => s.kind === 'Perform') ? deed(p, lines) : null;
    const printed = !what && r.why.kind === 'after' && lines.every((s) => ['Loop', 'EndLoop', 'Write', 'Skip', 'Uline'].includes(s.kind));
    const rule = what ? null : ruleIn(p, lines);
    const at = { from: r.lineStart, to: r.lineEnd };
    const how = r.why.kind === 'gate' ? HOW.gate : HOW.after;
    const called = lines.filter((s) => s.kind === 'Perform').map((s) => p.forms.get(s.units[1]?.up ?? '')?.start.row).filter((x): x is number => x !== undefined);
    if (printed) add('A part of the printed list', how, at, [r.why.line, r.lineStart], 1);
    else if (what) add(`The step “${upper(what)}”`, how, at, [r.why.line, r.lineStart, ...called.slice(0, 1)], acts(p, lines) ? 2 : 1);
    else if (rule) add(`The special treatment of ${rule}`, how, at, [r.why.line, r.lineStart], 2);
    else if (lines.length > 2 || acts(p, lines)) {
      out.push({
        kind: 'part-switched-off', title: 'A part of the program is switched off and never runs', detail: how, question: ASK,
        lineStart: r.lineStart, lineEnd: r.lineEnd, proof: [r.why.line, r.lineStart, ...called.slice(0, 1)].filter((x, i, a) => a.indexOf(x) === i).sort((a, b) => a - b), weight: 1,
      });
    }
  }
  const idle = p.reach.routines.filter((x) => x.kind === 'form').map((x) => {
    const lines = p.lines.filter((s) => s.row > x.lineStart && s.endRow < x.lineEnd && s.units.length > 0);
    return { ...x, lines, what: routine(p, x.name) };
  }).filter((x) => x.what && / /.test(x.what) && x.lines.some((s) => TELLING.has(s.kind)));
  // A step whose name says nothing to anybody is still a step nobody starts.
  const silent = p.reach.routines.find((x) => x.kind === 'form' && !idle.some((i) => i.name === x.name) && !out.some((o) => o.proof.includes(x.lineStart)) && acts(p, p.lines.filter((s) => s.row > x.lineStart && s.endRow < x.lineEnd)));
  if (!idle.length && silent) {
    out.push({
      kind: 'step-never-runs', title: 'A step written in the program is never started', detail: silent.lockedLine ? HOW.locked : HOW.routine, question: ASK,
      lineStart: silent.lineStart, lineEnd: silent.lineEnd, proof: [silent.lineStart, ...(silent.lockedLine ? [silent.lockedLine] : [])].sort((a, b) => a - b), weight: 1,
    });
  }
  if (idle.length > 3) {
    out.push({
      kind: 'step-never-runs', title: `${idle.length} steps written in the program never happen`,
      detail: `Among them “${idle[0].what}”, “${idle[1].what}” and “${idle[2].what}”. The steps are complete, but nothing in the program starts them any more.`,
      question: ASK, lineStart: idle[0].lineStart, lineEnd: idle[0].lineEnd, proof: idle.map((x) => x.lineStart), weight: 2,
    });
  } else {
    for (const x of idle) add(`The step “${x.what}”`, x.lockedLine ? HOW.locked : HOW.routine, { from: x.lineStart, to: x.lineEnd }, [x.lineStart, ...(x.lockedLine ? [x.lockedLine] : [])], acts(p, x.lines) ? 2 : 1);
  }
  return out;
}

const ACTS = new Set(['Update', 'Insert', 'Modify', 'Delete', 'CallTransaction', 'Submit', 'Transfer', 'AuthorityCheck', 'Message', 'Write', 'CallFunction', 'CallMethod', 'MethodCall']);

/** Does the step change, send, print or refuse something, itself or in a routine it calls? One that only reads says less. */
function acts(p: Program, lines: readonly Line[], depth = 0): boolean {
  return lines.some((s) => ACTS.has(s.kind) || (s.kind === 'Perform' && depth < 3 && (() => {
    const f = p.forms.get(s.units[1]?.up ?? '');
    return !!f && acts(p, p.lines.slice(f.first + 1, f.last), depth + 1);
  })()));
}

/** The first case a switched-off part tests for: "shipping condition 03". */
function ruleIn(p: Program, lines: readonly Line[]): string | null {
  for (const s of lines) {
    if (s.kind !== 'If' && s.kind !== 'Check') continue;
    for (const t of tests(conditionOf(s.units.slice(1)))) {
      if (t.op !== '=' || t.right.length !== 1 || !literalOf(p, t.right[0], s.index)?.trim() || /^SY-/.test(t.left[0]?.up ?? '')) continue;
      const said = testWords(p, t, s.index);
      if (said) return said;
    }
  }
  return null;
}

/**
 * A step that is called and has nothing in it.
 *
 * Proof: between `FORM` and `ENDFORM` stands no statement but declarations, and a live `PERFORM` names it.
 */
export function emptySteps(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const [name, b] of p.forms) {
    const called = p.calls.get(name);
    if (!called || b.opener === null || b.closer === null) continue;
    if (p.lines.slice(b.opener + 1, b.closer).some((s) => !['Data', 'Constants', 'Types', 'Statics'].includes(s.kind))) continue;
    const what = routine(p, name);
    if (!what || !/ /.test(what)) continue;
    out.push({
      kind: 'step-does-nothing', title: `The step “${what}” is called but does nothing`,
      detail: 'The program starts the step in every run, but there is no instruction in it.', question: 'What was this step meant to do, and who does it today?',
      lineStart: p.lines[b.opener].row, lineEnd: p.lines[b.closer].endRow, proof: [...new Set([called[0].row, p.lines[b.opener].row])].sort((x, y) => x - y), weight: 2,
    });
  }
  return out;
}

/**
 * An error message that was turned into a warning: the old one stands commented out beside the new one.
 *
 * Proof: a type E message ends the step, type W, I and S let it go on. The disabled line names the same message as the
 * live one right behind or before it.
 */
export function errorsTurnedIntoNotes(source: string, options: { engineVersion: string | null }): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  const out: TalkingPoint[] = [];
  for (const t of p.tokens) {
    if (t.kind !== 'comment') continue;
    const old = /^[*"]\s*MESSAGE\s+E(\d{3})/i.exec(t.text);
    if (!old) continue;
    const live = p.lines.find((s) => s.kind === 'Message' && !s.dead && Math.abs(s.row - t.row) <= 2 && /^[WIS]\d{3}$/.test(s.units[1]?.up ?? '') && s.units[1].up.slice(1) === old[1]);
    if (!live) continue;
    out.push({
      kind: 'error-became-note', title: 'A check that used to stop the entry now only shows a note',
      detail: `The former error is switched off in the program. Today the user sees ${live.units[1].up.startsWith('W') ? 'a warning' : 'a message'} and can go on.`,
      question: 'Is a note enough here, or should the entry be refused again?',
      lineStart: live.row, lineEnd: live.endRow, proof: [t.row, live.row].sort((a, b) => a - b), weight: 2,
    });
  }

  return out;
}
