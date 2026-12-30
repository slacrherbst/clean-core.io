import type { TalkingPoint } from '../types';
import { newTrace, variableWords } from '../../../business-language/context-words';
import { listed } from './acts';
import { point } from './point';
import type { Program } from './program';
import type { Reading } from './reading';
import { fixedValue } from './settled';

const TELLS = /NOTIF|MAIL|INFORM|BENACHR/;
const STATE = /^(?:rejected|on hold|blocked|skipped|refused|declined|denied|cancelled|failed|stopped|parked|locked|closed)$/;

/** The statement informs somebody: a mail, or a routine or module whose name says so. */
function informs(r: Reading, i: number): boolean {
  if (r.acts.some((a) => a.statement === i && a.kind === 'mail')) return true;
  return ['Perform', 'CallFunction', 'MethodCall', 'CallMethod'].includes(r.p.list[i].kind) && TELLS.test(r.p.units[i].slice(1, 3).join(' '));
}

/**
 * Some cases end before the program tells anybody.
 *
 * The rule: `CHECK` outside a loop leaves its routine; in the main part of a report it ends the run. The program sets a
 * sign for a case, asks for it there, and what follows the question informs somebody or shows the result. From the
 * place that sets the sign no other way leads to a message of that sort.
 */
export function endsUntold(r: Reading): TalkingPoint[] {
  const { p } = r;
  if (!p.standalone) return [];
  const states: string[] = [];
  const proof: number[] = [];
  let lost = { mail: false, list: false };
  for (const s of p.list) {
    const i = s.index;
    if (s.kind !== 'Check' || p.loops(i).length || !r.whole.has(i) || !isMain(p, i)) continue;
    const signs = p.usesAt(i).filter((x) => x.mode === 'test' || x.mode === 'read');
    if (signs.length !== 1) continue;
    const { key, name } = signs[0];
    const behind = p.walk(p.after(i).filter((x) => x >= 0)).seen;
    const mail = [...behind].some((x) => informs(r, x));
    const list = [...behind].some((x) => p.list[x].kind === 'Write');
    if (!mail && !list) continue;
    // Every place that sets the sign so that the run ends here.
    const sets = (p.uses.get(key) ?? []).filter((x) => x.mode === 'write' && r.whole.has(x.statement)).map((x) => ({ at: x.statement, value: fixedValue(p, x.statement) }));
    if (!sets.length || sets.some((x) => !x.value)) continue;
    const silent = sets.filter((x) => {
      const w = p.walk([x.at], { known: { value: (k, c) => (k === key && c === null ? x.value!.value : null), empty: () => false } });
      return !w.seen.has(p.after(i)[0]) && w.seen.has(i) && ![...w.seen].some((k) => informs(r, k) || p.list[k].kind === 'Write');
    });
    if (!silent.length) continue;
    const said = r.words.source ? variableWords(name, { ...r.words.source, trace: newTrace() })?.toLowerCase() ?? '' : '';
    states.push(STATE.test(said) ? said : '');
    proof.push(i, ...silent.map((x) => x.at));
    lost = { mail: lost.mail || mail, list: lost.list || list };
  }
  if (!proof.length) return [];
  const which = states.every(Boolean) ? `Cases that are ${listed(states).replace(/ and /, ' or ')}` : 'Some cases';
  const after = lost.mail ? (lost.list ? 'anybody is notified or the result is shown' : 'anybody is notified') : 'the result is shown';
  return [point(p, 'ends-untold', 2, proof[0], proof,
    `${which} end before ${after}.`,
    `For these cases the program stops at once. ${lost.mail ? 'The notification comes only after that point' : 'The result list comes only after that point'}, so only the cases that go through get that far.`,
    'Who should hear about these cases, and how do they find out today?')];
}

/** The main part of the program: an event, or a program without events. */
const isMain = (p: Program, i: number) => { const k = p.routineOf(i); return k === 'PROGRAM' || k.startsWith('EVENT START-OF-SELECTION'); };

/**
 * A message is written into a list that is thrown away.
 *
 * The rule: a report shows its list when it ends in order. `LEAVE PROGRAM` ends it at once, and the list written so far
 * never appears.
 */
export function neverAppears(r: Reading): TalkingPoint[] {
  const { p } = r;
  if (!p.standalone) return [];
  for (const s of p.list) {
    if (s.kind !== 'LeaveProgram' || !r.whole.has(s.index) || p.graph.routines.some((x) => x.kind === 'module')) continue;
    const before = p.list[s.index - 1];
    if (before?.kind !== 'Write' || p.tree.owner[before.index] !== p.tree.owner[s.index]) continue;
    return [point(p, 'message-never-appears', 2, s.index, [before.index],
      'When the program breaks off, the reason it writes down never appears on the screen.',
      'It writes a line into its result list and then leaves at once. A list is only shown when a program ends in the normal way, so the user sees nothing.',
      'How do people notice today that a run broke off?')];
  }
  return [];
}
