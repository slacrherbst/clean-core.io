/**
 * Calls through a reference to a class or interface the program declares itself (release 3.9.3).
 *
 * The original's local classes are one class in the target, so the method an object would answer with is a method of
 * that class per implementation (`judge`, `judge_2`). The caller has to know which one runs. Three cases, told apart
 * from the source:
 *
 *   - one implementation can answer: the call has one target;
 *   - several can: the body asks which class the object is. Where the object is created in another routine than the
 *     call, an attribute of the class holds the name of its class (`<reference>_class`): set where the original creates
 *     the object, read where it calls. A class named at run time (`CREATE OBJECT … TYPE (name)`) is held the same way;
 *   - the source does not say which class it is (a reference handed in, or an assignment the engine cannot follow): an
 *     open decision, and the unit is not complete until a person has made it. Never one implementation picked in silence.
 *
 * Pure: the engine's facts in.
 */

import { maskNonCode, type AbapStatement } from '../abap/statement-reader';
import { RAP_DECISION_TAG } from './rap-decisions';
import type { EngineFacts } from './unit-plan';
import type { ChecklistItem, Unit } from './types';

/** An attribute that holds the class of the object a reference points to. */
export interface ClassHolder {
  name: string;
  ref: string;
}

export interface LocalDispatch {
  holders: ClassHolder[];
  /** By unit: what its body has to do. */
  items: Map<string, ChecklistItem[]>;
  /** By unit: open decisions the frame states above the body. */
  notes: Map<string, string[]>;
  /** By unit: the lines of calls whose class the source does not say. */
  unresolved: Map<string, number[]>;
  /** `lcl_guard=>require` → the method of the new class it is; the classes themselves are not in the package. */
  statics: Record<string, string>;
}

interface LocalClass {
  name: string;
  parent: string | null;
  interfaces: string[];
  abstract: boolean;
}

const blank = (t: string) => t.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\|/g, (m) => `'${' '.repeat(Math.max(0, m.length - 2))}'`);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NAME = String.raw`[a-z_][\w/]*`;

function localClasses(statements: readonly AbapStatement[]): { classes: Map<string, LocalClass>; interfaces: Set<string> } {
  const classes = new Map<string, LocalClass>();
  const interfaces = new Set<string>();
  let open: LocalClass | null = null;
  for (const s of statements) {
    const text = s.text;
    const def = /^CLASS\s+([\w/]+)\s+DEFINITION\b(?!\s+(?:LOAD|DEFERRED))([\s\S]*)$/i.exec(text);
    if (def) {
      open = { name: def[1].toLowerCase(), parent: /\bINHERITING\s+FROM\s+([\w/]+)/i.exec(def[2])?.[1].toLowerCase() ?? null, interfaces: [], abstract: /\bABSTRACT\b/i.test(def[2]) };
      classes.set(open.name, open);
    } else if (/^ENDCLASS\b/i.test(text)) open = null;
    else if (/^INTERFACES\b/i.test(text) && open) open.interfaces.push(...text.replace(/^INTERFACES\s*:?\s*/i, '').split(/[\s,]+/).filter(Boolean).map((x) => x.toLowerCase()));
    const intf = /^INTERFACE\s+([\w/]+)\s*$/i.exec(text);
    if (intf) interfaces.add(intf[1].toLowerCase());
  }
  return { classes, interfaces };
}

export function readLocalDispatch(input: {
  facts: Pick<EngineFacts, 'statements' | 'blocks'>;
  live: readonly AbapStatement[];
  /** The units with a body, and every unit of the plan (the implementations). */
  bodies: readonly Unit[];
  units: readonly Unit[];
  methodOf: (unitId: string) => string | undefined;
  /** Names the class already uses. */
  taken: ReadonlySet<string>;
}): LocalDispatch {
  const { facts, live, bodies, units, methodOf } = input;
  const out: LocalDispatch = { holders: [], items: new Map(), notes: new Map(), unresolved: new Map(), statics: {} };
  const { classes, interfaces } = localClasses(facts.statements);
  if (classes.size === 0) return out;
  const known = (t: string) => classes.has(t) || interfaces.has(t);
  const containers = facts.blocks.containers;
  const routineAt = (line: number) => containers.find((c) => (c.kind === 'form' || c.kind === 'method' || c.kind === 'function') && line >= c.lineStart && line <= c.lineEnd) ?? null;
  const classAt = (line: number) => containers.find((c) => c.kind === 'class' && line >= c.lineStart && line <= c.lineEnd)?.name.toLowerCase() ?? null;
  const unitAt = (line: number) => bodies.find((u) => u.abap.some((a) => line >= a.lineStart && line <= a.lineEnd)) ?? null;

  const isA = (cls: string, type: string): boolean => {
    for (let c: LocalClass | undefined = classes.get(cls), i = 0; c && i < 20; c = c.parent ? classes.get(c.parent) : undefined, i++) if (c.name === type || c.interfaces.includes(type)) return true;
    return false;
  };
  // The implementations, by class and by the name the METHOD statement has.
  const implementation = new Map<string, Unit>();
  for (const u of units) {
    if (u.kind !== 'method' || u.part || !u.routine || u.abap.length === 0) continue;
    const cls = classAt(u.abap[0].lineStart);
    if (cls) implementation.set(`${cls}|${u.routine.toLowerCase()}`, u);
  }
  const answering = (cls: string, type: string, method: string): Unit | null => {
    for (let c: LocalClass | undefined = classes.get(cls), i = 0; c && i < 20; c = c.parent ? classes.get(c.parent) : undefined, i++) {
      const hit = implementation.get(`${c.name}|${method}`) ?? (interfaces.has(type) ? implementation.get(`${c.name}|${type}~${method}`) : undefined);
      if (hit) return hit;
    }
    return null;
  };

  for (const cls of classes.keys()) for (const method of new Set([...implementation.keys()].map((k) => k.split('|')[1]))) {
    const unit = answering(cls, cls, method);
    const name = unit ? methodOf(unit.id) : undefined;
    if (name) out.statics[`${cls}=>${method}`] = name;
  }

  // ---- the references, by name and by the routine that declares them ('' for the program and the classes)
  const refs = new Map<string, string>();
  const parameters = new Set<string>();
  for (const s of facts.statements) {
    const text = blank(s.text);
    const at = routineAt(s.lineStart);
    const key = at ? String(at.lineStart) : '';
    for (const m of text.matchAll(new RegExp(String.raw`(?:^|[\s(,])(${NAME})\)?\s+TYPE\s+REF\s+TO\s+(${NAME})`, 'gi'))) {
      const type = m[2].toLowerCase();
      if (!known(type)) continue;
      if (/^(?:METHODS|CLASS-METHODS)$/i.test(s.keyword)) {
        // A parameter: known in the implementations of that method.
        const name = /^(?:CLASS-)?METHODS\s*:?\s*([\w/]+)/i.exec(text)?.[1].toLowerCase();
        for (const c of containers) if (c.kind === 'method' && name && c.name.toLowerCase().split('~').pop() === name) {
          refs.set(`${c.lineStart}|${m[1].toLowerCase()}`, type);
          parameters.add(`${c.lineStart}|${m[1].toLowerCase()}`);
        }
        continue;
      }
      refs.set(`${key}|${m[1].toLowerCase()}`, type);
      if (s.keyword === 'FORM') parameters.add(`${key}|${m[1].toLowerCase()}`);
    }
    const inline = new RegExp(String.raw`^(?:DATA|FINAL)\(\s*(${NAME})\s*\)\s*=\s*(?:NEW|CAST)\s+(${NAME})\(`, 'i').exec(text);
    if (inline && known(inline[2].toLowerCase())) refs.set(`${key}|${inline[1].toLowerCase()}`, inline[2].toLowerCase());
  }
  const refAt = (name: string, line: number): { key: string; type: string } | null => {
    const at = routineAt(line);
    for (const key of [...(at ? [`${at.lineStart}|${name}`] : []), `|${name}`]) if (refs.has(key)) return { key, type: refs.get(key)! };
    return null;
  };

  // A reference declared by what it takes: `DATA(lo) = mo_price`, and the rows of a table of references.
  const tables = new Map<string, string>();
  for (const s of facts.statements) for (const m of blank(s.text).matchAll(new RegExp(String.raw`(?:^|[\s,])(${NAME})\s+TYPE\s+[\w\s]*?TABLE\s+OF\s+REF\s+TO\s+(${NAME})`, 'gi'))) if (known(m[2].toLowerCase())) tables.set(m[1].toLowerCase(), m[2].toLowerCase());
  const unclear = new Set<string>();
  for (const s of facts.statements) {
    const text = blank(s.text);
    const at = routineAt(s.lineStart);
    const copy = new RegExp(String.raw`^(?:DATA|FINAL)\(\s*(${NAME})\s*\)\s*=\s*(?:me->)?(${NAME})$`, 'i').exec(text);
    const from = copy ? refAt(copy[2].toLowerCase(), s.lineStart) : null;
    if (copy && from) refs.set(`${at?.lineStart ?? ''}|${copy[1].toLowerCase()}`, from.type);
    const row = new RegExp(String.raw`^(?:LOOP\s+AT|READ\s+TABLE)\s+(?:me->)?(${NAME})\b[\s\S]*?\bINTO\s+(?:(?:DATA|FINAL)\(\s*)?(${NAME})`, 'i').exec(text);
    const type = row ? tables.get(row[1].toLowerCase()) : undefined;
    if (row && type) {
      const key = refAt(row[2].toLowerCase(), s.lineStart)?.key ?? `${at?.lineStart ?? ''}|${row[2].toLowerCase()}`;
      if (!refs.has(key)) refs.set(key, type);
      unclear.add(key);
    }
  }

  // ---- where each reference gets its object
  interface Creation {
    line: number;
    unit: Unit | null;
    /** The class by name, an ABAP expression with it, or another reference. */
    cls: string | null;
    expression: string | null;
    from: string | null;
  }
  const creations = new Map<string, Creation[]>();
  for (const s of live) {
    const text = s.text.replace(/\s+/g, ' ');
    const target = new RegExp(String.raw`^(?:CREATE OBJECT\s+(?:me->)?(${NAME})(?![\w>-])|(?:(?:DATA|FINAL)\(\s*)?(?:me->)?(${NAME})(?:\s*\))?\s*\??=\s*)`, 'i').exec(text);
    const name = (target?.[1] ?? target?.[2])?.toLowerCase();
    const ref = name ? refAt(name, s.lineStart) : null;
    if (!target || !ref) continue;
    const rest = text.slice(target[0].length).trim();
    const add = (c: Pick<Creation, 'cls' | 'expression' | 'from'>) => creations.set(ref.key, [...(creations.get(ref.key) ?? []), { line: s.lineStart, unit: unitAt(s.lineStart), ...c }]);
    const plain = (cls: string) => (classes.has(cls) ? add({ cls, expression: null, from: null }) : void unclear.add(ref.key));
    if (target[1]) {
      const dynamic = /\bTYPE\s*\(\s*([^)]+?)\s*\)/i.exec(rest);
      const fixed = /\bTYPE\s+([\w/]+)/i.exec(rest);
      const literal = dynamic ? /^'([\w/]+)'$/.exec(dynamic[1]) : null;
      if (literal) plain(literal[1].toLowerCase());
      else if (dynamic) add({ cls: null, expression: `to_upper( ${dynamic[1].toLowerCase()} )`, from: null });
      else plain((fixed?.[1] ?? ref.type).toLowerCase());
      continue;
    }
    const created = new RegExp(String.raw`^NEW\s+(${NAME}|#)\(`, 'i').exec(rest);
    const copied = new RegExp(String.raw`^(?:CAST\s+(?:${NAME}|#)\(\s*)?(?:me->)?(${NAME})\s*\)?$`, 'i').exec(rest);
    if (created) plain((created[1] === '#' ? ref.type : created[1]).toLowerCase());
    else if (copied && /^me$/i.test(copied[1]) && classAt(s.lineStart)) add({ cls: classAt(s.lineStart), expression: null, from: null });
    else if (copied && refAt(copied[1].toLowerCase(), s.lineStart)) add({ cls: null, expression: null, from: refAt(copied[1].toLowerCase(), s.lineStart)!.key });
    else unclear.add(ref.key);
  }
  // A reference a routine or a method may change: its object is not known from the assignments alone.
  for (const s of live) {
    for (const m of blank(s.text).matchAll(new RegExp(String.raw`(?:\bCHANGING\b|\bIMPORTING\b|\bRECEIVING\b)([\s\S]*)$`, 'gi'))) {
      for (const n of m[1].matchAll(new RegExp(String.raw`(?<![\w>-])(${NAME})(?![\w(-])`, 'gi'))) {
        const r = refAt(n[1].toLowerCase(), s.lineStart);
        if (r) unclear.add(r.key);
      }
    }
  }

  const holders = new Map<string, string>();
  const taken = new Set([...input.taken].map((x) => x.toLowerCase()));
  const holderOf = (key: string): string => {
    const have = holders.get(key);
    if (have) return have;
    const base = key.split('|')[1].slice(0, 23);
    let name = `${base}_class`;
    for (let i = 2; taken.has(name); i++) name = `${base}_class${i}`;
    taken.add(name);
    holders.set(key, name);
    out.holders.push({ name, ref: key.split('|')[1] });
    // What the holder is copied from has one too.
    for (const c of creations.get(key) ?? []) if (c.from) holderOf(c.from);
    return name;
  };
  /** Whether every object the reference can hold is known by name, through copies. */
  const settled = (key: string, seen: Set<string> = new Set()): boolean => {
    if (seen.has(key)) return true;
    seen.add(key);
    const all = creations.get(key) ?? [];
    return all.length > 0 && !unclear.has(key) && !parameters.has(key) && all.every((c) => c.unit !== null && (!c.from || settled(c.from, seen)));
  };

  // ---- a method named by a value: where the program only ever gives it one text, the name is known
  const fixedName = (operand: string, line: number): { value: string; line: number } | null => {
    const literal = /^['`]([\w/~]+)['`]$/.exec(operand);
    if (literal) return { value: literal[1], line };
    if (!/^[a-z_][\w/]*$/i.test(operand)) return null;
    const at = routineAt(line);
    const names = new RegExp(`(?<![\\w/>-])${esc(operand)}(?![\\w/-])`, 'i');
    const mentions = facts.statements.filter((s) => names.test(blank(s.text)));
    const declares = (s: AbapStatement) => /^(?:DATA|CONSTANTS|STATICS)$/i.test(s.keyword);
    const inside = mentions.filter((s) => at && s.lineStart >= at.lineStart && s.lineStart <= at.lineEnd);
    let found: { value: string; line: number } | null = null;
    for (const s of inside.some(declares) ? inside : mentions) {
      const text = s.text.replace(/\s+/g, ' ');
      const set = new RegExp(`^(?:(?:DATA|FINAL)\\( ?${esc(operand)} ?\\)|${esc(operand)}) = ['\`]([\\w/~]+)['\`]$`, 'i').exec(text)?.[1];
      const start = declares(s) ? new RegExp(`(?<![\\w/>-])${esc(operand)}(?:\\(\\d+\\))? [^,]*?\\bVALUE ['\`]([\\w/~]+)['\`]`, 'i').exec(text)?.[1] : undefined;
      const value = set ?? start;
      if (value) {
        if (found && found.value.toLowerCase() !== value.toLowerCase()) return null;
        found = { value, line: s.lineStart };
      } else if (!declares(s) && !new RegExp(`(?:->|=>) ?\\( ?${esc(operand)} ?\\)`, 'i').test(text) && !/^(?:WRITE|IF|ELSEIF|CHECK|CASE)$/i.test(s.keyword)) return null;
    }
    return found;
  };
  /** `REF->(NAME)` as the call it is; null where the name is open or the call cannot work as written. */
  const spelledOut = (s: AbapStatement, unit: Unit): string | null => {
    const m = new RegExp(String.raw`(?<![\w/>-])(?:me->)?(${NAME})->\s*\(\s*([^()\s]+)\s*\)`, 'i').exec(s.text);
    const ref = m ? refAt(m[1].toLowerCase(), s.lineStart) : null;
    const name = ref ? fixedName(m![2], s.lineStart) : null;
    if (!m || !ref || !name) return null;
    const method = name.value.toLowerCase();
    const as = (n: string) => blank(s.text.slice(0, m.index) + `${m[1]}->${n}` + s.text.slice(m.index + m[0].length));
    if (interfaces.has(ref.type) || method.includes('~') || answering(ref.type, ref.type, method)) return as(method);
    const alias = facts.statements.flatMap((x) => (/^ALIASES$/i.test(x.keyword) ? [new RegExp(`(?<![\\w/~])${esc(method)} FOR ([\\w/]+~[\\w/]+)`, 'i').exec(x.text.replace(/\s+/g, ' '))?.[1]] : [])).find(Boolean);
    if (alias) return as(alias.toLowerCase());
    // The class has it only as INTF~METHOD: a call by the bare name finds no method and ends the program.
    const owner = [...interfaces].find((i) => isA(ref.type, i) && answering(ref.type, i, method));
    const target = owner ? methodOf(answering(ref.type, owner, method)!.id) : undefined;
    if (owner && target) {
      const known = `${owner}~${method}`.toUpperCase();
      out.notes.set(unit.id, [...(out.notes.get(unit.id) ?? []), `" ${RAP_DECISION_TAG} CALL BY NAME (L${s.lineStart}): call ${target}( ) here, or leave it out? The name is always '${name.value}' (L${name.line}), but the class has it only as ${known}: the original's call raises CX_SY_DYN_CALL_ILLEGAL_METHOD.`]);
    }
    return null;
  };

  // ---- the calls
  const push = (unit: Unit, item: ChecklistItem) => out.items.set(unit.id, [...(out.items.get(unit.id) ?? []), item]);
  for (const s of live) {
    const unit = unitAt(s.lineStart);
    if (!unit) continue;
    const text = spelledOut(s, unit) ?? blank(s.text);
    const seen = new Set<string>();
    for (const m of text.matchAll(new RegExp(String.raw`(?<![\w/>-])(?:me->)?(${NAME})->(?:([\w/]+)~)?(${NAME})(?=\s*\(|\s*$|\s+(?:EXPORTING|IMPORTING|CHANGING|RECEIVING|EXCEPTIONS)\b)`, 'gi'))) {
      const after = text.slice((m.index ?? 0) + m[0].length);
      if (!/^\s*\(/.test(after) && !/^CALL\s+METHOD\b/i.test(text)) continue;
      const ref = refAt(m[1].toLowerCase(), s.lineStart);
      if (!ref) continue;
      const method = m[3].toLowerCase();
      const type = (m[2] ?? ref.type).toLowerCase();
      const can = [...classes.values()].filter((c) => !c.abstract && isA(c.name, ref.type));
      const created = creations.get(ref.key) ?? [];
      // Only the classes the source creates, where it names each of them.
      const named = settled(ref.key) && created.every((c) => c.cls) ? can.filter((c) => created.some((x) => x.cls === c.name)) : can;
      const targets = named.flatMap((c) => {
        const u = answering(c.name, type, method);
        const name = u ? methodOf(u.id) : undefined;
        return name ? [{ cls: c.name.toUpperCase(), method: name }] : [];
      });
      const methods = [...new Set(targets.map((t) => t.method))];
      if (methods.length === 0 || seen.has(`${ref.key}|${method}`)) continue;
      seen.add(`${ref.key}|${method}`);
      const base = { line: s.lineStart, what: s.text.replace(/\s+/g, ' ').replace(/"/g, "'").slice(0, 60), routine: null, by: 'dispatch' as const, method: null, object: methods.join(' ') };
      if (methods.length === 1) {
        if (!unit.callees.some((id) => methodOf(id) === methods[0])) push(unit, { ...base, call: `${methods[0]}( ... ), the only implementation` });
        continue;
      }
      const place = (cls: string) => created.filter((c) => c.cls === cls.toLowerCase()).map((c) => `L${c.line}`);
      if (!settled(ref.key)) {
        const which = targets.map((t) => `${t.method}( ) for ${t.cls}`).join(', ');
        push(unit, { ...base, call: `${targets.map((t) => `${t.method}( ... ) for ${t.cls}`).join(' or ')}. The source does not say which class the object is: do not pick one, ask on a comment line " ${RAP_DECISION_TAG} L${s.lineStart} <which class it is and how the caller says so> and raise the refusal there` });
        out.notes.set(unit.id, [...(out.notes.get(unit.id) ?? []), `" ${RAP_DECISION_TAG} DISPATCH OF ${m[3].toUpperCase()} (L${s.lineStart}): the original's object answers with ${which}, and the source does not say which class it is here - decide how the caller says it.`]);
        out.unresolved.set(unit.id, [...(out.unresolved.get(unit.id) ?? []), s.lineStart]);
        continue;
      }
      const elsewhere = created.some((c) => c.unit!.id !== unit.id || c.expression || c.from);
      if (!elsewhere) {
        push(unit, { ...base, call: targets.map((t) => { const at = place(t.cls); return `${t.method}( ... ) for ${t.cls}${at.length > 0 ? ` (the original creates it at ${at.join(', ')})` : ''}`; }).join(' or ') + '. Keep in a variable which class it is' });
        continue;
      }
      const holder = holderOf(ref.key);
      push(unit, { ...base, call: `CASE ${holder}. ${targets.map((t) => `WHEN '${t.cls}'. ${t.method}( ... ).`).join(' ')} WHEN OTHERS. raise the refusal. ENDCASE. ${holder} holds the class of the object` });
    }
  }
  // ---- creating an object runs its constructor, a method of this class too
  for (const s of live) {
    const unit = unitAt(s.lineStart);
    if (!unit) continue;
    const text = blank(s.text);
    const made = [
      ...[...text.matchAll(new RegExp(String.raw`(?<![\w])NEW\s+(${NAME}|#)\(`, 'gi'))].map((m) => m[1].toLowerCase()),
      ...[...text.matchAll(new RegExp(String.raw`^CREATE\s+OBJECT\s+(?:me->)?(${NAME})(?:[\s\S]*?\bTYPE\s+(${NAME}))?`, 'gi'))].flatMap((m) => (/\bTYPE\s*\(/i.test(text) ? [] : [(m[2] ?? refAt(m[1].toLowerCase(), s.lineStart)?.type ?? '').toLowerCase()])),
    ].map((c) => (c === '#' ? refAt(/(?:me->)?([a-z_][\w/]*)\s*\)?\s*=/i.exec(text)?.[1].toLowerCase() ?? '', s.lineStart)?.type ?? '' : c));
    for (const cls of new Set(made)) {
      const u = classes.has(cls) ? answering(cls, cls, 'constructor') : null;
      const name = u ? methodOf(u.id) : undefined;
      if (name && !unit.callees.includes(u!.id)) push(unit, { line: s.lineStart, what: s.text.replace(/\s+/g, ' ').replace(/"/g, "'").slice(0, 60), routine: null, by: 'dispatch', method: null, object: name, call: `${name}( ... ), the constructor the original runs here` });
    }
  }
  // ---- set where the original creates or copies the object
  for (const [key, name] of holders) {
    for (const c of creations.get(key) ?? []) {
      if (!c.unit) continue;
      const value = c.cls ? `'${c.cls.toUpperCase()}'` : c.from ? holders.get(c.from) : c.expression;
      const text = live.find((s) => s.lineStart === c.line && new RegExp(`\\b${esc(key.split('|')[1])}\\b`, 'i').test(s.text))?.text ?? key.split('|')[1];
      push(c.unit, { line: c.line, what: text.replace(/\s+/g, ' ').replace(/"/g, "'").slice(0, 60), routine: null, by: 'memory', method: null, object: name, call: `${name} = ${value}. No object is needed: the attribute says which class it is` });
    }
  }
  return out;
}

/**
 * A call of a class of the original, `lcl_guard=>require( … )`, as the method of the new class it became. The model
 * often keeps the old call; the package has no such class, so it would not activate. Literals and comments stay.
 */
export function ownStaticCalls(body: string, statics: Readonly<Record<string, string>>): string {
  const code = maskNonCode(body);
  if (code.length !== body.length) return body;
  let out = '';
  let at = 0;
  for (const m of code.matchAll(/(?<![\w/>~-])([a-z_][\w/]*=>[a-z_][\w/]*(?:~[\w/]+)?)(?=\()/gi)) {
    const key = m[1].toLowerCase();
    if (!Object.hasOwn(statics, key)) continue;
    out += body.slice(at, m.index) + statics[key];
    at = m.index + m[1].length;
  }
  return out + body.slice(at);
}

/**
 * What a routine hands back is a CHANGING parameter here, as a FORM has it; a method of the original had EXPORTING, and
 * the model takes it with IMPORTING. The keyword is written the way the package's method has it. An inline declaration
 * stays: CHANGING takes none.
 */
export function changingCalls(body: string, signatures: Readonly<Record<string, string>>): string {
  const changing = new Map<string, Set<string>>();
  for (const s of Object.values(signatures)) {
    const name = /^\s*METHODS\s+([\w/]+)/i.exec(s)?.[1].toLowerCase();
    const part = /\bCHANGING\b([\s\S]*?)(?=\bRETURNING\b|\bRAISING\b|\.\s*$|$)/i.exec(s)?.[1];
    if (name && part && !/\bEXPORTING\b/i.test(s)) changing.set(name, new Set([...part.matchAll(/(?:VALUE\(\s*)?([\w/]+)\s*\)?\s+(?:TYPE|LIKE)\b/gi)].map((m) => m[1].toLowerCase())));
  }
  if (changing.size === 0) return body;
  const code = maskNonCode(body);
  if (code.length !== body.length) return body;
  const out = body.split('');
  for (const call of code.matchAll(/(?<![\w/>~-])(?:me->)?([a-z_][\w/]*)\(/gi)) {
    const names = changing.get(call[1].toLowerCase());
    if (!names) continue;
    const from = call.index + call[0].length;
    let depth = 1;
    let to = from;
    let top = '';
    for (; to < code.length && depth > 0; to++) {
      const ch = code[to];
      if (ch === ')') depth--;
      top += depth === 1 && ch !== '(' && ch !== ')' ? ch : ' ';
      if (ch === '(') depth++;
    }
    const at = [...top.matchAll(/\b(EXPORTING|IMPORTING|CHANGING|RECEIVING|EXCEPTIONS)\b/gi)];
    const i = at.findIndex((m) => m[1].toUpperCase() === 'IMPORTING');
    if (i < 0) continue;
    const list = top.slice(at[i].index + 9, at[i + 1]?.index ?? top.length);
    const handed = [...list.matchAll(/([\w/]+)\s*=/g)].map((m) => m[1].toLowerCase());
    if (handed.length === 0 || !handed.every((n) => names.has(n)) || /=\s*(?:@?DATA|FINAL)\b/i.test(list)) continue;
    // A second CHANGING right behind goes on with the same list.
    const next = at[i + 1]?.[1].toUpperCase() === 'CHANGING' ? at[i + 1] : null;
    if (!next && at.some((m) => m[1].toUpperCase() === 'CHANGING')) continue;
    out.splice(from + at[i].index, 9, 'CHANGING', ...Array.from({ length: 8 }, () => ''));
    if (next) out.splice(from + next.index, 8, ...Array.from({ length: 8 }, () => ' '));
  }
  return out.join('');
}

/**
 * A condition on what a method gives (`mo_store->exists( iv_id = … ) = abap_true`) as a condition on a value, with the
 * call as the argument that hands it over. Only a call through an object or a class, whole, up to three of them.
 */
export function withoutMethodCalls(condition: string): { condition: string; values: Array<{ name: string; phrase: string; arg: string }> } {
  const code = maskNonCode(condition);
  const same = { condition, values: [] };
  if (code.length !== condition.length) return same;
  const values: Array<{ name: string; phrase: string; arg: string }> = [];
  let out = '';
  let at = 0;
  for (const m of code.matchAll(/(?<![\w/>~-])[a-z_][\w/]*(?:-[\w/]+)*(?:->|=>)([a-z_][\w/]*(?:~[\w/]+)?)\(/gi)) {
    if (m.index < at) continue;
    let depth = 1;
    let to = m.index + m[0].length;
    for (; to < code.length && depth > 0; to++) depth += code[to] === '(' ? 1 : code[to] === ')' ? -1 : 0;
    // A chain (`a->b( )->c( )`, `a->b( )-field`) or one without its end is not read.
    if (depth > 0 || /^(?:->|-\w|\[)/.test(code.slice(to)) || values.length === 3) return same;
    const stem = `iv_${m[1].split('~').pop()!.toLowerCase()}`.slice(0, 27);
    let name = stem;
    for (let i = 2; values.some((v) => v.name === name) || new RegExp(`(?<![\\w])${esc(name)}(?![\\w])`, 'i').test(code); i++) name = `${stem}_${i}`;
    const asked = /^\s*(?:=|<>|EQ|NE)\s*abap_(?:true|false)\b/i.test(code.slice(to));
    values.push({ name, phrase: asked ? 'TYPE abap_bool' : 'TYPE any', arg: condition.slice(m.index, to).replace(/\s+/g, ' ') });
    out += condition.slice(at, m.index) + name;
    at = to;
  }
  return values.length === 0 ? same : { condition: out + condition.slice(at), values };
}
