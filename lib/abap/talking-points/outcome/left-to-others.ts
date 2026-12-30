import type { TalkingPoint } from '../types';
import { isCustomerName } from '../../../engine4/conventions';
import { listed } from './acts';
import { both } from './conditions';
import { point } from './point';
import type { Reading } from './reading';
import { outcomeOf } from './result';

/**
 * Entries only go into a folder that somebody has to process.
 *
 * The rule: `BDC_INSERT` stores a transaction in a batch input session. Nothing is posted until the session is
 * processed, by hand or by the report RSBDCSUB; the source starts neither.
 */
export function folderOnly(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const put = acts.filter((a) => a.kind === 'folder' && r.whole.has(a.statement));
  if (!put.length || p.references.references.some((x) => x.kind === 'program' && x.name === 'RSBDCSUB')) return [];
  // The record is closed in the same pass, before anything was really entered.
  const mark = put.flatMap((f) => { const loops = new Set(p.loops(f.statement)); const w = p.walk([f.statement], { known: r.real.known, stop: (i) => loops.has(i) }).seen; return acts.filter((a) => a.kind === 'store' && !a.log && p.list[a.statement].kind === 'Update' && w.has(a.statement)); })[0];
  if (mark) return [point(p, 'closed-before-entered', 3, mark.statement, put.map((a) => a.statement),
    'A record is closed although its entry still waits in a folder.',
    'The entry only goes into a folder (a batch input session) that somebody has to process. The program changes the record at once, so a later run finds it done, even if the entry in the folder fails.',
    'Who compares the processed folder with the records that are marked as done?')];
  return [point(p, 'folder-only', 2, put[0].statement, put.map((a) => a.statement),
    acts.some((a) => a.kind === 'post' && r.whole.has(a.statement)) ? 'Some entries are only prepared; somebody still has to have them processed.' : 'The program only prepares entries; somebody still has to have them processed.',
    'The entries go into a folder (a batch input session). Until that folder is processed, nothing is booked or changed, and entries with errors stay in it.',
    'Who processes the folder, and who looks after the entries that stay behind?')];
}

/**
 * The next step does not wait for the approval it asked for.
 *
 * The rule: a workflow or an event runs on its own after the call; the program goes on at once. The same run can come
 * to the booking after it asked, through a sign it sets itself.
 */
export function notAwaited(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  for (const w of acts) {
    if (w.kind !== 'workflow' || !r.whole.has(w.statement)) continue;
    const loops = new Set(p.loops(w.statement));
    const stop = (i: number) => loops.has(i) || i === w.statement;
    const ahead = p.walk(p.after(w.statement).filter((i) => i >= 0), { stop }).seen;
    const sign = [...ahead].sort((a, b) => a - b).find((i) => {
      const u = p.units[i];
      if (p.list[i].kind !== 'Assignment' || u.length !== 3 || !["'X'", 'ABAP_TRUE'].includes(u[2])) return false;
      const key = p.key(u[0], i);
      return (p.uses.get(key) ?? []).some((x) => ahead.has(x.statement) && ['If', 'Check', 'ElseIf'].includes(p.list[x.statement].kind));
    });
    if (sign === undefined) continue;
    const go = acts.find((a) => a.kind === 'post' && ahead.has(a.statement) && p.walk([sign], { stop }).seen.has(a.statement));
    if (!go) continue;
    return [point(p, 'approval-not-awaited', 3, sign, [w.statement, go.statement],
      `The program can ${go.phrase} before anybody has answered the approval request.`,
      'It sends the request and, for some cases, treats it as approved in the same run. A later refusal comes when the step is already done.',
      'Is the approval meant to be given afterwards in these cases, and what happens after a refusal?')];
  }
  return [];
}

/**
 * Data of the standard is changed directly.
 *
 * The rule: an Open SQL change of a table SAP owns runs past the checks, the follow-up updates and the change
 * documents of the SAP application that normally writes it.
 */
/** `UPDATE likp SET zzwelle = …`: only fields the company added itself. */
function ownFields(u: readonly string[]): boolean {
  const from = u.indexOf('SET');
  if (from < 0) return false;
  const where = u.indexOf('WHERE');
  const fields = u.slice(from + 1, where < 0 ? u.length : where).filter((_, i, all) => all[i + 1] === '=');
  return fields.length > 0 && fields.every((x) => /^(?:ZZ|YY)/.test(x));
}

export function pastTheStandard(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const at = acts.filter((a) => a.kind === 'store' && a.object && !isCustomerName(a.object) && !/^(?:INDX|TVARVC?|TVARV|NRIV)$/.test(a.object) && !ownFields(p.units[a.statement]) && r.whole.has(a.statement));
  if (!at.length) return [];
  const things = [...new Set(at.map((a) => a.thing).filter((x): x is string => !!x))].slice(0, 3);
  if (!things.length) return [];
  return [point(p, 'past-the-standard', 2, at[0].statement, at.map((a) => a.statement),
    `The program changes ${listed(things)} directly, past SAP's own checks.`,
    'A change in the normal screen is checked, updates everything that depends on it and is kept in the change history. A direct change does none of this by itself.',
    'Does somebody need to see later who changed this data and why?')];
}

/**
 * One person or one address stands in the program.
 *
 * The rule: a comparison of the signed-in user with a text, or a mail address written as a text, changes only with
 * the program.
 */
export function namedPerson(r: Reading): TalkingPoint[] {
  const { p } = r;
  const out: TalkingPoint[] = [];
  const users: number[] = [];
  const mails = new Map<string, number>();
  for (const s of p.list) {
    if (s.context !== 'abap' || p.dead(s.index) || !r.whole.has(s.index) && !['Constants', 'Data'].includes(s.kind)) continue;
    const u = p.units[s.index];
    if (['If', 'ElseIf', 'Check'].includes(s.kind)) u.forEach((x, i) => { if (x === 'SY-UNAME' && ['=', '<>', 'EQ', 'NE'].includes(u[i + 1]) && /^'[A-Z][\w.-]{2,}'$/.test(u[i + 2] ?? '')) users.push(s.index); });
    if (['Assignment', 'Constants', 'Data', 'Move'].includes(s.kind)) for (const x of u) { const m = /^['`]([\w.+-]+@[\w.-]+\.\w+)['`]$/.exec(x); if (m && !mails.has(m[1])) mails.set(m[1], s.index); }
  }
  if (users.length) {
    out.push(point(p, 'named-person', 2, users[0], users,
      'One fixed user is treated differently from everybody else.',
      `The user name ${/'([^']+)'/.exec(p.units[users[0]].join(' ').split('SY-UNAME')[1] ?? '')?.[1] ?? ''} stands in the program itself. The exception stays until a developer changes the program, whoever uses the name.`,
      'Is this exception still wanted, and for this user?'));
  }
  if (mails.size && r.acts.some((a) => a.kind === 'mail' && r.whole.has(a.statement))) {
    const [first, ...rest] = [...mails];
    out.push(point(p, 'fixed-recipient', 1, first[1], rest.map((x) => x[1]),
      'The e-mail can go to a fixed address that stands in the program.',
      `${mails.size > 1 ? 'The addresses are' : 'The address is'} ${listed([...mails.keys()].slice(0, 3).map((x) => x.toLowerCase()))}. A new recipient needs a change of the program.`,
      'Is this still the right recipient?'));
  }
  return out;
}

/**
 * The program posts, but nothing saves the posting.
 *
 * The rule: SAP's BAPIs only prepare their change; it is stored with the `COMMIT WORK` of the caller. A program that
 * runs by itself has no caller to do it.
 */
export function neverSaved(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  if (!p.standalone) return [];
  const saves = new Set(acts.filter((a) => a.kind === 'commit' || a.kind === 'rollback').map((a) => a.statement));
  for (const a of acts) {
    if (a.kind !== 'post' || !/^BAPI_/.test(a.object ?? '') || !r.whole.has(a.statement)) continue;
    const done = outcomeOf(p, a.statement);
    if (!done.checked) continue;
    if (p.units[a.statement].some((x) => /TEST|SIMU/.test(x))) continue;
    // Code of others on the way may save.
    const foreign = (i: number) => p.calls(i).some((e) => !e.to && i !== a.statement && !/^FM (?:BAPI|CONVERSION|DATE|REUSE)/.test(e.external ?? ''));
    const known = both(done.known, r.real.known);
    const w = p.walk(done.worked, { known, stop: (i) => saves.has(i) || foreign(i) });
    if (!w.ends.size || [...w.seen].some(foreign)) continue;
    const some = saves.size > 0;
    if (some) {
      // A save after so many records: the last few are saved only by one behind the loop.
      const loop = p.loops(a.statement).at(-1);
      if (loop === undefined || !w.seen.has(loop)) continue;
      const rest = p.walk([loop], { known: r.real.known, through: loop }).seen;
      if ([...rest].some((i) => saves.has(i))) continue;
      const counted = rest.has(a.statement) || [...p.walk(done.worked, { known, stop: (i) => saves.has(i) || i === loop }).seen].some((i) => p.list[i].kind === 'If' && p.usesAt(i).some((x) => (p.uses.get(x.key) ?? []).some((y) => y.mode === 'fill')));
      if (!counted) continue;
    }
    return [point(p, 'never-saved', 3, a.statement, [...saves].slice(0, 3),
      some ? 'The last records of a run can be lost: the program does not save them.' : 'The work of this program is prepared, but never saved.',
      `When the program tries to ${a.phrase}, SAP only prepares this until the program saves. ${some ? 'It saves after a fixed number of records, and not once more at the end.' : 'The program does not do that anywhere.'}`,
      'Are there cases that were reported as done but are missing afterwards?')];
  }
  return [];
}

