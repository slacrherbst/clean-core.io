import type { SymbolEntry } from './engine';
import type { Program } from './program';

/**
 * The options a program is started with that say "only a test" or "only show it", with the value each has in such a
 * run. An option is read as one by its name; the detectors prove from the code that the program treats it as one.
 */
const TEST = new Set(['TEST', 'TESTRUN', 'TESTLAUF', 'TESTMODE', 'TST', 'SIM', 'SIMU', 'SIMUL', 'SIMULATE', 'SIMULATION', 'DRY', 'DRYRUN', 'TRIAL', 'PREV', 'PREVIEW', 'PROBE', 'PROBELAUF']);
const LIVE = new Set(['ECHT', 'ECHTLAUF', 'LIVE', 'REAL', 'PROD', 'PRODUCTIVE']);
const DO = new Set(['POST', 'SAVE', 'UPD', 'UPDATE', 'BUCH', 'BUCHEN', 'WRITE', 'EXEC', 'EXECUTE', 'STORE', 'RUN']);
const SHOW = new Set(['LIST', 'LISTE', 'SHOW', 'DISPLAY', 'ANZEIGE']);

export type Sort = 'test' | 'list';
export interface Option { key: string; values: Map<string, string>; sort: Sort; statement: number; /** An option to book or save that is off, not one that says "only show". */ held: boolean }

/** The values of a real run: every option for a test at its other value. */
export function realRun(p: Program): Map<string, string> {
  const out = new Map<string, string>();
  for (const o of options(p)) if (o.sort === 'test') for (const [k, v] of o.values) if (!out.has(k)) out.set(k, v === '' ? 'X' : '');
  return out;
}

/** The words of a name without its prefix (`P_TEST`); a first word that says "test" or "live" itself is none (`TEST_RUN`). */
const wordsOf = (name: string) => {
  const words = name.split('_');
  return words.length === 1 || TEST.has(words[0]) || LIVE.has(words[0]) ? words : words.slice(1);
};

export function options(p: Program): Option[] {
  const out: Option[] = [];
  const all = p.graph.symbols.symbols;
  const units = (e: SymbolEntry) => p.units[e.statement];
  const radios = all.filter((e) => e.kind === 'parameter' && units(e).includes('RADIOBUTTON'));
  const groupOf = (e: SymbolEntry) => units(e)[units(e).indexOf('GROUP') + 1];
  const flagType = /^(?:ABAP_BOOL|XFELD|FLAG|BOOLE_D|BOOLEAN|CHAR1|CHAR01|C|XFLAG|TESTRUN|BAPI\w*TEST\w*)$/;
  for (const e of all) {
    const u = units(e);
    const selection = e.kind === 'parameter' && (u.includes('CHECKBOX') || flagType.test(e.type.name ?? '') || /TEST(?:RUN)?$/.test(e.type.name ?? ''));
    const radio = radios.includes(e);
    const handed = (e.kind === 'functionParameter' || e.kind === 'methodParameter') && e.section === 'IMPORTING' && !p.callers(ownerOf(p, e)).length && flagType.test(e.type.name ?? '');
    if (!selection && !radio && !handed) continue;
    const words = wordsOf(e.name);
    const has = (set: ReadonlySet<string>) => words.some((w) => set.has(w));
    const key = `${e.scope}|${e.name}`;
    const values = new Map<string, string>();
    let sort: Sort;
    if (has(TEST)) { sort = 'test'; values.set(key, 'X'); }
    else if (has(LIVE) && !radio) { sort = 'test'; values.set(key, ''); }
    else if (has(LIVE)) { sort = 'test'; values.set(key, ''); }
    else if (radio && has(SHOW)) { sort = 'list'; values.set(key, 'X'); }
    else if (!radio && has(DO)) { sort = 'list'; values.set(key, ''); }
    else continue;
    if (radio) {
      const others = radios.filter((x) => x !== e && groupOf(x) === groupOf(e) && x.scope === e.scope);
      if (values.get(key) === 'X') for (const o of others) values.set(`${o.scope}|${o.name}`, '');
      else if (others.length === 1) values.set(`${others[0].scope}|${others[0].name}`, 'X');
    }
    // One reading per group of buttons: the test side first.
    if (out.some((x) => [...values].every(([k, v]) => x.values.get(k) === v))) continue;
    out.push({ key, values, sort, statement: e.statement, held: sort === 'list' && !radio });
  }
  return out;
}

const ownerOf = (p: Program, e: SymbolEntry): string => { const s = p.graph.symbols.scopes.get(e.scope); return p.graph.routines.find((r) => r.block === s?.block)?.key ?? ''; };
