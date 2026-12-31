/**
 * The name of a step whose own name explains nothing (engine 3.9.5): `F40`, `submit_followup` or a German short form no
 * library knows used to read "Run a step the code does not describe" although the code of the routine says plainly what
 * it does. It is named by that: what it changes or starts, else what it shows, else what it reads, else what it checks.
 *
 * Only the names the engine gave the steps inside the routine are used, and they rest on the code alone. An author's
 * comment is never read here (owner decision E2). A routine whose steps have no name either keeps the old words.
 *
 * Pure, no imports: `plain-language.ts` hands over the steps and sets the label.
 */
export interface ContentStep {
  kind: string;
  /** The name the step has on the map. */
  name: string;
  /** The region the step opens, when it is a call or a loop. */
  opens?: string | null;
  /** `CALL FUNCTION … STARTING NEW TASK`. */
  parallel?: boolean;
}

/** What a step does for the business, strongest first. */
const RANK: Readonly<Record<string, number>> = {
  write: 1, 'send-task': 1, 'service-task': 1, transaction: 1, 'call-activity': 1, 'call-opaque': 1, 'sub-process': 1,
  output: 2, 'user-task': 2, read: 3, 'business-rule-task': 4, task: 4, gateway: 5,
};
/** A call that only prepares a value for the next step: it names a routine no better than a read does. */
const HELPER = /^(?:add|remove) leading|^(?:convert|calculate|determine|check|prepare|draw next|lock|unlock|release the lock|get|read|split|translate|round|wait|confirm the database|undo)\b/i;
/** Names that say nothing themselves. */
const EMPTY = /unexplained|does not describe|…|^run an? |^(?:show message|step|condition met|which case|previous step|found|nothing found|entry found|entries found|repeat|result|more|save the changes|prepare the message|prepare the run|check|process|calculate|add|line|of|cell)\b(?!: )|\btable \d|\bcompared value\b/i;

/** One word ("Available", "Perform") names nothing; a question put as a method name names no step. */
const tooShort = (name: string): boolean => !/\S\s+\S/.test(name) || /^(?:is|has|can)\s/i.test(name);

/** Whether a step's name can stand for the work behind a call or a switch. */
export const saysWork = (name: string): boolean => !EMPTY.test(name) && !tooShort(name) && !/^(?:add|remove) leading|^(?:convert|determine|prepare|lock|unlock|round|translate)\b/i.test(name);

const startsSmall = (name: string): string => (/^[A-Z][a-z]/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name);
/** A step's name without what stands behind it: the original word, the addition, the list of fields. */
const bare = (name: string): string => name.replace(/ \([^()]*\)(?=\??$)/g, '').replace(/ and related data$/, '').trim();
const short = (name: string): string => bare(name).replace(/^((?:Show|List|Print|Update|Save|Create|Delete)\b[^:]{3,}): .+$/, '$1');

interface Said { name: string; rank: number }

function saidIn(region: string, steps: (region: string) => readonly ContentStep[], seen: ReadonlySet<string>): Said[] {
  if (seen.has(region) || seen.size > 6) return [];
  const within = new Set([...seen, region]);
  return steps(region).flatMap((step): Said[] => {
    const name = bare(step.name);
    const rank = RANK[step.kind];
    if (step.parallel && EMPTY.test(name)) return [{ name: 'Start a step in parallel', rank: 1 }];
    if (rank && !EMPTY.test(name) && !(rank < 5 && tooShort(name))) return [{ name: step.name, rank: rank === 1 && HELPER.test(name) ? 3 : rank }];
    return step.opens ? saidIn(step.opens, steps, within) : [];
  });
}

/** What the routine behind `region` does, in at most `room` characters, or null when its own steps say nothing either. */
export function nameOfContent(region: string, steps: (region: string) => readonly ContentStep[], room: number): string | null {
  const all = saidIn(region, steps, new Set());
  if (!all.length) return null;
  const best = Math.min(...all.map((s) => s.rank));
  const names = [...new Set(all.filter((s) => s.rank === best).map((s) => (best === 5 ? bare(s.name).replace(/\?$/, '') : short(s.name))))];
  const said = best === 5 ? `Check: ${startsSmall(names[0])}` : names[0];
  const fits = (options: string[]) => options.find((o) => o.length <= room) ?? null;
  if (best === 5) return fits([said]);
  if (names.length === 1) return fits([bare(all.find((s) => s.rank === best)?.name ?? said), said]);
  const verb = names[0].split(' ')[0];
  // "Read house banks and house bank accounts": the verb both share is said once.
  const both = `${names[0]} and ${names[1].startsWith(`${verb} `) ? names[1].slice(verb.length + 1) : startsSmall(names[1])}`;
  return names.length === 2 ? fits([both, `${names[0]} and one more step`, names[0]]) : fits([`${names[0]} and further steps`, names[0]]);
}
