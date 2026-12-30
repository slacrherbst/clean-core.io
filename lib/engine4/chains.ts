/**
 * Engine 4, L5: the class a later link of a method chain stands on — from engine 3.9.0 (`callGraph`, option `chains`).
 *
 * `lcl_app=>get_instance( )->run( )` calls RUN on the object GET_INSTANCE returns, `me->mo_log->write( )` calls WRITE on
 * the object the attribute holds. The declarations of the source say both: the type of the `RETURNING` parameter, and the
 * type of the attribute. `methodCalls` names the receiver of the first link only, so a program whose start event ran
 * its application object that way had a map without any of its steps.
 *
 * A link whose type the source does not say (a method of an SAP class, a table expression) stays unresolved.
 *
 * Pure (ADR-125): imports only within `lib/engine4/`.
 */
import type { TypeUse } from './declarations';
import { aliasOf, methodDeclarationOf, type ClassModel, type MethodCallAt } from './dispatch';
import type { Statement } from './statements';
import { classScopeKey, typeOfPath, type SymbolTable } from './symbols';
import type { Token } from './tokens';

const up = (t: Token | undefined): string => (t?.text ?? '').toUpperCase();
const ARROWS = new Set(['->', '=>']);

/** The token of the bracket that opens what `close` closes, or -1. */
function opens(t: readonly Token[], close: number): number {
  let depth = 0;
  for (let k = close; k >= 0; k--) {
    if (t[k].text === ')') depth += 1;
    else if (t[k].text === '(' && --depth === 0) return k;
  }
  return -1;
}

const refClass = (type: TypeUse | null | undefined): string | null => (type?.kind === 'ref' && type.name ? type.name : null);

/** The class or interface of the object the expression ending at token `end` stands for, or null. */
function classBefore(m: ClassModel, table: SymbolTable, s: Statement, end: number, own: string): string | null {
  const t = s.tokens;
  if (t[end]?.text === ')') {
    const open = opens(t, end);
    const word = t[open - 1];
    if (open < 1 || word?.kind !== 'word' || t[open].spaceBefore) return null;
    const verb = up(t[open - 2]);
    if (verb === 'NEW' || verb === 'CAST') return up(word) === '#' ? null : up(word);
    const holder = receiverClass(m, table, s, open - 1, own);
    if (!holder) return null;
    const name = aliasOf(m, holder, up(word));
    const decl = m.interfaces.get(holder)?.methods.find((x) => x.name === name)
      ?? methodDeclarationOf(m, `METHOD ${holder}=>${name}`);
    return refClass(decl?.parameters.find((p) => p.direction === 'returning')?.type);
  }
  if (t[end]?.kind !== 'word') return null;
  const arrow = t[end - 1];
  if (arrow && !arrow.spaceBefore && !t[end].spaceBefore && ARROWS.has(arrow.text)) {
    let holder = receiverClass(m, table, s, end, own);
    for (let n = 0; holder && n < 20; n++) {
      const attribute = table.byScope.get(classScopeKey(holder))?.get(up(t[end]));
      if (attribute) return refClass(attribute.type);
      holder = m.superOf.get(holder) ?? null;
    }
    return null;
  }
  if (up(t[end]) === 'ME') return own || null;
  // A structure component (`ls-ref->m( )`) and a table expression are not read here.
  if (arrow && !t[end].spaceBefore && arrow.text !== '(') return null;
  return refClass(typeOfPath(table, up(t[end]), s.index));
}

/** The class the component at token `at` is taken from: what stands before its arrow; the own class for a bare name. */
function receiverClass(m: ClassModel, table: SymbolTable, s: Statement, at: number, own: string): string | null {
  const t = s.tokens;
  const arrow = t[at - 1];
  if (!arrow || arrow.spaceBefore || t[at].spaceBefore || !ARROWS.has(arrow.text)) return own || null;
  if (arrow.text === '=>') return t[at - 2]?.kind === 'word' ? up(t[at - 2]) : null;
  return classBefore(m, table, s, at - 2, own);
}

/** The later links of the method chains of a statement whose class the source says (`receiver`: `TYPE <class>`). */
export function chainedCalls(m: ClassModel, table: SymbolTable, s: Statement, own: string, first: readonly MethodCallAt[]): MethodCallAt[] {
  const t = s.tokens;
  const known = new Set(first.map((c) => c.token));
  const out: MethodCallAt[] = [];
  for (let i = 2; i < t.length; i++) {
    const open = t[i + 1];
    const called = (open?.text === '(' && !open.spaceBefore) || (s.kind === 'CallMethod' && (!open || open.spaceBefore));
    if (known.has(i) || t[i].kind !== 'word' || !called || t[i - 1].text !== '->' || t[i - 1].spaceBefore || t[i].spaceBefore) continue;
    const cls = classBefore(m, table, s, i - 2, own);
    if (cls) out.push({ receiver: `TYPE ${cls}`, name: up(t[i]), token: i });
  }
  return out;
}
