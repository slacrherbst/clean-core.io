/**
 * What was uploaded, read back from the text that was analysed (3.9.0; external test of three delivery packages).
 *
 * A project of several files is stored and signed as one joined text (`lib/abap/include-resolution.ts`). The delivery
 * package named only that text ("ZFI_IC_SETTLE.abap, 273 lines"), so a reader took it for one uploaded file. The marker
 * comments the join wrote are part of the signed text; they name every file, so nothing has to be stored beside it.
 *
 * Pure.
 */

import { INCLUDE_OPEN_MARK, readIncludeAnchors } from './abap/include-resolution';

/** One run of lines of a file in the joined text. */
export interface SourceFileRange {
  /** First and last line in the joined text. */
  from: number;
  to: number;
  /** The line of the file the run starts with. */
  fileFrom: number;
}

export interface SourceFile {
  /** The object in lower case, as a line is quoted with it: `zfi_ic_settle_sub`. */
  object: string;
  /** The file as uploaded, or null for the main program, whose file the join does not name. */
  file: string | null;
  lines: number;
  ranges: SourceFileRange[];
}

/** Every file of a joined text, the main program first; `[]` for one text; null when its markers do not pair up. */
export function sourceFilesOf(source: string): SourceFile[] | null {
  const map = readIncludeAnchors(source);
  if (!map.joined) return source.includes(INCLUDE_OPEN_MARK) ? null : [];
  const main = mainProgramName(source);
  const files: SourceFile[] = map.parts.map((p) => ({ object: (p.object ?? main ?? 'main program').toLowerCase(), file: p.file, lines: p.lines, ranges: [] }));
  map.at.forEach((at, i) => {
    if (at.marker) return;
    const file = files[map.parts.findIndex((p) => p.object === at.object && p.file === at.file)];
    const last = file.ranges[file.ranges.length - 1];
    if (last && last.to === i) last.to = i + 1;
    else file.ranges.push({ from: i + 1, to: i + 1, fileFrom: at.line });
  });
  return files;
}

const mainProgramName = (source: string): string | null => /^\s*(?:REPORT|PROGRAM|FUNCTION-POOL)\s+([\w/]+)/im.exec(source)?.[1] ?? null;

const span = (from: number, to: number) => (to > from ? `${from} to ${to}` : `${from}`);

/** `lines 21 to 109` — where a file stands in the joined text. */
export function fileRangeWords(file: SourceFile): string {
  if (file.ranges.length === 0) return 'no line of its own';
  const many = file.ranges.length > 1 || file.ranges[0].to > file.ranges[0].from;
  return `${many ? 'lines' : 'line'} ${file.ranges.map((r) => span(r.from, r.to)).join(', ')}`;
}

/** The main program by its object, an include by its file. */
export function fileNameWords(file: SourceFile): string {
  return file.file ? `\`${file.file}\`` : `the main program \`${file.object}\``;
}

/** Where a line of the joined text stands: its file's object and line; null for one text or a marker line. */
export function fileLineOf(files: readonly SourceFile[] | null | undefined, line: number): { object: string; line: number } | null {
  for (const f of files ?? []) {
    const r = f.ranges.find((x) => line >= x.from && line <= x.to);
    if (r) return { object: f.object, line: r.fileFrom + line - r.from };
  }
  return null;
}

/** `209, 215 (zfi_ic_settle_sub, lines 98, 104)` — lines of the joined text with the lines of their files. */
export function linesWithFiles(lines: readonly number[], files: readonly SourceFile[] | null | undefined): string {
  const groups: { object: string | null; lines: number[]; own: number[] }[] = [];
  for (const line of lines) {
    const at = fileLineOf(files, line);
    const last = groups[groups.length - 1];
    const group = last && last.object === (at?.object ?? null) ? last : { object: at?.object ?? null, lines: [], own: [] };
    if (group !== last) groups.push(group);
    group.lines.push(line);
    if (at) group.own.push(at.line);
  }
  return groups.map((g) => `${g.lines.join(', ')}${g.object ? ` (${g.object}, ${g.own.length > 1 ? 'lines' : 'line'} ${g.own.join(', ')})` : ''}`).join('; ');
}

/** A text's own "line 45" and "lines 9 to 12" with the file behind them; unchanged for one text. */
export function withFileLines(text: string, files: readonly SourceFile[] | null | undefined): string {
  if (!files?.length) return text;
  return text.replace(/\blines? (\d+)(?: to (\d+))?\b/g, (m, from: string, to?: string) => {
    const a = fileLineOf(files, Number(from));
    const b = to ? fileLineOf(files, Number(to)) : a;
    if (!a || !b) return m;
    if (a.object !== b.object) return `${m} (${a.object}, line ${a.line} to ${b.object}, line ${b.line})`;
    return `${m} (${a.object}, ${a.line === b.line ? `line ${a.line}` : `lines ${a.line} to ${b.line}`})`;
  });
}

/** What a reader is told about the upload, one sentence. */
export function uploadWords(files: readonly SourceFile[] | null): string {
  if (files === null) return 'Not recorded: which files the analysed text came from cannot be read from it.';
  if (files.length === 0) return 'One text. No join of several files is recorded in it.';
  return `${files.length} files, joined in this order into the one text that was analysed: ${files.map((f) => `${fileNameWords(f)} (${fileRangeWords(f)})`).join(', ')}.`;
}

/** The table of the joined files, with how a line number of this document is read; `[]` for one text. */
export function sourceFilesTable(files: readonly SourceFile[] | null | undefined): string[] {
  if (!files?.length) return [];
  const included = files.find((f) => f.file && f.ranges.length > 0);
  const at = included?.ranges[0];
  return [
    '| Order | File | Lines in the joined text | Lines of the file |',
    '|---:|---|---|---:|',
    ...files.map((f, i) => `| ${i + 1} | ${f.file ? `\`${f.file}\`` : `Main program \`${f.object}\` (its file name is not in the text)`} | ${fileRangeWords(f).replace(/^lines? /, '')} | ${f.lines} |`),
    '',
    `A line number counts in the joined text.${included && at ? ` Example: L${at.to} (${included.object}, line ${at.fileFrom + at.to - at.from}).` : ''} The comment lines the join wrote stand in no file.`,
  ];
}

/* ------------------------------------------------------- the main object's type */

const FIRST_STATEMENT: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:REPORT|PROGRAM)\b/i, 'Report'],
  [/^FUNCTION-POOL\b/i, 'Function Group'],
  [/^CLASS(?:-POOL)?\b/i, 'Class'],
  [/^INTERFACE(?:-POOL)?\b/i, 'Interface'],
  [/^FUNCTION\b/i, 'Function Module'],
  [/^FORM\b/i, 'Form Routine'],
];

/**
 * The type of the object that was uploaded: its first statement says it. A report with a local class was called
 * "Class", because the word was looked for anywhere in the text. Joined includes do not count; a text whose first
 * statement says nothing (a TOP include, a snippet) is read by the first of these headers it holds.
 */
export function mainObjectTypeOf(source: string): string {
  const map = readIncludeAnchors(source);
  const lines = source.split(/\r?\n/).filter((line, i) => (!map.joined || (map.at[i].object === null && !map.at[i].marker)) && line.trim() && !/^\*|^\s*"/.test(line));
  const first = FIRST_STATEMENT.find(([re]) => re.test((lines[0] ?? '').trim()));
  if (first) return first[1];
  return FIRST_STATEMENT.find(([re]) => lines.some((l) => re.test(l.trim()) && !/^\w[\w-]*\s*(?:=|TYPE\b|LIKE\b)/i.test(l.trim())))?.[1] ?? 'ABAP Source';
}
