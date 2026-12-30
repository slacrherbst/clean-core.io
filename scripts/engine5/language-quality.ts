/**
 * Business-language quality of the business face, measured over a folder of ABAP programs (engine 5, release 3.9.0).
 *
 *   npx tsx scripts/engine5/language-quality.ts <engineVersion> <folder> [--samples N] [--seed N] [--all] [--residue] [--json file]
 *
 * It reads every program the way the Business view does (`tests/helpers/business-readability.ts`) and counts, per
 * surface, the labels and sentences that still carry technique: a raw identifier, a system field, a message id,
 * snake_case, a structure component. It measures; it decides nothing in the product.
 *
 * Programs are `*.abap` in the folder and its direct subfolders; the parts `<name>__<include>.abap` join their program.
 */
import fs from 'node:fs';
import path from 'node:path';
import { assembleOwnCode, readSourceBytes } from '../../lib/own-code-import';
import { englishLexicon, rawWords, isEmptyFormula, readBusiness } from '../../tests/helpers/business-readability';
import { businessWords } from '../../lib/business-language/resolver';
import { buildProcessSkeleton } from '../../lib/abap/process-skeleton';
import { plainLabels } from '../../lib/abap/plain-language';
import { buildBusinessStatements } from '../../lib/abap/business-statement';

// The library's words are English, written by hand like the glossaries: the same lexicon reads every engine version.
for (const w of businessWords()) englishLexicon().add(w);
for (const w of ['idoc', 'idocs', 'unexplained', 'bic', 'iban', 'swift', 'wbs', 'ean']) englishLexicon().add(w);

export type Surface = 'task' | 'gateway' | 'arm' | 'end' | 'story' | 'in short' | 'rule' | 'question' | 'around' | 'statement';
export interface Line { program: string; surface: Surface; text: string; where: string; level?: number; residue: string[] }

/** What a business reader must never see outside the evidence. Each hit names its reason. */
export function residueOf(text: string, segments: ReadonlySet<string>, values: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [];
  if (/\([AEIWSX]\d{3}\)/.test(text)) out.push('message id');
  if (/\bsy-\w+/i.test(text) || /\bsubrc\b|\breturn code\b/i.test(text)) out.push('system field');
  if (/\b\d{3}\s?\([A-Z0-9_/]+\)|\b[EWISAX]\d{3}\([A-Z0-9_/]+\)|\bmessage (?:no\.? )?[A-Z]?\d{3}\b/i.test(text)) out.push('message id');
  if (/\b[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+\b/.test(text)) out.push('snake_case');
  if (/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)*(?:-|->|=>|~)[a-z][a-z0-9]*_[a-z0-9_]+\b|\b(?:[lgmsi][vstocr]|wa|it|ct)_?[a-z0-9]*-[a-z]+\b|\w(?:->|=>|~)\w|<\w+>/.test(text)) out.push('component');
  // A value the code compares with (`'US'`, `'KR'`) is data, not a name.
  for (const h of rawWords(text, segments)) if (!values.has(h.word)) out.push(`raw ${h.word}`);
  return [...new Set(out)];
}

export interface Program { id: string; source: string }

export function programsIn(root: string): Program[] {
  const dirs = [root, ...fs.readdirSync(root).map((d) => path.join(root, d)).filter((d) => fs.statSync(d).isDirectory())];
  const out: Program[] = [];
  for (const dir of dirs) {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.abap')).sort();
    for (const f of files.filter((x) => !x.includes('__'))) {
      const base = f.replace(/\.abap$/, '');
      const parts = files.filter((x) => x.startsWith(`${base}__`));
      const id = path.relative(root, path.join(dir, base)).replace(/\\/g, '/');
      if (parts.length === 0) {
        out.push({ id, source: fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n') });
        continue;
      }
      const read = [f, ...parts].map((p) => {
        const name = p.replace(/^.*__/, '');
        const r = readSourceBytes(name, fs.readFileSync(path.join(dir, p)));
        return { id: name, name, bytes: 0, zip: false, sources: r.source ? [r.source] : [], issues: r.issues };
      });
      const joined = assembleOwnCode(read);
      if (joined.source) out.push({ id, source: joined.source });
    }
  }
  return out;
}

export function linesOf(p: Program, engineVersion: string): { lines: Line[]; duplicates: number; tasks: number; evidence: Record<string, number> } {
  const r = readBusiness(p.source, p.id, engineVersion);
  const lines: Line[] = [];
  const values = new Set([...p.source.matchAll(/'([A-Z0-9]{2,12})'/g)].map((m) => m[1]));
  const add = (surface: Surface, text: string, where = '', level?: number) => {
    if (text.trim()) lines.push({ program: p.id, surface, text, where, level, residue: residueOf(text, r.segments, values) });
  };
  for (const t of r.tasks) add('task', t.name, t.anchor, t.level);
  for (const g of r.gateways) {
    add('gateway', g.name, g.anchor, g.level);
    for (const a of g.arms ?? []) add('arm', a.label, g.anchor, g.level);
  }
  for (const e of r.ends) add('end', e.name, e.anchor, e.level);
  r.story.forEach((t) => add('story', t));
  r.inShort.forEach((t) => add('in short', t));
  r.rules.forEach((t) => add('rule', t));
  r.questions.forEach((t) => add('question', t));
  r.around.forEach((t) => add('around', t));
  for (const s of buildBusinessStatements(p.source, { engineVersion })) add('statement', s.core, `L${s.anchors[0]?.lineStart ?? ''}`);
  const seen = new Set<string>();
  let duplicates = 0;
  for (const t of r.tasks) {
    const key = `${t.container}|${t.name}`;
    if (seen.has(key)) duplicates++;
    seen.add(key);
  }
  return { lines, duplicates, tasks: r.tasks.length, evidence: evidenceOf(p.source, engineVersion) };
}

/** 3.9.0: how many labels of the process rest on which evidence (`PlainLabels.evidence`). */
function evidenceOf(source: string, engineVersion: string): Record<string, number> {
  const skeleton = buildProcessSkeleton(source, { engineVersion });
  const labels = plainLabels(skeleton, source, { engineVersion });
  const out: Record<string, number> = {};
  for (const node of skeleton.nodes) {
    const origin = labels.evidence?.(node.id);
    if (origin) out[origin] = (out[origin] ?? 0) + 1;
  }
  return out;
}

/** The library's plain words for what neither the code nor SAP explains. */
const UNEXPLAINED = /\bunexplained\b|does not (?:describe|explain)|company-specific (?:data|step|transaction)|further SAP data|standard SAP step/i;

function main(): void {
  const [version, root, ...rest] = process.argv.slice(2);
  const opt = (name: string) => { const i = rest.indexOf(name); return i < 0 ? undefined : rest[i + 1]; };
  const all: Line[] = [];
  let duplicates = 0;
  let tasks = 0;
  const evidence: Record<string, number> = {};
  for (const p of programsIn(root)) {
    const r = linesOf(p, version);
    all.push(...r.lines);
    duplicates += r.duplicates;
    tasks += r.tasks;
    for (const [k, n] of Object.entries(r.evidence)) evidence[k] = (evidence[k] ?? 0) + n;
  }
  const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)} %` : '-');
  const surfaces: Surface[] = ['task', 'gateway', 'arm', 'end', 'story', 'in short', 'rule', 'question', 'around', 'statement'];
  const row = (name: string, ls: Line[]) => {
    const long = ls.filter((l) => l.text.length > (name === 'task' || name === 'gateway' || name === 'arm' || name === 'end' ? 48 : 220)).length;
    console.log(`${name.padEnd(9)} n=${String(ls.length).padStart(5)}  residue ${pct(ls.filter((l) => l.residue.length).length, ls.length).padStart(7)}  empty ${pct(ls.filter((l) => isEmptyFormula(l.text)).length, ls.length).padStart(7)}  too long ${pct(long, ls.length)}`);
  };
  for (const s of surfaces) row(s, all.filter((l) => l.surface === s));
  row('ALL', all);
  console.log(`duplicate step names on one level: ${duplicates} of ${tasks} (${pct(duplicates, tasks)})`);
  const why: Record<string, number> = {};
  for (const l of all) for (const x of l.residue) { const k = x.startsWith('raw ') ? 'raw identifier' : x; why[k] = (why[k] ?? 0) + 1; }
  console.log('reasons:', JSON.stringify(why));
  const said = Object.values(evidence).reduce((a, b) => a + b, 0);
  if (said) console.log('labels by weakest evidence:', Object.entries(evidence).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${pct(n, said)}`).join(', '));
  const unknown = all.filter((l) => UNEXPLAINED.test(l.text)).length;
  console.log(`says that something is not known: ${unknown} of ${all.length} (${pct(unknown, all.length)})`);
  const show = (ls: Line[]) => ls.forEach((l) => console.log(`${l.program}\t${l.surface}\t${l.where}\t${l.text}\t${l.residue.join(', ')}`));
  if (rest.includes('--residue')) show(all.filter((l) => l.residue.length));
  if (rest.includes('--all')) show(all);
  const samples = Number(opt('--samples') ?? 0);
  if (samples) {
    let seed = Number(opt('--seed') ?? 1);
    const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const pool = all.filter((l) => l.surface !== 'arm');
    if (pool.length) show(Array.from({ length: samples }, () => pool[Math.floor(next() * pool.length)]));
  }
  const json = opt('--json');
  if (json) fs.writeFileSync(json, JSON.stringify(all, null, 1));
}

if (require.main === module) main();
