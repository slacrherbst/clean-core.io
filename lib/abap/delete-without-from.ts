import { maskLiterals, readStatements } from './statement-reader';
import { TABLE_TERMS_EN } from './plain-glossary';
import { SAP_TABLES } from './sap-dictionary';
import { localDataObjectsOf } from './table-dependencies';

/**
 * From 3.9.2 (`engineReads392Apply`): `DELETE bseg WHERE …` without FROM.
 *
 * By its form this is the statement of an internal table, and `databaseWriteIn` reads it so. Where the source declares no
 * data object of that name and SAP has a database table of it, no internal table is there to delete from: the author means
 * the table. ABAP does not accept the statement like that, which is no reason to pass over a deletion in an SAP table. The
 * readers get it with its FROM; the finding says how it is written.
 *
 * Nothing is claimed where the name may be declared outside the text: an include that is not uploaded, or a superclass.
 * `TABLES bseg.` declares a work area, not an internal table.
 */

/** Short names of the type TABL in SAP's release and classification files that the two dictionaries do not hold (a screen cannot load the files). */
const LISTED = new Set((
  'AFVU ARFCTID ' +
  'BSED BVOR CSKU CSLT DD04T DD07L DD07T DFKKOPK EKPA EQUK EQUP ' +
  'FKKOPRU FKKVK KBED KONM LDBCB LFAS MATDOC MKAL MSLBH MSPR PACKKP PACKPO PKHD PLFH PRXCTRL QNAME QPCT QPMK ' +
  'RBCO RKWA SETLEAF SETNODE T002T T004 T006B T006C T006D T006I T006J T006T T008 T008T T011 T011T T014 ' +
  'T014T T027A T027B T040S T048 T074 T074T T074U T077X T151 T151T T161T T163D T163I T163K T166C T166K T166P ' +
  'T166T T171T T178 T188 T189 T459A T683 T683S T683T T685 T685A T685T TBSL TCURN TCURV TDEVC TINC TINCT TKA02 ' +
  'TPAR TPART TPRIO TSKD TSKDT TSPAT TSTL TTYPT TVAG TVAGT TVAKT TVAPT TVAU TVAUT TVBUR TVBVK TVCIN TVCINT ' +
  'TVEPT TVFKT TVFS TVFST TVGRT TVKBT TVKGG TVKGGT TVKGR TVKOT TVKOV TVKT TVKWZ TVLKT TVLS TVLST TVM1 TVM1T ' +
  'TVM2 TVM2T TVM3 TVM3T TVM4 TVM4T TVM5 TVM5T TVPT TVSBT TVSTT TVTA TVTWT TVV1 TVV1T TVV2 TVV2T TVV3 TVV3T ' +
  'TVV4 TVV4T TVV5 TVV5T TVZBT VBFS'
).split(' '));

/** A database table of the SAP standard: named in the dictionaries of the product or listed in SAP's files. */
export function isListedSapTable(name: string): boolean {
  const key = name.toLowerCase();
  return !/^[zyi]_|^[zy]/.test(key) && (Object.hasOwn(TABLE_TERMS_EN, key) || Object.hasOwn(SAP_TABLES, key) || LISTED.has(name.toUpperCase()));
}

const WITHOUT_FROM = /^DELETE\s+([A-Z][\w]*)\s+WHERE\b/i;

export interface DeleteWithoutFrom {
  table: string;
  /** First and last line of the statement. */
  lineStart: number;
  lineEnd: number;
}

/** The `DELETE dbtab WHERE …` statements of a source, in source order. */
export function deletesWithoutFrom(source: string): DeleteWithoutFrom[] {
  if (!/\bDELETE\b[\s:]+[A-Z]\w*\s+WHERE\b/i.test(source)) return [];
  const statements = readStatements(source);
  const found = statements.flatMap((s) => {
    const table = WITHOUT_FROM.exec(maskLiterals(s.text))?.[1];
    return table && isListedSapTable(table) ? [{ table: table.toUpperCase(), lineStart: s.lineStart, lineEnd: s.lineEnd }] : [];
  });
  if (!found.length || mayDeclareElsewhere(statements)) return [];
  const local = localDataObjectsOf(statements);
  // The tables a function module or FORM is handed are internal ones.
  const handed = new Set<string>();
  for (const m of source.matchAll(/^\*"\s+(?:VALUE\()?(\w+)\)?\s+(?:TYPE|LIKE|STRUCTURE)\b/gim)) handed.add(m[1].toUpperCase());
  for (const s of statements) {
    const tables = /^FORM\b[\s\S]*?\bTABLES\s+([\s\S]*?)(?:\b(?:USING|CHANGING|RAISING)\b|$)/i.exec(s.text)?.[1];
    for (const m of tables?.replace(/\b(?:TYPE|LIKE|STRUCTURE)\s+[\w-]+(?:\s+TABLE)?(?:\s+OF\s+[\w-]+)?/gi, ' ').matchAll(/\w+/g) ?? []) handed.add(m[0].toUpperCase());
  }
  return found.filter((d) => !local.has(d.table) && !handed.has(d.table));
}

/** A declaration may stand in an include nobody uploaded (its line is still there) or in a superclass. */
function mayDeclareElsewhere(statements: ReadonlyArray<{ text: string }>): boolean {
  const classes = new Set(statements.flatMap((s) => /^CLASS\s+(\w+)\s+DEFINITION\b/i.exec(s.text)?.[1].toUpperCase() ?? []));
  return statements.some((s) => {
    const parent = /^CLASS\s+\w+\s+DEFINITION\b[\s\S]*\bINHERITING\s+FROM\s+(\w+)/i.exec(s.text)?.[1];
    return /^INCLUDE\s+(?!TYPE\b|STRUCTURE\b)[\w/]/i.test(s.text) || (!!parent && !classes.has(parent.toUpperCase()));
  });
}

/** The source with the missing FROM written in: no line moves. */
export function withFromInDeletes(source: string): string {
  const found = deletesWithoutFrom(source);
  if (!found.length) return source;
  const lines = source.split('\n');
  for (const { table, lineStart, lineEnd } of found) {
    const name = new RegExp(`^([^"]*?)(?<!\\bFROM\\s+)\\b(${table})(?=\\s+WHERE\\b|\\s*$)`, 'i');
    for (let i = lineStart - 1; i < lineEnd; i++) {
      if (lines[i].startsWith('*') || !name.test(lines[i])) continue;
      lines[i] = lines[i].replace(name, '$1FROM $2');
      break;
    }
  }
  return lines.join('\n');
}
