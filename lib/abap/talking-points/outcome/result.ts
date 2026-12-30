import type { Known } from './conditions';
import { evaluate } from './conditions';
import { isName, keyOf } from './names';
import type { Program } from './program';

/** How a call or a write ends, as the statements right behind it tell the two cases apart. */
export interface Outcome {
  /** The source asks whether it worked, right behind it. */
  checked: boolean;
  /** The first statements of the way it worked, and of the way it did not (empty where the source does not ask). */
  worked: number[];
  failed: number[];
  /** What the walk after a success may take for granted. */
  known: Known;
  /** The statement that asks. */
  at: number | null;
}

const OPEN: Known = { value: () => null, empty: () => false };
const ERROR_TYPE = /^['`][EAX]+['`]$/;

/** The names a call hands its result messages to: `RETURN = x`, `MESSAGES INTO t`. */
export function resultNames(p: Program, i: number): string[] {
  const u = p.units[i];
  const out: string[] = [];
  u.forEach((x, k) => { if (/^(?:\w*RETURN\w*|BAPIRET\w*|\w*MESSAGES?|RESULT|\w*ERRORS?|\w*LOG|SUCCESS)$/.test(x) && u[k + 1] === '=' && isName(u[k + 2])) out.push(u[k + 2]); });
  const m = u.indexOf('MESSAGES');
  if (m > 0 && u[m + 1] === 'INTO' && isName(u[m + 2])) out.push(u[m + 2]);
  return [...new Set(out)];
}

/** Statements that set `sy-subrc` anew: a question behind them is about them. */
const SETS_SUBRC = new Set(['CallFunction', 'CallTransaction', 'Select', 'SelectLoop', 'ReadTable', 'Insert', 'Update', 'Modify', 'Delete', 'OpenDataset', 'ReadDataset', 'AuthorityCheck', 'Perform', 'MethodCall', 'CallMethod', 'Loop', 'Fetch', 'Submit', 'DeleteDataset', 'CommitWork']);

/**
 * `SY-SUBRC` is 0 after a call or a write that worked, else not 0; a message table holds a line of type E or A when a
 * BAPI did not. The question is looked for behind the statement, along the one way that leads on.
 */
export function outcomeOf(p: Program, i: number): Outcome {
  const names = resultNames(p, i);
  const keys = new Set(names.map((n) => keyOf(p.graph.symbols, n, i)));
  const subrc = (value: string): Known => ({ value: (k, c) => (k === 'global|SY' && c === 'SUBRC' ? value : null), empty: (k) => value === '' && keys.has(k) });
  let subrcIs: 'own' | 'foundError' | 'other' = 'own';
  /** Variables a line of the message table was read into. */
  const lines = new Set(keys);
  let flag: string | null = null;
  /** `SUCCESS = t`: a line in it says that it worked. */
  const success = p.units[i].indexOf('SUCCESS');
  const good = success > 0 && isName(p.units[i][success + 2]) ? keyOf(p.graph.symbols, p.units[i][success + 2], i) : null;
  /** What the call gives back when it worked: a document number that is empty when it did not. */
  const given = new Set(p.usesAt(i).filter((x) => x.mode === 'write' && !keys.has(x.key)).map((x) => x.key));
  const giver = (value: string): Known => ({ value: (k) => (given.has(k) ? value : null), empty: () => false });
  const none: Outcome = { checked: false, worked: p.after(i).filter((x) => x >= 0), failed: [], known: OPEN, at: null };
  const open = (): Outcome => (usedLater(p, i, keys, given) ? { ...none, checked: true } : none);
  let at = p.after(i);
  for (let hops = 0; hops < 14; hops++) {
    const n = at.filter((x) => x >= 0);
    if (n.length !== 1) return open();
    const k = n[0];
    const u = p.units[k];
    const kind = p.list[k].kind;
    const decision = kind === 'If' || kind === 'Check' || kind === 'Case' || kind === 'Loop' || kind === 'ElseIf' || kind === 'When';
    if (decision) {
      const mentions = (x: Set<string>) => u.some((w) => isName(w) && x.has(keyOf(p.graph.symbols, w, k)));
      const [yes, no] = split(p, k);
      const make = (worked: number, failed: number): Outcome => {
        // No message of type E, so the source looks for one of type A: not decided yet.
        if (worked >= 0 && p.list[worked].kind === 'ReadTable' && p.usesAt(worked).some((x) => keys.has(x.key))) return { ...none, checked: true };
        const w = worked >= 0 ? [worked] : [];
        const f = failed >= 0 ? [failed] : [];
        return { checked: true, worked: w.length ? w : [k], failed: f, known: excludes(p, f), at: k };
      };
      if (kind === 'Loop' && mentions(keys)) {
        // `LOOP AT ret WHERE type = 'E'`: entered only when it failed. A loop over all lines asks inside.
        if (u.some((x) => ERROR_TYPE.test(x)) && u.includes('WHERE')) {
          // `ENDLOOP` sets `sy-subrc`: 0 when the loop was entered. A question right behind it asks just that.
          if (no >= 0 && p.list[no].kind === 'If' && p.units[no].includes('SY-SUBRC')) { subrcIs = 'foundError'; at = [no]; continue; }
          return make(no, yes);
        }
        const body = p.tree.blocks.find((b) => b.opener === k);
        const asks = body && p.list.slice(k, body.last).some((s) => (s.kind === 'If' || s.kind === 'Check') && p.units[s.index].some((x) => ERROR_TYPE.test(x)));
        if (!asks) return { ...none, checked: true };
        return { ...none, checked: true, at: k };
      }
      if (kind === 'If' || kind === 'Check' || kind === 'ElseIf') {
        const about = subrcIs !== 'other' && u.includes('SY-SUBRC');
        if (about) {
          const good = evaluate(p, u.slice(1), k, subrc(''));
          const bad = evaluate(p, u.slice(1), k, subrc('4'));
          const ok = subrcIs === 'own' ? good : bad;
          const ko = subrcIs === 'own' ? bad : good;
          if (ok === true && ko === false) return make(yes, no);
          if (ok === false && ko === true) return make(no, yes);
          return { ...none, checked: true };
        }
        if (given.size && mentions(given)) {
          const bad = evaluate(p, u.slice(1), k, giver(''));
          if (bad !== null && evaluate(p, u.slice(1), k, giver('4')) !== bad) return bad ? make(no, yes) : make(yes, no);
        }
        if (mentions(lines)) {
          const error = u.some((x) => ERROR_TYPE.test(x)) && !u.includes('NOT') && !u.includes('<>') && !u.includes('NE');
          if (error) return make(no, yes);
          return { ...none, checked: true };
        }
        if (flag && mentions(new Set([flag]))) return { ...none, checked: true };
      }
      if (kind === 'Case' && (u.includes('SY-SUBRC') || mentions(lines))) return { ...none, checked: true };
      return open();
    }
    // Shown, noted or handed on: somebody looks at it.
    if (subrcIs === 'own' && kind !== 'Assignment' && u.includes('SY-SUBRC')) return { ...none, checked: true };
    if (kind === 'ReadTable' && u.some((x) => isName(x) && keys.has(keyOf(p.graph.symbols, x, k)))) {
      subrcIs = u.some((x) => ERROR_TYPE.test(x)) ? 'foundError' : good && u.some((x) => isName(x) && keyOf(p.graph.symbols, x, k) === good) ? 'own' : 'other';
      const into = u.indexOf('INTO');
      if (into > 0 && isName(u[into + 1])) lines.add(keyOf(p.graph.symbols, u[into + 1], k));
    } else if (kind === 'Assignment' && u[2] === 'SY-SUBRC') { flag = keyOf(p.graph.symbols, u[0], k); } else if (SETS_SUBRC.has(kind)) subrcIs = 'other';
    at = p.after(k);
  }
  return open();
}

/** The answer is looked at before the next call overwrites it: a message is read, a document number is asked for. */
function usedLater(p: Program, i: number, keys: ReadonlySet<string>, given: ReadonlySet<string>): boolean {
  if (!keys.size && !given.size) return false;
  const mine = (k: string) => keys.has(k) || given.has(k);
  const anew = (s: number) => s === i || p.usesAt(s).some((x) => mine(x.key) && (x.mode === 'write' || x.mode === 'clear' || (x.mode === 'open' && p.list[s].kind === 'CallFunction')));
  const seen = p.walk(p.after(i).filter((x) => x >= 0), { stop: anew }).seen;
  return [...seen].some((s) => s !== i && p.usesAt(s).some((x) => (keys.has(x.key) && (x.mode === 'read' || x.mode === 'test' || (x.mode === 'open' && p.list[s].kind !== 'CallFunction'))) || (given.has(x.key) && x.mode === 'test')));
}

/** The two ways of a decision: condition true, condition false. */
function split(p: Program, k: number): [number, number] {
  const a = p.after(k);
  return [a[a.length - 2] ?? -1, a[a.length - 1] ?? -1];
}

/** A failure that sets a sign (`gv_error = 'X'`) and goes on: the way that worked does not carry it. */
function excludes(p: Program, failed: readonly number[]): Known {
  const not = new Map<string, string>();
  let at = failed[0];
  for (let n = 0; n < 12 && at !== undefined && at >= 0; n++) {
    const u = p.units[at];
    if (p.list[at].kind === 'Assignment' && u.length === 3 && u[1] === '=' && isName(u[0])) {
      const v = u[2] === 'ABAP_TRUE' ? 'X' : u[2] === 'ABAP_FALSE' || u[2] === 'SPACE' ? '' : /^['`].*['`]$/.test(u[2]) ? u[2].slice(1, -1).trimEnd().toUpperCase() : /^\d+$/.test(u[2]) ? (Number(u[2]) ? String(Number(u[2])) : '') : null;
      if (v !== null) not.set(keyOf(p.graph.symbols, u[0], at), v);
    }
    const next = p.after(at).filter((x) => x >= 0);
    if (next.length !== 1) break;
    at = next[0];
  }
  return { value: () => null, isNot: (k) => not.get(k) ?? null, empty: () => false };
}

