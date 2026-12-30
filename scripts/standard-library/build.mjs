/**
 * Builds the library of SAP standard functions the product reads (`lib/generated/standard-library.json`) from the
 * authored entries (JSON lines) and the frequency of their signs in the learning programs.
 *
 *   node scripts/standard-library/build.mjs <library.jsonl> [sign-frequency.json]
 *
 * What it does: drops every entry known from professional knowledge only (grade C - it needs a person's confirmation
 * first), writes the source of each entry with its link, and gives every sign a weight from 1 to 9: how rarely it
 * stands in programs in general and how few functions of the library share it. Texts are the authors' own words.
 *
 * `curation.json` corrects what counting cannot know: signs programs of every kind use weigh 1 (`generalSigns`), and two
 * entries for one function of SAP carry the same `same`, so the matcher names one of them (`sameFunction`).
 */
import fs from 'node:fs';

const [, , from, frequencyFile = 'scripts/standard-library/sign-frequency.json'] = process.argv;
const raw = fs.readFileSync(from, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const frequency = fs.existsSync(frequencyFile) ? JSON.parse(fs.readFileSync(frequencyFile, 'utf8')) : { programs: 0, signs: {} };
const curated = JSON.parse(fs.readFileSync(new URL('./curation.json', import.meta.url), 'utf8'));

const entries = raw.filter((e) => e.grade === 'A' || e.grade === 'B').filter((e) => !curated.leftOut.includes(e.id));

const RELEASE = 'https://github.com/SAP/abap-atc-cr-cv-s4hc';
function sourceOf(e) {
  const repo = /(?:github\.com\/)?((?:SAP|SAP-docs|SAP-samples)\/[\w.-]+)/.exec(e.source)?.[1];
  const commit = /commit ([0-9a-f]{8,40})/.exec(e.source)?.[1];
  if (repo) {
    const url = repo === 'SAP/abap-atc-cr-cv-s4hc' ? RELEASE : `https://github.com/${repo}${commit ? `/tree/${commit}` : ''}`;
    return { label: `${repo} (${/CC[- ]BY/.test(e.source) ? 'CC BY 4.0' : 'Apache-2.0'})`, ref: e.ref, url };
  }
  if (/curated|scope-items/.test(e.source)) return { label: 'SAP scope item, curated list', ref: e.ref, url: null };
  return { label: 'Structure of the SAP standard', ref: e.ref, url: null };
}

const FEW = 1 / 300;
const lists = { words: 'words', tables: 'tables', fields: 'fields', functions: 'functions', transactions: 'transactions' };
const signsOf = (e) => ({
  words: [...new Set([e.name, e.german, ...(e.synonyms ?? []), ...e.signals.words, ...(curated.words[e.id] ?? [])].map((w) => w.replace(/\s*\(.*?\)\s*/g, ' ').trim()).filter((w) => w.length > 2).map((w) => w.toLowerCase()))],
  tables: [...new Set(e.signals.tables)], fields: [...new Set(e.signals.fields)],
  functions: [...new Set(e.signals.functions)], transactions: [...new Set(e.signals.transactions)],
});
const shared = {};
for (const e of entries) for (const [k, list] of Object.entries(signsOf(e))) for (const s of list) shared[`${k}:${s}`] = (shared[`${k}:${s}`] ?? 0) + 1;
const rare = (p) => Math.log(1 / Math.max(p, FEW)) / Math.log(1 / FEW);
// A word the authors only list as "heard around this task" names an object as often as a task ("invoice", "project"):
// it counts less than the name of the function and than a word somebody confirmed as the task (`curation.json`).
const sure = (e) => new Set([e.name, e.german, ...(e.synonyms ?? []), ...(curated.words[e.id] ?? [])].map((w) => w.replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase()));
const objects = new Set(curated.objectWords);
const general = Object.fromEntries(Object.entries(curated.generalSigns).map(([kind, list]) => [kind, new Set(list)]));
const same = new Map(curated.sameFunction.flatMap((ids) => ids.map((id) => [id, ids[0]])));
const weightIn = (e, kind, sign) => {
  if (general[kind]?.has(sign)) return 1;
  const weight = weightOf(kind, sign);
  if (kind !== 'words') return weight;
  if (objects.has(sign)) return Math.min(weight, 3);
  return sure(e).has(sign) ? weight : Math.max(1, Math.round(weight * 0.65));
};
const weightOf = (kind, sign) => {
  const inPrograms = frequency.programs ? (frequency.signs[`${kind}:${sign}`] ?? 0) / frequency.programs : FEW;
  const inLibrary = shared[`${kind}:${sign}`] / entries.length;
  return Math.max(1, Math.round(9 * (0.65 * rare(inPrograms) + 0.35 * rare(inLibrary))));
};

// The product says the current name of the edition (`lib/sap-naming.ts`), whatever an author wrote.
const named = (text) => String(text).replace(/\b(?:the )?private edition\b/gi, 'SAP Cloud ERP Private').replace(/\b(?:the )?public edition\b/gi, 'SAP Cloud ERP');

const functions = entries.map((e) => ({
  id: e.id, area: e.area, task: named(e.task).replace(/\.$/, ''), does: named(e.does), name: e.name, where: named(e.where), editions: e.editions,
  ...(same.has(e.id) ? { same: same.get(e.id) } : {}),
  gaps: (e.typicalGaps ?? []).map(named), check: (e.check ?? []).map(named), sources: e.evidence.slice(0, 2).map(sourceOf),
  signs: Object.fromEntries(Object.keys(lists).map((k) => [k, signsOf(e)[k].map((s) => [s, weightIn(e, k, s)])])),
})).sort((a, b) => a.id.localeCompare(b.id));
fs.mkdirSync('lib/generated', { recursive: true });
fs.writeFileSync('lib/generated/standard-library.json', `[\n${functions.map((f) => JSON.stringify(f)).join(',\n')}\n]\n`);
console.log(functions.length, 'functions');
