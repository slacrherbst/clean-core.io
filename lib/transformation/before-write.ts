import type { AbapStatement } from '../abap/statement-reader';

/**
 * Release 3.9.3 — what has to be settled before the package writes SAP data: the interface, who may do it, the lock and
 * when it is saved.
 *
 * The engine writes the lock and the original's transaction lines as comments into the access class; STATUS.md reads
 * them back from the package. Nothing is inferred beyond the statements: a lock object is named, never matched to a
 * table, and an AUTHORITY-CHECK is given with its line, never said to cover the change. A package from before carries
 * no such comment, so its STATUS.md stays as it was.
 *
 * Pure: statements in, comment lines out; package files in, STATUS.md lines out. No network, no model.
 */

export const LOCK_OPEN_TAG = '@cc-open LOCK:';
const SAVED_TAG = 'Saved once, in the save phase.';

export interface OriginalSafety {
  locks: Array<{ line: number; table: string | null; words: string }>;
  ends: Array<{ line: number; words: string }>;
}

const blank = (t: string) => t.replace(/'(?:[^']|'')*'|`[^`]*`/g, "''").replace(/\s+/g, ' ').trim();
const at = (lines: readonly number[]) => {
  const all = [...new Set(lines)].sort((a, b) => a - b);
  return `${all.slice(0, 4).map((l) => `L${l}`).join(', ')}${all.length > 4 ? ` and ${all.length - 4} more` : ''}`;
};

/** The locks the original takes and the statements that end its transaction, each with its line. */
export function originalSafetyOf(statements: readonly AbapStatement[]): OriginalSafety {
  const out: OriginalSafety = { locks: [], ends: [] };
  for (const s of statements) {
    const code = blank(s.text);
    const update = /\bFOR UPDATE\b( NOWAIT\b)?/i.exec(code);
    if (/^(?:SELECT|OPEN CURSOR|WITH|EXEC SQL)\b/i.test(code) && update) {
      out.locks.push({ line: s.lineStart, table: /\bFROM @?([\w/]+)/i.exec(code)?.[1].toUpperCase() ?? null, words: `SELECT ... FOR UPDATE${update[1] ? ' NOWAIT' : ''}` });
      continue;
    }
    const called = /^CALL\s+FUNCTION\s+['`]([^'`]+)['`]/i.exec(s.text)?.[1].toUpperCase();
    if (called && /^(?:\/\w+\/)?ENQUEUE_/.test(called)) out.locks.push({ line: s.lineStart, table: null, words: called });
    const end = /^(COMMIT|ROLLBACK) WORK\b/i.exec(code)?.[0].toUpperCase() ?? (called && /^BAPI_TRANSACTION_(?:COMMIT|ROLLBACK)$/.test(called) ? called : null);
    if (end) out.ends.push({ line: s.lineStart, words: end + (/^COMMIT WORK AND WAIT\b/i.test(code) ? ' AND WAIT' : '') });
  }
  return out;
}

/** `COMMIT WORK at L10, L20 and ROLLBACK WORK at L30`. */
const grouped = (items: ReadonlyArray<{ line: number; words: string }>) => {
  const by = new Map<string, number[]>();
  for (const i of items) by.set(i.words, [...(by.get(i.words) ?? []), i.line]);
  const parts = [...by].map(([w, l]) => `${w} at ${at(l)}`);
  return `${parts.slice(0, 3).join(', ')}${parts.length > 3 ? ` and ${parts.length - 3} more` : ''}`;
};

/** The lock of one table in one sentence. */
export function lockSentence(table: string, safety: OriginalSafety): string {
  const own = safety.locks.filter((l) => l.table === table.toUpperCase());
  if (own.length > 0) return `the original locks ${table} (${grouped(own)}). The interface that makes the change, or a lock of your own, has to hold it.`;
  const objects = safety.locks.filter((l) => l.table === null);
  if (objects.length > 0) return `the original takes a lock with ${grouped(objects)}. Check that it covers ${table}; the interface or a lock of your own has to hold it.`;
  return `the original takes no lock on ${table}. The interface that makes the change, or a lock of your own, has to hold one.`;
}

/** The comment lines of a method that writes an SAP table, or that reads it with a lock. Empty for any other. */
export function safetyNotes(point: { kind: string; object: string; lines: readonly number[]; customer?: boolean }, safety: OriginalSafety): string[] {
  if (point.customer) return [];
  const lock = `    " ${LOCK_OPEN_TAG} ${lockSentence(point.object, safety)}`;
  if (point.kind === 'read') return safety.locks.some((l) => l.table !== null && point.lines.includes(l.line)) ? [lock] : [];
  if (point.kind !== 'write') return [];
  return [lock, `    " ${SAVED_TAG} The original: ${safety.ends.length > 0 ? grouped(safety.ends) : 'no COMMIT WORK or ROLLBACK WORK of its own'}.`];
}

/** A CDS view reads: it is never what a change is connected to. */
const readsOnly = (name: string) => /^I_/i.test(name);

/** "Before SAP data is written" of STATUS.md, one row per writing access method. Empty: the package names none. */
export function beforeWriteLines(files: ReadonlyArray<{ path: string; content: string }>, authorityLines: readonly number[] | undefined): string[] {
  const rows = files.filter((f) => /^src\/.+_access\.clas\.abap$/i.test(f.path)).flatMap((f) =>
    [...f.content.matchAll(/^\s*METHOD\s+(\S+?)\.\s*$([\s\S]*?)^\s*ENDMETHOD\./gim)].flatMap(([, name, body]) => {
      const does = /@cc-open ACCESS: the original (writes|changes|deletes from) ([\w/]+) at (L\d+(?:, L\d+)*)/i.exec(body);
      const lock = new RegExp(`${LOCK_OPEN_TAG} (.+)`).exec(body)?.[1];
      const ends = new RegExp(`${SAVED_TAG.replace(/\./g, '\\.')} The original: (.+)\\.`).exec(body)?.[1];
      if (!does || !lock || !ends) return [];
      const known = /catalog names (\S+) \(/.exec(body)?.[1];
      const connect = !known
        ? 'A released interface that makes this change.'
        : readsOnly(known) ? `A released interface that makes this change. ${known} only reads.` : `A released interface that makes this change. The catalog names ${known} for this data: confirm that it covers the change.`;
      return [[`\`${name.split('~').pop()}\` ${does[1].toLowerCase()} ${does[2]}, ${does[3]}`, connect, lock.charAt(0).toUpperCase() + lock.slice(1), ends]];
    }),
  );
  if (rows.length === 0) return [];
  const who = !authorityLines
    ? 'Not on record: decide'
    : authorityLines.length > 0 ? `The original has an AUTHORITY-CHECK at ${at(authorityLines)}: decide whether it covers this change` : 'Not checked in the original: decide';
  return [
    '## Before SAP data is written',
    '',
    'Each of these methods raises an error until it is connected. Settle all four points first.',
    '',
    '| Original | To connect | Who may do it | Lock | Saved |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(([what, connect, lock, ends]) => `| ${[what, connect, `${who}.`, lock, `Once, in the save phase. The original: ${ends}.`].map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`),
    '',
  ];
}
