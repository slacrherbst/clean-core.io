/**
 * What the Management view of Analyze shows (release 3.9.3, DESIGN.md §2.13; mockup "Analyze, three views").
 *
 * Pure, the same for a project and the demo. Built from the engine's readings of the source (`readBusinessView`), its
 * findings, the open questions and the cost assumptions. Nothing is a model's, nothing is stored.
 */
import type { BusinessReading } from '@/lib/analyze-business-view';
import type { StandardAnswer } from '@/lib/abap/standard-answer';
import type { ManagementRisks } from '@/lib/analyze-management';
import type { CostAssumptions } from '@/lib/cost-assumptions';
import { scoreWithBand } from '@/lib/clean-core-score';
import { waysCost } from '@/lib/decide';
import { managementInShort, programSummary } from '@/lib/program-summary-text';
import type { OpenQuestionGroup } from '@/lib/open-questions';

export interface Stake {
  key: 'changes' | 'rules' | 'risk' | 'usage';
  title: string;
  text: string;
}

/** What a change of the program stops, what lives only in it, what is weak, and what nobody knows yet. */
export function stakesOf(input: { reading: BusinessReading | null; risks: ManagementRisks | null; usageKnown: boolean }): Stake[] {
  const { reading, risks } = input;
  const out: Stake[] = [];
  if (reading) {
    const c = reading.facts.changes;
    const words = [
      ...c.actions.map((a) => a.word),
      ...((c as { unworded?: ReadonlyArray<{ word?: string | null }> }).unworded ?? []).map((u) => u.word ?? ''),
      ...reading.facts.writes.map((w) => (w.word ? `change ${w.word}` : '')),
    ]
      .map((w) => w.trim())
      .filter(Boolean)
      .map((w) => w.charAt(0).toLowerCase() + w.slice(1))
      .filter((w, i, all) => all.indexOf(w) === i);
    const named = words.length > 3 ? `${words.slice(0, 3).join(', ')} and ${words.length - 3} more` : words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : (words[0] ?? '');
    out.push(
      c.state === 'changes'
        ? { key: 'changes', title: 'It changes data in SAP', text: named ? `${named.charAt(0).toUpperCase()}${named.slice(1)}. Switching it off stops that.` : 'Switching it off without a replacement stops that.' }
        : c.state === 'none'
          ? { key: 'changes', title: 'It changes nothing in SAP', text: 'It reads and shows data. Switching it off loses no record.' }
          : { key: 'changes', title: 'Whether it changes data is not certain', text: 'The code names what it changes only while it runs.' },
    );
    const n = reading.rules.length;
    out.push(
      n
        ? { key: 'rules', title: `${n} ${n === 1 ? 'rule lives' : 'rules live'} in its code`, text: 'The business ones have to be kept, changed or dropped on purpose.' }
        : { key: 'rules', title: 'No business rule in its code', text: 'It treats every record the same way.' },
    );
  }
  if (risks) {
    out.push(
      risks.total
        ? { key: 'risk', title: `${risks.total} serious weak ${risks.total === 1 ? 'spot' : 'spots'}`, text: `The worst: ${lower(risks.worst ?? '')}.` }
        : { key: 'risk', title: 'No serious weak spot found', text: 'Only what the checks cover.' },
    );
  }
  out.push(
    input.usageKnown
      ? { key: 'usage', title: 'Usage figures are on record', text: 'You see them in the Business view.' }
      : { key: 'usage', title: 'How often it runs is not known', text: 'The code does not say. Your IT can.' },
  );
  return out;
}

const lower = (t: string) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

/* ------------------------------------------------------------------ SAP standard */

export interface StandardRow {
  key: string;
  what: string;
  lines: number[];
  look: string;
  where: string | null;
  check: string;
}

/** What to look at in SAP standard: the library's matches, else what the engine says next to single rules. */
export function standardRowsOf(answer: StandardAnswer | null, reading: BusinessReading | null): StandardRow[] {
  if (answer) {
    return answer.matches.map((m) => ({
      key: m.id,
      what: m.task,
      lines: [...new Set(m.signs.flatMap((s) => s.lines.slice(0, 1)))].sort((a, b) => a - b).slice(0, 3),
      look: m.name,
      where: m.where || null,
      check: m.check[0] ?? 'Does it meet the need in your system?',
    }));
  }
  const rows = new Map<string, StandardRow>();
  for (const r of reading?.rules ?? []) {
    if (!r.standard) continue;
    const item = /scope item for ([\s\S]+?) that may cover this: ([\w-]+) [“"]([^”"]+)[”"]/.exec(r.standard);
    const key = item ? `${item[1]}|${item[2]}` : r.standard;
    const row = rows.get(key);
    if (row) {
      if (r.lines && row.lines.length < 3) row.lines.push(r.lines[0]);
      continue;
    }
    rows.set(key, {
      key,
      what: item ? item[1].charAt(0).toUpperCase() + item[1].slice(1) : r.title,
      lines: r.lines ? [r.lines[0]] : [],
      look: item ? item[3] : 'See the rule',
      where: item ? `Scope item ${item[2]}` : null,
      check: item ? 'Does it meet the need before the rule is rebuilt?' : r.standard,
    });
  }
  return [...rows.values()];
}

/* ------------------------------------------------------------- if nothing changes */

export interface Consequence {
  key: 'past-checks' | 'upgrade' | 'limits' | 'lock' | 'knowledge' | 'security' | 'operation';
  title: string;
  text: string;
  price: string;
  lines: number[];
  /** Two values from the code, for the picture of the limits. */
  values?: string[];
}

const UPGRADE = new Set(['bdc', 'batch-input', 'unreleased-api', 'unreleased-class', 'classic-api', 'deprecated-api', 'classic-statement', 'dynpro', 'classic-alv', 'standard-table-read', 'enhancement']);

/** The consequences of leaving the program as it is, at most five, from what was found. */
export function consequencesOf(input: { findings: ReadonlyArray<{ kind: string; title: string; lineStart: number }>; reading: BusinessReading | null }): Consequence[] {
  const { findings, reading } = input;
  const linesOf = (keep: (f: { kind: string; title: string }) => boolean) => [...new Set(findings.filter(keep).map((f) => f.lineStart).filter((l) => l > 0))].slice(0, 2);
  const out: Consequence[] = [];
  const past = linesOf((f) => f.kind === 'standard-table-write' || f.kind === 'modification');
  if (past.length) out.push({ key: 'past-checks', title: 'It changes SAP’s data past SAP’s own checks', text: 'If a value is wrong, nothing stops it, and no change record shows who did it.', price: 'Every record that is changed this way.', lines: past });
  const upgrade = linesOf((f) => UPGRADE.has(f.kind));
  if (upgrade.length) out.push({ key: 'upgrade', title: 'An upgrade can break it without warning', text: 'It relies on parts of SAP that SAP can change at any time.', price: 'Testing by hand after every upgrade.', lines: upgrade });
  const limits = reading?.limits ?? [];
  if (limits.length) out.push({ key: 'limits', title: 'A new limit is an IT project', text: 'Limits and fixed values are written into the program. The department cannot change them.', price: 'Waiting for a developer.', lines: limits.flatMap((l) => (l.lines ? [l.lines[0]] : [])).slice(0, 2), values: limits.slice(0, 2).map((l) => l.value) });
  const lock = linesOf((f) => /without a lock/i.test(f.title));
  if (lock.length) out.push({ key: 'lock', title: 'Two people can overwrite each other', text: 'The record is not locked while the program works on it.', price: 'Rare, but hard to explain afterwards.', lines: lock });
  const security = linesOf((f) => f.kind === 'native-sql' || /^security review/i.test(f.title));
  if (security.length && out.length < 5) out.push({ key: 'security', title: 'It can reach data past the usual protection', text: 'Some lines talk to the database or start something without the usual checks.', price: 'Questions at the next audit.', lines: security });
  const n = reading?.rules.length ?? 0;
  if (n > 1 && out.length < 5) out.push({ key: 'knowledge', title: 'The rules live in one program', text: `${n} rules are written nowhere else, as far as the code shows.`, price: 'Knowledge that leaves with a person.', lines: [] });
  return out.slice(0, 5);
}

/* --------------------------------------------------------------------- the cost */

export const YEARS = { min: 1, max: 10 } as const;

/** The sliders' range around the basis: a stored day price outside the usual range stays reachable. */
export function dayPriceRange(a: CostAssumptions): { min: number; max: number; step: number; start: number } {
  const start = typeof a.devDayRate === 'number' && a.devDayRate > 0 ? a.devDayRate : 1000;
  return { min: Math.min(500, Math.floor(start / 100) * 100), max: Math.max(1500, Math.ceil(start / 100) * 100), step: 50, start };
}

/** Rebuild against keep, in one sentence: from which year on it is certain, or that it is not. */
export function costVerdict(a: CostAssumptions, own: { years: number; devDayRate: number }): string {
  const at = (years: number) => {
    const w = waysCost(a, { ...own, years });
    return { keep: w.find((x) => x.option === 'keep'), rebuild: w.find((x) => x.option === 'rebuild') };
  };
  for (let y: number = YEARS.min; y <= YEARS.max; y++) {
    const { keep, rebuild } = at(y);
    if (!keep || !rebuild) return 'Rebuild and keep cannot be compared on these figures.';
    if (rebuild.high < keep.low) return y === 1 ? 'Rebuilding costs less than keeping from the first year on, even at the upper end.' : `Rebuilding costs less than keeping from year ${y} on, even at the upper end.`;
  }
  const { keep, rebuild } = at(YEARS.max);
  return rebuild!.low < keep!.high ? 'Rebuilding can cost less than keeping within ten years, but not for certain.' : 'Within ten years, keeping costs less than rebuilding.';
}

/* -------------------------------------------------------------------- the answers */

export interface NeededAnswer {
  key: string;
  title: string;
  text: string;
  who: 'business' | 'it' | 'management' | 'consultant';
  lines: number[];
}

/** The answers the decision waits for, most weighty first. Only what is still open. */
export function neededAnswers(input: { standard: number; usageKnown: boolean; groups: readonly OpenQuestionGroup[]; reading: BusinessReading | null; decided: boolean }): NeededAnswer[] {
  const out: NeededAnswer[] = [];
  const open = input.groups.filter((g) => g.end === 'open');
  if (!input.decided && input.standard > 0) {
    out.push({ key: 'standard', title: input.standard === 1 ? 'Does your SAP standard already cover this task?' : `Does your SAP standard already cover these ${input.standard} tasks?`, text: 'If yes, nothing has to be rebuilt. This answer changes the most.', who: 'consultant', lines: [] });
  }
  if (!input.usageKnown) out.push({ key: 'usage', title: 'Does anyone still use the program, and how often?', text: 'If nobody does, retiring it is the cheapest way.', who: 'it', lines: [] });
  const target = open.find((g) => g.action === 'choose-target');
  if (target) out.push({ key: 'choose-target', title: 'Which SAP edition is the target?', text: 'Without it, what works on the target is not settled.', who: 'management', lines: [] });
  const talk = input.reading?.talk[0];
  if (talk) out.push({ key: 'talk', title: talk.question, text: talk.title, who: 'business', lines: [talk.lineStart] });
  const rules = open.find((g) => g.action === 'confirm-rules');
  if (rules && rules.count > 0) out.push({ key: 'confirm-rules', title: 'Are the business rules still needed?', text: `${rules.count} ${rules.count === 1 ? 'rule waits' : 'rules wait'} for an answer. The code cannot say it.`, who: 'business', lines: [] });
  return out;
}

/* ---------------------------------------------------------------- in one sentence */

/** What the program is for, and what a decision has to settle: the words every Management page uses. */
export function purposeOf(reading: BusinessReading | null): { purpose: string | null; settles: string | null } {
  if (!reading) return { purpose: null, settles: null };
  const summary = programSummary(reading.facts);
  const purpose = summary.lines.find((l) => l.key === 'purpose')?.text ?? '';
  const full = managementInShort(summary, reading.facts, { level: false });
  const rest = (full.startsWith(purpose) ? full.slice(purpose.length).trim() : full).replace(/^For the decision:\s*/, '').replace(/ — /g, ': ');
  return { purpose: purpose || null, settles: rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : null };
}

/** The score and SAP's levels in one line. */
export function distanceOf(score: number | null, levels: Record<'A' | 'B' | 'C' | 'D', number> | null): string | null {
  if (score === null) return null;
  const named = levels ? (['D', 'C', 'B', 'A'] as const).filter((l) => levels[l] > 0).map((l) => `${levels[l]} at Level ${l}`) : [];
  return `${scoreWithBand(score)}.${levels ? ` The SAP objects it uses, by SAP’s levels: ${named.join(', ') || 'none graded'}.` : ''}`;
}
